'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');

module.exports = {
  data: new SlashCommandBuilder().setName('echo').setDescription('Laat de bot een bericht sturen.')
    .addStringOption((o) => o.setName('message').setDescription('Bericht (\\n voor nieuwe regel)').setRequired(true).setMaxLength(2000))
    .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addBooleanOption((o) => o.setName('plain').setDescription('Als gewone tekst in plaats van container'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  userPermissions: [PermissionFlagsBits.ManageMessages],
  cooldown: 5,
  async execute(interaction, { t }) {
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    const text = interaction.options.getString('message').replace(/\\n/g, '\n');
    if (!channel.permissionsFor(interaction.guild.members.me).has(PermissionFlagsBits.SendMessages)) return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
    // Mentions worden nooit gepingd, zo kan /utility echo niet misbruikt worden voor @everyone.
    const payload = interaction.options.getBoolean('plain') ? { content: text, allowedMentions: { parse: [] } } : ui.msg({ description: text });
    await channel.send(payload);
    return interaction.reply(ui.success(t('utility.echo.sent', { channel: `${channel}` }), { ephemeral: true }));
  },
};
