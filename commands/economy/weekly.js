'use strict';
const { SlashCommandBuilder } = require('discord.js');
const config = require('../../modules/core/config');
const { claim } = require('./daily');

module.exports = {
  data: new SlashCommandBuilder().setName('weekly').setDescription('Claim je wekelijkse beloning.'),
  cooldown: 3,
  execute: (i, ctx) => claim(i, ctx, 'weekly', 7 * 86400, config.economy.weekly),
};
