'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.InviteDelete,
  async execute(client, invite) {
    const guild = invite.guild?.id && client.guilds.cache.get(invite.guild.id);
    if (!guild) return;
    logs.send(guild, 'invites', (t) => ({ title: t('logs.invite_delete.title'), description: `\`${invite.code}\` • ${invite.channel ?? ''}` }), { kind: 'delete' });
  },
};
