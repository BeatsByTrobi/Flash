'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const { TYPES } = require('../../modules/logging/logger');
const { ic } = require('../../modules/core/emojis');

const typeChoices = [{ name: 'all', value: 'all' }, ...TYPES.map((x) => ({ name: x, value: x }))];

module.exports = {
  data: new SlashCommandBuilder().setName('logs').setDescription('Stel de moderatielog in.')
    .addSubcommand((s) => s.setName('channel').setDescription('Kanaal voor één logtype of alles')
      .addStringOption((o) => o.setName('type').setDescription('Logtype').setRequired(true).addChoices(...typeChoices))
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand((s) => s.setName('toggle').setDescription('Een logtype aan- of uitzetten')
      .addStringOption((o) => o.setName('type').setDescription('Logtype').setRequired(true).addChoices(...TYPES.map((x) => ({ name: x, value: x }))))
      .addBooleanOption((o) => o.setName('enabled').setDescription('Aan of uit').setRequired(true)))
    .addSubcommand((s) => s.setName('ignore').setDescription('Een kanaal (niet) negeren in berichtlogs')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true)))
    .addSubcommand((s) => s.setName('reset').setDescription('Alle loginstellingen wissen'))
    .addSubcommand((s) => s.setName('overview').setDescription('Huidige loginstellingen bekijken'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;

    if (sub === 'channel') {
      const type = interaction.options.getString('type');
      const channel = interaction.options.getChannel('channel');
      if (!channel.permissionsFor(interaction.guild.members.me).has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.ViewChannel])) {
        return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
      }
      const update = type === 'all' ? { $set: { 'logs.defaultChannelId': channel.id } } : { $set: { [`logs.channels.${type}`]: channel.id } };
      await settings.update(gid, update);
      return interaction.reply(ui.success(t('config.logs.channel_set', { type: type === 'all' ? t('config.logs.all') : t(`logs.types.${type}`), channel: `${channel}` })));
    }
    if (sub === 'toggle') {
      const type = interaction.options.getString('type');
      const enabled = interaction.options.getBoolean('enabled');
      await settings.update(gid, enabled ? { $pull: { 'logs.disabled': type } } : { $addToSet: { 'logs.disabled': type } });
      return interaction.reply(ui.success(t(enabled ? 'config.logs.enabled' : 'config.logs.disabled', { type: t(`logs.types.${type}`) })));
    }
    if (sub === 'ignore') {
      const channel = interaction.options.getChannel('channel');
      const s = await settings.get(gid);
      const ignored = s.logs.ignoredChannels.includes(channel.id);
      await settings.update(gid, ignored ? { $pull: { 'logs.ignoredChannels': channel.id } } : { $addToSet: { 'logs.ignoredChannels': channel.id } });
      return interaction.reply(ui.success(t(ignored ? 'config.logs.unignored' : 'config.logs.ignored', { channel: `${channel}` })));
    }
    if (sub === 'reset') {
      await settings.update(gid, { $set: { 'logs.defaultChannelId': null, 'logs.channels': {}, 'logs.disabled': [], 'logs.ignoredChannels': [] } });
      return interaction.reply(ui.success(t('config.logs.reset')));
    }
    const s = await settings.get(gid);
    const lines = TYPES.map((type) => {
      const ch = s.logs.channels?.[type] || s.logs.defaultChannelId;
      const off = s.logs.disabled.includes(type);
      return `${off ? ic('red') : ch ? ic('green') : ic('dot')} **${t(`logs.types.${type}`)}** — ${off ? t('common.disabled') : ch ? `<#${ch}>` : t('common.not_set')}`;
    });
    return interaction.reply(ui.msg({
      title: t('config.logs.overview'),
      description: `${t('config.logs.default')}: ${s.logs.defaultChannelId ? `<#${s.logs.defaultChannelId}>` : t('common.not_set')}\n\n${lines.join('\n')}`,
      fields: [{ name: t('config.logs.ignored_channels'), value: s.logs.ignoredChannels.map((c) => `<#${c}>`).join(' ') || t('common.none') }],
    }, { ephemeral: true }));
  },
};
