'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { Profile } = require('../../database/models');

/** Gedeeld door /eco deposit en /eco withdraw. amount mag een getal of "all" zijn. */
async function move(interaction, { t, lang }, dir) {
  const gid = interaction.guildId;
  const uid = interaction.user.id;
  const p = await eco.get(gid, uid);
  const raw = interaction.options.getString('amount').toLowerCase().trim();
  let amount = ['all', 'alles', 'max'].includes(raw) ? (dir === 'deposit' ? Math.min(p.wallet, p.bankLimit - p.bank) : p.bank) : parseInt(raw.replace(/[^\d]/g, ''), 10);
  if (!amount || amount <= 0) return interaction.reply(ui.error(t('economy.invalid_amount'), { ephemeral: true }));
  if (dir === 'deposit') {
    if (p.bank + amount > p.bankLimit) amount = p.bankLimit - p.bank;
    if (amount <= 0) return interaction.reply(ui.error(t('economy.bank_full'), { ephemeral: true }));
    const res = await Profile.findOneAndUpdate({ guildId: gid, userId: uid, wallet: { $gte: amount } }, { $inc: { wallet: -amount, bank: amount } }, { new: true });
    if (!res) return interaction.reply(ui.error(t('economy.not_enough'), { ephemeral: true }));
    return interaction.reply(ui.success(t('economy.deposit.success', { amount: eco.fmt(amount, lang), bank: eco.fmt(res.bank, lang) })));
  }
  const res = await Profile.findOneAndUpdate({ guildId: gid, userId: uid, bank: { $gte: amount } }, { $inc: { wallet: amount, bank: -amount } }, { new: true });
  if (!res) return interaction.reply(ui.error(t('economy.not_enough_bank'), { ephemeral: true }));
  return interaction.reply(ui.success(t('economy.withdraw.success', { amount: eco.fmt(amount, lang), wallet: eco.fmt(res.wallet, lang) })));
}

const build = (name, desc) => new SlashCommandBuilder().setName(name).setDescription(desc)
  .addStringOption((o) => o.setName('amount').setDescription('Bedrag of "all"').setRequired(true));

module.exports = {
  data: build('deposit', 'Zet geld op de bank.'),
  cooldown: 3,
  execute: (i, ctx) => move(i, ctx, 'deposit'),
  move,
  build,
};
