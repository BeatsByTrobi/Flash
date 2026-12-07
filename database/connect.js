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
  await mongoose.connect(config.mongoUri, { maxPoolSize: 10, serverSelectionTimeoutMS: 15000 });
  logger.info('Verbonden met MongoDB');
}

module.exports = { connect, mongoose };
