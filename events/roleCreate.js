'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.GuildRoleCreate,
  async execute(client, role) {
    const entry = await logs.executor(role.guild, AuditLogEvent.RoleCreate, role.id);
    logs.send(role.guild, 'roles', (t) => ({
      title: t('logs.role_create.title'),
      fields: [
        { name: t('common.role'), value: `${role} (\`${role.id}\`)` },
        entry ? { name: t('common.moderator'), value: `${entry.executor}` } : null,
      ],
    }), { kind: 'create' });
  },
};
