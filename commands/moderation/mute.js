'use strict';
// /mod mute gebruikt de native Discord time-out (betrouwbaarder dan een mute-rol).
const { PermissionFlagsBits } = require('discord.js');
const timeout = require('./timeout');

module.exports = {
  data: timeout.build('mute', 'Demp een lid (Discord time-out).'),
  userPermissions: [PermissionFlagsBits.ModerateMembers],
  botPermissions: [PermissionFlagsBits.ModerateMembers],
  execute: (i, ctx) => timeout.run(i, ctx, 'mute'),
};
