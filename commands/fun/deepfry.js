'use strict';
const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const images = require('../../modules/fun/images');

module.exports = {
  data: new SlashCommandBuilder().setName('deepfry').setDescription('Deepfry de profielfoto van iemand.')
    .addUserOption((o) => o.setName('user').setDescription('Van wie (leeg = jezelf)')),
  cooldown: 8,
  async execute(interaction, { t }) {
    const user = interaction.options.getUser('user') || interaction.user;
    const member = interaction.options.getMember('user') || (user.id === interaction.user.id ? interaction.member : null);
    const url = (member || user).displayAvatarURL({ extension: 'png', size: 512, forceStatic: true });
    await interaction.deferReply();
    try {
      const { buffer, ext } = await images.apply(url, 'deepfry', { preferApi: true });
      const name = `deepfry.${ext}`;
      return interaction.editReply(ui.payload(ui.container({
        title: t('fun.deepfry.title', { user: member?.displayName || user.username }), icon: 'fire', image: `attachment://${name}`,
      }), { files: [new AttachmentBuilder(buffer, { name })] }));
    } catch {
      return interaction.editReply(ui.error(t('fun.image.failed')));
    }
  },
};
