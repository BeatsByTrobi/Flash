'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.ThreadUpdate,
  async execute(client, oldT, newT) {
    const parts = [];
    if (oldT.name !== newT.name) parts.push(`\`${oldT.name}\` → \`${newT.name}\``);
    if (oldT.archived !== newT.archived) parts.push(newT.archived ? 'logs.thread_archived' : 'logs.thread_unarchived');
    if (oldT.locked !== newT.locked) parts.push(newT.locked ? 'logs.thread_locked' : 'logs.thread_unlocked');
    if (!parts.length) return;
    logs.send(newT.guild, 'threads', (t) => ({ title: t('logs.thread_update.title'), description: `${newT}\n${parts.map((p) => (p.startsWith('logs.') ? t(p) : p)).join('\n')}` }), { kind: 'update' });
  },
};
