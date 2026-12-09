'use strict';
// Lavalink-koppeling (audio via een aparte Lavalink-server met de YouTube-plugin).
// Werkt met sharding: voice-payloads gaan via de juiste shard.
const { LavalinkManager } = require('lavalink-client');
const config = require('../core/config');
const logger = require('../core/logger');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const { formatDuration } = require('../core/utils');
const { ic } = require('../core/emojis');

function setup(client) {
  client.lavalink = new LavalinkManager({
    nodes: (config.music.nodes || []).map((n) => ({
      id: n.id, host: n.host, port: n.port, authorization: n.authorization, secure: !!n.secure, retryAmount: 50, retryDelay: 15000,
    })),
    sendToShard: (guildId, payload) => client.guilds.cache.get(guildId)?.shard?.send(payload),
    client: { id: config.clientId, username: 'Flash' },
    autoSkip: true,
    playerOptions: {
      defaultSearchPlatform: 'ytsearch',
      applyVolumeAsFilter: false,
      onDisconnect: { autoReconnect: true, destroyPlayer: false },
      onEmptyQueue: {
        destroyAfterMs: config.music.leaveAfterEmptyMs ?? 120000,
        // Radio: stream opnieuw starten in plaats van te stoppen.
        autoPlayFunction: async (player, last) => {
          const radio = player.get('radio');
          if (radio && last) await player.queue.add(last);
        },
      },
      requesterTransformer: (u) => (u && typeof u === 'object' ? { id: u.id, username: u.username } : u),
      useUnresolvedData: true,
    },
    queueOptions: { maxPreviousTracks: 10 },
  });

  const nm = client.lavalink.nodeManager;
  nm.on('connect', (node) => {
    logger.info(`Lavalink node "${node.id}" verbonden`);
    // Na een (her)verbinding meteen de 24/7-radio terugzetten.
    setTimeout(() => require('./radio').restoreNow(client).catch(() => {}), 3000).unref();
  });
  nm.on('disconnect', (node, reason) => logger.warn(`Lavalink node "${node.id}" verbroken: ${reason?.reason || ''}`));
  nm.on('error', (node, err) => logger.debug(`Lavalink node "${node.id}" fout: ${err?.message || err}`));

  client.lavalink.on('trackStart', async (player, track) => {
    if (player.get('radio') || !track) return;
    const channel = client.channels.cache.get(player.textChannelId);
    if (!channel?.isTextBased()) return;
    const s = await settings.get(player.guildId);
    const t = i18n.bind(s.language || i18n.DEFAULT);
    const old = player.get('npMessage');
    if (old) channel.messages.delete(old).catch(() => {});
    const msg = await channel.send(ui.msg({
      title: t('music.now_playing'),
      description: `[${track.info.title}](${track.info.uri})\n${track.info.author} • ${track.info.isStream ? `${ic('red')} LIVE` : formatDuration(track.info.duration, t)}`,
      thumbnail: track.info.artworkUrl || undefined,
      footer: track.requester?.username ? t('music.requested_by', { user: track.requester.username }) : undefined,
    })).catch(() => null);
    if (msg) player.set('npMessage', msg.id);
  });

  client.lavalink.on('trackError', (player, track, payload) => logger.debug(`Track-fout in ${player.guildId}: ${payload?.exception?.message}`));
  client.lavalink.on('trackStuck', (player) => logger.debug(`Track vast in ${player.guildId}`));
}

/** Verlaat het voicekanaal als iedereen weg is (behalve bij 24/7-radio). */
async function onVoiceChange(client, oldS, newS) {
  const player = client.lavalink?.getPlayer(oldS.guild.id);
  if (!player || player.get('radio247')) return;
  const channel = oldS.guild.channels.cache.get(player.voiceChannelId);
  if (!channel) return;
  const humans = channel.members.filter((m) => !m.user.bot).size;
  if (humans === 0) {
    setTimeout(async () => {
      const ch = oldS.guild.channels.cache.get(player.voiceChannelId);
      if (ch && ch.members.filter((m) => !m.user.bot).size === 0 && !player.get('radio247')) {
        await player.destroy('empty-channel').catch(() => {});
      }
    }, 60000).unref();
  }
}

/** Controleert of een gebruiker in hetzelfde voicekanaal zit als de bot. Retourneert locale-sleutel of null. */
function voiceCheck(interaction, { needPlayer = true } = {}) {
  const vc = interaction.member.voice?.channel;
  if (!interaction.client.lavalink) return 'music.errors.disabled';
  if (!interaction.client.lavalink.nodeManager.leastUsedNodes().length) return 'music.errors.no_node';
  if (!vc) return 'music.errors.not_in_voice';
  const player = interaction.client.lavalink.getPlayer(interaction.guildId);
  if (needPlayer && !player) return 'music.errors.no_player';
  if (player?.voiceChannelId && player.voiceChannelId !== vc.id) return 'music.errors.other_channel';
  return null;
}

module.exports = { setup, onVoiceChange, voiceCheck };
