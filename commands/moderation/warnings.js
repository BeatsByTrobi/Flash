'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const { Case } = require('../../database/models');
const { ts } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('warnings').setDescription('Bekijk en beheer waarschuwingen.')
    .addSubcommand((s) => s.setName('list').setDescription('Waarschuwingen van een lid bekijken')
      .addUserOption((o) => o.setName('user').setDescription('Het lid').setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('Eén waarschuwing verwijderen')
      .addIntegerOption((o) => o.setName('case').setDescription('Case-nummer').setRequired(true).setMinValue(1)))
    .addSubcommand((s) => s.setName('clear').setDescription('Alle waarschuwingen van een lid wissen')
      .addUserOption((o) => o.setName('user').setDescription('Het lid').setRequired(true)))
    .addSubcommand((s) => s.setName('history').setDescription('Volledige moderatiegeschiedenis van een gebruiker')
      .addUserOption((o) => o.setName('user').setDescription('De gebruiker').setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  userPermissions: [PermissionFlagsBits.ModerateMembers],
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;

    if (sub === 'list' || sub === 'history') {
      const user = interaction.options.getUser('user');
      const filter = sub === 'list' ? { guildId: gid, userId: user.id, type: 'warn', active: true } : { guildId: gid, userId: user.id };
      const list = await Case.find(filter).sort({ caseId: -1 }).limit(25).lean();
      const lines = list.map((c) => `**#${c.caseId}** • ${t(`mod.types.${c.type}`)} • ${ts(c.createdAt)} • <@${c.moderatorId}>\n> ${c.reason || t('common.no_reason')}`);
      return interaction.reply(ui.msg({
        title: t(sub === 'list' ? 'mod.warnings.title' : 'mod.warnings.history_title', { user: user.tag, count: list.length }),
        thumbnail: user.displayAvatarURL({ size: 128 }),
        description: lines.join('\n') || t('mod.warnings.none'),
      }, { ephemeral: true }));
    }
    if (sub === 'remove') {
      const id = interaction.options.getInteger('case');
      const c = await Case.findOneAndUpdate({ guildId: gid, caseId: id, type: 'warn', active: true }, { active: false });
      if (!c) return interaction.reply(ui.error(t('mod.warnings.not_found'), { ephemeral: true }));
      return interaction.reply(ui.success(t('mod.warnings.removed', { case: id })));
    }
    const user = interaction.options.getUser('user');
    const res = await Case.updateMany({ guildId: gid, userId: user.id, type: 'warn', active: true }, { active: false });
    return interaction.reply(ui.success(t('mod.warnings.cleared', { count: res.modifiedCount, user: user.tag })));
  },
};
