'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');
const { ts } = require('../modules/core/utils');

module.exports = {
  name: Events.InviteCreate,
  async execute(client, invite) {
    if (!invite.guild?.id) return;
    const guild = client.guilds.cache.get(invite.guild.id);
    if (!guild) return;
    logs.send(guild, 'invites', (t) => ({
      title: t('logs.invite_create.title'),
      fields: [
        { name: t('logs.code'), value: `\`${invite.code}\`` },
        { name: t('common.channel'), value: `${invite.channel}` },
        invite.inviter ? { name: t('common.author'), value: `${invite.inviter}` } : null,
        { name: t('logs.max_uses'), value: invite.maxUses ? String(invite.maxUses) : '∞' },
        { name: t('logs.expires'), value: invite.expiresAt ? ts(invite.expiresAt) : t('common.never') },
      ],
    }), { kind: 'create' });
  },
};
