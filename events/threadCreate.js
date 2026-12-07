'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.ThreadCreate,
  async execute(client, thread, newlyCreated) {
    if (!newlyCreated) return;
    logs.send(thread.guild, 'threads', (t) => ({
      title: t('logs.thread_create.title'),
      description: `${thread} (\`${thread.name}\`) • ${thread.parent ?? ''}${thread.ownerId ? ` • <@${thread.ownerId}>` : ''}`,
    }), { kind: 'create' });
  },
};
