'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Toont de latency van de bot.'),
  cooldown: 3,
  dmAllowed: true,
  async execute(interaction, { t }) {
    const start = Date.now();
    await interaction.deferReply();
    const rt = Date.now() - start;
    const mongoose = require('mongoose');
    const dbStart = Date.now();
    await mongoose.connection.db.admin().ping().catch(() => null);
    const db = Date.now() - dbStart;
    // Kleur en bolletje op basis van de WebSocket-ping.
    const ws = interaction.client.ws.ping;
    const dot = (ms) => ic(ms < 150 ? 'green' : ms < 400 ? 'yellow' : 'red');
    await interaction.editReply(ui.msg({
      title: 'Pong!',
      icon: 'warn',
      color: ws < 150 ? 'success' : ws < 400 ? 'warning' : 'error',
      description: [
        `${dot(ws)} **${t('info.ping.ws')}** \`${ws}ms\``,
        `${dot(rt)} **${t('info.ping.roundtrip')}** \`${rt}ms\``,
        `${dot(db)} **${t('info.ping.database')}** \`${db}ms\``,
      ].join('\n'),
      footer: `${t('info.shard')} #${interaction.guild?.shardId ?? 0}`,
    }));
  },
};
