'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const cases = require('../../modules/moderation/cases');
const { checkHierarchy, parseDuration, formatDuration } = require('../../modules/core/utils');

const MAX = 28 * 86400000; // Discord-limiet: 28 dagen

/** Gedeelde logica, ook gebruikt door /mod mute. */
async function run(interaction, { t }, type = 'timeout') {
  const member = interaction.options.getMember('user');
  const reason = interaction.options.getString('reason');
  const ms = parseDuration(interaction.options.getString('duration') || '1h');
  if (!member) return interaction.reply(ui.error(t('errors.not_member'), { ephemeral: true }));
  if (!ms || ms < 5000 || ms > MAX) return interaction.reply(ui.error(t('mod.timeout.invalid_duration'), { ephemeral: true }));
  const err = checkHierarchy(interaction.guild, interaction.member, member);
  if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return interaction.reply(ui.error(t('mod.timeout.admin'), { ephemeral: true }));
  await member.timeout(ms, `${interaction.user.tag}: ${reason || '-'}`.slice(0, 512));
  const dmSent = await cases.dm(member.user, interaction.guild, type, reason, t, ms);
  const c = await cases.create(interaction.guild, { type, user: member.user, moderator: interaction.user, reason, duration: ms }, t);
  return interaction.reply(ui.success(t('mod.timeout.success', { user: member.user.tag, duration: formatDuration(ms, t), case: c.caseId }) + (dmSent ? '' : `\n-# ${t('mod.dm_failed')}`)));
}

function build(name, desc) {
  return new SlashCommandBuilder().setName(name).setDescription(desc)
    .addUserOption((o) => o.setName('user').setDescription('Het lid').setRequired(true))
    .addStringOption((o) => o.setName('duration').setDescription('Duur, bijv. 10m, 1h, 2d (max 28d)').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reden').setMaxLength(500))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);
}

module.exports = {
  data: build('timeout', 'Geef een lid een time-out.'),
  userPermissions: [PermissionFlagsBits.ModerateMembers],
  botPermissions: [PermissionFlagsBits.ModerateMembers],
  execute: (i, ctx) => run(i, ctx, 'timeout'),
  run,
  build,
};
