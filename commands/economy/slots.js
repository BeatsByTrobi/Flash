'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { pick } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

// Gewogen symbolen: zeldzamer = hogere uitbetaling.
// De symbolen zijn icoon-sleutels; ze worden pas bij het tonen omgezet.
const REEL = ['gift', 'gift', 'gift', 'card', 'card', 'card', 'star', 'star', 'trophy', 'trophy', 'crown', 'gem', 'sparkles'];
const PAY3 = { gift: 3, card: 4, star: 6, trophy: 10, crown: 15, gem: 30, sparkles: 77 };

module.exports = {
  data: new SlashCommandBuilder().setName('slots').setDescription('Speel op de gokkast.')
    .addIntegerOption((o) => o.setName('bet').setDescription('Inzet').setRequired(true).setMinValue(10).setMaxValue(500000)),
  cooldown: 4,
  async execute(interaction, { t, lang }) {
    const bet = interaction.options.getInteger('bet');
    if (!(await eco.takeMoney(interaction.guildId, interaction.user.id, bet))) return interaction.reply(ui.error(t('economy.not_enough'), { ephemeral: true }));
    await eco.addStat(interaction.guildId, interaction.user.id, 'gambled', bet);
    const r = [pick(REEL), pick(REEL), pick(REEL)];
    let mult = 0;
    if (r[0] === r[1] && r[1] === r[2]) mult = PAY3[r[0]];
    else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) mult = 1.5;
    const win = Math.floor(bet * mult);
    if (win) await eco.addMoney(interaction.guildId, interaction.user.id, win);
    return interaction.reply(ui.msg({
      title: `${ic('game')} Slots`,
      description: `# ${r.map(ic).join(' ┃ ')}\n${win ? t('economy.slots.win', { amount: eco.fmt(win, lang), mult }) : t('economy.slots.lose', { amount: eco.fmt(bet, lang) })}`,
      color: win ? 'success' : 'error',
    }));
  },
};
