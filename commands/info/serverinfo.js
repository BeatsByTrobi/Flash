'use strict';
const { SlashCommandBuilder, ChannelType, GuildVerificationLevel } = require('discord.js');
const ui = require('../../modules/core/ui');
const { ts, num } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('serverinfo').setDescription('Informatie over deze server.'),
  cooldown: 5,
  async execute(interaction, { t, lang }) {
    const g = interaction.guild;
    await g.fetch().catch(() => {});
    const owner = await g.fetchOwner().catch(() => null);
    const ch = g.channels.cache;
    const count = (type) => ch.filter((c) => c.type === type).size;
    await interaction.reply(ui.msg({
      title: g.name,
      icon: 'crown',
      subtitle: `ID ${g.id} • ${t('info.shard')} #${g.shardId}`,
      thumbnail: g.iconURL({ size: 256 }) || undefined,
      description: g.description || undefined,
      image: g.bannerURL({ size: 1024 }) || undefined,
      fields: [
        { name: t('info.serverinfo.general'), icon: 'info', value: [
          `${t('info.serverinfo.owner')}: ${owner ? `${owner.user} (\`${owner.user.tag}\`)` : `<@${g.ownerId}>`}`,
          `${t('info.serverinfo.created')}: ${ts(g.createdAt, 'F')} (${ts(g.createdAt)})`,
          `${t('info.serverinfo.verification')}: **${GuildVerificationLevel[g.verificationLevel]}**`,
          `${t('info.serverinfo.locale')}: **${g.preferredLocale}**`,
        ].join('\n') },
        { name: t('info.serverinfo.members'), icon: 'user', value: `${t('info.serverinfo.total')}: **${num(g.memberCount, lang)}**${g.approximatePresenceCount ? ` • ${ic('green')} ${num(g.approximatePresenceCount, lang)}` : ''}` },
        { name: t('info.serverinfo.channels'), icon: 'hashtag', value: `${ic('hashtag')} **${count(ChannelType.GuildText)}** • ${ic('mic')} **${count(ChannelType.GuildVoice)}** • ${ic('mail')} **${count(ChannelType.GuildAnnouncement)}** • ${ic('headphones')} **${count(ChannelType.GuildStageVoice)}** • ${ic('list')} **${count(ChannelType.GuildForum)}** • ${ic('folder')} **${count(ChannelType.GuildCategory)}**` },
        { name: t('info.serverinfo.other'), icon: 'sparkles', value: [
          `${t('common.roles')}: **${g.roles.cache.size - 1}**`,
          `Emoji: **${g.emojis.cache.size}** • Stickers: **${g.stickers.cache.size}**`,
          `Boosts: **${g.premiumSubscriptionCount || 0}** (Tier ${g.premiumTier})`,
          g.vanityURLCode ? `Vanity: \`discord.gg/${g.vanityURLCode}\`` : null,
        ].filter(Boolean).join('\n') },
        g.features.length ? { name: t('info.serverinfo.features'), icon: 'star', value: g.features.slice(0, 15).map((f) => `\`${f}\``).join(' ') } : null,
      ],
    }));
  },
};
