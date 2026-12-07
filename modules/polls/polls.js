'use strict';
// Eigen pollsysteem met knoppen, meerkeuze-optie en automatisch einde.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { Poll } = require('../../database/models');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const { bar, ts, chunk } = require('../core/utils');
const scheduler = require('../core/scheduler');

const NUMBERS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

function render(t, poll) {
  const total = poll.options.reduce((a, o) => a + o.votes.length, 0);
  const voters = new Set(poll.options.flatMap((o) => o.votes)).size;
  const max = Math.max(0, ...poll.options.map((o) => o.votes.length));
  const lines = poll.options.map((o, i) => {
    const pct = total ? Math.round((o.votes.length / total) * 100) : 0;
    const win = poll.ended && o.votes.length === max && max > 0 ? ' 🏆' : '';
    return `${NUMBERS[i]} **${o.label}**${win}\n\`${bar(o.votes.length, total || 1, 16)}\` ${pct}% (${o.votes.length})`;
  });
  const info = [
    poll.multiple ? t('polls.multiple') : t('polls.single'),
    poll.anonymous ? t('polls.anonymous') : null,
    poll.ended ? t('polls.ended') : poll.endsAt ? t('polls.ends', { time: ts(poll.endsAt) }) : t('polls.no_end'),
  ].filter(Boolean).join(' • ');

  const rows = poll.ended ? [] : chunk(poll.options.map((o, i) => new ButtonBuilder()
    .setCustomId(`poll-vote:${poll._id}:${i}`)
    .setEmoji(NUMBERS[i])
    .setLabel(o.label.slice(0, 40))
    .setStyle(ButtonStyle.Secondary)), 5).map((btns) => new ActionRowBuilder().addComponents(btns));
  if (!poll.ended) {
    rows.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`poll-voters:${poll._id}`).setEmoji('👥').setLabel(t('polls.my_vote')).setStyle(ButtonStyle.Primary),
    ));
  }

  return ui.container({
    title: `📊 ${poll.question}`,
    description: lines.join('\n'),
    fields: [{ name: t('polls.info'), value: `${info}\n${t('polls.total', { votes: total, voters })}\n${t('polls.by', { user: `<@${poll.creatorId}>` })}` }],
    color: poll.ended ? 'warning' : 'primary',
    rows,
  });
}

async function updateMessage(client, poll, t) {
  const ch = client.channels.cache.get(poll.channelId);
  const msg = ch && await ch.messages.fetch(poll.messageId).catch(() => null);
  if (msg) await msg.edit({ components: [render(t, poll)] }).catch(() => {});
}

async function end(client, poll) {
  const ended = await Poll.findOneAndUpdate({ _id: poll._id, ended: false }, { ended: true }, { new: true });
  if (!ended) return null;
  const s = await settings.get(ended.guildId);
  const t = i18n.bind(s.language || i18n.DEFAULT);
  await updateMessage(client, ended, t);
  return ended;
}

/** Sluit verlopen polls op servers van deze shard. */
async function tick(client) {
  const due = await Poll.find({ ended: false, endsAt: { $ne: null, $lte: new Date() }, guildId: { $in: scheduler.localGuildIds(client) } }).limit(50);
  for (const poll of due) await end(client, poll);
}

module.exports = { render, end, tick, updateMessage, NUMBERS };
