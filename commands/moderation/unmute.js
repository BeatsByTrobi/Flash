'use strict';
const { PermissionFlagsBits } = require('discord.js');
const untimeout = require('./untimeout');

module.exports = {
  data: untimeout.build('unmute', 'Hef een demping (time-out) op.'),
  userPermissions: [PermissionFlagsBits.ModerateMembers],
  botPermissions: [PermissionFlagsBits.ModerateMembers],
  execute: untimeout.run,
};
