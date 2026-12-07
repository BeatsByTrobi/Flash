'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');

module.exports = {
  data: new SlashCommandBuilder().setName('feedback-setup').setDescription('Kanalen voor suggesties en bugreports instellen.')
    .addSubcommand((s) => s.setName('suggestions').setDescription('Suggestiekanaal instellen')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal (leeg = uitschakelen)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('bugs').setDescription('Bugreportkanaal instellen')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal (leeg = uitschakelen)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('dm').setDescription('Gebruiker een DM sturen bij een beslissing')
      .addBooleanOption((o) => o.setName('enabled').setDescription('Aan of uit').setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'dm') {
      await settings.update(interaction.guildId, { $set: { 'feedback.dmOnDecision': interaction.options.getBoolean('enabled') } });
      return interaction.reply(ui.success(t('config.feedback.dm', { state: interaction.options.getBoolean('enabled') ? t('common.enabled') : t('common.disabled') })));
    }
    const channel = interaction.options.getChannel('channel');
    if (channel && !channel.permissionsFor(interaction.guild.members.me).has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.ViewChannel])) {
      return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
    }
    const field = sub === 'bugs' ? 'feedback.bugChannelId' : 'feedback.suggestionChannelId';
    await settings.update(interaction.guildId, { $set: { [field]: channel?.id || null } });
    return interaction.reply(ui.success(channel ? t('config.feedback.set', { type: t(`config.feedback.${sub}`), channel: `${channel}` }) : t('config.feedback.unset', { type: t(`config.feedback.${sub}`) })));
  },
};
