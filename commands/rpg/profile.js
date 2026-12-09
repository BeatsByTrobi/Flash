'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const rpg = require('../../modules/rpg/rpg');
const { bar } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('profile').setDescription('Bekijk je RPG-profiel.')
    .addUserOption((o) => o.setName('user').setDescription('Gebruiker')),
  cooldown: 3,
  async execute(interaction, { t, lang }) {
    const user = interaction.options.getUser('user') || interaction.user;
    const p = await eco.get(interaction.guildId, user.id);
    const s = rpg.stats(p);
    const need = rpg.xpForLevel(p.rpg.level);
    return interaction.reply(ui.msg({
      title: t('rpg.profile.title', { user: user.username }),
      thumbnail: user.displayAvatarURL({ size: 128 }),
      fields: [
        { name: `${ic('star')} ${t('rpg.level')} ${p.rpg.level}`, value: `\`${bar(p.rpg.xp, need)}\` ${p.rpg.xp}/${need} XP` },
        { name: `${ic('role')} HP`, value: `\`${bar(s.hp, s.maxHp)}\` ${s.hp}/${s.maxHp}` },
        { name: `${ic('shield')} ${t('rpg.stats')}`, value: `ATK **${s.atk}** • DEF **${s.def}**` },
        { name: `${ic('shield')} ${t('economy.inventory.equipped')}`, value: ['weapon', 'armor', 'rod'].map((k) => `${t(`economy.slots.${k}`)}: ${p.equipped[k] ? `${eco.ITEMS[p.equipped[k]]?.emoji} ${eco.itemName(t, p.equipped[k])}` : '-'}`).join('\n') },
        { name: `${ic('list')} ${t('rpg.record')}`, value: `${t('rpg.wins')}: **${p.rpg.wins}** • ${t('rpg.losses')}: **${p.rpg.losses}** • ${ic('water')} ${p.stats.fishCaught}` },
        { name: `${ic('card')} ${t('economy.networth')}`, value: eco.fmt(p.wallet + p.bank, lang) },
      ],
    }));
  },
};
