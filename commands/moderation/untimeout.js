'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const cases = require('../../modules/moderation/cases');
const { checkHierarchy } = require('../../modules/core/utils');

async function run(interaction, { t }) {
  const member = interaction.options.getMember('user');
  const reason = interaction.options.getString('reason');
  if (!member) return interaction.reply(ui.error(t('errors.not_member'), { ephemeral: true }));
  if (!member.isCommunicationDisabled()) return interaction.reply(ui.warning(t('mod.untimeout.not_timed_out'), { ephemeral: true }));
  const err = checkHierarchy(interaction.guild, interaction.member, member);
  if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
  await member.timeout(null, `${interaction.user.tag}: ${reason || '-'}`.slice(0, 512));
  const c = await cases.create(interaction.guild, { type: 'untimeout', user: member.user, moderator: interaction.user, reason }, t);
  return interaction.reply(ui.success(t('mod.untimeout.success', { user: member.user.tag, case: c.caseId })));
}

const build = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc)
  .addUserOption((o) => o.setName('user').setDescription('Het lid').setRequired(true))
  .addStringOption((o) => o.setName('reason').setDescription('Reden').setMaxLength(500))
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);

module.exports = {
  data: build('untimeout', 'Hef een time-out op.'),
  userPermissions: [PermissionFlagsBits.ModerateMembers],
  botPermissions: [PermissionFlagsBits.ModerateMembers],
  execute: run,
  run,
  build,
};
