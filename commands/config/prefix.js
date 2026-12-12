'use strict';
// Prefix-commands per server aan/uit zetten en het prefix kiezen (standaard "!").
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const { onoff } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('prefix').setDescription('Prefix-commands (bijv. !balance) aan/uit zetten en het prefix kiezen.')
    .addBooleanOption((o) => o.setName('enabled').setDescription('Prefix-commands aan of uit'))
    .addStringOption((o) => o.setName('prefix').setDescription('Het prefix, bijv. ! of ?').setMinLength(1).setMaxLength(5))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t, guildSettings }) {
    const enabled = interaction.options.getBoolean('enabled');
    const value = interaction.options.getString('prefix')?.trim();
    if (value !== undefined && (!value || /\s/.test(value))) return interaction.reply(ui.error(t('config.prefix.invalid'), { ephemeral: true }));

    const set = {};
    if (enabled !== null) set['prefix.enabled'] = enabled;
    if (value) set['prefix.value'] = value;
    const s = Object.keys(set).length ? await settings.update(interaction.guildId, { $set: set }) : guildSettings;
    const p = s.prefix;
    return interaction.reply(ui.msg({
      title: t('config.prefix.title'),
      icon: 'gear',
      description: [
        `${onoff(p.enabled)} ${t(p.enabled ? 'config.prefix.on' : 'config.prefix.off')}`,
        `${t('config.prefix.current')}: \`${p.value}\``,
      ].join('\n'),
      footer: t('config.prefix.usage', { p: p.value }),
    }));
  },
};
