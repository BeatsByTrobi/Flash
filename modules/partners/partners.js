'use strict';
// Partnerberichten: een promotiebericht dat automatisch elke X minuten in een kanaal geplaatst wordt.
const { PermissionFlagsBits } = require('discord.js');
const { Partner } = require('../../database/models');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const logger = require('../core/logger');
const scheduler = require('../core/scheduler');

function build(t, partner) {
  return ui.payload(ui.container({
    title: t('partners.title', { name: partner.name }),
    description: partner.content,
    image: partner.imageUrl || undefined,
    footer: t('partners.footer', { minutes: partner.intervalMinutes }),
  }));
}

async function post(client, partner) {
  const guild = client.guilds.cache.get(partner.guildId);
  const channel = guild?.channels.cache.get(partner.channelId);
  if (!channel?.isTextBased() || !channel.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
    return false;
  }
  const s = await settings.get(partner.guildId);
  const t = i18n.bind(s.language || i18n.DEFAULT);
  if (partner.deletePrevious && partner.lastMessageId) {
    channel.messages.delete(partner.lastMessageId).catch(() => {});
  }
  const msg = await channel.send(build(t, partner));
  return msg.id;
}

async function tick(client) {
  const now = new Date();
  const due = await Partner.find({ enabled: true, nextRunAt: { $lte: now }, guildId: { $in: scheduler.localGuildIds(client) } }).limit(100);
  for (const p of due) {
    // Eerst de volgende run plannen, zodat een fout geen spam veroorzaakt.
    const claimed = await Partner.findOneAndUpdate(
      { _id: p._id, nextRunAt: p.nextRunAt },
      { nextRunAt: new Date(now.getTime() + p.intervalMinutes * 60000) },
      { new: true },
    );
    if (!claimed) continue;
    try {
      const id = await post(client, claimed);
      if (id) await Partner.updateOne({ _id: p._id }, { lastMessageId: id });
      else logger.debug(`Partner ${p.name} (${p.guildId}): kanaal niet bruikbaar.`);
    } catch (e) {
      logger.debug(`Partnerbericht mislukt (${p.guildId}/${p.name}):`, e.message);
    }
  }
}

module.exports = { tick, post, build };
