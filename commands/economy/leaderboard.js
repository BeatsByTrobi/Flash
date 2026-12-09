'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { Profile } = require('../../database/models');

// Top 3 krijgt een icoontje, de rest een nummer.
const { ic } = require('../../modules/core/emojis');
const MEDALS = ['trophy', 'star', 'sparkles'];

module.exports = {
  data: new SlashCommandBuilder().setName('leaderboard').setDescription('Ranglijst van deze server.')
    .addStringOption((o) => o.setName('type').setDescription('Soort ranglijst').addChoices(
      { name: 'money', value: 'money' }, { name: 'level', value: 'level' }, { name: 'fish', value: 'fish' }, { name: 'counting', value: 'counting' },
    )),
  cooldown: 5,
  async execute(interaction, { t, lang }) {
    const type = interaction.options.getString('type') || 'money';
    const gid = interaction.guildId;
    let rows;
    if (type === 'money') {
      rows = await Profile.aggregate([
        { $match: { guildId: gid } },
        { $project: { userId: 1, total: { $add: ['$wallet', '$bank'] } } },
        { $sort: { total: -1 } }, { $limit: 10 },
      ]);
      rows = rows.map((r) => ({ userId: r.userId, value: eco.fmt(r.total, lang) }));
    } else if (type === 'level') {
      rows = (await Profile.find({ guildId: gid }).sort({ 'rpg.level': -1, 'rpg.xp': -1 }).limit(10).lean()).map((r) => ({ userId: r.userId, value: `Lv. ${r.rpg.level} (${r.rpg.xp} XP)` }));
    } else {
      const field = type === 'fish' ? 'stats.fishCaught' : 'stats.counted';
      rows = (await Profile.find({ guildId: gid }).sort({ [field]: -1 }).limit(10).lean()).map((r) => ({ userId: r.userId, value: String(type === 'fish' ? r.stats.fishCaught : r.stats.counted) }));
    }
    const lines = rows.map((r, i) => `${MEDALS[i] ? ic(MEDALS[i]) : '`' + String(i + 1).padStart(2, ' ') + '`'} <@${r.userId}> — **${r.value}**`);
    return interaction.reply(ui.msg({
      title: t('economy.leaderboard.title', { type: t(`economy.leaderboard.types.${type}`) }),
      thumbnail: interaction.guild.iconURL() || undefined,
      description: lines.join('\n') || t('common.none'),
    }));
  },
};
