'use strict';
// Helpers voor Components V2. Let op: berichten met de IsComponentsV2-flag mogen geen
// content of embeds bevatten. Alles gaat via containers, tekst-displays en secties.
const {
  ContainerBuilder, TextDisplayBuilder, SectionBuilder, ThumbnailBuilder, SeparatorBuilder,
  SeparatorSpacingSize, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, ActionRowBuilder,
} = require('discord.js');
const config = require('./config');
const { ic } = require('./emojis');

const MAX_TEXT = 3900; // Discord staat in totaal 4000 tekens tekst per bericht toe.

function clip(str, max = MAX_TEXT) {
  str = String(str ?? '');
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

/**
 * Bouwt een container.
 * @param {object} o
 * @param {string} [o.title]
 * @param {string} [o.icon] icoon-sleutel die vóór de titel komt (bijv. 'gear')
 * @param {string} [o.subtitle] kleine grijze regel onder de titel
 * @param {string} [o.description]
 * @param {number|string} [o.color] kleur-int of sleutel uit config.colorInt
 * @param {{name:string,value:string,icon?:string,inline?:boolean}[]} [o.fields]
 *   Velden worden als kopje + quote-blok getoond; inline-velden komen compact naast elkaar
 *   als `Naam: waarde` op één regel.
 * @param {string} [o.thumbnail] url
 * @param {string|string[]} [o.image] url(s) voor een media gallery
 * @param {string} [o.footer]
 * @param {boolean} [o.footerDivider] lijn boven de voettekst
 * @param {ActionRowBuilder[]} [o.rows]
 */
function container(o = {}) {
  const c = new ContainerBuilder();
  const color = typeof o.color === 'number' ? o.color : config.colorInt[o.color || 'primary'];
  if (color !== undefined) c.setAccentColor(color);

  const title = o.title ? `## ${o.icon ? `${ic(o.icon)} ` : ''}${o.title}` : null;
  const head = [title, o.subtitle ? `-# ${o.subtitle}` : null, o.description || null].filter(Boolean).join('\n');
  if (head) {
    if (o.thumbnail) {
      c.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(new TextDisplayBuilder().setContent(clip(head, 3000)))
          .setThumbnailAccessory(new ThumbnailBuilder().setURL(o.thumbnail)),
      );
    } else {
      c.addTextDisplayComponents(new TextDisplayBuilder().setContent(clip(head, 3000)));
    }
  }

  if (o.fields?.length) {
    if (head) c.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
    const text = renderFields(o.fields);
    if (text) c.addTextDisplayComponents(new TextDisplayBuilder().setContent(clip(text, 3000)));
  }

  const images = [].concat(o.image || []).filter(Boolean);
  if (images.length) {
    c.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(...images.slice(0, 10).map((u) => new MediaGalleryItemBuilder().setURL(u))),
    );
  }

  if (o.extra) o.extra(c);

  if (o.rows?.length) {
    c.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
    c.addActionRowComponents(...o.rows);
  }

  if (o.footer) {
    c.addSeparatorComponents(new SeparatorBuilder().setDivider(!!o.footerDivider).setSpacing(SeparatorSpacingSize.Small));
    c.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${clip(o.footer, 500)}`));
  }
  return c;
}

/** Zet velden om naar markdown: `**kop**` met de waarde in een quote-blok. */
function renderFields(fields) {
  const list = fields.filter((f) => f && f.value !== undefined && f.value !== null && f.value !== '');
  const out = [];
  let inline = [];
  const flush = () => {
    if (inline.length) out.push(inline.map((f) => `${f.icon ? `${ic(f.icon)} ` : ''}**${f.name}:** ${f.value}`).join('\n'));
    inline = [];
  };
  for (const f of list) {
    if (f.inline) { inline.push(f); continue; }
    flush();
    // Codeblokken en kleine tekst niet quoten, de rest wel.
    const raw = String(f.value);
    const value = raw.includes('```') ? raw : raw.split('\n').map((l) => (l.startsWith('-# ') ? l : `> ${l}`)).join('\n');
    out.push(`${f.icon ? `${ic(f.icon)} ` : ''}**${f.name}**\n${value}`);
  }
  flush();
  return out.join('\n\n');
}

/** Bouwt een complete message payload met de juiste flags. */
function payload(containers, { ephemeral = false, files, allowedMentions, extraRows } = {}) {
  const list = [].concat(containers);
  if (extraRows) list.push(...extraRows);
  let flags = MessageFlags.IsComponentsV2;
  if (ephemeral) flags |= MessageFlags.Ephemeral;
  const p = { components: list, flags, allowedMentions: allowedMentions ?? { parse: [] } };
  if (files) p.files = files;
  return p;
}

// Snelle meldingen: kleur + passend icoontje vóór de tekst (of vóór de titel als die er is).
const ICONS = { success: 'tick', error: 'cross', warning: 'warn', info: 'info' };
const make = (color) => (text, opts = {}) => {
  const icon = ic(opts.icon || ICONS[color]); // opts.icon vervangt het standaard-icoon
  const hasIcon = (str) => /^(<a?:\w+:\d+>|\p{Extended_Pictographic})/u.test(String(str || '').trim());
  const o = opts.title
    ? { title: hasIcon(opts.title) ? opts.title : `${icon} ${opts.title}`, description: text }
    : { description: hasIcon(text) ? text : `${icon} ${text}` };
  return payload(container({ ...o, color, footer: opts.footer, subtitle: opts.subtitle }), opts);
};

module.exports = {
  container,
  payload,
  clip,
  renderFields,
  ic,
  /** Snel een V2-bericht in één regel: ui.msg({title, description, ...}, {ephemeral}) */
  msg: (o, opts) => payload(container(o), opts),
  success: make('success'),
  error: make('error'),
  warning: make('warning'),
  info: make('info'),
  ActionRowBuilder,
  /** Gebruik als deferReply(ui.EPHEMERAL) */
  EPHEMERAL: { flags: MessageFlags.Ephemeral },
};
