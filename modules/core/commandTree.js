'use strict';
// Groepeert alle commands per categorie in één slash command met subcommands, bijv.
//   commands/moderation/ban.js      -> /mod ban
//   commands/economy/balance.js     -> /eco balance
//   commands/config/automod.js      -> /config automod setup   (had al subcommands: wordt een groep)
//   commands/leveling/leveling.js   -> /level setup            ("hoist": subcommands direct onder de categorie)
// De commands zelf blijven ongewijzigd: bij uitvoeren worden de opties teruggezet naar de vorm die
// het command verwacht (zie route()), dus getSubcommand(), getString() enz. werken zoals altijd.
//
// Discord staat maar twee niveaus toe (groep > subcommand). Een command dat zelf al groepen had,
// krijgt "platte" namen: /config automod words-add in plaats van /automod words add.
const { CommandInteractionOptionResolver, ApplicationCommandOptionType: T, PermissionsBitField } = require('discord.js');

/** Map: map in commands/ -> naam van het slash command. Mappen die hier niet staan blijven los. */
const GROUPS = {
  info: 'info',
  moderation: 'mod',
  config: 'config',
  community: 'community',
  economy: 'eco',
  rpg: 'rpg',
  fun: 'fun',
  utility: 'utility',
  music: 'music',
  games: 'game',
  leveling: 'level',
  search: 'search',
  tickets: 'ticket',
  radio: 'radio',
  partners: 'partner',
  monitoring: 'monitor',
  owner: 'owner',
};

/**
 * Commands waarvan de subcommands direct onder de categorie komen (geen extra laag).
 * Alleen voor commands die zelf uit subcommands bestaan.
 */
const HOIST = new Set(['search', 'levels', 'leveling', 'greet', 'ticket', 'radio', 'partner', 'monitor']);

/** Commands die altijd een eigen slash command houden (bijv. /help, dat overal genoemd wordt). */
const STANDALONE = new Set(['help']);

const isSub = (o) => o.type === T.Subcommand || o.type === T.SubcommandGroup;

/**
 * Bouwt de JSON voor Discord en de routeringstabel.
 * @param {import('discord.js').Collection} commands
 * @param {(json:object, path:string[])=>object} localize
 */
function build(commands, localize) {
  const top = new Map(); // naam -> { json, routes: Map, members: [] }
  const standalone = new Map(); // naam -> cmd
  const json = [];

  for (const cmd of commands.values()) {
    const data = localize(cmd.data.toJSON());
    const groupName = STANDALONE.has(data.name) ? null : GROUPS[cmd.category];
    cmd.topName = groupName || data.name;
    if (!groupName) {
      if (data.contexts === undefined && !cmd.dmAllowed) data.contexts = [0];
      standalone.set(data.name, cmd);
      json.push(data);
      cmd.paths = leafPaths(data, [data.name]);
      continue;
    }
    let g = top.get(groupName);
    if (!g) {
      g = { json: { name: groupName, description: groupName, type: 1, options: [] }, routes: new Map(), members: [] };
      top.set(groupName, g);
    }
    g.members.push({ cmd, data });
    const opts = data.options || [];
    const base = { name: data.name, description: data.description, description_localizations: data.description_localizations };

    if (HOIST.has(data.name) && opts.length && opts.every(isSub)) {
      for (const o of opts) {
        g.json.options.push(o);
        g.routes.set(o.name, { cmd, mode: 'hoist' });
      }
      cmd.paths = leafPaths({ options: opts }, [groupName]);
    } else if (!opts.some(isSub)) {
      g.json.options.push({ ...base, type: T.Subcommand, options: opts });
      g.routes.set(data.name, { cmd, mode: 'sub' });
      cmd.paths = [{ path: `${groupName} ${data.name}`, node: data }];
    } else if (!opts.some((o) => o.type === T.SubcommandGroup)) {
      g.json.options.push({ ...base, type: T.SubcommandGroup, options: opts });
      g.routes.set(data.name, { cmd, mode: 'group' });
      cmd.paths = leafPaths({ options: opts }, [groupName, data.name]);
    } else {
      // Groepen in groepen kan niet: "words add" wordt "words-add".
      const flat = new Map();
      const leaves = [];
      for (const o of opts) {
        if (o.type === T.Subcommand) { leaves.push(o); flat.set(o.name, { sub: o.name }); continue; }
        for (const s of o.options || []) {
          const name = `${o.name}-${s.name}`.slice(0, 32);
          leaves.push({ ...s, name });
          flat.set(name, { group: o.name, sub: s.name });
        }
      }
      g.json.options.push({ ...base, type: T.SubcommandGroup, options: leaves });
      g.routes.set(data.name, { cmd, mode: 'flat', flat });
      cmd.paths = leaves.map((l) => ({ path: `${groupName} ${data.name} ${l.name}`, node: l }));
    }
  }

  for (const [name, g] of top) {
    const members = g.members;
    // Rechten: alleen verbergen als élk onderdeel dezelfde rechten vraagt (bijv. alles Server beheren).
    // Anders zichtbaar voor iedereen; de bot controleert de rechten per subcommand bij het uitvoeren.
    const perms = members.map((m) => m.data.default_member_permissions);
    if (perms.every((p) => p !== undefined && p !== null)) {
      const common = perms.reduce((a, p) => a & BigInt(p), BigInt(perms[0]));
      if (common !== 0n && perms.every((p) => BigInt(p) === common)) g.json.default_member_permissions = String(common);
    }
    if (!members.every((m) => m.cmd.dmAllowed)) g.json.contexts = [0];
    json.push(localize(g.json, true));
  }

  return { json, top, standalone };
}

/** Alle eindpunten van een command als { path, node } (voor /help en command-mentions). */
function leafPaths(node, prefix) {
  const out = [];
  for (const o of node.options || []) {
    if (o.type === T.SubcommandGroup) out.push(...leafPaths(o, [...prefix, o.name]));
    else if (o.type === T.Subcommand) out.push({ path: [...prefix, o.name].join(' '), node: o });
  }
  if (!out.length) out.push({ path: prefix.join(' '), node });
  return out;
}

/**
 * Zoekt het echte command bij een interactie en zet de opties terug naar de oorspronkelijke vorm.
 * @returns {object|null} het command
 */
function route(tree, interaction) {
  const solo = tree.standalone.get(interaction.commandName);
  if (solo) return solo;
  const g = tree.top.get(interaction.commandName);
  if (!g) return null;
  const first = interaction.options.data[0];
  const r = first && g.routes.get(first.name);
  if (!r) return null;
  if (r.mode === 'hoist') return r.cmd;

  let data;
  if (r.mode === 'sub' || r.mode === 'group') {
    data = [...(first.options || [])];
  } else {
    const leaf = first.options?.[0];
    const orig = leaf && r.flat.get(leaf.name);
    if (!orig) return null;
    data = orig.group
      ? [{ name: orig.group, type: T.SubcommandGroup, options: [{ ...leaf, name: orig.sub }] }]
      : [{ ...leaf, name: orig.sub }];
  }
  const options = new CommandInteractionOptionResolver(interaction.client, data, interaction.options.resolved);
  Object.defineProperty(interaction, 'options', { value: options, configurable: true, writable: true });
  return r.cmd;
}

/** Rechten die een command vraagt (userPermissions, anders de standaardrechten van het command). */
function requiredPermissions(cmd) {
  if (cmd.userPermissions?.length) return cmd.userPermissions;
  const p = cmd.data.default_member_permissions ?? cmd.data.toJSON?.().default_member_permissions;
  return p ? [new PermissionsBitField(BigInt(p)).bitfield] : null;
}

module.exports = { build, route, requiredPermissions, GROUPS, HOIST, STANDALONE };
