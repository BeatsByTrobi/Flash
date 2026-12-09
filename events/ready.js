'use strict';
const { Events } = require('discord.js');
const logger = require('../modules/core/logger');
const scheduler = require('../modules/core/scheduler');
const shardStats = require('../modules/core/shardStats');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    const shard = client.shard?.ids?.[0] ?? 0;
    logger.info(`Ingelogd als ${client.user.tag} | shard ${shard} | ${client.guilds.cache.size} servers`);

    // Roulerende status met live tellers.
    require('../modules/presence/presence').start(client);

    // Heartbeat voor statistieken over alle shards/machines.
    scheduler.every('shardStats', 30 * 1000, () => shardStats.report(client), { runNow: true });

    // Periodieke modules.
    scheduler.every('polls', 30 * 1000, () => require('../modules/polls/polls').tick(client), { runNow: true });
    scheduler.every('partners', 60 * 1000, () => require('../modules/partners/partners').tick(client), { runNow: true });
    scheduler.every('qotd', 60 * 1000, () => require('../modules/qotd/qotd').tick(client), { runNow: true });
    require('../modules/leveling/leveling').start(client);
    scheduler.every('monitors', 30 * 1000, () => require('../modules/monitoring/monitors').tick(client), { runNow: true });

    // Lavalink starten en 24/7-radio herstellen.
    if (client.lavalink) {
      await client.lavalink.init({ id: client.user.id, username: client.user.username }).catch((e) => logger.error('Lavalink init mislukt:', e.message));
      setTimeout(() => require('../modules/music/radio').restoreAll(client).catch((e) => logger.error('Radio herstellen mislukt:', e)), 10000).unref();
    }
  },
};
