'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const logs = require('../modules/logging/logger');
const { ts } = require('../modules/core/utils');
const welcome = require('../modules/welcome/welcome');

module.exports = {
  name: Events.GuildMemberRemove,
  async execute(client, member) {
    welcome.onLeave(member).catch(() => {});
    const kick = await logs.executor(member.guild, AuditLogEvent.MemberKick, member.id);
    logs.send(member.guild, kick ? 'moderation' : 'members', (t) => ({
      title: kick ? t('logs.member_kick.title') : t('logs.member_leave.title'),
      thumbnail: member.user.displayAvatarURL({ size: 128 }),
      fields: [
        { name: t('common.user'), value: `${member.user.tag} (\`${member.id}\`)` },
        member.joinedAt ? { name: t('logs.joined'), value: ts(member.joinedAt) } : null,
        member.roles?.cache?.size > 1 ? { name: t('common.roles'), value: member.roles.cache.filter((r) => r.id !== member.guild.id).map((r) => `${r}`).join(' ').slice(0, 1000) } : null,
        kick ? { name: t('common.moderator'), value: `${kick.executor}` } : null,
        kick?.reason ? { name: t('common.reason'), value: kick.reason } : null,
      ],
    }), { kind: 'delete' });
  },
};
