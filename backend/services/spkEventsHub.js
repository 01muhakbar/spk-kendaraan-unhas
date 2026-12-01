const { randomUUID } = require('node:crypto');

const clients = new Map();
const HEARTBEAT_MS = 25000;

const isVendorVisible = (user, spk) => (
  Boolean(user?.bengkel_id) &&
  spk?.vendorId === user.bengkel_id &&
  !['PENGAJUAN', 'DITOLAK'].includes(spk.status)
);

const canUserReceiveSpkEvent = (user, spk) => {
  if (!user || !spk) return false;
  if (user.role === 'ADMIN') return true;
  if (user.role === 'CLIENT') {
    return spk.created_by === user.id;
  }
  if (user.role === 'VENDOR') {
    return isVendorVisible(user, spk);
  }
  return false;
};

const wasVendorVisibleBefore = (user, oldVendorId, oldStatus) => (
  user?.role === 'VENDOR' &&
  Boolean(user?.bengkel_id) &&
  oldVendorId === user.bengkel_id &&
  !['PENGAJUAN', 'DITOLAK'].includes(oldStatus)
);

const addClient = (res, user) => {
  const clientId = randomUUID();
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      removeClient(clientId);
    }
  }, HEARTBEAT_MS);
  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  clients.set(clientId, { res, user, heartbeat });
  return clientId;
};

const removeClient = (clientId) => {
  const entry = clients.get(clientId);
  if (!entry) return;
  clearInterval(entry.heartbeat);
  clients.delete(clientId);
};

const sendSseEvent = (res, eventName, payload) => {
  res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
};

const broadcastSpkEvent = ({
  type,
  spk = null,
  ids = null,
  oldStatus = null,
  oldVendorId = null,
  note = null,
  actorName = null,
  actorRole = null
}) => {
  const timestamp = new Date().toISOString();

  for (const [clientId, entry] of clients.entries()) {
    try {
      if (type === 'BULK_DELETED' || type === 'IMPORTED') {
        if (entry.user.role === 'ADMIN') {
          sendSseEvent(entry.res, 'spk_update', { type, ids, actorName, actorRole, timestamp });
        }
        continue;
      }

      if (!spk) continue;

      if (type === 'DELETED') {
        const canSeeDelete =
          entry.user.role === 'ADMIN' ||
          (entry.user.role === 'CLIENT' && spk.created_by === entry.user.id) ||
          (entry.user.role === 'VENDOR' && entry.user.bengkel_id && spk.vendorId === entry.user.bengkel_id);
        if (canSeeDelete) {
          sendSseEvent(entry.res, 'spk_update', {
            type,
            spkId: spk.id,
            nomorSPK: spk.nomorSPK || null,
            actorName,
            actorRole,
            timestamp
          });
        }
        continue;
      }

      if (canUserReceiveSpkEvent(entry.user, spk)) {
        sendSseEvent(entry.res, 'spk_update', {
          type,
          spk,
          ...(note ? { note } : {}),
          actorName,
          actorRole,
          timestamp
        });
      } else if (type === 'TRANSITIONED' && wasVendorVisibleBefore(entry.user, oldVendorId, oldStatus)) {
        sendSseEvent(entry.res, 'spk_update', {
          type: 'SCOPE_REVOKED',
          spkId: spk.id,
          nomorSPK: spk.nomorSPK || null,
          status: spk.status,
          actorName,
          actorRole,
          timestamp
        });
      }
    } catch {
      removeClient(clientId);
    }
  }
};

/** Broadcasts a batch of transitioned SPKs to each connected client filtered strictly by RBAC scope. */
const broadcastBulkSpkTransitions = ({ transitions = [], actorName = null, actorRole = null }) => {
  if (!Array.isArray(transitions) || transitions.length === 0) return;
  const timestamp = new Date().toISOString();

  for (const [clientId, entry] of clients.entries()) {
    try {
      const visibleSpks = [];
      const revokedIds = [];

      for (const item of transitions) {
        if (!item?.spk) continue;
        if (canUserReceiveSpkEvent(entry.user, item.spk)) {
          visibleSpks.push(item.spk);
        } else if (wasVendorVisibleBefore(entry.user, item.oldVendorId, item.oldStatus)) {
          revokedIds.push(item.spk.id);
        }
      }

      if (visibleSpks.length > 0 || revokedIds.length > 0) {
        sendSseEvent(entry.res, 'spk_update', {
          type: 'BULK_TRANSITIONED',
          spks: visibleSpks,
          revokedIds,
          actorName,
          actorRole,
          timestamp
        });
      }
    } catch {
      removeClient(clientId);
    }
  }
};

const closeAllClients = () => {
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
  addClient,
  removeClient,
  broadcastSpkEvent,
  broadcastBulkSpkTransitions,
  closeAllClients,
  canUserReceiveSpkEvent
};
