'use strict';
// Handmatig de icoontjes uploaden/controleren: `npm run emojis` (of met --force om alles opnieuw te uploaden).
const { sync } = require('../modules/core/emojiSync');

sync({ force: process.argv.includes('--force') }).then((r) => process.exit(r ? 0 : 1));
