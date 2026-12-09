'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const config = require('../../modules/core/config');
const { ts, randInt } = require('../../modules/core/utils');
const { Profile } = require('../../database/models');

module.exports = {
  data: new SlashCommandBuilder().setName('crime').setDescription('Pleeg een misdaad. Hoog risico, hoge beloning.'),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const c = config.economy.crime;
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const until = await eco.useCooldown(gid, uid, 'crime', c.cooldown);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));
    const p = await eco.get(gid, uid);
    await eco.addStat(gid, uid, 'crimes');
    const failChance = c.failChance - (eco.hasItem(p, 'lucky_charm') ? 0.1 : 0);
    if (Math.random() < failChance) {
      // Boete: percentage van de wallet, minimaal 100.
      const fine = Math.min(p.wallet, Math.max(100, Math.round(p.wallet * c.fine)));
      await Profile.updateOne({ guildId: gid, userId: uid }, { $inc: { wallet: -fine } });
      return interaction.reply(ui.error(t('economy.crime.fail', { amount: eco.fmt(fine, lang) }), { title: t('economy.crime.title'), icon: 'warn' }));
    }
    const amount = randInt(c.min, c.max);
    await eco.addMoney(gid, uid, amount);
    return interaction.reply(ui.success(t('economy.crime.success', { amount: eco.fmt(amount, lang) }), { title: t('economy.crime.title'), icon: 'warn' }));
  },
};
