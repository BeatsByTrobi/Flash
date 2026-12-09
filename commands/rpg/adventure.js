'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const rpg = require('../../modules/rpg/rpg');
const config = require('../../modules/core/config');
const { ts, randInt, pick } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('adventure').setDescription('Ga op avontuur voor XP, munten en items.'),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const p = await eco.get(gid, uid);
    if (p.rpg.hp < p.rpg.maxHp * 0.2) return interaction.reply(ui.error(t('rpg.too_weak'), { ephemeral: true }));
    const until = await eco.useCooldown(gid, uid, 'adventure', config.rpg.adventureCooldown);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));

    const lvl = p.rpg.level;
    const roll = Math.random();
    let text;
    let xp = randInt(10, 25) + lvl * 2;
    let coins = 0;
    let hpLoss = 0;
    let item = null;
    if (roll < 0.4) { coins = randInt(50, 150) * Math.ceil(lvl / 2); text = 'rpg.adventure.coins'; }
    else if (roll < 0.6) { item = pick(['potion_small', 'slime_gel', 'monster_fang', 'bait']); text = 'rpg.adventure.item'; }
    else if (roll < 0.85) { hpLoss = randInt(5, 20) + lvl; coins = randInt(20, 80); text = 'rpg.adventure.trap'; }
    else if (roll < 0.97) { coins = randInt(200, 500) * Math.ceil(lvl / 3); xp *= 2; text = 'rpg.adventure.treasure'; }
    else { item = 'treasure_map'; xp *= 3; text = 'rpg.adventure.map'; }

    if (coins) await eco.addMoney(gid, uid, coins);
    if (item) await eco.addItem(gid, uid, item);
    if (hpLoss) await rpg.setHp(gid, uid, p.rpg.hp - hpLoss);
    const { levels, profile } = await rpg.addXp(gid, uid, xp);
    return interaction.reply(ui.msg({
      title: `${ic('compass')} ${t('rpg.adventure.title')}`,
      description: t(text, { coins: eco.fmt(coins, lang), item: item ? `${eco.ITEMS[item].emoji} ${eco.itemName(t, item)}` : '', hp: hpLoss }) + `\n-# +${xp} XP` + (levels ? `\n${ic('sparkles')} ${t('rpg.level_up', { level: profile.rpg.level })}` : ''),
      color: hpLoss ? 'warning' : 'success',
    }));
  },
};
