'use strict';
// Stuurt voice-updates door naar Lavalink.
module.exports = {
  name: 'raw',
  execute(client, data) {
    client.lavalink?.sendRawData(data);
  },
};
