'use strict';
const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const images = require('../../modules/fun/images');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('image').setDescription('Pas een effect toe op een afbeelding of avatar.')
    .addStringOption((o) => o.setName('effect').setDescription('Effect').setRequired(true).addChoices(...images.EFFECTS.slice(0, 25).map((e) => ({ name: e, value: e }))))
    .addAttachmentOption((o) => o.setName('image').setDescription('Afbeelding (anders je avatar)'))
    .addUserOption((o) => o.setName('user').setDescription('Of de avatar van deze gebruiker')),
  cooldown: 8,
  async execute(interaction, { t }) {
    const effect = interaction.options.getString('effect');
    const att = interaction.options.getAttachment('image');
    if (att && (!att.contentType?.startsWith('image/') || att.size > 8 * 1024 * 1024)) {
      return interaction.reply(ui.error(t('fun.image.invalid'), { ephemeral: true }));
    }
    const url = att?.url || (interaction.options.getUser('user') || interaction.user).displayAvatarURL({ extension: 'png', size: 512, forceStatic: true });
    await interaction.deferReply();
    try {
      const { buffer, ext } = await images.apply(url, effect);
      const name = `${effect}.${ext}`;
      const file = new AttachmentBuilder(buffer, { name });
      return interaction.editReply(ui.payload(ui.container({ title: `${ic('image')} ${t(`fun.image.effects.${effect}`)}`, image: `attachment://${name}` }), { files: [file] }));
    } catch (e) {
      return interaction.editReply(ui.error(t(e.message === 'FILE_TOO_LARGE' ? 'fun.image.too_large' : 'fun.image.failed')));
    }
  },
};
