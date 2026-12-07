'use strict';
// Periodieke taken per shard. Taken werken alleen op servers die op deze shard staan,
// zodat niets dubbel uitgevoerd wordt, ook niet over meerdere machines.
const logger = require('./logger');

const tasks = [];

function every(name, ms, fn, { runNow = false } = {}) {
  let running = false;
  const run = async () => {
    if (running) return; // voorkom overlap als een run lang duurt
    running = true;
    try { await fn(); } catch (e) { logger.error(`Scheduler-taak "${name}" faalde:`, e); } finally { running = false; }
  };
  const timer = setInterval(run, ms);
  timer.unref();
  tasks.push({ name, timer });
  if (runNow) setTimeout(run, 5000).unref();
}

function stopAll() {
  for (const t of tasks) clearInterval(t.timer);
  tasks.length = 0;
}

/** Lijst met guild-ID's van deze shard (voor queries met $in). */
function localGuildIds(client) {
  return [...client.guilds.cache.keys()];
}

module.exports = { every, stopAll, localGuildIds };
