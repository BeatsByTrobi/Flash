'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const logs = require('../../modules/logging/logger');

/** Gedeeld door /mod lock en /mod unlock. */
async function setLock(interaction, { t }, locked) {
  const channel = interaction.options.getChannel('channel') || interaction.channel;
  const reason = interaction.options.getString('reason');
  const everyone = interaction.guild.roles.everyone;
  const perms = channel.isThread() ? null : { SendMessages: locked ? false : null, SendMessagesInThreads: locked ? false : null, CreatePublicThreads: locked ? false : null, AddReactions: locked ? false : null, Connect: channel.isVoiceBased() ? (locked ? false : null) : undefined };
  if (perms && perms.Connect === undefined) delete perms.Connect;
  if (channel.isThread()) await channel.setLocked(locked, reason || undefined);
  else await channel.permissionOverwrites.edit(everyone, perms, { reason: `${interaction.user.tag}: ${reason || '-'}` });
  await interaction.reply(ui.success(t(locked ? 'mod.lock.success' : 'mod.unlock.success', { channel: `${channel}` })));
  if (channel.id !== interaction.channelId && channel.isTextBased()) {
    channel.send(ui.msg({ description: t(locked ? 'mod.lock.notice' : 'mod.unlock.notice') + (reason ? `\n${t('common.reason')}: ${reason}` : ''), color: locked ? 'error' : 'success' })).catch(() => {});
  }
  logs.send(interaction.guild, 'moderation', (lt) => ({
    title: lt(locked ? 'logs.lock.title' : 'logs.unlock.title'),
    description: `${channel} • ${interaction.user}${reason ? `\n${reason}` : ''}`,
  }), { kind: locked ? 'delete' : 'create' });
}

const build = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc)
  .addChannelOption((o) => o.setName('channel').setDescription('Kanaal (standaard het huidige)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildForum, ChannelType.PublicThread, ChannelType.PrivateThread))
  .addStringOption((o) => o.setName('reason').setDescription('Reden').setMaxLength(300))
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

module.exports = {
  data: build('lock', 'Vergrendel een kanaal zodat leden niet kunnen typen.'),
  userPermissions: [PermissionFlagsBits.ManageChannels],
  botPermissions: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles],
  execute: (i, ctx) => setLock(i, ctx, true),
  setLock,
  build,
};
