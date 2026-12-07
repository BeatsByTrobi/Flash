'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const cases = require('../../modules/moderation/cases');
const { checkHierarchy } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('ban').setDescription('Verban een gebruiker van de server.')
    .addUserOption((o) => o.setName('user').setDescription('De gebruiker').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reden').setMaxLength(500))
    .addIntegerOption((o) => o.setName('delete_days').setDescription('Berichten verwijderen van de laatste X dagen (0-7)').setMinValue(0).setMaxValue(7))
    .addBooleanOption((o) => o.setName('silent').setDescription('Geen DM naar de gebruiker sturen'))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  userPermissions: [PermissionFlagsBits.BanMembers],
  botPermissions: [PermissionFlagsBits.BanMembers],
  cooldown: 3,
  async execute(interaction, { t }) {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason');
    const days = interaction.options.getInteger('delete_days') ?? 0;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    const err = checkHierarchy(interaction.guild, interaction.member, member);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    if (await interaction.guild.bans.fetch(user.id).catch(() => null)) return interaction.reply(ui.warning(t('mod.ban.already'), { ephemeral: true }));

    const dmSent = !interaction.options.getBoolean('silent') && member ? await cases.dm(user, interaction.guild, 'ban', reason, t) : false;
    await interaction.guild.bans.create(user.id, { reason: `${interaction.user.tag}: ${reason || '-'}`.slice(0, 512), deleteMessageSeconds: days * 86400 });
    const c = await cases.create(interaction.guild, { type: 'ban', user, moderator: interaction.user, reason }, t);
    return interaction.reply(ui.success(t('mod.ban.success', { user: user.tag, case: c.caseId }) + (dmSent ? '' : `\n-# ${t('mod.dm_failed')}`)));
  },
};
