'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const cases = require('../../modules/moderation/cases');

module.exports = {
  data: new SlashCommandBuilder().setName('unban').setDescription('Hef een ban op.')
    .addStringOption((o) => o.setName('user').setDescription('Gebruikers-ID').setRequired(true).setAutocomplete(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reden').setMaxLength(500))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  userPermissions: [PermissionFlagsBits.BanMembers],
  botPermissions: [PermissionFlagsBits.BanMembers],
  async execute(interaction, { t }) {
    const id = interaction.options.getString('user').replace(/\D/g, '');
    const reason = interaction.options.getString('reason');
    const ban = await interaction.guild.bans.fetch(id).catch(() => null);
    if (!ban) return interaction.reply(ui.error(t('mod.unban.not_banned'), { ephemeral: true }));
    await interaction.guild.bans.remove(id, `${interaction.user.tag}: ${reason || '-'}`.slice(0, 512));
    const c = await cases.create(interaction.guild, { type: 'unban', user: ban.user, moderator: interaction.user, reason }, t);
    return interaction.reply(ui.success(t('mod.unban.success', { user: ban.user.tag, case: c.caseId })));
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused().toLowerCase();
    const bans = await interaction.guild.bans.fetch({ limit: 1000 }).catch(() => null);
    const list = bans ? [...bans.values()].filter((b) => b.user.tag.toLowerCase().includes(q) || b.user.id.includes(q)).slice(0, 25) : [];
    return interaction.respond(list.map((b) => ({ name: `${b.user.tag} (${b.user.id})`.slice(0, 100), value: b.user.id })));
  },
};
