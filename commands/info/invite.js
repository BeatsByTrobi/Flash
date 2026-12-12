'use strict';
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const config = require('../../modules/core/config');
const { inviteUrl } = require('../../modules/welcome/handlers');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('invite').setDescription('Nodig de bot uit in je eigen server.'),
  cooldown: 5,
  dmAllowed: true,
  async execute(interaction, { t }) {
    const client = interaction.client;
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(inviteUrl(client.user.id)).setLabel(t('join.invite')).setEmoji(ic('plus')),
      ...(config.supportServer && /^https:\/\//.test(config.supportServer)
        ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(config.supportServer).setLabel(t('join.support')).setEmoji(ic('support'))] : []),
    );
    return interaction.reply(ui.msg({
      title: t('info.invite.title', { bot: client.user.username }),
      icon: 'plus',
      description: t('info.invite.description', { bot: client.user.username }),
      thumbnail: client.user.displayAvatarURL({ size: 256 }),
      rows: [row],
    }));
  },
};
