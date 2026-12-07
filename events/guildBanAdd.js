'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.GuildBanAdd,
  async execute(client, ban) {
    const entry = await logs.executor(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
    logs.send(ban.guild, 'moderation', (t) => ({
      title: t('logs.ban_add.title'),
      thumbnail: ban.user.displayAvatarURL({ size: 128 }),
      fields: [
        { name: t('common.user'), value: `${ban.user.tag} (\`${ban.user.id}\`)` },
        entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
        { name: t('common.reason'), value: entry?.reason || ban.reason || t('common.no_reason') },
      ],
    }), { kind: 'delete' });
  },
};
