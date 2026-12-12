'use strict';
// Per-server instellingen. Elke server heeft precies één document.
const { Schema, model } = require('mongoose');

const channelGame = { channelId: { type: String, default: null } };

const GuildSchema = new Schema({
  guildId: { type: String, required: true, unique: true, index: true },
  language: { type: String, default: null },

  logs: {
    defaultChannelId: { type: String, default: null },
    // logtype -> kanaal-ID. Leeg = gebruik defaultChannelId.
    channels: { type: Map, of: String, default: {} },
    // Uitgeschakelde logtypes.
    disabled: { type: [String], default: [] },
    ignoredChannels: { type: [String], default: [] },
  },

  automod: {
    enabled: { type: Boolean, default: false },
    logChannelId: { type: String, default: null },
    ignoredChannels: { type: [String], default: [] },
    ignoredRoles: { type: [String], default: [] },
    antiLink: {
      enabled: { type: Boolean, default: false },
      allowInvites: { type: Boolean, default: false },
      allowedDomains: { type: [String], default: [] },
      action: { type: String, default: 'delete' },
    },
    antiSpam: {
      enabled: { type: Boolean, default: false },
      maxMessages: { type: Number, default: 5 },
      intervalSeconds: { type: Number, default: 5 },
      maxDuplicates: { type: Number, default: 3 },
      maxMentions: { type: Number, default: 5 },
      action: { type: String, default: 'timeout' },
    },
    words: {
      enabled: { type: Boolean, default: false },
      list: { type: [String], default: [] },
      action: { type: String, default: 'delete' },
    },
    caps: {
      enabled: { type: Boolean, default: false },
      percent: { type: Number, default: 70 },
      minLength: { type: Number, default: 12 },
      action: { type: String, default: 'delete' },
    },
    emojis: {
      enabled: { type: Boolean, default: false },
      max: { type: Number, default: 10 },
      action: { type: String, default: 'delete' },
    },
    // Kanaal-flood: veel berichten van meerdere mensen tegelijk -> tijdelijk slowmode.
    raid: {
      enabled: { type: Boolean, default: false },
      maxMessages: { type: Number, default: 15 },
      intervalSeconds: { type: Number, default: 6 },
      slowmodeSeconds: { type: Number, default: 10 },
      durationSeconds: { type: Number, default: 120 },
    },
    // Eerste overtreding: alleen verwijderen + waarschuwing. Pas daarna de ingestelde straf.
    warnFirst: { type: Boolean, default: true },
    timeoutSeconds: { type: Number, default: 300 },
  },

  minigames: {
    counting: {
      ...channelGame,
      current: { type: Number, default: 0 },
      lastUserId: { type: String, default: null },
      lastMessageId: { type: String, default: null },
      highscore: { type: Number, default: 0 },
    },
    guessNumber: {
      ...channelGame,
      number: { type: Number, default: null },
      max: { type: Number, default: 1000 },
      attempts: { type: Number, default: 0 },
    },
    guessFlag: {
      ...channelGame,
      code: { type: String, default: null },
      attempts: { type: Number, default: 0 },
    },
    wordSnake: {
      ...channelGame,
      lastWord: { type: String, default: null },
      lastUserId: { type: String, default: null },
      used: { type: [String], default: [] },
      count: { type: Number, default: 0 },
    },
  },

  welcome: {
    enabled: { type: Boolean, default: false },
    channelId: { type: String, default: null },
    message: { type: String, default: null },
    title: { type: String, default: null },
    lines: { type: String, default: null }, // extra regels, bijv. "{ic:scroll} Lees de regels in #regels"
    footer: { type: String, default: null },
    imageUrl: { type: String, default: null }, // banner onder het bericht
    color: { type: String, default: null },
    image: { type: Boolean, default: true },
    autoRoles: { type: [String], default: [] },
  },
  leave: {
    enabled: { type: Boolean, default: false },
    channelId: { type: String, default: null },
    message: { type: String, default: null },
    title: { type: String, default: null },
    lines: { type: String, default: null },
    footer: { type: String, default: null },
    imageUrl: { type: String, default: null },
    color: { type: String, default: null },
  },

  tickets: {
    logChannelId: { type: String, default: null },
    counter: { type: Number, default: 0 },
    panelMessages: { type: [{ channelId: String, messageId: String }], default: [] },
  },

  applications: { logChannelId: { type: String, default: null } },

  feedback: {
    suggestionChannelId: { type: String, default: null },
    bugChannelId: { type: String, default: null },
    dmOnDecision: { type: Boolean, default: true },
    counter: { type: Number, default: 0 },
  },

  radio: {
    enabled247: { type: Boolean, default: false },
    voiceChannelId: { type: String, default: null },
    textChannelId: { type: String, default: null },
    stationUuid: { type: String, default: null },
    stationName: { type: String, default: null },
    streamUrl: { type: String, default: null },
  },

  leveling: {
    enabled: { type: Boolean, default: false },
    xpMin: { type: Number, default: 15 },
    xpMax: { type: Number, default: 25 },
    cooldownSeconds: { type: Number, default: 60 },
    voiceEnabled: { type: Boolean, default: true },
    voicePerMinute: { type: Number, default: 5 },
    // Waar de level-up melding komt: current (zelfde kanaal), channel, dm of off.
    announceMode: { type: String, default: 'current' },
    announceChannelId: { type: String, default: null },
    message: { type: String, default: null },
    rewards: { type: [{ _id: false, level: Number, roleId: String }], default: [] },
    stackRewards: { type: Boolean, default: true }, // false: alleen de hoogste beloningsrol houden
    multipliers: { type: [{ _id: false, roleId: String, multiplier: Number }], default: [] },
    noXpChannels: { type: [String], default: [] },
    noXpRoles: { type: [String], default: [] },
    cardColor: { type: String, default: null },
  },

  qotd: {
    enabled: { type: Boolean, default: false },
    channelId: { type: String, default: null },
    roleId: { type: String, default: null },
    hour: { type: Number, default: 12 }, // uur in de tijdzone hieronder
    timezone: { type: String, default: 'Europe/Amsterdam' },
    thread: { type: Boolean, default: true },
    lastPostedDay: { type: String, default: null }, // YYYY-MM-DD, voorkomt dubbel posten
    counter: { type: Number, default: 0 },
    custom: { type: [String], default: [] }, // eigen vragen gaan vóór de API
  },

  // Prefix-commands (bijv. !balance), naast slash commands. Standaard uit.
  prefix: {
    enabled: { type: Boolean, default: false },
    value: { type: String, default: '!' },
  },

  joinMessageSent: { type: Boolean, default: false },

  monitorPanel: { channelId: { type: String, default: null }, messageId: { type: String, default: null } },

  caseCounter: { type: Number, default: 0 },
}, { timestamps: true, minimize: false });

module.exports = model('Guild', GuildSchema);
