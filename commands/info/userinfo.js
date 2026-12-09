'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { ts } = require('../../modules/core/utils');
const { Case } = require('../../database/models');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('userinfo').setDescription('Informatie over een gebruiker.')
    .addUserOption((o) => o.setName('user').setDescription('De gebruiker')),
  cooldown: 4,
  async execute(interaction, { t }) {
    const user = await (interaction.options.getUser('user') || interaction.user).fetch(true);
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    const warns = await Case.countDocuments({ guildId: interaction.guildId, userId: user.id, type: 'warn', active: true });
    const roles = member ? member.roles.cache.filter((r) => r.id !== interaction.guildId).sort((a, b) => b.position - a.position) : null;
    const badges = user.flags?.toArray() || [];
    await interaction.reply(ui.msg({
      title: `${user.globalName || user.username}${user.bot ? ` ${ic('bot')}` : ''}`,
      subtitle: `@${user.username} • ${user.id}`,
      thumbnail: (member || user).displayAvatarURL({ size: 256 }),
      image: user.bannerURL({ size: 1024 }) || undefined,
      color: member?.displayColor || undefined,
      fields: [
        { name: t('info.userinfo.account'), icon: 'user', value: [
          `${t('info.userinfo.username')}: \`${user.username}\``,
          `ID: \`${user.id}\``,
          `${t('info.userinfo.created')}: ${ts(user.createdAt, 'F')} (${ts(user.createdAt)})`,
          badges.length ? `${t('info.userinfo.badges')}: ${badges.map((b) => `\`${b}\``).join(' ')}` : null,
        ].filter(Boolean).join('\n') },
        member ? { name: t('info.userinfo.member'), icon: 'crown', value: [
          `${t('info.userinfo.joined')}: ${ts(member.joinedAt, 'F')} (${ts(member.joinedAt)})`,
          member.nickname ? `${t('info.userinfo.nickname')}: ${member.nickname}` : null,
          member.premiumSince ? `${t('info.userinfo.booster')}: ${ts(member.premiumSince)}` : null,
          member.isCommunicationDisabled() ? `${t('info.userinfo.timeout_until')}: ${ts(member.communicationDisabledUntil)}` : null,
          `${ic(warns ? 'warn' : 'tick')} ${t('info.userinfo.warnings')}: **${warns}**`,
        ].filter(Boolean).join('\n') } : { name: t('info.userinfo.member'), value: t('info.userinfo.not_member') },
        roles?.size ? { name: `${t('common.roles')} (${roles.size})`, icon: 'role', value: roles.first(25).map((r) => `${r}`).join(' ') } : null,
      ],
    }));
  },
};
