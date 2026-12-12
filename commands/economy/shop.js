'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const { ic } = require('../../modules/core/emojis');

const CATS = { rod: 'rods', bait: 'rods', weapon: 'gear', armor: 'gear', consumable: 'items', tool: 'items' };

module.exports = {
  data: new SlashCommandBuilder().setName('shop').setDescription('Bekijk de winkel.')
    .addStringOption((o) => o.setName('category').setDescription('Categorie').addChoices({ name: 'rods', value: 'rods' }, { name: 'gear', value: 'gear' }, { name: 'tools', value: 'tools' }, { name: 'items', value: 'items' })),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const cat = interaction.options.getString('category');
    const groups = {};
    for (const [id, it] of Object.entries(eco.ITEMS)) {
      if (!it.price) continue;
      const g = it.use ? 'tools' : CATS[it.type];
      if (cat && g !== cat) continue;
      (groups[g] ||= []).push(`${it.emoji} **${eco.itemName(t, id)}** — ${eco.fmt(it.price, lang)} \`${id}\`${it.level ? ` • Lv. ${it.level}+` : ''}\n-# ${t(`items.${id}.desc`)}`);
    }
    return interaction.reply(ui.msg({
      title: `${ic('card')} ${t('economy.shop.title')}`,
      fields: Object.entries(groups).map(([g, lines]) => ({ name: t(`economy.shop.cats.${g}`), value: lines.join('\n') })),
      footer: t('economy.shop.footer'),
    }));
  },
};
