'use strict';
// Help bouwt zichzelf op uit de mappenstructuur commands/<categorie>/. Een nieuw command
// (of een nieuwe map) verschijnt automatisch, zonder code aan te passen.
const { SlashCommandBuilder, StringSelectMenuBuilder, ActionRowBuilder, PermissionsBitField } = require('discord.js');
const ui = require('../../modules/core/ui');
const i18n = require('../../modules/core/i18n');
const { ic } = require('../../modules/core/emojis');


function categories(client) {
  const map = new Map();
  for (const cmd of client.commands.values()) {
    if (!map.has(cmd.category)) map.set(cmd.category, []);
    map.get(cmd.category).push(cmd);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

const catName = (t, cat) => {
  const v = t(`categories.${cat}.name`);
  return v === `categories.${cat}.name` ? cat.charAt(0).toUpperCase() + cat.slice(1) : v;
};
const catEmoji = (t, cat) => {
  const v = t(`categories.${cat}.emoji`);
  return v === `categories.${cat}.emoji` ? ic('folder') : v;
};

/** Beschrijving in de juiste taal: locale -> fallback naar de builder. */
function describe(t, json, path) {
  const d = i18n.locales.get(t.lang)?.commandDescriptions?.[path] || i18n.locales.get(i18n.DEFAULT)?.commandDescriptions?.[path];
  return d || json.description;
}

/** Zet een command om in regels, inclusief subcommands. */
function commandLines(t, cmd, ids) {
  const json = cmd.data.toJSON();
  const id = ids.get(json.name);
  const mention = (path) => (id ? `</${path}:${id}>` : `\`/${path}\``);
  const subs = (json.options || []).filter((o) => o.type === 1 || o.type === 2);
  // Elk command op een eigen regel met de beschrijving klein en grijs eronder.
  const line = (path, node) => `${mention(path)}\n-# ${describe(t, node, path)}`;
  if (!subs.length) return [line(json.name, json)];
  const lines = [];
  for (const s of subs) {
    if (s.type === 2) {
      for (const ss of s.options || []) lines.push(line(`${json.name} ${s.name} ${ss.name}`, ss));
    } else {
      lines.push(line(`${json.name} ${s.name}`, s));
    }
  }
  return lines;
}

async function commandIds(client) {
  const ids = new Map();
  const cmds = client.application.commands.cache.size ? client.application.commands.cache : await client.application.commands.fetch().catch(() => null);
  cmds?.forEach((c) => ids.set(c.name, c.id));
  return ids;
}

function menu(t, client, selected) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId('help-cat')
    .setPlaceholder(t('help.placeholder'))
    .addOptions([
      { label: t('help.home'), value: '__home', emoji: ic('crown'), default: !selected },
      ...categories(client).slice(0, 24).map(([cat, cmds]) => ({
        label: catName(t, cat), value: cat, emoji: catEmoji(t, cat), default: selected === cat,
        description: t('help.count', { count: cmds.length }),
      })),
    ]));
}

async function page(t, client, cat) {
  const cats = categories(client);
  if (!cat || cat === '__home') {
    return ui.container({
      title: t('help.title', { name: client.user.username }),
      icon: 'info',
      thumbnail: client.user.displayAvatarURL({ size: 256 }),
      description: t('help.description', { count: client.commands.size }),
      fields: [{ name: t('help.categories'), icon: 'folder', value: cats.map(([c, cmds]) => `${catEmoji(t, c)} **${catName(t, c)}** \`${cmds.length}\``).join('\n') }],
      rows: [menu(t, client, null)],
      footer: t('help.footer'),
    });
  }
  const entry = cats.find(([c]) => c === cat);
  const ids = await commandIds(client);
  const lines = (entry?.[1] || []).sort((a, b) => a.data.name.localeCompare(b.data.name)).flatMap((c) => commandLines(t, c, ids));
  return ui.container({
    title: `${catEmoji(t, cat)} ${catName(t, cat)}`,
    subtitle: t('help.count', { count: entry?.[1]?.length || 0 }),
    description: ui.clip(lines.join('\n'), 3500),
    rows: [menu(t, client, cat)],
    footer: t('help.footer'),
  });
}

module.exports = {
  data: new SlashCommandBuilder().setName('help').setDescription('Overzicht van alle commands.')
    .addStringOption((o) => o.setName('command').setDescription('Info over één command').setAutocomplete(true)),
  cooldown: 3,
  dmAllowed: true,
  async execute(interaction, { t }) {
    const name = interaction.options.getString('command');
    if (name) {
      const cmd = interaction.client.commands.get(name);
      if (!cmd) return interaction.reply(ui.error(t('help.not_found'), { ephemeral: true }));
      const ids = await commandIds(interaction.client);
      return interaction.reply(ui.msg({
        title: `/${cmd.data.name}`,
        icon: 'search',
        description: commandLines(t, cmd, ids).join('\n'),
        fields: [
          { name: t('help.category'), value: `${catEmoji(t, cmd.category)} ${catName(t, cmd.category)}`, inline: true },
          { name: t('help.cooldown'), value: `\`${cmd.cooldown ?? 3}s\``, inline: true },
          cmd.userPermissions?.length ? { name: t('help.permissions'), value: new PermissionsBitField(cmd.userPermissions).toArray().map((p) => `\`${p}\``).join(' '), inline: true } : null,
        ],
      }));
    }
    return interaction.reply(ui.payload(await page(t, interaction.client, null)));
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused().toLowerCase();
    const list = [...interaction.client.commands.keys()].filter((n) => n.includes(q)).slice(0, 25);
    return interaction.respond(list.map((n) => ({ name: `/${n}`, value: n })));
  },
  components: {
    'help-cat': async (interaction, { t }) => {
      // Iedereen mag door het menu bladeren; het bericht wordt bijgewerkt.
      const c = await page(t, interaction.client, interaction.values[0]);
      return interaction.update({ components: [c] });
    },
  },
};
