'use strict';
// Welkoms- en vertrekberichten met placeholders.
const { PermissionFlagsBits } = require('discord.js');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const logger = require('../core/logger');
const { replaceTokens } = require('../core/emojis');

/**
 * Vervangt placeholders: {user} {user.name} {user.tag} {user.id} {server} {memberCount} {ic:naam}
 * en zet "#kanaalnaam" om in een klikbare kanaal-link als dat kanaal bestaat.
 */
function render(template, member) {
  let out = String(template)
    .replaceAll('{user}', `${member}`)
    .replaceAll('{user.name}', member.displayName || member.user.username)
    .replaceAll('{user.tag}', member.user.tag)
    .replaceAll('{user.id}', member.id)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{memberCount}', String(member.guild.memberCount))
    .replace(/\\n/g, '\n');
  out = replaceTokens(out);
  // #regels -> <#id> (alleen hele kanaalnamen die echt bestaan, niet in links of code)
  out = out.replace(/(^|[\s(])#([\p{L}\p{N}_-]{2,100})/gu, (m, pre, name) => {
    const ch = member.guild.channels.cache.find((c) => c.name.toLowerCase() === name.toLowerCase());
    return ch ? `${pre}<#${ch.id}>` : m;
  });
  return out;
}

const toInt = (hex) => (hex && /^#?[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.replace('#', ''), 16) : undefined);

/** Bouwt het welkoms- of vertrekbericht in de stijl: avatar rechts, titel, tekst, regels, voettekst. */
function build(kind, member, s) {
  const t = i18n.bind(s.language || i18n.DEFAULT);
  const cfg = s[kind] || {};
  const title = render(cfg.title || t(`welcome.title_${kind}`, { server: member.guild.name }), member);
  const text = render(cfg.message || t(`welcome.default_${kind}`), member);
  const lines = cfg.lines ? render(cfg.lines, member) : '';
  const footer = render(cfg.footer || t('welcome.default_footer', { server: member.guild.name, count: member.guild.memberCount }), member);
  const image = cfg.imageUrl && /^https:\/\//.test(cfg.imageUrl) ? cfg.imageUrl : undefined;
  return ui.payload(ui.container({
    title,
    description: [text, lines ? `\n${lines}` : ''].join('\n').trim(),
    thumbnail: member.user.displayAvatarURL({ size: 256 }),
    color: toInt(cfg.color) ?? (kind === 'welcome' ? 'primary' : 'error'),
    image,
    footer,
    footerDivider: true,
  }), { allowedMentions: { users: [member.id] } });
}

async function sendTo(kind, member, s) {
  const channel = member.guild.channels.cache.get(s[kind].channelId);
  if (!channel?.isTextBased()) return;
  if (!channel.permissionsFor(member.guild.members.me)?.has(PermissionFlagsBits.SendMessages)) return;
  await channel.send(build(kind, member, s));
}

async function onJoin(member) {
  const s = await settings.get(member.guild.id);
  if (s.welcome.autoRoles?.length && member.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
    const roles = s.welcome.autoRoles.filter((id) => {
      const r = member.guild.roles.cache.get(id);
      return r && r.position < member.guild.members.me.roles.highest.position && !r.managed;
    });
    if (roles.length) await member.roles.add(roles, 'Autorole').catch((e) => logger.debug('Autorole mislukt:', e.message));
  }
  if (s.welcome.enabled && s.welcome.channelId) await sendTo('welcome', member, s);
}

async function onLeave(member) {
  const s = await settings.get(member.guild.id);
  if (s.leave.enabled && s.leave.channelId) await sendTo('leave', member, s);
}

module.exports = { onJoin, onLeave, build, render };
