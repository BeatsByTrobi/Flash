'use strict';
// Alleen voor bot-eigenaren (config.owners): alle servers van de bot bekijken (over alle shards) en er een verlaten.
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const { num, escapeMd } = require('../../modules/core/utils');

const PER_PAGE = 15;

/** Voert fn uit op elke shard (of alleen lokaal zonder sharding) en voegt de resultaten samen. */
async function onShards(client, fn, context) {
  if (!client.shard) return [await fn(client, context)];
  return client.shard.broadcastEval(fn, { context });
}

module.exports = {
  data: new SlashCommandBuilder().setName('servers').setDescription('Servers van de bot bekijken en beheren (alleen bot-eigenaren).')
    .addSubcommand((s) => s.setName('list').setDescription('Alle servers, gesorteerd op leden')
      .addIntegerOption((o) => o.setName('page').setDescription('Pagina').setMinValue(1)))
    .addSubcommand((s) => s.setName('info').setDescription('Details van één server')
      .addStringOption((o) => o.setName('id').setDescription('Server-ID').setRequired(true)))
    .addSubcommand((s) => s.setName('leave').setDescription('Laat de bot een server verlaten')
      .addStringOption((o) => o.setName('id').setDescription('Server-ID').setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  ownerOnly: true,
  dmAllowed: true,
  cooldown: 2,
  async execute(interaction, { t, lang }) {
    const sub = interaction.options.getSubcommand();
    const client = interaction.client;
    await interaction.deferReply(ui.EPHEMERAL);

    if (sub === 'list') {
      const all = (await onShards(client, (c) => c.guilds.cache.map((g) => ({ id: g.id, name: g.name, members: g.memberCount, shard: g.shardId }))))
        .flat().sort((a, b) => b.members - a.members);
      const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
      const page = Math.min(interaction.options.getInteger('page') || 1, pages);
      const lines = all.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((g, i) =>
        `\`${String((page - 1) * PER_PAGE + i + 1).padStart(3)}\` **${escapeMd(g.name)}** • ${num(g.members, lang)} ${t('owner.members')} • #${g.shard}\n-# ${g.id}`);
      return interaction.editReply(ui.msg({
        title: t('owner.list_title'),
        icon: 'server',
        subtitle: t('owner.totals', { servers: num(all.length, lang), members: num(all.reduce((a, g) => a + g.members, 0), lang) }),
        description: lines.join('\n') || t('common.none'),
        footer: t('owner.page', { page, pages }),
      }));
    }

    const id = interaction.options.getString('id').trim();
    if (!/^\d{17,20}$/.test(id)) return interaction.editReply(ui.error(t('owner.not_found')));

    if (sub === 'info') {
      const g = (await onShards(client, (c, { id }) => {
        const g = c.guilds.cache.get(id);
        return g && {
          id: g.id, name: g.name, members: g.memberCount, shard: g.shardId, ownerId: g.ownerId,
          channels: g.channels.cache.size, roles: g.roles.cache.size, boosts: g.premiumSubscriptionCount || 0,
          created: g.createdTimestamp, joined: g.joinedTimestamp, locale: g.preferredLocale, icon: g.iconURL({ size: 256 }),
        };
      }, { id })).find(Boolean);
      if (!g) return interaction.editReply(ui.error(t('owner.not_found')));
      const d = (ms) => `<t:${Math.floor(ms / 1000)}:f>`;
      return interaction.editReply(ui.msg({
        title: escapeMd(g.name),
        icon: 'server',
        thumbnail: g.icon || undefined,
        fields: [
          { name: 'ID', value: `\`${g.id}\``, inline: true },
          { name: t('owner.owner'), value: `<@${g.ownerId}> (\`${g.ownerId}\`)`, inline: true },
          { name: t('owner.members'), value: num(g.members, lang), inline: true },
          { name: t('owner.channels_roles'), value: `${g.channels} / ${g.roles}`, inline: true },
          { name: 'Boosts', value: String(g.boosts), inline: true },
          { name: 'Shard', value: `#${g.shard}`, inline: true },
          { name: t('owner.locale'), value: g.locale, inline: true },
          { name: t('owner.created'), value: d(g.created), inline: true },
          { name: t('owner.joined'), value: d(g.joined), inline: true },
        ],
      }));
    }

    // leave
    const name = (await onShards(client, async (c, { id }) => {
      const g = c.guilds.cache.get(id);
      if (!g) return null;
      await g.leave();
      return g.name;
    }, { id })).find(Boolean);
    if (!name) return interaction.editReply(ui.error(t('owner.not_found')));
    return interaction.editReply(ui.success(t('owner.left', { name: escapeMd(name) })));
  },
};
