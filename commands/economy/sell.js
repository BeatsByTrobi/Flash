'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { Profile } = require('../../database/models');

const LOOT = new Set(['ore', 'game']);

module.exports = {
  data: new SlashCommandBuilder().setName('sell').setDescription('Verkoop vissen of items.')
    .addStringOption((o) => o.setName('what').setDescription('Vis/item, of "fish" voor alle vissen').setRequired(true).setAutocomplete(true))
    .addIntegerOption((o) => o.setName('amount').setDescription('Aantal (leeg = alles)').setMinValue(1)),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const what = interaction.options.getString('what');
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const p = await eco.get(gid, uid);

    if (what === 'all_fish' || what === 'all_loot') {
      // all_fish: alle vissen; all_loot: alle ertsen en wild uit /eco mine en /eco hunt.
      const field = what === 'all_fish' ? 'catches' : 'inventory';
      const priceOf = what === 'all_fish' ? (id) => eco.FISH[id]?.price : (id) => (LOOT.has(eco.ITEMS[id]?.type) ? eco.ITEMS[id].sell : 0);
      let total = 0;
      let count = 0;
      const inc = {};
      for (const [id, n] of p[field]) {
        const price = priceOf(id);
        if (!price || n <= 0) continue;
        total += price * n;
        count += n;
        inc[`${field}.${id}`] = -n;
      }
      if (!count) return interaction.reply(ui.error(t('economy.sell.nothing'), { ephemeral: true }));
      // Precies de getelde aantallen aftrekken, zodat een vangst tijdens het verkopen niet verloren gaat.
      await Profile.updateOne({ guildId: gid, userId: uid }, { $inc: { ...inc, wallet: total } });
      return interaction.reply(ui.success(t(`economy.sell.${what}`, { count, amount: eco.fmt(total, lang) })));
    }

    const isFish = !!eco.FISH[what];
    const item = eco.ITEMS[what];
    if (!isFish && !item) return interaction.reply(ui.error(t('economy.shop.unknown'), { ephemeral: true }));
    const field = isFish ? 'catches' : 'inventory';
    const have = p[field].get(what) || 0;
    const qty = interaction.options.getInteger('amount') || have;
    if (!have || qty > have) return interaction.reply(ui.error(t('economy.sell.not_owned'), { ephemeral: true }));
    const price = isFish ? eco.FISH[what].price : (item.sell ?? Math.floor(item.price * 0.5));
    if (!price) return interaction.reply(ui.error(t('economy.sell.not_sellable'), { ephemeral: true }));
    const ok = await eco.takeItem(gid, uid, what, qty, field);
    if (!ok) return interaction.reply(ui.error(t('economy.sell.not_owned'), { ephemeral: true }));
    // Uitgeruste items ontkoppelen als de laatste verkocht is.
    if (!isFish && have - qty <= 0) {
      for (const slot of ['rod', 'weapon', 'armor']) if (p.equipped[slot] === what) await Profile.updateOne({ guildId: gid, userId: uid }, { [`equipped.${slot}`]: null });
    }
    await eco.addMoney(gid, uid, price * qty);
    const name = isFish ? `${eco.FISH[what].emoji} ${eco.fishName(t, what)}` : `${item.emoji} ${eco.itemName(t, what)}`;
    return interaction.reply(ui.success(t('economy.sell.success', { qty, item: name, amount: eco.fmt(price * qty, lang) })));
  },
  async autocomplete(interaction, { t }) {
    const q = interaction.options.getFocused().toLowerCase();
    const p = await eco.get(interaction.guildId, interaction.user.id);
    const opts = [{ name: t('economy.sell.all_fish_option'), value: 'all_fish' }, { name: t('economy.sell.all_loot_option'), value: 'all_loot' }];
    for (const [id, n] of p.catches) if (n > 0 && eco.FISH[id]) opts.push({ name: `${eco.fishName(t, id)} x${n}`, value: id });
    for (const [id, n] of p.inventory) if (n > 0 && eco.ITEMS[id]) opts.push({ name: `${eco.itemName(t, id)} x${n}`, value: id });
    return interaction.respond(opts.filter((o) => o.name.toLowerCase().includes(q)).slice(0, 25));
  },
};
