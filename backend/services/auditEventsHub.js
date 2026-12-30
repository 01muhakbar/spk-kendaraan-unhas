const { randomUUID } = require('node:crypto');

const clients = new Map();
const HEARTBEAT_MS = 25000;
const MAX_CLIENTS = 100;

const removeAuditEventsClient = (clientId) => {
  const entry = clients.get(clientId);
  if (!entry) return;
  clearInterval(entry.heartbeat);
  clients.delete(clientId);
};

const addAuditEventsClient = (res, adminUser) => {
  if (clients.size >= MAX_CLIENTS) {
    const oldestKey = clients.keys().next().value;
    if (oldestKey) {
      const oldest = clients.get(oldestKey);
      removeAuditEventsClient(oldestKey);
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
      removeAuditEventsClient(clientId);
    }
  }, HEARTBEAT_MS);

  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  clients.set(clientId, { res, adminUser, heartbeat });
  return clientId;
};

const broadcastAuditEvent = ({ type = 'AUDIT_CREATED', aksi = null, entitas = null, id = null } = {}) => {
  if (clients.size === 0) return;
  const payload = {
    type,
    ...(aksi ? { aksi } : {}),
    ...(entitas ? { entitas } : {}),
    ...(id ? { id } : {}),
    timestamp: new Date().toISOString()
  };
  const serialized = `event: audit_update\ndata: ${JSON.stringify(payload)}\n\n`;

  for (const [clientId, entry] of clients.entries()) {
    try {
      entry.res.write(serialized);
    } catch {
      removeAuditEventsClient(clientId);
    }
  }
};

const closeAllAuditEventsClients = () => {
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
  addAuditEventsClient,
  removeAuditEventsClient,
  broadcastAuditEvent,
  closeAllAuditEventsClients
};
