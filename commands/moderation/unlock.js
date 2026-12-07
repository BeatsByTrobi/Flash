'use strict';
const { PermissionFlagsBits } = require('discord.js');
const lock = require('./lock');

module.exports = {
  data: lock.build('unlock', 'Ontgrendel een kanaal.'),
  userPermissions: [PermissionFlagsBits.ManageChannels],
  botPermissions: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles],
  execute: (i, ctx) => lock.setLock(i, ctx, false),
};
