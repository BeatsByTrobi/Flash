'use strict';
// Sharding-manager. Berekent het aantal shards op basis van `serversPerShard`
// en verdeelt shards over meerdere machines (machineId / totalMachines).
//
// Voorbeeld met 2 machines en 8 shards:
//   machine 0 draait shards 0, 2, 4, 6   (MACHINE_ID=0 TOTAL_MACHINES=2)
//   machine 1 draait shards 1, 3, 5, 7   (MACHINE_ID=1 TOTAL_MACHINES=2)
// Alle machines moeten dezelfde totalShards gebruiken; zet die bij meerdere machines
// bij voorkeur vast (sharding.totalShards = getal) zodat ze nooit verschillen.
const path = require('node:path');
const { ShardingManager } = require('discord.js');
const config = require('./modules/core/config');
const logger = require('./modules/core/logger');
const { deploy } = require('./scripts/deploy-commands');
const emojiSync = require('./modules/core/emojiSync');

const API = 'https://discord.com/api/v10';

async function discordGet(route) {
  const res = await fetch(API + route, { headers: { Authorization: `Bot ${config.token}` } });
  if (!res.ok) throw new Error(`Discord API ${route} gaf ${res.status}`);
  return res.json();
}

/** Aantal shards = max(ceil(servers / serversPerShard), aanbeveling van Discord). */
async function calculateShards() {
  const s = config.sharding || {};
  if (s.totalShards !== 'auto' && Number(s.totalShards) > 0) return Number(s.totalShards);
  const perShard = Math.max(1, Number(s.serversPerShard) || 100);
  const [app, gateway] = await Promise.all([discordGet('/applications/@me'), discordGet('/gateway/bot')]);
  const guilds = app.approximate_guild_count ?? 0;
  const wanted = Math.max(1, Math.ceil(guilds / perShard));
  const total = Math.max(wanted, gateway.shards || 1);
  logger.info(`~${guilds} servers, ${perShard} per shard -> ${total} shard(s) (Discord adviseert ${gateway.shards}).`);
  const limit = gateway.session_start_limit;
  if (limit && limit.remaining < total) logger.warn(`Let op: nog maar ${limit.remaining} identify-sessies over (reset ${Math.round(limit.reset_after / 60000)} min).`);
  return total;
}

function shardListFor(total) {
  const machines = Math.max(1, Number(config.sharding?.totalMachines) || 1);
  const id = Number(config.sharding?.machineId) || 0;
  if (id >= machines) throw new Error(`machineId (${id}) moet kleiner zijn dan totalMachines (${machines}).`);
  return Array.from({ length: total }, (_, i) => i).filter((i) => i % machines === id);
}

async function main() {
  if (!config.token || config.token.startsWith('JOUW_')) {
    logger.error('Geen geldige token in config.json / DISCORD_TOKEN.');
    process.exit(1);
  }

  // Alleen machine 0 deployt de slash commands, zodat dit maar één keer gebeurt.
  if (config.commands?.deployOnStart && (Number(config.sharding?.machineId) || 0) === 0) {
    await deploy().catch((e) => logger.error("Automatisch deployen van commands mislukt:", e?.rawError?.message || e.message));
  }

  // Icoontjes klaarzetten vóór de shards starten; alleen machine 0 uploadt.
  // Maximaal 20 seconden wachten, zodat een trage upload de start nooit blokkeert.
  await Promise.race([emojiSync.sync({ upload: (Number(config.sharding?.machineId) || 0) === 0 }), new Promise((r) => setTimeout(r, 20000))]);

  // Custom bots (eigen proces per bot) alleen op machine 0. Loopt los van het starten van de shards.
  if ((Number(config.sharding?.machineId) || 0) === 0 && config.customBots?.enabled !== false) {
    require('./database/connect').connect()
      .then(() => require('./modules/custombots/supervisor').start())
      .catch((e) => logger.error('Custom bots starten mislukt:', e));
  }

  const totalShards = await calculateShards();
  const shardList = shardListFor(totalShards);

  const manager = new ShardingManager(path.join(__dirname, 'index.js'), {
    token: config.token,
    totalShards,
    shardList,
    respawn: true,
    mode: 'process',
  });

  manager.on('shardCreate', (shard) => {
    logger.info(`Shard ${shard.id} gestart (${shardList.length} op deze machine, ${totalShards} totaal).`);
    shard.on('death', () => logger.warn(`Shard ${shard.id} is gestopt, wordt herstart.`));
    shard.on('error', (e) => logger.error(`Shard ${shard.id} fout:`, e));
  });

  await manager.spawn({ amount: totalShards, delay: config.sharding?.spawnDelay ?? 5500, timeout: config.sharding?.spawnTimeout ?? 60000 });

  // Periodiek controleren of er meer shards nodig zijn door groei.
  const hours = Number(config.sharding?.reshardCheckHours) || 0;
  if (hours > 0 && config.sharding?.totalShards === 'auto') {
    setInterval(async () => {
      try {
        const wanted = await calculateShards();
        if (wanted > totalShards) {
          logger.warn(`Er zijn nu ${wanted} shards nodig (draait met ${totalShards}). Herstart de bot (alle machines) om opnieuw te sharden.`);
        }
      } catch (e) {
        logger.debug('Reshard-check mislukt:', e.message);
      }
    }, hours * 3600 * 1000).unref();
  }
}

process.on('unhandledRejection', (e) => logger.error('Unhandled rejection (manager):', e));
main().catch((e) => {
  logger.error('Sharding-manager kon niet starten:', e);
  process.exit(1);
});
