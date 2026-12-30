const { randomUUID } = require('node:crypto');

const clients = new Map();
const HEARTBEAT_MS = 25000;
const MAX_CLIENTS = 100;

const removeLegalitasEventsClient = (clientId) => {
  const entry = clients.get(clientId);
  if (!entry) return;
  clearInterval(entry.heartbeat);
  clients.delete(clientId);
};

const addLegalitasEventsClient = (res, adminUser) => {
  if (clients.size >= MAX_CLIENTS) {
    const oldestKey = clients.keys().next().value;
    if (oldestKey) {
      const oldest = clients.get(oldestKey);
      removeLegalitasEventsClient(oldestKey);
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
      removeLegalitasEventsClient(clientId);
    }
  }, HEARTBEAT_MS);

  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  clients.set(clientId, { res, adminUser, heartbeat });
  return clientId;
};

const broadcastLegalitasEvent = ({ type, record = null, recordId = null, vehicle = null, actorName = null } = {}) => {
  if (!type) return;
  const payload = {
    type,
    ...(record ? { record } : {}),
    ...(recordId ? { recordId } : {}),
    ...(vehicle ? { vehicle } : {}),
    ...(actorName ? { actorName } : {}),
    timestamp: new Date().toISOString()
  };
  const serialized = `event: legalitas_update\ndata: ${JSON.stringify(payload)}\n\n`;

  for (const [clientId, entry] of clients.entries()) {
    try {
      entry.res.write(serialized);
    } catch {
      removeLegalitasEventsClient(clientId);
    }
  }
};

const closeAllLegalitasEventsClients = () => {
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
  addLegalitasEventsClient,
  removeLegalitasEventsClient,
  broadcastLegalitasEvent,
  closeAllLegalitasEventsClients
};
