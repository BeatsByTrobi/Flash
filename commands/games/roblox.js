'use strict';
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const roblox = require('../../modules/integrations/roblox');
const { ts, num } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

const userOpt = (o) => o.setName('user').setDescription('Roblox-gebruikersnaam of ID').setRequired(true).setMaxLength(40);
const PRESENCE = ['offline', 'online', 'in_game', 'in_studio', 'invisible'];

function profileButton(id, t) {
  return [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(t('games.roblox.open_profile')).setURL(`https://www.roblox.com/users/${id}/profile`))];
}

module.exports = {
  data: new SlashCommandBuilder().setName('roblox').setDescription('Roblox-informatie.')
    .addSubcommand((s) => s.setName('user').setDescription('Profiel van een speler').addStringOption(userOpt))
    .addSubcommand((s) => s.setName('avatar').setDescription('Avatar en gedragen items').addStringOption(userOpt))
    .addSubcommand((s) => s.setName('inventory').setDescription('Inventory (alleen als die openbaar is)').addStringOption(userOpt)
      .addStringOption((o) => o.setName('category').setDescription('Categorie').addChoices(
        { name: 'limiteds (RAP)', value: 'collectibles' }, ...Object.keys(roblox.ASSET_TYPES).filter((k) => k !== 'bundles').map((k) => ({ name: k, value: k })),
      )))
    .addSubcommand((s) => s.setName('groups').setDescription('Groepen van een speler').addStringOption(userOpt))
    .addSubcommand((s) => s.setName('badges').setDescription('Recente badges').addStringOption(userOpt))
    .addSubcommand((s) => s.setName('game').setDescription('Informatie over een game')
      .addStringOption((o) => o.setName('place').setDescription('Place-ID of game-link').setRequired(true))),
  cooldown: 5,
  async execute(interaction, { t, lang }) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply();
    try {
      if (sub === 'game') {
        const placeId = interaction.options.getString('place').match(/(\d{3,})/)?.[1];
        const g = placeId && await roblox.game(placeId);
        if (!g?.name) return interaction.editReply(ui.error(t('games.roblox.game_not_found')));
        return interaction.editReply(ui.msg({
          title: g.name,
          thumbnail: g.icon || undefined,
          description: ui.clip(g.description || '', 600) || undefined,
          fields: [
            { name: t('games.roblox.creator'), value: `${g.creator?.name || '-'}${g.creator?.hasVerifiedBadge ? ` ${ic('tick')}` : ''}` },
            { name: t('games.roblox.stats'), value: `${ic('user')} ${num(g.playing, lang)} ${t('games.roblox.playing')} • ${ic('eye')} ${num(g.visits, lang)} • ${ic('star')} ${num(g.favoritedCount, lang)}${g.votes ? ` • ${ic('up')} ${num(g.votes.upVotes, lang)} ${ic('down')} ${num(g.votes.downVotes, lang)}` : ''}` },
            { name: t('games.roblox.details'), value: `${t('games.roblox.max_players')}: ${g.maxPlayers} • ${t('games.roblox.genre')}: ${g.genre || '-'}\n${t('games.roblox.created')}: ${ts(g.created, 'D')} • ${t('games.roblox.updated')}: ${ts(g.updated)}` },
          ],
          rows: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(t('games.roblox.open_game')).setURL(`https://www.roblox.com/games/${g.placeId}`))],
        }));
      }

      const id = await roblox.resolveUser(interaction.options.getString('user').trim());
      if (!id) return interaction.editReply(ui.error(t('games.roblox.user_not_found')));

      if (sub === 'user') {
        const p = await roblox.profile(id);
        const u = p.user;
        const pres = p.presence ? t(`games.roblox.presence.${PRESENCE[p.presence.userPresenceType] || 'offline'}`) + (p.presence.lastLocation ? ` • ${p.presence.lastLocation}` : '') : '-';
        return interaction.editReply(ui.msg({
          title: `${u.displayName} (@${u.name})${u.hasVerifiedBadge ? ` ${ic('tick')}` : ''}`,
          thumbnail: p.headshot || undefined,
          description: ui.clip(u.description || '', 800) || undefined,
          fields: [
            { name: 'ID', value: `\`${u.id}\`` },
            { name: t('games.roblox.created'), value: `${ts(u.created, 'D')} (${ts(u.created)})` },
            { name: t('games.roblox.social'), value: `${t('games.roblox.friends')}: **${p.friends ?? '?'}** • ${t('games.roblox.followers')}: **${num(p.followers, lang)}** • ${t('games.roblox.following')}: **${num(p.followings, lang)}**` },
            { name: t('games.roblox.groups'), value: String(p.groupCount ?? '?') },
            { name: t('common.status'), value: pres + (u.isBanned ? `\n${ic('cross')} ${t('games.roblox.banned')}` : '') },
          ],
          rows: profileButton(id, t),
        }));
      }
      if (sub === 'avatar') {
        const a = await roblox.avatar(id);
        return interaction.editReply(ui.msg({
          title: t('games.roblox.avatar_title', { id }),
          image: a.image || undefined,
          fields: [
            { name: t('games.roblox.wearing', { count: a.assets.length }), value: a.assets.slice(0, 20).map((x) => `[${x.name}](https://www.roblox.com/catalog/${x.id}) • ${x.assetType?.name || ''}`).join('\n') || t('common.none') },
            { name: 'Type', value: a.type || '-' },
          ],
          rows: profileButton(id, t),
        }));
      }
      if (sub === 'inventory') {
        const can = await roblox.canViewInventory(id);
        if (can === false) return interaction.editReply(ui.warning(t('games.roblox.inventory_private')));
        const cat = interaction.options.getString('category') || 'collectibles';
        if (cat === 'collectibles') {
          const items = await roblox.collectibles(id);
          const rap = items.reduce((a, i) => a + (i.recentAveragePrice || 0), 0);
          return interaction.editReply(ui.msg({
            title: t('games.roblox.limiteds_title', { count: items.length }),
            description: items.slice(0, 20).map((i) => `• [${i.name}](https://www.roblox.com/catalog/${i.assetId}) — RAP ${num(i.recentAveragePrice, lang)}${i.serialNumber ? ` #${i.serialNumber}` : ''}`).join('\n') || t('common.none'),
            fields: [{ name: t('games.roblox.total_rap'), value: `R$ ${num(rap, lang)}` }],
            rows: profileButton(id, t),
          }));
        }
        const inv = await roblox.inventory(id, cat);
        return interaction.editReply(ui.msg({
          title: t('games.roblox.inventory_title', { category: cat }),
          description: inv.items.map((i) => `• [${i.name}](https://www.roblox.com/catalog/${i.id})`).join('\n') || t('common.none'),
          footer: inv.source === 'opencloud' ? 'Roblox Open Cloud' : undefined,
          rows: profileButton(id, t),
        }));
      }
      if (sub === 'groups') {
        const groups = await roblox.groups(id);
        return interaction.editReply(ui.msg({
          title: t('games.roblox.groups_title', { count: groups.length }),
          description: groups.slice(0, 20).map((g) => `• [${g.group.name}](https://www.roblox.com/groups/${g.group.id}) — ${g.role.name} (${num(g.group.memberCount, lang)} ${t('games.roblox.members')})`).join('\n') || t('common.none'),
          rows: profileButton(id, t),
        }));
      }
      const badges = await roblox.badges(id);
      return interaction.editReply(ui.msg({
        title: t('games.roblox.badges_title'),
        description: badges.slice(0, 20).map((b) => `${ic('trophy')} **${b.name}**${b.awardingUniverse?.name ? ` • ${b.awardingUniverse.name}` : ''}`).join('\n') || t('common.none'),
        rows: profileButton(id, t),
      }));
    } catch (e) {
      return interaction.editReply(ui.error(e.status === 429 ? t('errors.rate_limited') : t('errors.api')));
    }
  },
};
