'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const fishing = require('../../modules/economy/fishing');
const gathering = require('../../modules/economy/gathering');
const config = require('../../modules/core/config');
const rpg = require('../../modules/rpg/rpg');
const { ts } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('hunt').setDescription('Ga jagen in het bos (boog of geweer nodig).'),
  cooldown: 2,
  async execute(interaction, { t, lang }) {
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const tool = gathering.bestTool(await eco.get(gid, uid), 'hunt');
    if (!tool) return interaction.reply(ui.error(t('economy.hunt.no_tool'), { ephemeral: true }));
    const c = config.economy.hunt || {};
    const until = await eco.useCooldown(gid, uid, 'hunt', c.cooldown ?? 60);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));

    // Beter gereedschap mist minder vaak.
    const tool_ = eco.ITEMS[tool];
    if (Math.random() < (c.missChance ?? 0.15) * (1 - tool_.luck)) {
      return interaction.reply(ui.warning(t('economy.hunt.miss'), { title: t('economy.hunt.title') }));
    }

    const prey = fishing.roll(tool_.luck, gathering.GAME);
    await eco.addItem(gid, uid, prey.id);
    await eco.addStat(gid, uid, 'hunted');
    const xp = prey.rarityData.xp;
    const { levels, profile } = await rpg.addXp(gid, uid, xp);

    return interaction.reply(ui.msg({
      title: `${ic('mappin')} ${t('economy.hunt.title')}`,
      description: t('economy.hunt.caught', {
        item: `${prey.emoji} **${eco.itemName(t, prey.id)}**`,
        rarity: `${prey.rarityData.emoji} ${t(`rarities.${prey.rarity}`)}`,
        price: eco.fmt(prey.sell, lang),
      }) + `\n-# ${t('economy.gather.tool', { tool: eco.itemName(t, tool) })} • +${xp} XP`
        + (levels ? `\n${ic('sparkles')} ${t('rpg.level_up', { level: profile.rpg.level })}` : ''),
      color: prey.rarityData.color,
    }));
  },
};
