'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const { checkHierarchy } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('nick').setDescription('Wijzig de bijnaam van een lid.')
    .addUserOption((o) => o.setName('user').setDescription('Het lid').setRequired(true))
    .addStringOption((o) => o.setName('nickname').setDescription('Nieuwe bijnaam (leeg = resetten)').setMaxLength(32))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames),
  userPermissions: [PermissionFlagsBits.ManageNicknames],
  botPermissions: [PermissionFlagsBits.ManageNicknames],
  async execute(interaction, { t }) {
    const member = interaction.options.getMember('user');
    if (!member) return interaction.reply(ui.error(t('errors.not_member'), { ephemeral: true }));
    const err = member.id === interaction.user.id ? null : checkHierarchy(interaction.guild, interaction.member, member);
    if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
    const nick = interaction.options.getString('nickname') || null;
    await member.setNickname(nick, interaction.user.tag);
    return interaction.reply(ui.success(t('mod.nick.success', { user: member.user.tag, nick: nick || member.user.username })));
  },
};
