'use strict';
// Gevecht tegen een monster met knoppen: aanvallen, verdedigen, drankje of vluchten.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const eco = require('../../modules/economy/economy');
const rpg = require('../../modules/rpg/rpg');
const { forLevel } = require('../../modules/rpg/monsters');
const config = require('../../modules/core/config');
const { ts, bar, shortId } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

const fights = new Map();

function view(t, f, ended) {
  const name = t(`monsters.${f.monster.id}`);
  return ui.container({
    title: `${ic('shield')} ${t('rpg.fight.title', { monster: name })}`,
    fields: [
      { name: `${f.username}`, value: `${ic('role')} \`${bar(f.hp, f.maxHp)}\` ${f.hp}/${f.maxHp} • ATK ${f.atk} • DEF ${f.def}` },
      { name: `${name} (T${f.monster.tier})`, value: `${ic('role')} \`${bar(f.mhp, f.monster.hp)}\` ${f.mhp}/${f.monster.hp} • ATK ${f.monster.atk} • DEF ${f.monster.def}` },
      { name: t('rpg.fight.log'), value: f.log.slice(-5).join('\n') || '-' },
    ],
    color: ended === 'win' ? 'success' : ended ? 'error' : 'primary',
    rows: ended ? [] : [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`fight:attack:${f.id}`).setEmoji(ic('warn')).setLabel(t('rpg.fight.attack')).setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`fight:defend:${f.id}`).setEmoji(ic('shield')).setLabel(t('rpg.fight.defend')).setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`fight:potion:${f.id}`).setEmoji(ic('role')).setLabel(t('rpg.fight.potion')).setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`fight:flee:${f.id}`).setEmoji(ic('next')).setLabel(t('rpg.fight.flee')).setStyle(ButtonStyle.Secondary),
    )],
  });
}

async function end(t, lang, f, outcome) {
  fights.delete(f.id);
  clearTimeout(f.timer);
  await rpg.setHp(f.guildId, f.userId, outcome === 'win' ? f.hp : Math.max(1, f.hp));
  const { Profile } = require('../../database/models');
  if (outcome === 'win') {
    const coins = rpg.coins(f.monster.coins);
    await eco.addMoney(f.guildId, f.userId, coins);
    const drops = f.monster.drops.filter(([, chance]) => Math.random() < chance).map(([id]) => id);
    for (const d of drops) await eco.addItem(f.guildId, f.userId, d);
    await Profile.updateOne({ guildId: f.guildId, userId: f.userId }, { $inc: { 'rpg.wins': 1 } });
    const { levels, profile } = await rpg.addXp(f.guildId, f.userId, f.monster.xp);
    f.log.push(`${ic('trophy')} ${t('rpg.fight.won', { coins: eco.fmt(coins, lang), xp: f.monster.xp })}`);
    if (drops.length) f.log.push(`${ic('gift')} ${drops.map((d) => `${eco.ITEMS[d].emoji} ${eco.itemName(t, d)}`).join(', ')}`);
    if (levels) f.log.push(`${ic('sparkles')} ${t('rpg.level_up', { level: profile.rpg.level })}`);
  } else if (outcome === 'lose') {
    const p = await eco.get(f.guildId, f.userId);
    const lost = Math.floor(p.wallet * 0.1);
    await Profile.updateOne({ guildId: f.guildId, userId: f.userId }, { $inc: { wallet: -lost, 'rpg.losses': 1 } });
    f.log.push(`${ic('cross')} ${t('rpg.fight.lost', { coins: eco.fmt(lost, lang) })}`);
  } else {
    f.log.push(`${ic('next')} ${t('rpg.fight.fled')}`);
  }
}

module.exports = {
  data: new SlashCommandBuilder().setName('fight').setDescription('Vecht tegen een monster.'),
  cooldown: 3,
  async execute(interaction, { t }) {
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    if ([...fights.values()].some((f) => f.userId === uid)) return interaction.reply(ui.warning(t('rpg.fight.running'), { ephemeral: true }));
    const p = await eco.get(gid, uid);
    if (p.rpg.hp < p.rpg.maxHp * 0.2) return interaction.reply(ui.error(t('rpg.too_weak'), { ephemeral: true }));
    const until = await eco.useCooldown(gid, uid, 'fight', config.rpg.fightCooldown);
    if (until) return interaction.reply(ui.warning(t('economy.cooldown', { time: ts(until) }), { ephemeral: true }));
    const s = rpg.stats(p);
    const monster = forLevel(p.rpg.level);
    const f = { id: shortId(8), guildId: gid, userId: uid, username: interaction.user.username, hp: s.hp, maxHp: s.maxHp, atk: s.atk, def: s.def, monster, mhp: monster.hp, log: [t('rpg.fight.appears', { monster: t(`monsters.${monster.id}`) })] };
    fights.set(f.id, f);
    f.timer = setTimeout(() => { fights.delete(f.id); }, 5 * 60 * 1000);
    return interaction.reply(ui.payload(view(t, f)));
  },
  components: {
    fight: async (interaction, { t, lang }, [action, id]) => {
      const f = fights.get(id);
      if (!f) return interaction.reply(ui.error(t('errors.expired'), { ephemeral: true }));
      if (f.userId !== interaction.user.id) return interaction.reply(ui.error(t('errors.not_your_game'), { ephemeral: true }));
      const mName = t(`monsters.${f.monster.id}`);
      let defending = false;

      if (action === 'flee') {
        if (Math.random() < 0.6) { await end(t, lang, f, 'flee'); return interaction.update({ components: [view(t, f, 'flee')] }); }
        f.log.push(`${ic('cross')} ${t('rpg.fight.flee_fail')}`);
      } else if (action === 'potion') {
        const potion = (await eco.takeItem(f.guildId, f.userId, 'potion_large')) ? 'potion_large' : (await eco.takeItem(f.guildId, f.userId, 'potion_small')) ? 'potion_small' : null;
        if (!potion) return interaction.reply(ui.error(t('rpg.fight.no_potion'), { ephemeral: true }));
        f.hp = Math.min(f.maxHp, f.hp + eco.ITEMS[potion].heal);
        f.log.push(`${ic('role')} ${t('rpg.fight.healed', { hp: eco.ITEMS[potion].heal })}`);
      } else if (action === 'defend') {
        defending = true;
        f.log.push(`${ic('shield')} ${t('rpg.fight.defending')}`);
      } else {
        const { dmg, crit } = rpg.damage(f.atk, f.monster.def);
        f.mhp = Math.max(0, f.mhp - dmg);
        f.log.push(`${ic('warn')} ${t('rpg.fight.you_hit', { monster: mName, dmg })}${crit ? ` ${ic('sparkles')}` : ''}`);
        if (f.mhp <= 0) { await end(t, lang, f, 'win'); return interaction.update({ components: [view(t, f, 'win')] }); }
      }

      // Tegenaanval van het monster
      const { dmg, crit } = rpg.damage(f.monster.atk, f.def * (defending ? 2.5 : 1));
      f.hp = Math.max(0, f.hp - dmg);
      f.log.push(`${ic('warn')} ${t('rpg.fight.monster_hits', { monster: mName, dmg })}${crit ? ` ${ic('sparkles')}` : ''}`);
      if (f.hp <= 0) { await end(t, lang, f, 'lose'); return interaction.update({ components: [view(t, f, 'lose')] }); }
      return interaction.update({ components: [view(t, f)] });
    },
  },
};
