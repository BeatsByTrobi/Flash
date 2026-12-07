'use strict';
// Genereert een zelfstandig HTML-transcript van een ticketkanaal (zonder externe libraries).
const { AttachmentBuilder } = require('discord.js');
const config = require('../core/config');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Eenvoudige markdown: vet, cursief, code, codeblokken, links en mentions. */
function md(text, guild) {
  let s = esc(text);
  s = s.replace(/```(?:\w+\n)?([\s\S]*?)```/g, '<pre>$1</pre>');
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  s = s.replace(/__(.+?)__/g, '<u>$1</u>');
  s = s.replace(/\*(.+?)\*/g, '<i>$1</i>');
  s = s.replace(/~~(.+?)~~/g, '<s>$1</s>');
  s = s.replace(/&lt;@!?(\d+)&gt;/g, (m, id) => `<span class="mention">@${esc(guild.members.cache.get(id)?.displayName || guild.client.users.cache.get(id)?.username || id)}</span>`);
  s = s.replace(/&lt;@&amp;(\d+)&gt;/g, (m, id) => `<span class="mention">@${esc(guild.roles.cache.get(id)?.name || id)}</span>`);
  s = s.replace(/&lt;#(\d+)&gt;/g, (m, id) => `<span class="mention">#${esc(guild.channels.cache.get(id)?.name || id)}</span>`);
  s = s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return s.replace(/\n/g, '<br>');
}

/** Haalt tekst uit Components V2 (TextDisplay) en klassieke embeds. */
function componentText(components) {
  const out = [];
  const walk = (c) => {
    if (!c) return;
    if (c.content) out.push(c.content);
    if (c.components) c.components.forEach(walk);
    if (c.accessory) walk(c.accessory);
  };
  (components || []).forEach((c) => walk(c.toJSON ? c.toJSON() : c));
  return out.join('\n');
}

async function fetchAll(channel, limit) {
  const all = [];
  let before;
  while (all.length < limit) {
    const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch?.size) break;
    all.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  return all.reverse();
}

async function generate(channel, ticket, t) {
  const guild = channel.guild;
  const messages = await fetchAll(channel, config.tickets?.transcriptMessageLimit || 5000);
  const rows = messages.map((m) => {
    const embeds = m.embeds.map((e) => `<div class="embed"${e.hexColor ? ` style="border-color:${esc(e.hexColor)}"` : ''}>${e.title ? `<b>${esc(e.title)}</b><br>` : ''}${e.description ? md(e.description, guild) : ''}${e.fields.map((f) => `<div><b>${esc(f.name)}</b><br>${md(f.value, guild)}</div>`).join('')}</div>`).join('');
    const v2 = componentText(m.components);
    const files = m.attachments.map((a) => (a.contentType?.startsWith('image/')
      ? `<a href="${esc(a.url)}" target="_blank"><img class="att" src="${esc(a.url)}" alt="${esc(a.name)}"></a>`
      : `<a class="file" href="${esc(a.url)}" target="_blank">📎 ${esc(a.name)}</a>`)).join('');
    return `<div class="msg"><img class="av" src="${esc(m.author.displayAvatarURL({ size: 64, extension: 'png' }))}" alt=""><div class="body"><div class="head"><span class="name"${m.member?.displayHexColor && m.member.displayHexColor !== '#000000' ? ` style="color:${m.member.displayHexColor}"` : ''}>${esc(m.member?.displayName || m.author.username)}</span>${m.author.bot ? '<span class="bot">BOT</span>' : ''}<span class="time">${esc(new Date(m.createdTimestamp).toLocaleString(t.lang === 'nl' ? 'nl-NL' : 'en-GB'))}</span></div>${m.content ? `<div class="content">${md(m.content, guild)}</div>` : ''}${v2 ? `<div class="embed">${md(v2, guild)}</div>` : ''}${embeds}${files}</div></div>`;
  }).join('\n');

  const html = `<!DOCTYPE html><html lang="${esc(t.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t('tickets.transcript.title', { number: ticket.number }))} - ${esc(guild.name)}</title>
<style>
body{background:#313338;color:#dbdee1;font-family:"gg sans","Segoe UI",Helvetica,Arial,sans-serif;margin:0}
header{background:#2b2d31;padding:20px 24px;border-bottom:1px solid #1e1f22;display:flex;gap:16px;align-items:center}
header img{width:64px;height:64px;border-radius:50%}header h1{margin:0;font-size:20px;color:#fff}header p{margin:4px 0 0;color:#b5bac1;font-size:14px}
main{padding:16px 24px}.msg{display:flex;gap:14px;padding:6px 0}.av{width:40px;height:40px;border-radius:50%;flex-shrink:0}
.head{display:flex;gap:8px;align-items:baseline}.name{font-weight:600;color:#f2f3f5}.time{font-size:12px;color:#949ba4}
.bot{background:#5865f2;color:#fff;font-size:10px;padding:1px 4px;border-radius:3px}
.content{line-height:1.4;word-wrap:break-word}.embed{border-left:4px solid #5865f2;background:#2b2d31;padding:8px 12px;border-radius:4px;margin-top:4px;max-width:600px}
.att{max-width:400px;max-height:300px;border-radius:6px;margin-top:6px;display:block}.file{display:inline-block;margin-top:6px;color:#00a8fc}
.mention{background:rgba(88,101,242,.3);color:#c9cdfb;padding:0 2px;border-radius:3px}
pre,code{background:#1e1f22;border-radius:4px;padding:2px 4px;font-family:Consolas,monospace}pre{padding:8px;white-space:pre-wrap}a{color:#00a8fc}
footer{padding:16px 24px;color:#949ba4;font-size:12px;border-top:1px solid #1e1f22}
</style></head><body>
<header>${guild.iconURL() ? `<img src="${esc(guild.iconURL({ size: 128, extension: 'png' }))}" alt="">` : ''}<div><h1>${esc(guild.name)} • #${esc(channel.name)}</h1>
<p>${esc(t('tickets.transcript.meta', { number: ticket.number, count: messages.length }))}</p></div></header>
<main>${rows || `<p>${esc(t('common.none'))}</p>`}</main>
<footer>${esc(t('tickets.transcript.generated', { date: new Date().toLocaleString(t.lang === 'nl' ? 'nl-NL' : 'en-GB') }))}</footer>
</body></html>`;

  return new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: `ticket-${ticket.number}-${channel.name}.html` });
}

module.exports = { generate };
