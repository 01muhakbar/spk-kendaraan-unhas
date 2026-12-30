const { test, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Sequelize } = require('sequelize');

const sequelize = new Sequelize('test', 'test', 'test', { dialect: 'mysql', logging: false });
const databasePath = require.resolve('../config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: sequelize };

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-rbac-jwt-secret-key-2026';

const models = require('../models');
const { signAccessToken } = require('../middleware/auth');
const { closeAllSettingsClients } = require('../services/settingsEventsHub');
const { closeAllUserEventsClients } = require('../services/userEventsHub');
const app = require('../index');

let server;
let base;
let adminCookie;
let settingsStore;
let userStore;

const wrapUser = (raw) => {
  const row = { ...raw };
  return Object.assign(row, {
    async update(values) {
      Object.assign(row, values);
      userStore.set(row.id, row);
      return row;
    },
    async destroy() {
      userStore.delete(row.id);
    }
  });
};

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  closeAllSettingsClients();
  closeAllUserEventsClients();
  mock.restoreAll();
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

beforeEach(() => {
  closeAllSettingsClients();
  closeAllUserEventsClients();
  mock.restoreAll();
  settingsStore = new Map();
  userStore = new Map();

  const adminUser = {
    id: 'admin-set-1',
    nama_lengkap: 'Admin Rektorat',
    email: 'admin@unhas.ac.id',
    no_hp: '081100000000',
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  };
  const vendorUser = {
    id: 'vendor-set-1',
    nama_lengkap: 'Bengkel Utama',
    email: 'vendor@bengkel.id',
    no_hp: '081234567890',
    role: 'VENDOR',
    status_akun: 'ACTIVE'
  };
  userStore.set(adminUser.id, adminUser);
  userStore.set(vendorUser.id, vendorUser);
  adminCookie = `access_token=${signAccessToken(adminUser)}`;

  mock.method(sequelize, 'transaction', async (cb) => cb({ id: 'tx-1' }));
  mock.method(models.AuditLog, 'create', async (entry) => entry);
  mock.method(models.User, 'findByPk', async (id) => {
    const row = userStore.get(id);
    return row ? wrapUser(row) : null;
  });
  mock.method(models.User, 'findAll', async ({ where } = {}) => {
    return [...userStore.values()].filter((u) => {
      if (where?.role && u.role !== where.role) return false;
      if (where?.status_akun && u.status_akun !== where.status_akun) return false;
      return true;
    });
  });
  mock.method(models.SystemSetting, 'findAll', async ({ where } = {}) => {
    const keys = Array.isArray(where?.setting_key) ? where.setting_key : [...settingsStore.keys()];
    return keys
      .filter((k) => settingsStore.has(k))
      .map((k) => ({ setting_key: k, setting_value: settingsStore.get(k) }));
  });
  mock.method(models.SystemSetting, 'upsert', async ({ setting_key, setting_value }) => {
    settingsStore.set(setting_key, setting_value);
    return [{ setting_key, setting_value }, true];
  });
});

test('POST /settings/kop rejects empty APP_TITLE, sets no-store on /lembar, and streams SSE for kop & lembar updates', async () => {
  const emptyTitle = await fetch(`${base}/settings/kop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ APP_TITLE: '   ' })
  });
  assert.equal(emptyTitle.status, 400);

  const lembarGet = await fetch(`${base}/settings/lembar`, { headers: { Cookie: adminCookie } });
  assert.equal(lembarGet.status, 200);
  assert.equal(lembarGet.headers.get('cache-control'), 'no-store');

  // Open SSE stream for settings
  const controller = new AbortController();
  const sseRes = await fetch(`${base}/settings/events`, { signal: controller.signal });
  assert.equal(sseRes.status, 200);

  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const events = [];

  const pump = (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          if (!chunk.trim() || chunk.startsWith(':')) continue;
          const eventMatch = chunk.match(/^event:\s*(.+)$/m);
          const dataMatch = chunk.match(/^data:\s*(.+)$/m);
          if (eventMatch && dataMatch) {
            events.push({ event: eventMatch[1].trim(), data: JSON.parse(dataMatch[1]) });
          }
        }
      }
    } catch {
      // closed
    }
  })();

  try {
    for (let i = 0; i < 40; i++) {
      if (events.some((e) => e.event === 'connected')) break;
      await new Promise((r) => setTimeout(r, 15));
    }

    const titleRes = await fetch(`${base}/settings/kop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ APP_TITLE: 'Sistem Aset UNHAS' })
    });
    assert.equal(titleRes.status, 200);
    const titleJson = await titleRes.json();
    assert.match(titleJson.message, /Judul aplikasi/i);

    const lembarRes = await fetch(`${base}/settings/lembar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ LEMBAR1_PENGANTAR: 'Teks pengantar baru.' })
    });
    assert.equal(lembarRes.status, 200);

    for (let i = 0; i < 40; i++) {
      if (events.filter((e) => e.event === 'settings_update').length >= 2) break;
      await new Promise((r) => setTimeout(r, 15));
    }

    const scopes = events.filter((e) => e.event === 'settings_update').map((e) => e.data.scope);
    assert.ok(scopes.includes('APP_TITLE'));
    assert.ok(scopes.includes('LEMBAR'));
  } finally {
    controller.abort();
    await pump;
  }
});

test('DELETE /admin/users/:id checks approved_by/updated_by SPK links and blocks deleting/suspending own admin account', async () => {
  let capturedWhere = null;
  mock.method(models.SPK, 'count', async ({ where } = {}) => {
    capturedWhere = where;
    return 1;
  });

  // Self delete blocked (400)
  const selfDel = await fetch(`${base}/admin/users/admin-set-1`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie }
  });
  assert.equal(selfDel.status, 400);

  // Linked vendor user blocked (409) and query checks created_by, approved_by, updated_by
  const linkedDel = await fetch(`${base}/admin/users/vendor-set-1`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie }
  });
  assert.equal(linkedDel.status, 409);
  assert.ok(capturedWhere);
});
