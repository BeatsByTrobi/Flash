'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const fishing = require('../../modules/economy/fishing');
const config = require('../../modules/core/config');
const rpg = require('../../modules/rpg/rpg');
const { ts } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('fish').setDescription('Ga vissen (hengel nodig).')
    .addStringOption((o) => o.setName('bait').setDescription('Aas gebruiken').addChoices({ name: 'bait', value: 'bait' }, { name: 'golden_bait', value: 'golden_bait' })),
  cooldown: 2,
  async execute(interaction, { t, lang }) {
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const p = await eco.get(gid, uid);
    if (!p.equipped.rod) return interaction.reply(ui.error(t('economy.fish.no_rod'), { ephemeral: true }));
    const until = await eco.useCooldown(gid, uid, 'fish', config.economy.fish.cooldown);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));
    let bait = interaction.options.getString('bait');
    if (bait && !(await eco.takeItem(gid, uid, bait))) bait = null;

    const catchResult = fishing.roll(fishing.luckFor(p, bait));
    await eco.addItem(gid, uid, catchResult.id, 1, 'catches');
    await eco.addStat(gid, uid, 'fishCaught');
    const xp = { junk: 1, common: 3, uncommon: 6, rare: 12, epic: 25, legendary: 60, mythic: 150 }[catchResult.rarity];
    const { levels, profile } = await rpg.addXp(gid, uid, xp);

    return interaction.reply(ui.msg({
      title: `${ic('water')} ${t('economy.fish.title')}`,
      description: t('economy.fish.caught', {
        fish: `${catchResult.emoji} **${eco.fishName(t, catchResult.id)}**`,
        rarity: `${catchResult.rarityData.emoji} ${t(`rarities.${catchResult.rarity}`)}`,
        price: eco.fmt(catchResult.price, lang),
      }) + (bait ? `\n-# ${t('economy.fish.used_bait', { bait: eco.itemName(t, bait) })}` : '') + `\n-# +${xp} XP` + (levels ? `\n${ic('sparkles')} ${t('rpg.level_up', { level: profile.rpg.level })}` : ''),
      color: catchResult.rarityData.color,
    }));
  },
};
