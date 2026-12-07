'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const logs = require('../modules/logging/logger');
const { ts } = require('../modules/core/utils');

module.exports = {
  name: Events.GuildMemberUpdate,
  async execute(client, oldM, newM) {
    if (oldM.partial) return; // zonder oude staat valt er niets te vergelijken
    const guild = newM.guild;

    // Rollen
    const added = newM.roles.cache.filter((r) => !oldM.roles.cache.has(r.id));
    const removed = oldM.roles.cache.filter((r) => !newM.roles.cache.has(r.id));
    if (added.size || removed.size) {
      const entry = await logs.executor(guild, AuditLogEvent.MemberRoleUpdate, newM.id);
      logs.send(guild, 'roles', (t) => ({
        title: t('logs.member_roles.title'),
        thumbnail: newM.user.displayAvatarURL({ size: 128 }),
        fields: [
          { name: t('common.user'), value: `${newM} (\`${newM.id}\`)` },
          added.size ? { name: t('logs.roles_added'), value: added.map((r) => `${r}`).join(' ') } : null,
          removed.size ? { name: t('logs.roles_removed'), value: removed.map((r) => `${r}`).join(' ') } : null,
          entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
        ],
      }), { kind: 'update' });
    }

    // Bijnaam
    if (oldM.nickname !== newM.nickname) {
      logs.send(guild, 'members', (t) => ({
        title: t('logs.member_nick.title'),
        fields: [
          { name: t('common.user'), value: `${newM} (\`${newM.id}\`)` },
          { name: t('logs.before'), value: oldM.nickname || t('common.none') },
          { name: t('logs.after'), value: newM.nickname || t('common.none') },
        ],
      }), { kind: 'update' });
    }

    // Timeout
    const oldT = oldM.communicationDisabledUntilTimestamp || 0;
    const newT = newM.communicationDisabledUntilTimestamp || 0;
    if (oldT !== newT) {
      const active = newT > Date.now();
      const entry = await logs.executor(guild, AuditLogEvent.MemberUpdate, newM.id);
      logs.send(guild, 'moderation', (t) => ({
        title: active ? t('logs.timeout_add.title') : t('logs.timeout_remove.title'),
        thumbnail: newM.user.displayAvatarURL({ size: 128 }),
        fields: [
          { name: t('common.user'), value: `${newM} (\`${newM.id}\`)` },
          active ? { name: t('logs.until'), value: `${ts(newT, 'F')} (${ts(newT)})` } : null,
          entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
          entry?.reason ? { name: t('common.reason'), value: entry.reason } : null,
        ],
      }), { kind: active ? 'delete' : 'create' });
    }

    // Server-avatar / boost
    if (!oldM.premiumSince && newM.premiumSince) {
      logs.send(guild, 'members', (t) => ({ title: t('logs.boost.title'), description: t('logs.boost.body', { user: `${newM}` }) }), { kind: 'create' });
    }
  },
};
