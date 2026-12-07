'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');
const { clip } = require('../modules/core/ui');
const settings = require('../modules/core/guildSettings');
const automod = require('../modules/automod/automod');
const minigames = require('../modules/minigames');

module.exports = {
  name: Events.MessageUpdate,
  async execute(client, oldMsg, newMsg) {
    if (!newMsg.guild || newMsg.author?.bot) return;
    if (oldMsg.content === newMsg.content) return; // bijv. alleen embed-preview geladen
    if (newMsg.partial) newMsg = await newMsg.fetch().catch(() => null);
    if (!newMsg) return;

    const s = await settings.get(newMsg.guildId);
    // Bewerkte berichten opnieuw door AutoMod en minigames (geen omweg via bewerken).
    if (await automod.handle(newMsg, s)) return;
    await minigames.onEdit(newMsg, s);

    logs.send(newMsg.guild, 'messages', (t) => ({
      title: t('logs.message_edit.title'),
      thumbnail: newMsg.author.displayAvatarURL({ size: 128 }),
      description: `[${t('logs.jump')}](${newMsg.url})`,
      fields: [
        { name: t('common.author'), value: `${newMsg.author} (\`${newMsg.author.id}\`)` },
        { name: t('common.channel'), value: `${newMsg.channel}` },
        { name: t('logs.before'), value: oldMsg.content ? clip(oldMsg.content, 1000) : t('logs.not_cached') },
        { name: t('logs.after'), value: newMsg.content ? clip(newMsg.content, 1000) : t('common.none') },
      ],
    }), { kind: 'update', channelId: newMsg.channelId });
  },
};
