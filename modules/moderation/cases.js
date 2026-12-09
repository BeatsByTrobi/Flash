'use strict';
// Moderatiezaken: opslaan, loggen en de gebruiker een DM sturen.
const { Case } = require('../../database/models');
const settings = require('../core/guildSettings');
const logs = require('../logging/logger');
const ui = require('../core/ui');
const { formatDuration } = require('../core/utils');
const { ic } = require('../core/emojis');

// Icoon per type moderatie-actie.
const TYPE_ICON = { ban: 'gavel', unban: 'lock', kick: 'next', timeout: 'compass', mute: 'mic', untimeout: 'tick', warn: 'warn' };

/**
 * @param {import('discord.js').Guild} guild
 * @param {{type:string, user:import('discord.js').User, moderator:import('discord.js').User, reason?:string, duration?:number}} data
 * @param {Function} t vertaler
 */
async function create(guild, { type, user, moderator, reason, duration }, t) {
  const g = await settings.update(guild.id, { $inc: { caseCounter: 1 } });
  const doc = await Case.create({
    guildId: guild.id,
    caseId: g.caseCounter,
    type,
    userId: user.id,
    moderatorId: moderator.id,
    reason: reason || null,
    duration: duration || null,
  });

  logs.send(guild, 'moderation', (lt) => ({
    title: `${ic(TYPE_ICON[type] || 'gavel')} ${lt('logs.moderation.title', { id: doc.caseId, type: lt(`mod.types.${type}`) })}`,
    thumbnail: user.displayAvatarURL?.({ size: 128 }),
    fields: [
      { name: lt('common.user'), icon: 'user', value: `${user} \`${user.id}\``, inline: true },
      { name: lt('common.moderator'), icon: 'shield', value: `${moderator} \`${moderator.id}\``, inline: true },
      duration ? { name: lt('common.duration'), icon: 'compass', value: `**${formatDuration(duration, lt)}**`, inline: true } : null,
      { name: lt('common.reason'), icon: 'scroll', value: reason || `*${lt('common.no_reason')}*` },
    ],
  }), { kind: ['unban', 'untimeout'].includes(type) ? 'create' : 'delete' });

  return doc;
}

/** Probeert de gebruiker een DM te sturen. Faalt stil als DM's dicht staan. */
async function dm(user, guild, type, reason, t, duration) {
  try {
    await user.send(ui.msg({
      title: t('mod.dm.title', { type: t(`mod.types.${type}`) }),
      icon: TYPE_ICON[type] || 'gavel',
      description: t('mod.dm.body', { server: guild.name, reason: reason || t('common.no_reason') }) +
        (duration ? `\n${t('common.duration')}: ${formatDuration(duration, t)}` : ''),
      color: 'warning',
      thumbnail: guild.iconURL() || undefined,
    }));
    return true;
  } catch {
    return false;
  }
}

module.exports = { create, dm };
