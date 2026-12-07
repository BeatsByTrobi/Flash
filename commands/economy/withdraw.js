'use strict';
const { move, build } = require('./deposit');

module.exports = {
  data: build('withdraw', 'Haal geld van de bank.'),
  cooldown: 3,
  execute: (i, ctx) => move(i, ctx, 'withdraw'),
};
