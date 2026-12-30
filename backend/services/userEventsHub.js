const { randomUUID } = require('node:crypto');

const clients = new Map();
const HEARTBEAT_MS = 25000;
const MAX_CLIENTS = 100;

const removeUserEventsClient = (clientId) => {
  const entry = clients.get(clientId);
  if (!entry) return;
  clearInterval(entry.heartbeat);
  clients.delete(clientId);
};

const addUserEventsClient = (res, adminUser) => {
  if (clients.size >= MAX_CLIENTS) {
    const oldestKey = clients.keys().next().value;
    if (oldestKey) {
      const oldest = clients.get(oldestKey);
      removeUserEventsClient(oldestKey);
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
      removeUserEventsClient(clientId);
    }
  }, HEARTBEAT_MS);

  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  clients.set(clientId, { res, adminUser, heartbeat });
  return clientId;
};

const broadcastUserEvent = ({ type, user = null, userId = null } = {}) => {
  if (!type) return;
  const payload = {
    type,
    ...(user ? { user } : {}),
    ...(userId ? { userId } : {}),
    timestamp: new Date().toISOString()
  };
  const serialized = `event: user_update\ndata: ${JSON.stringify(payload)}\n\n`;

  for (const [clientId, entry] of clients.entries()) {
    try {
      entry.res.write(serialized);
    } catch {
      removeUserEventsClient(clientId);
    }
  }
};

const closeAllUserEventsClients = () => {
  for (const [clientId, entry] of clients.entries()) {
    clearInterval(entry.heartbeat);
    try {
      entry.res.end();
    } catch {
      // ignore socket close error
    }
    clients.delete(clientId);
  }
};

module.exports = {
  addUserEventsClient,
  removeUserEventsClient,
  broadcastUserEvent,
  closeAllUserEventsClients
};
