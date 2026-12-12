'use strict';
// Laadt alle commands uit commands/<categorie>/<command>.js, past vertalingen van
// beschrijvingen toe en voert commands uit met permissie-, cooldown- en foutafhandeling.
const fs = require('node:fs');
const path = require('node:path');
const { Collection, PermissionsBitField } = require('discord.js');
const i18n = require('./i18n');
const config = require('./config');
const logger = require('./logger');
const ui = require('./ui');
const settings = require('./guildSettings');
const commandTree = require('./commandTree');

const COMMANDS_DIR = path.join(__dirname, '..', '..', 'commands');

/** Leest de mappenstructuur. Elke map is een categorie. */
function loadCommands() {
  const commands = new Collection();
  if (!fs.existsSync(COMMANDS_DIR)) return commands;
  for (const category of fs.readdirSync(COMMANDS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const dir = path.join(COMMANDS_DIR, category.name);
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
      const full = path.join(dir, file);
      try {
        delete require.cache[require.resolve(full)];
        const cmd = require(full);
        if (!cmd?.data?.name || typeof cmd.execute !== 'function') {
          logger.warn(`Command ${category.name}/${file} mist "data" of "execute" en wordt overgeslagen.`);
          continue;
        }
        cmd.category = category.name;
        cmd.file = full;
        // Sleutel per categorie: dezelfde naam mag in twee categorieën (bijv. /search en /eco search).
        commands.set(`${category.name}/${cmd.data.name}`, cmd);
      } catch (e) {
        logger.error(`Kon command ${category.name}/${file} niet laden:`, e);
      }
    }
  }
  return commands;
}

/** Zet de beschrijvingen uit de locale-bestanden op de command-JSON (incl. Discord-localizations). */
function localize(json) {
  const langs = i18n.available();
  const pathKey = (parts) => parts.join(' ');

  const apply = (node, parts) => {
    const key = pathKey(parts);
    const def = i18n.raw(i18n.DEFAULT, 'commandDescriptions')?.[key];
    if (def) node.description = String(def).slice(0, 100);
    const loc = {};
    for (const l of langs) {
      const d = i18n.locales.get(l.code)?.commandDescriptions?.[key];
      if (!d || l.code === i18n.DEFAULT) continue;
      for (const dl of l.discordLocales) loc[dl] = String(d).slice(0, 100);
    }
    if (Object.keys(loc).length) node.description_localizations = { ...(node.description_localizations || {}), ...loc };
    for (const opt of node.options || []) {
      // type 1 = subcommand, 2 = subcommand group
      if (opt.type === 1 || opt.type === 2) apply(opt, [...parts, opt.name]);
      else apply(opt, [...parts, opt.name]);
    }
  };
  apply(json, [json.name]);
  return json;
}

/** De command-boom (categorieën met subcommands), één keer per set commands opgebouwd. */
function tree(commands) {
  if (!commands._tree) Object.defineProperty(commands, '_tree', { value: commandTree.build(commands, localize), configurable: true });
  return commands._tree;
}

function toJSON(commands) {
  return tree(commands).json;
}

const cooldowns = new Collection();

function permissionNames(t, bits) {
  return new PermissionsBitField(bits).toArray().map((p) => t(`permissions.${p}`) === `permissions.${p}` ? p : t(`permissions.${p}`)).join(', ');
}

async function buildContext(interaction) {
  const lang = await settings.language(interaction.guildId);
  return {
    client: interaction.client,
    lang,
    t: i18n.bind(lang),
    config,
    guildSettings: interaction.guildId ? await settings.get(interaction.guildId) : null,
  };
}

async function safeReply(interaction, payload) {
  try {
    if (interaction.deferred || interaction.replied) return await interaction.followUp(payload);
    return await interaction.reply(payload);
  } catch (e) {
    logger.debug('Kon niet antwoorden op interactie:', e.message);
  }
}

async function handleCommand(interaction) {
  const cmd = commandTree.route(tree(interaction.client.commands), interaction);
  if (cmd) await runCommand(cmd, interaction);
}

/** Voert een command uit met alle controles. Ook gebruikt door prefix-commands (met een nagebootste interactie). */
async function runCommand(cmd, interaction) {
  const ctx = await buildContext(interaction);
  const { t } = ctx;

  if (!interaction.inGuild() && !cmd.dmAllowed) return safeReply(interaction, ui.error(t('errors.guild_only'), { ephemeral: true }));
  if (cmd.ownerOnly && !config.owners.includes(interaction.user.id)) return safeReply(interaction, ui.error(t('errors.owner_only'), { ephemeral: true }));

  if (interaction.inGuild() && !cmd.ownerOnly) {
    // Per subcommand controleren: Discord kan binnen één categorie-command niet per subcommand verbergen.
    const needed = commandTree.requiredPermissions(cmd);
    if (needed && !interaction.memberPermissions?.has(needed)) {
      return safeReply(interaction, ui.error(t('errors.user_permissions', { perms: permissionNames(t, needed) }), { ephemeral: true }));
    }
    if (cmd.botPermissions?.length && !interaction.appPermissions?.has(cmd.botPermissions)) {
      return safeReply(interaction, ui.error(t('errors.bot_permissions', { perms: permissionNames(t, cmd.botPermissions) }), { ephemeral: true }));
    }
  }

  // Cooldown per gebruiker per command.
  const cd = (cmd.cooldown ?? config.commands?.defaultCooldown ?? 3) * 1000;
  if (cd > 0 && !config.owners.includes(interaction.user.id)) {
    const key = `${cmd.category}/${cmd.data.name}:${interaction.user.id}`;
    const until = cooldowns.get(key);
    if (until && until > Date.now()) {
      return safeReply(interaction, ui.warning(t('errors.cooldown', { time: `<t:${Math.ceil(until / 1000)}:R>` }), { ephemeral: true }));
    }
    cooldowns.set(key, Date.now() + cd);
    setTimeout(() => cooldowns.delete(key), cd).unref();
  }

  try {
    await cmd.execute(interaction, ctx);
  } catch (e) {
    logger.error(`Fout in /${interaction.commandName} ${cmd.data.name} (guild ${interaction.guildId}):`, e);
    await safeReply(interaction, ui.error(t('errors.generic'), { ephemeral: true }));
  }
}

async function handleAutocomplete(interaction) {
  const cmd = commandTree.route(tree(interaction.client.commands), interaction);
  if (!cmd?.autocomplete) return interaction.respond([]).catch(() => {});
  try {
    const ctx = await buildContext(interaction);
    await cmd.autocomplete(interaction, ctx);
  } catch (e) {
    logger.debug(`Autocomplete-fout /${interaction.commandName}:`, e.message);
    if (!interaction.responded) interaction.respond([]).catch(() => {});
  }
}

module.exports = { loadCommands, toJSON, tree, handleCommand, runCommand, handleAutocomplete, buildContext, safeReply, COMMANDS_DIR };
