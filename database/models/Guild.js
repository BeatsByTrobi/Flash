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
      maxMessages: { type: Number, default: 6 },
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
    image: { type: Boolean, default: true },
    autoRoles: { type: [String], default: [] },
  },
  leave: {
    enabled: { type: Boolean, default: false },
    channelId: { type: String, default: null },
    message: { type: String, default: null },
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

  monitorPanel: { channelId: { type: String, default: null }, messageId: { type: String, default: null } },

  caseCounter: { type: Number, default: 0 },
}, { timestamps: true, minimize: false });

module.exports = model('Guild', GuildSchema);
