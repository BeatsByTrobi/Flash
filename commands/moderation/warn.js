'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const cases = require('../../modules/moderation/cases');
const { Case } = require('../../database/models');
const { checkHierarchy } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('warn').setDescription('Geef een lid een waarschuwing.')
    .addUserOption((o) => o.setName('user').setDescription('Het lid').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reden').setRequired(true).setMaxLength(500))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  userPermissions: [PermissionFlagsBits.ModerateMembers],
  async execute(interaction, { t }) {
    const member = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason');
    if (!member) return interaction.reply(ui.error(t('errors.not_member'), { ephemeral: true }));
    if (member.user.bot) return interaction.reply(ui.error(t('errors.is_bot'), { ephemeral: true }));
    const err = checkHierarchy(interaction.guild, interaction.member, member);
    if (err && err !== 'errors.hierarchy_bot') return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const c = await cases.create(interaction.guild, { type: 'warn', user: member.user, moderator: interaction.user, reason }, t);
    const total = await Case.countDocuments({ guildId: interaction.guildId, userId: member.id, type: 'warn', active: true });
    const dmSent = await cases.dm(member.user, interaction.guild, 'warn', reason, t);
    return interaction.reply(ui.success(t('mod.warn.success', { user: member.user.tag, case: c.caseId, total }) + (dmSent ? '' : `\n-# ${t('mod.dm_failed')}`)));
  },
};
