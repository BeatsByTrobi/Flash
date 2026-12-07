'use strict';
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');

module.exports = {
  data: new SlashCommandBuilder().setName('avatar').setDescription('Toont de avatar van een gebruiker.')
    .addUserOption((o) => o.setName('user').setDescription('De gebruiker'))
    .addBooleanOption((o) => o.setName('server').setDescription('Server-avatar tonen (indien aanwezig)')),
  cooldown: 3,
  async execute(interaction, { t }) {
    const user = interaction.options.getUser('user') || interaction.user;
    const member = interaction.options.getBoolean('server') ? await interaction.guild.members.fetch(user.id).catch(() => null) : null;
    const url = (member || user).displayAvatarURL({ size: 1024 });
    await interaction.reply(ui.msg({
      title: t('info.avatar.title', { user: user.username }),
      image: url,
      rows: [new ActionRowBuilder().addComponents(
        ...['png', 'jpg', 'webp'].map((f) => new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(f.toUpperCase()).setURL((member || user).displayAvatarURL({ size: 1024, extension: f, forceStatic: true }))),
      )],
    }));
  },
};
