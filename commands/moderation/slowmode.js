'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const { parseDuration, formatDuration } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('slowmode').setDescription('Stel slowmode in voor een kanaal.')
    .addStringOption((o) => o.setName('duration').setDescription('Bijv. 5s, 1m, 2h (0 = uit, max 6h)').setRequired(true))
    .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').addChannelTypes(ChannelType.GuildText, ChannelType.GuildForum, ChannelType.PublicThread, ChannelType.GuildVoice))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  userPermissions: [PermissionFlagsBits.ManageChannels],
  botPermissions: [PermissionFlagsBits.ManageChannels],
  async execute(interaction, { t }) {
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    const raw = interaction.options.getString('duration');
    const ms = raw === '0' || raw === 'off' ? 0 : parseDuration(/^\d+$/.test(raw) ? `${raw}s` : raw);
    if (ms === null || ms > 6 * 3600000) return interaction.reply(ui.error(t('mod.slowmode.invalid'), { ephemeral: true }));
    await channel.setRateLimitPerUser(Math.floor(ms / 1000), `${interaction.user.tag}`);
    return interaction.reply(ui.success(ms ? t('mod.slowmode.set', { channel: `${channel}`, duration: formatDuration(ms, t) }) : t('mod.slowmode.off', { channel: `${channel}` })));
  },
};
