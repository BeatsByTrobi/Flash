'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const gathering = require('../../modules/economy/gathering');
const config = require('../../modules/core/config');
const { ts, randInt } = require('../../modules/core/utils');

const PLACE_IDS = Object.keys(gathering.PLACES);

module.exports = {
  data: new SlashCommandBuilder().setName('search').setDescription('Doorzoek een plek naar geld en spullen.')
    .addStringOption((o) => o.setName('place').setDescription('Waar zoeken (leeg = willekeurig)')
      .addChoices(...PLACE_IDS.map((id) => ({ name: id, value: id })))),
  cooldown: 2,
  async execute(interaction, { t, lang }) {
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const until = await eco.useCooldown(gid, uid, 'search', config.economy.search?.cooldown ?? 30);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));

    const id = interaction.options.getString('place') || PLACE_IDS[Math.floor(Math.random() * PLACE_IDS.length)];
    const place = gathering.PLACES[id];
    const name = t(`economy.search.places.${id}`);
    const title = t('economy.search.title');
    await eco.addStat(gid, uid, 'searched');

    if (Math.random() < place.risk) {
      const p = await eco.get(gid, uid);
      const loss = Math.min(p.wallet, randInt(place.min, place.max));
      if (loss > 0) await eco.takeMoney(gid, uid, loss);
      return interaction.reply(ui.error(t('economy.search.fail', { place: name, amount: eco.fmt(loss, lang) }), { title }));
    }

    const amount = randInt(place.min, place.max);
    await eco.addMoney(gid, uid, amount);
    const found = gathering.rollFind(id);
    if (found) await eco.addItem(gid, uid, found);
    const extra = found ? `\n${t('economy.search.item', { item: `${eco.ITEMS[found].emoji} **${eco.itemName(t, found)}**` })}` : '';
    return interaction.reply(ui.success(t('economy.search.success', { place: name, amount: eco.fmt(amount, lang) }) + extra, { title, icon: 'search' }));
  },
};
