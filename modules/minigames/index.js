'use strict';
// Minigames per kanaal: counting, guess the number, guess the flag en word snake.
// Berichten per kanaal worden achter elkaar verwerkt (lock) zodat er geen race-conditions zijn.
const { PermissionFlagsBits } = require('discord.js');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const { withLock, randInt, levenshtein, num } = require('../core/utils');
const config = require('../core/config');
const flags = require('./flags');
const economy = require('../economy/economy');
const emojis = require('../core/emojis');

const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

async function tempNotice(channel, text) {
  const m = await channel.send({ content: text, allowedMentions: { parse: [] } }).catch(() => null);
  if (m) setTimeout(() => m.delete().catch(() => {}), 5000).unref();
}

// ---------- Counting ----------
async function counting(message, s, t) {
  const c = s.minigames.counting;
  const content = message.content.trim();
  const expected = (c.current || 0) + 1;
  // Alleen exact het volgende getal is geldig. Al het andere wordt verwijderd.
  if (!/^\d+$/.test(content) || Number(content) !== expected) {
    await message.delete().catch(() => {});
    return;
  }
  if (c.lastUserId === message.author.id) {
    await message.delete().catch(() => {});
    tempNotice(message.channel, t('minigames.counting.twice', { user: `${message.author}` }));
    return;
  }
  // Atomaire update: alleen als de stand nog steeds klopt.
  const updated = await settings.update(message.guildId, {
    $set: {
      'minigames.counting.current': expected,
      'minigames.counting.lastUserId': message.author.id,
      'minigames.counting.lastMessageId': message.id,
    },
    $max: { 'minigames.counting.highscore': expected },
  }, { 'minigames.counting.current': c.current || 0 });
  if (!updated) { await message.delete().catch(() => {}); return; }
  await emojis.react(message, 'tick');
  economy.addStat(message.guildId, message.author.id, 'counted', 1).catch(() => {});
  if (expected % 100 === 0) {
    const reward = config.minigames?.countingMilestoneReward || 0;
    if (reward) await economy.addMoney(message.guildId, message.author.id, reward).catch(() => {});
    message.channel.send(ui.msg({ description: t('minigames.counting.milestone', { number: num(expected, t.lang), user: `${message.author}`, reward: `${reward} ${config.economy.currency}` }), color: 'success' })).catch(() => {});
  }
}

// ---------- Guess the number ----------
async function startNumber(channel, guildId, t) {
  const max = config.minigames?.guessNumberMax || 1000;
  const number = randInt(1, max);
  await settings.update(guildId, { $set: { 'minigames.guessNumber.number': number, 'minigames.guessNumber.max': max, 'minigames.guessNumber.attempts': 0 } });
  await channel.send(ui.msg({ title: t('minigames.number.title'), description: t('minigames.number.start', { max: num(max, t.lang) }) }));
}

async function guessNumber(message, s, t) {
  const g = s.minigames.guessNumber;
  const content = message.content.trim();
  if (!/^\d+$/.test(content)) return;
  if (!g.number) return startNumber(message.channel, message.guildId, t);
  const guess = Number(content);
  if (guess === g.number) {
    // Zorg dat maar één winnaar telt.
    const won = await settings.update(message.guildId, { $set: { 'minigames.guessNumber.number': null } }, { 'minigames.guessNumber.number': g.number });
    if (!won) return;
    await emojis.react(message, 'tick');
    const reward = config.minigames?.guessNumberReward || 0;
    if (reward) await economy.addMoney(message.guildId, message.author.id, reward).catch(() => {});
    await message.channel.send(ui.msg({ color: 'success', description: t('minigames.number.win', { user: `${message.author}`, number: g.number, attempts: (g.attempts || 0) + 1, reward: `${reward} ${config.economy.currency}` }) }));
    return startNumber(message.channel, message.guildId, t);
  }
  await settings.update(message.guildId, { $inc: { 'minigames.guessNumber.attempts': 1 } });
  await emojis.react(message, guess < g.number ? 'up' : 'down');
}

// ---------- Guess the flag ----------
async function startFlag(channel, guildId, t) {
  const code = flags.random();
  await settings.update(guildId, { $set: { 'minigames.guessFlag.code': code, 'minigames.guessFlag.attempts': 0 } });
  await channel.send(ui.msg({ title: t('minigames.flag.title'), description: t('minigames.flag.start'), image: flags.image(code), footer: t('minigames.flag.footer') }));
}

async function guessFlag(message, s, t) {
  const g = s.minigames.guessFlag;
  if (!g.code) return startFlag(message.channel, message.guildId, t);
  const guess = norm(message.content);
  if (!guess) return;
  const answers = flags.answers(g.code, t.lang);
  const correct = answers.some((a) => a === guess || (a.length >= 6 && levenshtein(a, guess) <= 1));
  if (!correct) {
    await settings.update(message.guildId, { $inc: { 'minigames.guessFlag.attempts': 1 } });
    await emojis.react(message, 'cross');
    return;
  }
  const won = await settings.update(message.guildId, { $set: { 'minigames.guessFlag.code': null } }, { 'minigames.guessFlag.code': g.code });
  if (!won) return;
  await emojis.react(message, 'tick');
  const reward = config.minigames?.guessFlagReward || 0;
  if (reward) await economy.addMoney(message.guildId, message.author.id, reward).catch(() => {});
  await message.channel.send(ui.msg({ color: 'success', description: t('minigames.flag.win', { user: `${message.author}`, country: flags.name(g.code, t.lang), reward: `${reward} ${config.economy.currency}` }) }));
  setTimeout(() => startFlag(message.channel, message.guildId, t).catch(() => {}), 1500).unref();
}

// ---------- Word snake ----------
async function wordSnake(message, s, t) {
  const w = s.minigames.wordSnake;
  const raw = message.content.trim().toLowerCase();
  const word = raw.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const reject = async (key, vars) => {
    await message.delete().catch(() => {});
    tempNotice(message.channel, t(`minigames.snake.${key}`, { user: `${message.author}`, ...vars }));
  };
  if (!/^\p{L}{2,30}$/u.test(word)) return reject('invalid');
  if (w.lastUserId === message.author.id) return reject('twice');
  if (w.lastWord && word[0] !== w.lastWord.at(-1)) return reject('wrong_letter', { letter: w.lastWord.at(-1).toUpperCase() });
  if (w.used?.includes(word)) return reject('used');
  const updated = await settings.update(message.guildId, {
    $set: { 'minigames.wordSnake.lastWord': word, 'minigames.wordSnake.lastUserId': message.author.id },
    $inc: { 'minigames.wordSnake.count': 1 },
    $push: { 'minigames.wordSnake.used': { $each: [word], $slice: -2000 } },
  }, { 'minigames.wordSnake.lastWord': w.lastWord ?? null });
  if (!updated) return message.delete().catch(() => {});
  await emojis.react(message, 'tick');
}

const GAMES = { counting, guessNumber, guessFlag, wordSnake };

function gameFor(s, channelId) {
  for (const key of Object.keys(GAMES)) if (s.minigames?.[key]?.channelId === channelId) return key;
  return null;
}

async function handle(message, s) {
  const key = gameFor(s, message.channelId);
  if (!key) return;
  const perms = message.guild.members.me.permissionsIn(message.channel);
  if (!perms.has([PermissionFlagsBits.ManageMessages, PermissionFlagsBits.AddReactions])) return;
  const t = i18n.bind(s.language || i18n.DEFAULT);
  await withLock(`mg:${message.channelId}`, async () => {
    const fresh = await settings.get(message.guildId); // altijd de nieuwste staat binnen de lock
    await GAMES[key](message, fresh, t);
  });
}

/** Een bewerkt bericht in counting/word snake wordt verwijderd: zo kan niemand de stand vervalsen. */
async function onEdit(message, s) {
  const key = gameFor(s, message.channelId);
  // onDelete toont daarna de actuele stand als het om het laatste getal ging.
  if (key === 'counting' || key === 'wordSnake') await message.delete().catch(() => {});
}

/** Als het laatste getal verwijderd wordt, laat de bot de stand zien zodat niemand in de war raakt. */
async function onDelete(message) {
  if (!message.guildId) return;
  const s = await settings.get(message.guildId);
  if (s.minigames?.counting?.channelId !== message.channelId) return;
  if (s.minigames.counting.lastMessageId !== message.id) return;
  const t = i18n.bind(s.language || i18n.DEFAULT);
  await message.channel.send(ui.msg({ description: t('minigames.counting.deleted', { number: s.minigames.counting.current, next: s.minigames.counting.current + 1, user: `<@${s.minigames.counting.lastUserId}>` }), color: 'warning' })).catch(() => {});
}

module.exports = { handle, onEdit, onDelete, startNumber, startFlag, GAMES };
