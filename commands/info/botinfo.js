'use strict';
const { SlashCommandBuilder, version: djsVersion } = require('discord.js');
const os = require('node:os');
const ui = require('../../modules/core/ui');
const { formatDuration, num } = require('../../modules/core/utils');
const shardStats = require('../../modules/core/shardStats');
const config = require('../../modules/core/config');
const { bar } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

const mb = (b) => `${(b / 1024 / 1024).toFixed(1)} MB`;

module.exports = {
  data: new SlashCommandBuilder().setName('botinfo').setDescription('Informatie over de bot, shards en systeem.'),
  cooldown: 5,
  dmAllowed: true,
  async execute(interaction, { t, lang }) {
    await interaction.deferReply();
    const client = interaction.client;
    const mem = process.memoryUsage();
    const shardId = interaction.guild?.shardId ?? client.shard?.ids?.[0] ?? 0;
    const totals = await shardStats.totals().catch(() => null);
    const shardCount = client.shard?.count ?? 1;
    const online = totals?.shards?.length || 1;
    const commands = client.commands.size;
    const categories = new Set(client.commands.map((c) => c.category)).size;

    // Shards als compacte tabel in een codeblok.
    const shardLines = (totals?.shards || []).slice(0, 20)
      .map((s) => `${s.shardId === shardId ? '>' : ' '} #${String(s.shardId).padEnd(3)} m${s.machineId}  ${String(s.guilds).padStart(5)} srv  ${String(s.ping).padStart(4)}ms  ${mb(s.memory).padStart(9)}`)
      .join('\n');
    const used = os.totalmem() - os.freemem();

    await interaction.editReply(ui.msg({
      title: t('info.botinfo.title', { name: client.user.username }),
      icon: 'bot',
      subtitle: `${ic('green')} ${t('info.botinfo.uptime')}: ${formatDuration(client.uptime, t)}`,
      thumbnail: client.user.displayAvatarURL({ size: 256 }),
      fields: [
        { name: t('info.botinfo.general'), icon: 'info', value: [
          `${ic('folder')} ${t('info.botinfo.servers')}: **${num(totals?.guilds || client.guilds.cache.size, lang)}**`,
          `${ic('user')} ${t('info.botinfo.users')}: **${num(totals?.members || 0, lang)}**`,
          `${ic('code')} ${t('info.botinfo.commands')}: **${commands}** *(${categories} ${t("info.botinfo.categories")})*`,
          `${ic('music')} ${t('info.botinfo.players')}: **${totals?.players ?? client.lavalink?.players?.size ?? 0}**`,
          // Custom bots tonen het Flash-netwerk waar ze bij horen; Flash telt het netwerk al mee.
          totals?.network && (config.customBot || totals.network.bots > 1)
            ? `${ic('globe')} ${t('custombots.network_line', { servers: num(totals.network.guilds, lang), users: num(totals.network.members, lang), bots: totals.network.bots })}` : null,
        ].filter(Boolean).join('\n') },
        { name: t('info.botinfo.sharding'), icon: 'compass', value: [
          `${t('info.botinfo.this_shard')}: **#${shardId}** • \`${client.ws.ping}ms\``,
          `${t('info.botinfo.shards_online')}: **${online}/${shardCount}**`,
          `${t('info.botinfo.machine')}: **${config.sharding?.machineId ?? 0}/${(config.sharding?.totalMachines ?? 1) - 1}** • ${t('info.botinfo.per_shard')}: **${config.sharding?.serversPerShard ?? 100}**`,
        ].join('\n') },
        { name: t('info.botinfo.system'), icon: 'gear', value: [
          `Node.js \`${process.version}\` • discord.js \`v${djsVersion}\``,
          `${t('info.botinfo.ram_process')}: **${mb(mem.rss)}** *(heap ${mb(mem.heapUsed)} / ${mb(mem.heapTotal)})*`,
          `${t('info.botinfo.ram_total')}: **${mb(totals?.memory || mem.rss)}**`,
          `${t('info.botinfo.ram_system')}: \`${bar(used, os.totalmem(), 12)}\` **${mb(used)}** / ${mb(os.totalmem())}`,
          `CPU: **${os.cpus()[0]?.model?.trim() || '?'}** (${os.cpus().length}x) • load \`${os.loadavg()[0].toFixed(2)}\``,
          `${t('info.botinfo.platform')}: \`${os.platform()} ${os.arch()}\``,
        ].join('\n') },
        shardLines ? { name: t('info.botinfo.shard_list'), icon: 'list', value: `\`\`\`\n${shardLines}\n\`\`\`` } : null,
      ],
      footer: t('info.botinfo.footer', { id: client.user.id }) + (config.customBot ? ` • ${t('custombots.powered')}` : ''),
    }));
  },
};
