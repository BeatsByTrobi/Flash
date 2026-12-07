'use strict';
// Taal per server. De keuzes worden automatisch uit /locales gelezen.
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const i18n = require('../../modules/core/i18n');
const settings = require('../../modules/core/guildSettings');

module.exports = {
  data: new SlashCommandBuilder().setName('language').setDescription('Stel de taal van de bot in voor deze server.')
    .addStringOption((o) => o.setName('language').setDescription('Taal').setRequired(true)
      .addChoices(...i18n.available().slice(0, 25).map((l) => ({ name: l.name, value: l.code }))))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction) {
    const lang = interaction.options.getString('language');
    await settings.update(interaction.guildId, { $set: { language: lang } });
    const t = i18n.bind(lang);
    return interaction.reply(ui.success(t('config.language.set', { language: i18n.available().find((l) => l.code === lang)?.name || lang })));
  },
};
