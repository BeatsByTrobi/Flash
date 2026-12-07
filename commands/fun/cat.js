'use strict';
const { SlashCommandBuilder } = require('discord.js');
const { run } = require('./animal');

module.exports = {
  data: new SlashCommandBuilder().setName('cat').setDescription('Een willekeurige kattenfoto.'),
  cooldown: 3,
  execute: (i, ctx) => run(i, ctx, 'cat'),
};
