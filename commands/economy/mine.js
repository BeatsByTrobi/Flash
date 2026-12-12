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
  data: new SlashCommandBuilder().setName('mine').setDescription('Ga mijnen naar ertsen en edelstenen (houweel nodig).'),
  cooldown: 2,
  async execute(interaction, { t, lang }) {
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const tool = gathering.bestTool(await eco.get(gid, uid), 'mine');
    if (!tool) return interaction.reply(ui.error(t('economy.mine.no_tool'), { ephemeral: true }));
    const until = await eco.useCooldown(gid, uid, 'mine', config.economy.mine?.cooldown ?? 45);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));

    const ore = fishing.roll(eco.ITEMS[tool].luck, gathering.ORES);
    await eco.addItem(gid, uid, ore.id);
    await eco.addStat(gid, uid, 'mined');
    const xp = ore.rarityData.xp;
    const { levels, profile } = await rpg.addXp(gid, uid, xp);

    return interaction.reply(ui.msg({
      title: `${ic('gem')} ${t('economy.mine.title')}`,
      description: t('economy.mine.found', {
        item: `${ore.emoji} **${eco.itemName(t, ore.id)}**`,
        rarity: `${ore.rarityData.emoji} ${t(`rarities.${ore.rarity}`)}`,
        price: eco.fmt(ore.sell, lang),
      }) + `\n-# ${t('economy.gather.tool', { tool: eco.itemName(t, tool) })} • +${xp} XP`
        + (levels ? `\n${ic('sparkles')} ${t('rpg.level_up', { level: profile.rpg.level })}` : ''),
      color: ore.rarityData.color,
    }));
  },
};
