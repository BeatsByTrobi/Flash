'use strict';
const { Events, AuditLogEvent, PermissionsBitField } = require('discord.js');
const logs = require('../modules/logging/logger');
const { ic } = require('../modules/core/emojis');

module.exports = {
  name: Events.GuildRoleUpdate,
  async execute(client, oldR, newR) {
    const changes = [];
    if (oldR.name !== newR.name) changes.push(['name', oldR.name, newR.name]);
    if (oldR.hexColor !== newR.hexColor) changes.push(['color', oldR.hexColor, newR.hexColor]);
    if (oldR.hoist !== newR.hoist) changes.push(['hoist', oldR.hoist ? ic('tick') : ic('cross'), newR.hoist ? ic('tick') : ic('cross')]);
    if (oldR.mentionable !== newR.mentionable) changes.push(['mentionable', oldR.mentionable ? ic('tick') : ic('cross'), newR.mentionable ? ic('tick') : ic('cross')]);
    const permAdded = new PermissionsBitField(newR.permissions.bitfield & ~oldR.permissions.bitfield).toArray();
    const permRemoved = new PermissionsBitField(oldR.permissions.bitfield & ~newR.permissions.bitfield).toArray();
    if (!changes.length && !permAdded.length && !permRemoved.length) return;
    const entry = await logs.executor(newR.guild, AuditLogEvent.RoleUpdate, newR.id);
    logs.send(newR.guild, 'roles', (t) => ({
      title: t('logs.role_update.title'),
      fields: [
        { name: t('common.role'), value: `${newR}` },
        ...changes.map(([k, a, b]) => ({ name: t(`logs.fields.${k}`), value: `${a} → ${b}` })),
        permAdded.length ? { name: t('logs.perms_added'), value: permAdded.join(', ') } : null,
        permRemoved.length ? { name: t('logs.perms_removed'), value: permRemoved.join(', ') } : null,
        entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
      ],
    }), { kind: 'update' });
  },
};
