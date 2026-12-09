'use strict';
// Blackjack met knoppen. Spelstatus staat in het geheugen van de shard (max 5 min).
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { shortId } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

const games = new Map();
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function deck() {
  const d = SUITS.flatMap((s) => RANKS.map((r) => ({ r, s })));
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
function score(hand) {
  let total = 0; let aces = 0;
  for (const c of hand) { if (c.r === 'A') { aces++; total += 11; } else total += ['J', 'Q', 'K'].includes(c.r) ? 10 : Number(c.r); }
  while (total > 21 && aces--) total -= 10;
  return total;
}
const show = (hand) => hand.map((c) => `\`${c.r}${c.s}\``).join(' ');

function view(t, lang, g, result) {
  const done = !!result;
  const dealer = done ? `${show(g.dealer)} (**${score(g.dealer)}**)` : `\`${g.dealer[0].r}${g.dealer[0].s}\` \`??\``;
  return ui.container({
    title: `${ic('game')} Blackjack`,
    fields: [
      { name: t('economy.blackjack.you'), value: `${show(g.player)} (**${score(g.player)}**)` },
      { name: t('economy.blackjack.dealer'), value: dealer },
      { name: t('economy.blackjack.bet'), value: eco.fmt(g.bet, lang) },
      result ? { name: t('common.result'), value: t(`economy.blackjack.${result}`, { amount: eco.fmt(result === 'push' ? g.bet : g.bet * (result === 'blackjack' ? 2.5 : 2), lang) }) } : null,
    ],
    color: !result ? 'primary' : ['win', 'blackjack', 'dealer_bust'].includes(result) ? 'success' : result === 'push' ? 'warning' : 'error',
    rows: done ? [] : [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`bj:hit:${g.id}`).setLabel(t('economy.blackjack.hit')).setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`bj:stand:${g.id}`).setLabel(t('economy.blackjack.stand')).setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`bj:double:${g.id}`).setLabel(t('economy.blackjack.double')).setStyle(ButtonStyle.Success).setDisabled(g.player.length > 2),
    )],
  });
}

async function finish(g, result) {
  games.delete(g.id);
  const payout = { win: 2, dealer_bust: 2, blackjack: 2.5, push: 1 }[result] || 0;
  if (payout) await eco.addMoney(g.guildId, g.userId, Math.floor(g.bet * payout));
}

function dealerPlay(g) {
  while (score(g.dealer) < 17) g.dealer.push(g.deck.pop());
  const p = score(g.player); const d = score(g.dealer);
  if (d > 21) return 'dealer_bust';
  return p > d ? 'win' : p === d ? 'push' : 'lose';
}

module.exports = {
  data: new SlashCommandBuilder().setName('blackjack').setDescription('Speel blackjack tegen de dealer.')
    .addIntegerOption((o) => o.setName('bet').setDescription('Inzet').setRequired(true).setMinValue(10).setMaxValue(500000)),
  cooldown: 5,
  async execute(interaction, { t, lang }) {
    const bet = interaction.options.getInteger('bet');
    if ([...games.values()].some((g) => g.userId === interaction.user.id)) return interaction.reply(ui.warning(t('economy.blackjack.running'), { ephemeral: true }));
    if (!(await eco.takeMoney(interaction.guildId, interaction.user.id, bet))) return interaction.reply(ui.error(t('economy.not_enough'), { ephemeral: true }));
    await eco.addStat(interaction.guildId, interaction.user.id, 'gambled', bet);
    const d = deck();
    const g = { id: shortId(8), guildId: interaction.guildId, userId: interaction.user.id, bet, deck: d, player: [d.pop(), d.pop()], dealer: [d.pop(), d.pop()] };
    games.set(g.id, g);
    // Na 5 minuten zonder actie: automatisch staan.
    g.timer = setTimeout(async () => { if (games.has(g.id)) await finish(g, dealerPlay(g)); }, 5 * 60 * 1000);
    if (score(g.player) === 21) {
      const result = score(g.dealer) === 21 ? 'push' : 'blackjack';
      clearTimeout(g.timer);
      await finish(g, result);
      return interaction.reply(ui.payload(view(t, lang, g, result)));
    }
    return interaction.reply(ui.payload(view(t, lang, g)));
  },
  components: {
    bj: async (interaction, { t, lang }, [action, id]) => {
      const g = games.get(id);
      if (!g) return interaction.reply(ui.error(t('errors.expired'), { ephemeral: true }));
      if (g.userId !== interaction.user.id) return interaction.reply(ui.error(t('errors.not_your_game'), { ephemeral: true }));
      let result = null;
      if (action === 'double') {
        if (!(await eco.takeMoney(g.guildId, g.userId, g.bet))) return interaction.reply(ui.error(t('economy.not_enough'), { ephemeral: true }));
        g.bet *= 2;
        g.player.push(g.deck.pop());
        result = score(g.player) > 21 ? 'bust' : dealerPlay(g);
      } else if (action === 'hit') {
        g.player.push(g.deck.pop());
        if (score(g.player) > 21) result = 'bust';
        else if (score(g.player) === 21) result = dealerPlay(g);
      } else {
        result = dealerPlay(g);
      }
      if (result) { clearTimeout(g.timer); await finish(g, result); }
      return interaction.update({ components: [view(t, lang, g, result)] });
    },
  },
};
