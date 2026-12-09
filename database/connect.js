'use strict';
// MongoDB-verbinding via Mongoose. Elke shard heeft een eigen verbinding (pool).
// Lukt verbinden niet, dan blijft de bot het elke 20 seconden opnieuw proberen in plaats van
// te crashen, met een duidelijke uitleg in de log.
const mongoose = require('mongoose');
const config = require('../modules/core/config');
const logger = require('../modules/core/logger');

mongoose.set('strictQuery', true);

const HINT = 'Controleer in MongoDB Atlas > Network Access of het IP-adres van je host erin staat '
  + '(of voeg 0.0.0.0/0 toe). Een "temporary" toegangsregel verloopt vanzelf; dat geeft fouten zoals '
  + '"tlsv1 alert internal error / SSL alert number 80" en "Could not connect to any servers".';

function options() {
  // mongoIpFamily: 4 = alleen IPv4, 6 = alleen IPv6, 0 = wat het systeem kiest (standaard).
  const family = Number(config.mongoIpFamily) || 0;
  return {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 15000,
    heartbeatFrequencyMS: 10000,
    retryWrites: true,
    retryReads: true,
    ...(family ? { family } : {}),
  };
}

async function connect() {
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB verbinding verbroken'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB opnieuw verbonden'));
  mongoose.connection.on('error', (e) => logger.error('MongoDB fout:', e.message));
  for (let attempt = 1; ; attempt++) {
    try {
      await mongoose.connect(config.mongoUri, options());
      logger.info('Verbonden met MongoDB');
      return;
    } catch (e) {
      logger.error(`MongoDB verbinden mislukt (poging ${attempt}): ${e.message.split('\n')[0]}`);
      if (attempt === 1 || attempt % 15 === 0) logger.warn(HINT);
      await mongoose.disconnect().catch(() => {});
      await new Promise((r) => setTimeout(r, 20000));
    }
  }
}

module.exports = { connect, mongoose };
