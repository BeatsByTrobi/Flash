'use strict';
const { Events } = require('discord.js');
const logs = require('../modules/logging/logger');

module.exports = {
  name: Events.ThreadDelete,
  async execute(client, thread) {
    logs.send(thread.guild, 'threads', (t) => ({ title: t('logs.thread_delete.title'), description: `\`${thread.name}\` • ${thread.parent ?? ''}` }), { kind: 'delete' });
  },
};
