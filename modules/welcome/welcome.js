'use strict';
// Welkoms- en vertrekberichten met placeholders.
const { PermissionFlagsBits } = require('discord.js');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const logger = require('../core/logger');

/** Vervangt placeholders: {user} {user.name} {user.tag} {user.id} {server} {memberCount} */
function render(template, member) {
  return String(template)
    .replaceAll('{user}', `${member}`)
    .replaceAll('{user.name}', member.user.username)
    .replaceAll('{user.tag}', member.user.tag)
    .replaceAll('{user.id}', member.id)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{memberCount}', String(member.guild.memberCount))
    .replace(/\\n/g, '\n');
}

function build(kind, member, s) {
  const t = i18n.bind(s.language || i18n.DEFAULT);
  const cfg = s[kind];
  const text = render(cfg.message || t(`welcome.default_${kind}`), member);
  return ui.payload(ui.container({
    title: t(`welcome.title_${kind}`, { server: member.guild.name }),
    description: text,
    thumbnail: member.user.displayAvatarURL({ size: 256 }),
    color: kind === 'welcome' ? 'success' : 'error',
    footer: t('welcome.footer', { count: member.guild.memberCount }),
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
