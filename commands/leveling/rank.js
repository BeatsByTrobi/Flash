'use strict';
const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { Level } = require('../../database/models');
const leveling = require('../../modules/leveling/leveling');
const card = require('../../modules/leveling/card');

module.exports = {
  data: new SlashCommandBuilder().setName('rank').setDescription('Bekijk je rank-kaart (level en XP).')
    .addUserOption((o) => o.setName('user').setDescription('Van wie')),
  cooldown: 5,
  async execute(interaction, { t, guildSettings: s }) {
    const user = interaction.options.getUser('user') || interaction.user;
    if (user.bot) return interaction.reply(ui.error(t('leveling.no_bots'), { ephemeral: true }));
    if (!s.leveling.enabled) return interaction.reply(ui.warning(t('leveling.disabled'), { ephemeral: true }));
    await interaction.deferReply();
    const doc = await Level.findOne({ guildId: interaction.guildId, userId: user.id }).lean() || { xp: 0, messages: 0, voiceMinutes: 0 };
    const p = leveling.progress(doc.xp);
    const rank = await leveling.rankOf(interaction.guildId, doc.xp);
    const member = interaction.options.getMember('user') || (user.id === interaction.user.id ? interaction.member : null);
    const buffer = await card.render({
      username: member?.displayName || user.globalName || user.username,
      avatarUrl: (member || user).displayAvatarURL({ extension: 'png', size: 256, forceStatic: true }),
      level: p.level, rank, current: p.current, needed: p.needed, total: doc.xp,
      color: s.leveling.cardColor || undefined,
      labels: { rank: t('leveling.card.rank'), level: t('leveling.card.level'), xp: 'XP', total: t('leveling.card.total') },
      extra: t('leveling.card.extra', { messages: doc.messages || 0, minutes: doc.voiceMinutes || 0 }),
    });
    const file = new AttachmentBuilder(buffer, { name: 'rank.png' });
    const next = [...s.leveling.rewards].sort((a, b) => a.level - b.level).find((r) => r.level > p.level);
    return interaction.editReply(ui.payload(ui.container({
      title: t('leveling.rank_title', { user: member?.displayName || user.username }),
      icon: 'rank',
      image: 'attachment://rank.png',
      footer: next ? t('leveling.next_reward', { level: next.level }) + ` <@&${next.roleId}>` : undefined,
    }), { files: [file] }));
  },
};
