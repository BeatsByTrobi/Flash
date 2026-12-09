'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');
const { ts } = require('../modules/core/utils');
const welcome = require('../modules/welcome/welcome');
const { ic } = require('../modules/core/emojis');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(client, member) {
    welcome.onJoin(member).catch(() => {});
    const age = Date.now() - member.user.createdTimestamp;
    logs.send(member.guild, 'members', (t) => ({
      title: t('logs.member_join.title'),
      thumbnail: member.user.displayAvatarURL({ size: 128 }),
      fields: [
        { name: t('common.user'), value: `${member} (\`${member.id}\`)` },
        { name: t('logs.account_created'), value: `${ts(member.user.createdAt, 'F')} (${ts(member.user.createdAt)})` + (age < 7 * 86400000 ? `\n${ic('warn')} ${t('logs.new_account')}` : '') },
        { name: t('logs.member_count'), value: String(member.guild.memberCount) },
      ],
    }), { kind: 'create' });
  },
};
