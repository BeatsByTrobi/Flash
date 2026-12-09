'use strict';
// MongoDB-verbinding via Mongoose. Elke shard heeft een eigen verbinding (pool).
const mongoose = require('mongoose');
const config = require('../modules/core/config');
const logger = require('../modules/core/logger');

mongoose.set('strictQuery', true);

async function connect() {
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB verbinding verbroken'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB opnieuw verbonden'));
  mongoose.connection.on('error', (e) => logger.error('MongoDB fout:', e.message));
  // family 4: alleen IPv4. Veel hosts hebben ook IPv6; staat dat adres niet in de IP-lijst van
  // MongoDB Atlas, dan weigert Atlas de TLS-handshake ("tlsv1 alert internal error", SSL alert 80).
  // Met alleen IPv4 is het adres altijd hetzelfde. Zet "mongoIpFamily": 0 in config.json voor beide.
  const family = config.mongoIpFamily ?? 4;
  await mongoose.connect(config.mongoUri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 15000,
    heartbeatFrequencyMS: 10000,
    retryWrites: true,
    retryReads: true,
    ...(family ? { family } : {}),
  });
  logger.info('Verbonden met MongoDB');
}

module.exports = { connect, mongoose };
