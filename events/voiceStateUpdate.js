'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.VoiceStateUpdate,
  async execute(client, oldS, newS) {
    const member = newS.member || oldS.member;
    if (!member) return;

    // Muziek: verlaat het kanaal als de bot alleen achterblijft (niet bij 24/7-radio).
    if (member.id !== client.user.id) require('../modules/music/lavalink').onVoiceChange(client, oldS, newS).catch(() => {});
    if (member.user.bot) return;

    let key = null;
    let desc = null;
    if (!oldS.channelId && newS.channelId) { key = 'voice_join'; desc = `${member} → ${newS.channel}`; }
    else if (oldS.channelId && !newS.channelId) { key = 'voice_leave'; desc = `${member} ← ${oldS.channel}`; }
    else if (oldS.channelId !== newS.channelId) { key = 'voice_move'; desc = `${member}: ${oldS.channel} → ${newS.channel}`; }
    else if (oldS.serverMute !== newS.serverMute) { key = newS.serverMute ? 'voice_server_mute' : 'voice_server_unmute'; desc = `${member}`; }
    else if (oldS.serverDeaf !== newS.serverDeaf) { key = newS.serverDeaf ? 'voice_server_deaf' : 'voice_server_undeaf'; desc = `${member}`; }
    if (!key) return;
    logs.send(newS.guild, 'voice', (t) => ({ title: t(`logs.${key}.title`), description: desc }), {
      kind: key === 'voice_join' ? 'create' : key === 'voice_leave' ? 'delete' : 'update',
    });
  },
};
