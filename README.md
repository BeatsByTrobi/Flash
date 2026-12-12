# Flash — openbare multi-server Discord-bot

discord.js v14 + **Components V2**, MongoDB, ingebouwde sharding (ook over meerdere machines) en meertaligheid per server (standaard Nederlands, Engels inbegrepen).

## Inhoud

| Module | Wat |
|---|---|
| A Moderatie | ban, unban, kick, timeout/mute, untimeout/unmute, warn, warnings, purge, lock/unlock, slowmode, nick, met case-nummers en DM aan de gebruiker |
| B Modlog | per server, per logtype een eigen kanaal (berichten, leden, moderatie, rollen, kanalen, voice, server, invites, emoji, threads, automod, tickets) |
| C AutoMod | anti-link (allowlist + invites), anti-spam (flood/duplicaten/mentions), woordfilter dat leetspeak (`@`→a, `3`→e …), herhaalde letters en tussentekens herkent; actie: verwijderen / waarschuwen / time-out |
| D Economie | wallet + bank, daily/weekly/work/crime/rob/beg/pay, shop, inventaris, vissen met hengels en aas, mijnen (houwelen, ertsen), jagen (boog/geweer, wild), zoeken op 8 plekken, coinflip/slots/dice/blackjack, leaderboard, admin-commands |
| E RPG-light | profiel, avontuur, gevechten met knoppen, genezen, trainen, wapens en pantser |
| F Minigames | counting (niet te verpesten: ✅ bij goed, foute getallen en dubbele beurten worden verwijderd), raad het getal, raad de vlag (container met vlag, ✅/❌), woordslang |
| G Welkom/vertrek | per server, met placeholders en autoroles |
| H Tickets | meerdere panels in één bericht met select menu, optionele prioriteit, drukte-indicator, claimen, HTML-transcripts, logs, staffrol |
| I Sollicitaties | eigen vragen (max. 15), knoppenpanel, log met goedkeuren/afwijzen, DM met de uitslag, optionele rol |
| J Suggesties/bugs | stemknoppen en statusbeheer door staff |
| K Polls | 2–10 opties, meerkeuze, anoniem, einddatum |
| L Fun | meme, hond, kat, andere dieren, 20 lokale afbeeldingseffecten, 8ball, roll |
| M Info | botinfo (shard, Node, RAM), serverinfo, userinfo, avatar, ping, invite, automatische help |
| T Bot-eigenaar | `/owner servers list/info/leave`: alle servers over alle shards bekijken en verlaten (alleen `owners` uit config) |
| N Hulpmiddelen | echo en embed-builder |
| O Muziek | YouTube en zoektermen via Lavalink, Spotify-links omgezet naar YouTube-zoekopdrachten |
| P Radio | radio-browser.info, 24/7-modus die herstarts overleeft |
| Q Partners | promotieberichten op een interval |
| R Monitoring | HTTP, TCP, Minecraft Java en Bedrock, meldingen bij up/down, live statuspanel |
| S Integraties | Roblox (profiel, avatar, inventory, groepen, badges, games) en Minecraft (speler, skin, server) |

## Bestandsstructuur

```
index.js                 # één shard: client, commands, events, database, Lavalink
shard.js                 # ShardingManager (serversPerShard, multi-machine)
config.example.json      # voorbeeldconfig (config.json zelf staat in .gitignore)
commands/<categorie>/    # één bestand per slash command; help leest deze mappen
events/                  # Discord-events (logging, automod, minigames, …)
modules/
  core/                  # config, logger, i18n, ui (Components V2), http, utils,
                         # commandHandler, componentRouter, scheduler, shardStats
  logging/ moderation/ automod/ minigames/ economy/ rpg/ welcome/ tickets/
  applications/ feedback/ polls/ partners/ monitoring/ integrations/ fun/ music/
database/
  connect.js
  models/                # Guild, Case, Profile, Ticket(Panel), Application*, Feedback,
                         # Poll, Partner, Monitor, ShardStat
locales/                 # nl.json, en.json (nieuwe taal = nieuw bestand)
assets/emojis/           # de witte icoontjes die de bot als eigen emoji's uploadt
assets/logo.png          # botlogo (512x512), opnieuw te maken met scripts/render-logo.js
assets/banner.png        # profielbanner (1360x480), opnieuw te maken met scripts/render-banner.js
lavalink/application.yml # Lavalink v4 + YouTube-plugin
scripts/
  deploy-commands.js     # registreert commands (alleen bij wijzigingen, of --force)
  check.js               # valideert commands en controleert alle vertaalsleutels
  sync-emojis.js         # icoontjes handmatig uploaden (npm run emojis)
docker-compose.yml       # optioneel: MongoDB + Lavalink
```

## Installatie

1. **Vereisten:** Node.js 20.11+, MongoDB 6+ en (voor muziek/radio) Java 17+ voor Lavalink, of Docker.
2. **Bot aanmaken** in de [Discord Developer Portal](https://discord.com/developers/applications):
   - Kopieer onder *Bot* het token, onder *General Information* de Application ID.
   - Zet bij *Privileged Gateway Intents* **Server Members Intent** en **Message Content Intent** aan (nodig voor welkomstberichten, automod en minigames). Boven 100 servers moet je deze intents laten goedkeuren door Discord.
   - Uitnodigen: OAuth2 → scopes `bot` en `applications.commands`, met o.a. de rechten Manage Channels, Manage Roles, Manage Messages, Moderate/Kick/Ban Members, View Audit Log, Connect en Speak.
3. **Installeren:**
   ```bash
   npm install
   ```
   ```bash
   cp config.example.json config.json
   ```
   Vul daarna `config.json` in (zie hieronder).
4. **Database en Lavalink** starten (optioneel met Docker):
   ```bash
   docker compose up -d
   ```
   Zonder Docker: download `Lavalink.jar` (v4) van [GitHub](https://github.com/lavalink-devs/Lavalink/releases), zet hem naast `lavalink/application.yml` en start met `java -jar Lavalink.jar`. Wil je geen muziek, zet dan `music.enabled` op `false`.
5. **Controleren en starten:**
   ```bash
   npm run check
   ```
   ```bash
   npm start
   ```
   Commands worden automatisch geregistreerd bij de start (`commands.deployOnStart`), alleen als er iets veranderd is. Handmatig kan met `npm run deploy` (of `node scripts/deploy-commands.js --force`). Zet `commands.devGuildId` om tijdens het ontwikkelen direct in één server te testen.

### Voorbeeld `config.json`

```json
{
  "token": "JOUW_BOT_TOKEN",
  "clientId": "JOUW_CLIENT_ID",
  "embedColor": "#5865F2",
  "defaultLanguage": "nl",
  "owners": ["JOUW_USER_ID"],
  "mongoUri": "mongodb://127.0.0.1:27017/flash",
  "sharding": { "serversPerShard": 100, "totalShards": "auto", "machineId": 0, "totalMachines": 1 },
  "commands": { "deployOnStart": true, "devGuildId": "", "defaultCooldown": 3 },
  "music": {
    "enabled": true,
    "nodes": [{ "id": "main", "host": "127.0.0.1", "port": 2333, "authorization": "youshallnotpass", "secure": false }]
  },
  "apis": {
    "theCatApiKey": "", "theDogApiKey": "",
    "spotifyClientId": "", "spotifyClientSecret": "",
    "robloxOpenCloudKey": ""
  }
}
```

Alle overige opties (economie-bedragen, cooldowns, drempels van de ticket-drukte, limieten van monitors/partners, enz.) staan met standaardwaarden in `config.example.json`.

### Secrets via environment variables

Een token in `config.json` is veilig zolang dit bestand niet gedeeld wordt; het staat daarom in `.gitignore`. Voor een openbare bot kun je secrets beter via environment variables laden. Deze overschrijven `config.json`:

`DISCORD_TOKEN`, `CLIENT_ID`, `MONGO_URI`, `LAVALINK_PASSWORD`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `ROBLOX_OPEN_CLOUD_KEY`, `THECATAPI_KEY`, `MACHINE_ID`, `TOTAL_MACHINES`, `TOTAL_SHARDS`, `FLASH_CONFIG` (pad naar een ander configbestand).

## Icoontjes (eigen emoji's)

De bot gebruikt overal een eigen set witte icoontjes in plaats van gewone emoji's. Ze staan in `assets/emojis/` (50 stuks, 128×128 PNG), gemaakt van de witte icon-set op [emoji.gg](https://emoji.gg/emojis/white). De gekleurde statusbolletjes en de pijltjes omhoog, omlaag en naar links zijn daarvan afgeleid.

- Bij elke start uploadt de bot automatisch de icoontjes die nog ontbreken. De ID's komen in `.cache/emojis.json`. Handmatig kan ook:
  ```bash
  npm run emojis
  ```
  Met `--force` worden alle icoontjes opnieuw geüpload.
- Instellingen onder `emojis` in `config.json`:
  ```json
  "emojis": { "enabled": true, "target": "guild", "guildId": "1580152254562832396", "prefix": "fl_" }
  ```
  - `target: "guild"`: de icoontjes komen in die server. De bot moet in die server zitten met het recht **Expressies maken** (Create Expressions). Een server zonder boost heeft plek voor 50 emoji's. Is er te weinig plek, dan schakelt de bot automatisch over op application-emoji's.
  - `target: "application"`: de icoontjes horen bij de bot zelf (max. 2000) en hebben geen server nodig.
- Lukt de upload niet, of staat `enabled` op `false`, dan gebruikt de bot gewone emoji's. Hij blijft dus altijd werken.
- Emoji's uit een andere server tonen alleen als de bot in het kanaal het recht **Externe emoji's gebruiken** heeft (standaard aan voor @everyone). Is dat uit, dan vallen reacties (counting ✅ enz.) terug op gewone emoji's.
- In de vertalingen schrijf je een icoontje als `{ic:naam}`, bijvoorbeeld `{ic:tick}`. In code gebruik je `ic('tick')` uit `modules/core/emojis.js`, waar ook de lijst met alle namen staat.

## Sharding

- `serversPerShard` (standaard 100): het aantal shards is `max(ceil(servers / serversPerShard), aanbeveling van Discord)`. `totalShards` kan ook een vast getal zijn.
- **Meerdere machines:** geef elke machine dezelfde `totalShards` (een vast getal, zodat alle machines hetzelfde rekenen) en `totalMachines`, en een eigen `machineId` (0, 1, …). Machine *n* start shards waarvoor `shard % totalMachines === n`. Alleen machine 0 registreert commands.
  ```bash
  TOTAL_SHARDS=8 TOTAL_MACHINES=2 MACHINE_ID=1 npm start
  ```
- Statistieken over alle machines (botinfo) lopen via een heartbeat-collectie in MongoDB. Geplande taken (polls, partners, monitors) verwerken alleen servers van de eigen shard.
- Elke `reshardCheckHours` wordt gelogd als er meer shards nodig zijn dan er draaien; herstart dan de bot.

## Talen

De taal wordt per server ingesteld met `/config language`. Alle teksten staan in `locales/<code>.json`. Een nieuwe taal toevoegen kan zonder codewijziging: kopieer `en.json`, vertaal de waarden, pas `_meta.name` en `_meta.discordLocales` aan (bijv. `["de"]`) en herstart. Ontbrekende sleutels vallen terug op de standaardtaal (`defaultLanguage`, standaard `nl`); `npm run check` laat zien welke sleutels ontbreken. Onder `commandDescriptions` staan de vertaalde beschrijvingen van de slash commands.

## API-overzicht

| Functie | API | Waarom | Key |
|---|---|---|---|
| Memes | [meme-api.com](https://github.com/D3vd/Meme_Api) (`/gimme/{subreddit}/10`) | Gratis, geen account, levert Reddit-posts met NSFW/spoiler-vlag zodat die gefilterd kunnen worden | Nee |
| Honden | [dog.ceo](https://dog.ceo/dog-api/) of [TheDogAPI](https://thedogapi.com) | dog.ceo werkt zonder key; met key TheDogAPI | Optioneel |
| Katten | [TheCatAPI](https://developers.thecatapi.com) | Betrouwbaar, werkt zonder key (met key hogere limiet) | Optioneel |
| Vos / eend | [randomfox.ca](https://randomfox.ca), [random-d.uk](https://random-d.uk/api) | Simpel en gratis | Nee |
| Overige dieren | [some-random-api](https://some-random-api.com) | Panda, koala, vogel, enz. ⚠️ Dit endpoint kon niet vooraf geverifieerd worden; de basis-URL is instelbaar (`apis.someRandomApiBase`) en bij een fout krijgt de gebruiker een nette melding | Nee |
| Afbeeldingseffecten | lokaal met [jimp](https://github.com/jimp-dev/jimp) | Geen externe afhankelijkheid of rate limit | — |
| Vlaggen | [flagcdn.com](https://flagpedia.net/download/api) + `Intl.DisplayNames` | Gratis vlaggen-CDN; landnamen in elke taal zonder extra API | Nee |
| Muziek | [Lavalink v4](https://lavalink.dev) + [youtube-source](https://github.com/lavalink-devs/youtube-source) via [lavalink-client](https://github.com/Tomato6966/lavalink-client) | De standaard voor Discord-audio; audio draait buiten de botprocessen | Wachtwoord |
| Spotify | [Spotify Web API](https://developer.spotify.com/documentation/web-api) (client credentials), anders de openbare embed-pagina | Spotify-audio kan niet gestreamd worden, dus titel + artiest worden opgezocht op YouTube. Sinds de beperkingen van februari 2026 voor apps in development mode werkt de Web API niet altijd; de bot valt dan terug op de embed-pagina | Optioneel |
| Radio | [radio-browser.info](https://api.radio-browser.info) | Gratis, open database met tienduizenden stations | Nee |
| Roblox | officiële [Roblox web-API's](https://create.roblox.com/docs/cloud) (users, thumbnails, friends, groups, badges, games, inventory) + [Open Cloud](https://create.roblox.com/docs/cloud/reference/features/inventory) voor inventory | Officieel en gratis; Open Cloud geeft betrouwbaardere inventory-toegang | Optioneel (Open Cloud) |
| Minecraft-spelers | [Mojang API](https://minecraft.wiki/w/Mojang_API) + [mc-heads.net](https://mc-heads.net) | Officiële UUID's en skins; mc-heads voor renders | Nee |
| Minecraft-servers / monitoring | lokaal met [minecraft-server-util](https://github.com/PassTheMayo/minecraft-server-util) | Directe ping, dus geen limiet zoals de 5 req/s van [mcstatus.io](https://mcstatus.io/docs) | — |
| Website-monitoring | eigen HTTP/TCP-checks | Blokkeert privé/interne adressen en volgt geen redirects naar interne hosts (SSRF-bescherming) | — |
| Vraag van de dag | [Truth or Dare Bot API](https://docs.truthordarebot.xyz) (`/v1/wyr`, `/v1/truth`, `/v1/nhie`, rating PG) | Gratis, geen account, duizenden vragen; eigen vragen van de server gaan voor, en zonder API valt de bot terug op een lijst in de locale | Nee |
| Weer | [Open-Meteo](https://open-meteo.com) (geocoding + forecast) | Gratis voor niet-commercieel gebruik, snel genoeg voor autocomplete tijdens het typen | Nee |
| Zoeken | [DuckDuckGo Instant Answers](https://duckduckgo.com/api), npm registry, GitHub REST, [FxTwitter](https://github.com/FixTweet/FxTwitter), Wikipedia REST, Urban Dictionary, [Free Dictionary API](https://dictionaryapi.dev), [Jikan](https://jikan.moe), PyPI | Google en X hebben geen gratis API; DuckDuckGo en FxTwitter wel. GitHub zonder token: 60 verzoeken per uur | Nee |
| Deepfry / magik | [Nekobot](https://docs.nekobot.xyz) imagegen, anders lokaal met jimp | Nekobot zit achter Cloudflare en blokkeert soms datacenter-IP's; de lokale versie werkt altijd | Nee |
| Rank-kaarten | lokaal met [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) + Poppins (OFL) | Geen externe dienst nodig | — |
| Extra icoontjes | [Lucide](https://lucide.dev) (ISC) en [Simple Icons](https://simpleicons.org) (CC0), wit gerenderd | Aanvulling op de witte set van emoji.gg (weer, radio, levels, merken) | — |

## Commandostructuur

Alle commands staan per categorie onder één slash command (`modules/core/commandTree.js`), bijvoorbeeld `/mod ban`, `/eco balance`, `/music play`, `/config automod setup`, `/level rank`, `/search weather`. Alleen `/help` blijft los. De bestanden in `commands/<map>/` blijven gewoon losse commands; de boom wordt bij het deployen opgebouwd en bij uitvoeren worden de opties teruggezet, dus een command hoeft niets van de groepering te weten.

- Mappen → namen staan in `GROUPS`; commands in `HOIST` zetten hun subcommands direct onder de categorie (`/level setup` in plaats van `/level leveling setup`).
- Discord staat maar twee niveaus toe. Commands die zelf al groepen hadden, krijgen platte namen: `/config automod words-add`.
- Prefix-commands: per server aan te zetten met `/config prefix enabled:true prefix:!` (standaard uit, prefix `!`). Werkt als `!balance` of `!eco balance`; opties op volgorde, de laatste tekstoptie krijgt de rest van het bericht. Commands met een formulier (modal) werken alleen als slash command. Ephemeral antwoorden zijn bij prefix-commands zichtbaar voor iedereen.
- Discord kan binnen één command niet per subcommand verbergen. De bot controleert daarom bij elk subcommand de rechten (`userPermissions` of de standaardrechten van het oorspronkelijke command).

## Levels, AutoMod en radio

- **Levels**: `/level setup` opent één paneel (aan/uit, voice-XP, level-up melding en kanaal, kanalen en rollen zonder XP, XP per bericht en wachttijd). Beloningsrollen met `/level reward add`, multipliers met `/level multiplier`. Leden zien hun kaart met `/level rank` en de ranglijst met `/level leaderboard`. XP-curve: van level L naar L+1 kost `5·L² + 50·L + 100` XP.
- **AutoMod**: `/config automod setup` opent één paneel met filters, voorinstellingen (rustig/normaal/streng), straf, uitzonderingen en lijsten. Spam wordt herkend aan aantal, snelheid en gelijkenis (ook als de berichten verschillen), en bij flood van meerdere mensen tegelijk zet AutoMod tijdelijk slowmode aan. De eerste overtreding is standaard alleen een waarschuwing.
- **Radio**: `/radio browse` (werelddeel → land → station) of `/radio play` met een vooraf geladen lijst. De radio blijft altijd 24/7 en komt na een herstart of Lavalink-herverbinding vanzelf terug, tot `/radio stop`. Vereist een Lavalink-server (`music.enabled: true`).
- **Status**: de bot wisselt elke 30 seconden van status met live tellers. Eigen statussen in `config.json` > `presence.statuses` met `{servers} {users} {shards} {shard} {ping} {commands}`. Discord toont geen eigen emoji's in de status van een bot; de status is daarom alleen tekst (geen gewone emoji's).

## Custom bots (white-label)

Klanten krijgen een eigen bot (eigen naam, avatar, kleur en status) die op de Flash-code draait en meetelt in het Flash-netwerk: `/info botinfo` en de status van Flash tellen de servers en leden van alle custom bots mee; custom bots tonen "Powered by Flash" en het netwerktotaal.

1. Zet `customBots.secret` in `config.json` (minimaal 32 willekeurige tekens, of `FLASH_SECRET`). Hiermee worden de tokens versleuteld opgeslagen; kwijt = alle tokens opnieuw invoeren.
2. Klant (of jij) maakt een applicatie in de Developer Portal, zet **Server Members Intent** en **Message Content Intent** aan en kopieert de token.
3. `/owner bots create token:<token> owner:@klant days:30 name:<naam> color:#FF0066 avatar:<bestand>` (gebruik dit in een DM met de bot). Je krijgt de uitnodigingslink.
4. Beheer: `/owner bots list`, `edit` (branding, eigenaar of nieuwe token; herstart de bot), `extend` (abonnement), `toggle`, `delete`.

De supervisor (`modules/custombots/supervisor.js`, in `shard.js` op machine 0) start elke custom bot als eigen proces en controleert elke `customBots.checkSeconds` (30) of er bots bij, af of verlopen zijn. Reken op ~100-200 MB RAM per custom bot. Een custom bot draait zonder sharding (max. 2500 servers).

## MongoDB Atlas

Fouten zoals `tlsv1 alert internal error / SSL alert number 80` of `Could not connect to any servers` betekenen bijna altijd dat het IP-adres van de host niet (meer) in **Atlas > Network Access** staat. Een "temporary" regel verloopt vanzelf. Voeg het vaste IP van je host toe (of `0.0.0.0/0`). De bot blijft intussen elke 20 seconden opnieuw verbinden. Met `mongoIpFamily` (4, 6 of 0) kies je IPv4, IPv6 of automatisch.

## Kwaliteit en veiligheid

- Per server opgeslagen instellingen in MongoDB (met een cache van 5 minuten per shard).
- Elk command controleert de rechten van de gebruiker en van de bot, heeft een cooldown en vangt fouten af; fouten gaan naar de logs en optioneel naar een webhook (`logging.errorWebhookUrl`).
- Invoer wordt gevalideerd (duur, bedragen, URL's, lengtes); mentions in door gebruikers opgegeven tekst worden standaard uitgeschakeld.
- Economietransacties zijn atomair (`$inc` met voorwaarden), dus dubbel uitgeven door snel klikken kan niet.
