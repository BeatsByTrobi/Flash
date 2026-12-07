'use strict';
// Embed-builder: gebruikers maken via een modal een eigen bericht (Components V2-container).
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');

module.exports = {
  data: new SlashCommandBuilder().setName('embed').setDescription('Maak een eigen embed-bericht.')
    .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  userPermissions: [PermissionFlagsBits.ManageMessages],
  cooldown: 5,
  async execute(interaction, { t }) {
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    const field = (id, label, style, required, max) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setMaxLength(max));
    return interaction.showModal(new ModalBuilder().setCustomId(`embed-build:${channel.id}`).setTitle(t('utility.embed.modal_title')).addComponents(
      field('title', t('utility.embed.title'), TextInputStyle.Short, false, 200),
      field('description', t('utility.embed.description'), TextInputStyle.Paragraph, true, 3500),
      field('color', t('utility.embed.color'), TextInputStyle.Short, false, 7),
      field('image', t('utility.embed.image'), TextInputStyle.Short, false, 500),
      field('footer', t('utility.embed.footer'), TextInputStyle.Short, false, 200),
    ));
  },
  components: {
    'embed-build': async (interaction, { t }, [channelId]) => {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) return interaction.reply(ui.error(t('errors.no_permission'), { ephemeral: true }));
      const channel = interaction.guild.channels.cache.get(channelId);
      if (!channel?.isTextBased() || !channel.permissionsFor(interaction.guild.members.me).has(PermissionFlagsBits.SendMessages)) {
        return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `<#${channelId}>` }), { ephemeral: true }));
      }
      const get = (id) => interaction.fields.getTextInputValue(id)?.trim() || null;
      const colorRaw = get('color');
      const color = colorRaw && /^#?[0-9a-f]{6}$/i.test(colorRaw) ? parseInt(colorRaw.replace('#', ''), 16) : undefined;
      const image = get('image');
      if (image && !/^https?:\/\/\S+$/i.test(image)) return interaction.reply(ui.error(t('utility.embed.invalid_image'), { ephemeral: true }));
      await channel.send(ui.msg({ title: get('title') || undefined, description: get('description'), color, image: image || undefined, footer: get('footer') || undefined }));
      return interaction.reply(ui.success(t('utility.echo.sent', { channel: `${channel}` }), { ephemeral: true }));
    },
  },
};
