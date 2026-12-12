'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { RARITIES } = require('../../modules/economy/items');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('inventory').setDescription('Bekijk je inventaris en vangsten.')
    .addUserOption((o) => o.setName('user').setDescription('Gebruiker')),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const user = interaction.options.getUser('user') || interaction.user;
    const p = await eco.get(interaction.guildId, user.id);
    const items = [...p.inventory].filter(([id, n]) => n > 0 && eco.ITEMS[id]).map(([id, n]) => {
      const eq = Object.values(p.equipped).includes(id) ? ` ${ic('tick')}` : '';
      return `${eco.ITEMS[id].emoji} ${eco.itemName(t, id)} ×${n}${eq}`;
    });
    const order = Object.keys(RARITIES);
    let fishValue = 0;
    const fish = [...p.catches].filter(([id, n]) => n > 0 && eco.FISH[id])
      .sort((a, b) => order.indexOf(eco.FISH[b[0]].rarity) - order.indexOf(eco.FISH[a[0]].rarity))
      .map(([id, n]) => { fishValue += eco.FISH[id].price * n; return `${RARITIES[eco.FISH[id].rarity].emoji} ${eco.FISH[id].emoji} ${eco.fishName(t, id)} ×${n}`; });
    return interaction.reply(ui.msg({
      title: t('economy.inventory.title', { user: user.username }),
      thumbnail: user.displayAvatarURL({ size: 128 }),
      fields: [
        { name: `${ic('folder')} ${t('economy.inventory.items')}`, value: ui.clip(items.join('\n'), 1500) || t('common.none') },
        { name: `${ic('water')} ${t('economy.inventory.catches')} (${eco.fmt(fishValue, lang)})`, value: ui.clip(fish.join('\n'), 1500) || t('common.none') },
        { name: `${ic('shield')} ${t('economy.inventory.equipped')}`, value: ['rod', 'weapon', 'armor'].map((s) => `${t(`economy.slots.${s}`)}: ${p.equipped[s] ? eco.itemName(t, p.equipped[s]) : '-'}`).join('\n') },
      ],
    }));
  },
};
