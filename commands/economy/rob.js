'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const config = require('../../modules/core/config');
const { ts } = require('../../modules/core/utils');
const { Profile } = require('../../database/models');

module.exports = {
  data: new SlashCommandBuilder().setName('rob').setDescription('Probeer iemand te beroven.')
    .addUserOption((o) => o.setName('user').setDescription('Slachtoffer').setRequired(true)),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const c = config.economy.rob;
    const gid = interaction.guildId;
    const target = interaction.options.getUser('user');
    if (target.bot || target.id === interaction.user.id) return interaction.reply(ui.error(t('economy.rob.invalid'), { ephemeral: true }));
    const victim = await eco.get(gid, target.id);
    if (victim.wallet < c.minTargetWallet) return interaction.reply(ui.error(t('economy.rob.too_poor', { amount: eco.fmt(c.minTargetWallet, lang) }), { ephemeral: true }));
    const until = await eco.useCooldown(gid, interaction.user.id, 'rob', c.cooldown);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));
    await eco.addStat(gid, interaction.user.id, 'robs');

    // Hangslot beschermt één keer.
    if (await eco.takeItem(gid, target.id, 'padlock')) {
      return interaction.reply(ui.warning(t('economy.rob.padlock', { user: target.username })));
    }
    const me = await eco.get(gid, interaction.user.id);
    if (Math.random() > c.successChance) {
      const fine = Math.min(me.wallet, Math.round(Math.max(100, me.wallet * c.fine)));
      await Profile.updateOne({ guildId: gid, userId: interaction.user.id }, { $inc: { wallet: -fine } });
      await eco.addMoney(gid, target.id, fine);
      return interaction.reply(ui.error(t('economy.rob.fail', { user: target.username, amount: eco.fmt(fine, lang) })));
    }
    const amount = Math.max(1, Math.floor(victim.wallet * Math.random() * c.maxPercent));
    const taken = await eco.takeMoney(gid, target.id, amount);
    if (!taken) return interaction.reply(ui.error(t('economy.rob.escaped', { user: target.username })));
    await eco.addMoney(gid, interaction.user.id, amount);
    target.send(ui.msg({ description: t('economy.rob.dm', { user: interaction.user.username, amount: eco.fmt(amount, lang), server: interaction.guild.name }), color: 'error' })).catch(() => {});
    return interaction.reply(ui.success(t('economy.rob.success', { user: target.username, amount: eco.fmt(amount, lang) })));
  },
};
