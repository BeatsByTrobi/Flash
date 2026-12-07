'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { Profile } = require('../../database/models');

module.exports = {
  data: new SlashCommandBuilder().setName('buy').setDescription('Koop een item uit de winkel.')
    .addStringOption((o) => o.setName('item').setDescription('Item').setRequired(true).setAutocomplete(true))
    .addIntegerOption((o) => o.setName('amount').setDescription('Aantal').setMinValue(1).setMaxValue(100)),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const id = interaction.options.getString('item');
    const qty = interaction.options.getInteger('amount') || 1;
    const item = eco.ITEMS[id];
    if (!item?.price) return interaction.reply(ui.error(t('economy.shop.unknown'), { ephemeral: true }));
    const unique = ['rod', 'weapon', 'armor', 'tool'].includes(item.type);
    const p = await eco.get(interaction.guildId, interaction.user.id);
    if (item.level && p.rpg.level < item.level) return interaction.reply(ui.error(t('economy.shop.level', { level: item.level }), { ephemeral: true }));
    if (unique && (eco.hasItem(p, id) || qty > 1)) return interaction.reply(ui.error(t('economy.shop.owned'), { ephemeral: true }));
    const cost = item.price * qty;
    const paid = await eco.takeMoney(interaction.guildId, interaction.user.id, cost);
    if (!paid) return interaction.reply(ui.error(t('economy.not_enough'), { ephemeral: true }));
    await eco.addItem(interaction.guildId, interaction.user.id, id, qty);
    // Automatisch uitrusten als er nog niets is uitgerust.
    const slot = { rod: 'rod', weapon: 'weapon', armor: 'armor' }[item.type];
    let equipped = false;
    if (slot && !p.equipped[slot]) {
      await Profile.updateOne({ guildId: interaction.guildId, userId: interaction.user.id }, { [`equipped.${slot}`]: id });
      equipped = true;
    }
    return interaction.reply(ui.success(t('economy.shop.bought', { qty, item: `${item.emoji} ${eco.itemName(t, id)}`, cost: eco.fmt(cost, lang) }) + (equipped ? `\n${t('economy.shop.auto_equipped')}` : '')));
  },
  async autocomplete(interaction, { t }) {
    const q = interaction.options.getFocused().toLowerCase();
    const list = Object.entries(eco.ITEMS).filter(([id, it]) => it.price && (id.includes(q) || eco.itemName(t, id).toLowerCase().includes(q))).slice(0, 25);
    return interaction.respond(list.map(([id, it]) => ({ name: `${eco.itemName(t, id)} (${it.price})`, value: id })));
  },
};
