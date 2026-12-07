'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const cases = require('../../modules/moderation/cases');
const { checkHierarchy } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('kick').setDescription('Verwijder een lid uit de server.')
    .addUserOption((o) => o.setName('user').setDescription('Het lid').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reden').setMaxLength(500))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
  userPermissions: [PermissionFlagsBits.KickMembers],
  botPermissions: [PermissionFlagsBits.KickMembers],
  async execute(interaction, { t }) {
    const member = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason');
    if (!member) return interaction.reply(ui.error(t('errors.not_member'), { ephemeral: true }));
    const err = checkHierarchy(interaction.guild, interaction.member, member);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const dmSent = await cases.dm(member.user, interaction.guild, 'kick', reason, t);
    await member.kick(`${interaction.user.tag}: ${reason || '-'}`.slice(0, 512));
    const c = await cases.create(interaction.guild, { type: 'kick', user: member.user, moderator: interaction.user, reason }, t);
    return interaction.reply(ui.success(t('mod.kick.success', { user: member.user.tag, case: c.caseId }) + (dmSent ? '' : `\n-# ${t('mod.dm_failed')}`)));
  },
};
