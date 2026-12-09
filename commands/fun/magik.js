'use strict';
const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const images = require('../../modules/fun/images');

module.exports = {
  data: new SlashCommandBuilder().setName('magik').setDescription('Vervorm de profielfoto van iemand (magik).')
    .addUserOption((o) => o.setName('user').setDescription('Van wie (leeg = jezelf)'))
    .addIntegerOption((o) => o.setName('intensity').setDescription('Hoe gek (1-10)').setMinValue(1).setMaxValue(10)),
  cooldown: 8,
  async execute(interaction, { t }) {
    const user = interaction.options.getUser('user') || interaction.user;
    const member = interaction.options.getMember('user') || (user.id === interaction.user.id ? interaction.member : null);
    const url = (member || user).displayAvatarURL({ extension: 'png', size: 512, forceStatic: true });
    const intensity = interaction.options.getInteger('intensity') || 5;
    await interaction.deferReply();
    try {
      const { buffer, ext } = await images.apply(url, 'magik', { intensity, preferApi: true });
      const name = `magik.${ext}`;
      return interaction.editReply(ui.payload(ui.container({
        title: t('fun.magik.title', { user: member?.displayName || user.username }), icon: 'wand', image: `attachment://${name}`,
        footer: t('fun.magik.footer', { intensity }),
      }), { files: [new AttachmentBuilder(buffer, { name })] }));
    } catch {
      return interaction.editReply(ui.error(t('fun.image.failed')));
    }
  },
};
