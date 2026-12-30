const { randomUUID } = require('node:crypto');

const clients = new Map();
const HEARTBEAT_MS = 25000;
const MAX_CLIENTS = 200;

const removeSettingsClient = (clientId) => {
  const entry = clients.get(clientId);
  if (!entry) return;
  clearInterval(entry.heartbeat);
  clients.delete(clientId);
};

const addSettingsClient = (res) => {
  if (clients.size >= MAX_CLIENTS) {
    const oldestKey = clients.keys().next().value;
    if (oldestKey) {
      const oldest = clients.get(oldestKey);
      removeSettingsClient(oldestKey);
      try {
        oldest?.res?.end();
      } catch {
        // ignore close error
      }
    }
  }

  const clientId = randomUUID();
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      removeSettingsClient(clientId);
    }
  }, HEARTBEAT_MS);

  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  clients.set(clientId, { res, heartbeat });
  return clientId;
};

const broadcastSettingsUpdate = (payload = {}) => {
  const data = {
    ...payload,
    timestamp: new Date().toISOString()
  };
  const serialized = `event: settings_update\ndata: ${JSON.stringify(data)}\n\n`;

  for (const [clientId, entry] of clients.entries()) {
    try {
      entry.res.write(serialized);
    } catch {
      removeSettingsClient(clientId);
    }
  }
};

const closeAllSettingsClients = () => {
  for (const [clientId, entry] of clients.entries()) {
    clearInterval(entry.heartbeat);
    try {
      entry.res.end();
    } catch {
      // ignore socket close errors
    }
    clients.delete(clientId);
  }
};

module.exports = {
  addSettingsClient,
  removeSettingsClient,
  broadcastSettingsUpdate,
  closeAllSettingsClients
};
