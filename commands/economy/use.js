'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { Profile } = require('../../database/models');

module.exports = {
  data: new SlashCommandBuilder().setName('use').setDescription('Gebruik of rust een item uit.')
    .addStringOption((o) => o.setName('item').setDescription('Item').setRequired(true).setAutocomplete(true)),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const id = interaction.options.getString('item');
    const item = eco.ITEMS[id];
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const p = await eco.get(gid, uid);
    if (!item || !eco.hasItem(p, id)) return interaction.reply(ui.error(t('economy.sell.not_owned'), { ephemeral: true }));
    const name = `${item.emoji} ${eco.itemName(t, id)}`;

    const slot = { rod: 'rod', weapon: 'weapon', armor: 'armor' }[item.type];
    if (slot) {
      await Profile.updateOne({ guildId: gid, userId: uid }, { [`equipped.${slot}`]: id });
      return interaction.reply(ui.success(t('economy.use.equipped', { item: name })));
    }
    if (item.heal) {
      if (p.rpg.hp >= p.rpg.maxHp) return interaction.reply(ui.warning(t('rpg.full_hp'), { ephemeral: true }));
      await eco.takeItem(gid, uid, id);
      const hp = Math.min(p.rpg.maxHp, p.rpg.hp + item.heal);
      await Profile.updateOne({ guildId: gid, userId: uid }, { 'rpg.hp': hp });
      return interaction.reply(ui.success(t('economy.use.healed', { item: name, hp, max: p.rpg.maxHp })));
    }
    if (item.bank) {
      await eco.takeItem(gid, uid, id);
      const res = await Profile.findOneAndUpdate({ guildId: gid, userId: uid }, { $inc: { bankLimit: item.bank } }, { new: true });
      return interaction.reply(ui.success(t('economy.use.bank', { limit: eco.fmt(res.bankLimit, lang) })));
    }
    if (id === 'treasure_map') {
      await eco.takeItem(gid, uid, id);
      const amount = 1000 + Math.floor(Math.random() * 4000);
      await eco.addMoney(gid, uid, amount);
      return interaction.reply(ui.success(t('economy.use.treasure', { amount: eco.fmt(amount, lang) })));
    }
    return interaction.reply(ui.info(t('economy.use.passive', { item: name })));
  },
  async autocomplete(interaction, { t }) {
    const q = interaction.options.getFocused().toLowerCase();
    const p = await eco.get(interaction.guildId, interaction.user.id);
    const list = [...p.inventory].filter(([id, n]) => n > 0 && eco.ITEMS[id]).map(([id, n]) => ({ name: `${eco.itemName(t, id)} x${n}`, value: id }));
    return interaction.respond(list.filter((o) => o.name.toLowerCase().includes(q)).slice(0, 25));
  },
};
