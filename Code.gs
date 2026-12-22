/**
 * Badminton Schedule — Google Apps Script Backend (Token Auth & Cloud Sync)
 * Version: 2026.12.22-v4
 *
 * Deployment settings:
 *   - Execute as: Me
 *   - Who has access: Anyone
 *
 * Optional Script Properties (Project Settings -> Script Properties):
 *   - ADMIN_KEY: secret admin token (overrides FALLBACK_ADMIN_KEY below)
 *   - HOST_WHATSAPP_NUMBER: international digits only, e.g. 6589175684
 */

const FALLBACK_ADMIN_KEY = 'CHANGE_ME_ADMIN_SECRET';
const FALLBACK_HOST_WHATSAPP = '6589175684';

const FOLDER_NAME = 'Badminton_Schedule_Sync';
const DB_FILE_NAME = 'badminton_schedule_db.json';
const TOKENS_FILE_NAME = 'badminton_access_tokens.json';

const INITIAL_SESSIONS = [
  {
    id: '2026-12-20-1800',
    date: '2026-12-20',
    start: '18:00',
    end: '20:00',
    venue: 'Bishan CC Court 1 and Court 2',
    maxSlots: 12,
    players: ['See+2', 'Julian', 'Yuan Song', 'Edmund', 'Sachin', 'Jay', 'Hans', 'Ming', 'Angel', 'See', 'See +1', 'See+3']
  },
  {
    id: '2026-12-21-1830',
    date: '2026-12-21',
    start: '18:30',
    end: '20:30',
    venue: 'Thomson CC Court 2',
    maxSlots: 6,
    players: ['Kai/Julian', 'Nicky TS', 'Yuan Song', 'Zhao Wei', 'Jay', '']
  },
  {
    id: '2026-12-22-1930',
    date: '2026-12-22',
    start: '19:30',
    end: '21:30',
    venue: 'Thomson CC Court 1',
    maxSlots: 6,
    players: ['SC', 'Louisa', 'Angel', 'Nicky TS', 'Yuan Song', 'Angel +1']
  },
  {
    id: '2026-12-24-1930',
    date: '2026-12-24',
    start: '19:30',
    end: '21:30',
    venue: 'Thomson CC Court 2',
    maxSlots: 6,
    players: ['Ashley (F)', 'Wenkai', 'Julian', 'Andrian', 'Shu Hui (F)', '']
  },
  {
    id: '2026-12-27-1630',
    date: '2026-12-27',
    start: '16:30',
    end: '18:30',
    venue: 'Court 1',
    maxSlots: 6,
    players: ['Julian', '', '', '', '', '']
  },
  {
    id: '2026-12-27-1830',
    date: '2026-12-27',
    start: '18:30',
    end: '20:30',
    venue: 'Court 1',
    maxSlots: 6,
    players: ['Julian', '', '', '', '', '']
  },
  {
    id: '2026-12-28-1830',
    date: '2026-12-28',
    start: '18:30',
    end: '20:30',
    venue: 'Court 1',
    maxSlots: 6,
    players: ['Julian', '', '', '', '', '']
  },
  {
    id: '2026-12-31-1530',
    date: '2026-12-31',
    start: '15:30',
    end: '17:30',
    venue: 'Court 1',
    maxSlots: 6,
    players: ['Julian', '', '', '', '', '']
  }
];

function getAdminKey_() {
  try {
    const val = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
    if (val && val.trim()) return val.trim();
  } catch (_) {}
  return FALLBACK_ADMIN_KEY;
}

function getHostWhatsapp_() {
  try {
    const val = PropertiesService.getScriptProperties().getProperty('HOST_WHATSAPP_NUMBER');
    if (val && val.trim()) return val.trim().replace(/[^\d]/g, '');
  } catch (_) {}
  return FALLBACK_HOST_WHATSAPP;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateFolder_() {
  const folders = DriveApp.getFoldersByName(FOLDER_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(FOLDER_NAME);
}

function getOrCreateJsonFile_(fileName, defaultObj) {
  const folder = getOrCreateFolder_();
  const files = folder.getFilesByName(fileName);
  if (files.hasNext()) {
    return files.next();
  }
  const content = JSON.stringify(defaultObj, null, 2);
  return folder.createFile(fileName, content, 'application/json');
}

function readDb_() {
  const seed = {
    version: '2026.12.22-v4',
    updatedAt: new Date().toISOString(),
    updatedBy: 'seed',
    sessions: INITIAL_SESSIONS
  };
  const file = getOrCreateJsonFile_(DB_FILE_NAME, seed);
  let data = {};
  try {
    data = JSON.parse(file.getBlob().getDataAsString() || '{}');
  } catch (_) {
    data = {};
  }
  if (!Array.isArray(data.sessions) || data.sessions.length === 0) {
    data = seed;
    file.setContent(JSON.stringify(data, null, 2));
  }
  return { file, data };
}

function readTokens_() {
  const file = getOrCreateJsonFile_(TOKENS_FILE_NAME, { tokens: [] });
  let data = {};
  try {
    data = JSON.parse(file.getBlob().getDataAsString() || '{}');
  } catch (_) {
    data = {};
  }
  if (!Array.isArray(data.tokens)) {
    data = { tokens: [] };
  }
  return { file, data };
}

function saveTokens_(file, tokens) {
  file.setContent(JSON.stringify({ tokens }, null, 2));
}

function generateToken_(length) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < (length || 12); i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function computeExpiryIso_(durationCode) {
  const now = new Date();
  switch (String(durationCode || '7d')) {
    case '1d':
      return new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString();
    case '7d':
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    case '1m': {
      const d = new Date(now.getTime());
      d.setMonth(d.getMonth() + 1);
      return d.toISOString();
    }
    case '3m': {
      const d = new Date(now.getTime());
      d.setMonth(d.getMonth() + 3);
      return d.toISOString();
    }
    case '6m': {
      const d = new Date(now.getTime());
      d.setMonth(d.getMonth() + 6);
      return d.toISOString();
    }
    case 'never':
      return null;
    default:
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  }
}

function validateAccess_(k) {
  const hostWhatsapp = getHostWhatsapp_();
  const key = String(k || '').trim();
  if (!key) {
    return { ok: false, reason: 'invalid', hostWhatsapp };
  }
  if (key === getAdminKey_()) {
    return {
      ok: true,
      role: 'admin',
      isOwner: true,
      label: 'Host (Admin)',
      expiresAt: null,
      hostWhatsapp
    };
  }
  const { file, data } = readTokens_();
  const idx = data.tokens.findIndex(t => t && t.token === key);
  if (idx === -1) {
    return { ok: false, reason: 'invalid', hostWhatsapp };
  }
  const rec = data.tokens[idx];
  if (rec.revoked === true) {
    return { ok: false, reason: 'revoked', hostWhatsapp };
  }
  if (rec.expiresAt && Date.now() > new Date(rec.expiresAt).getTime()) {
    return { ok: false, reason: 'expired', hostWhatsapp };
  }
  const normalizedRole = rec.role === 'admin' ? 'admin' : (rec.role === 'join' ? 'join' : 'view');
  return {
    ok: true,
    role: normalizedRole,
    isOwner: false,
    label: rec.label || 'Guest',
    expiresAt: rec.expiresAt || null,
    hostWhatsapp,
    tokenFile: file,
    tokenData: data,
    tokenIndex: idx
  };
}

function slotsOnlyEditValid_(existingSessions, incomingSessions) {
  if (!Array.isArray(existingSessions) || !Array.isArray(incomingSessions)) return false;
  if (existingSessions.length !== incomingSessions.length) return false;
  const byId = {};
  for (let i = 0; i < existingSessions.length; i++) {
    byId[existingSessions[i].id] = existingSessions[i];
  }
  for (let i = 0; i < incomingSessions.length; i++) {
    const inc = incomingSessions[i];
    const ex = byId[inc.id];
    if (!ex) return false;
    if (ex.date !== inc.date || ex.start !== inc.start || ex.end !== inc.end) return false;
    if (String(ex.venue || '').trim() !== String(inc.venue || '').trim()) return false;
    if (Number(ex.maxSlots) !== Number(inc.maxSlots)) return false;
    if (!Array.isArray(inc.players) || inc.players.length > Number(ex.maxSlots)) return false;
  }
  return true;
}

function sortTokensNewestFirst_(tokens) {
  return (tokens || []).slice().sort((a, b) => {
    const ta = a && a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b && b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });
}

function doGet(e) {
  try {
    const k = e && e.parameter ? e.parameter.k : '';
    const auth = validateAccess_(k);
    if (!auth.ok) {
      return jsonOut_({
        ok: false,
        reason: auth.reason,
        hostWhatsapp: auth.hostWhatsapp
      });
    }

    if (auth.tokenFile && auth.tokenData && typeof auth.tokenIndex === 'number') {
      auth.tokenData.tokens[auth.tokenIndex].lastUsedAt = new Date().toISOString();
      saveTokens_(auth.tokenFile, auth.tokenData.tokens);
    }

    const { data: db } = readDb_();
    return jsonOut_({
      ok: true,
      role: auth.role,
      isOwner: Boolean(auth.isOwner),
      label: auth.label,
      expiresAt: auth.expiresAt,
      hostWhatsapp: auth.hostWhatsapp,
      schedule: db
    });
  } catch (err) {
    return jsonOut_({ ok: false, reason: 'server_error', error: String(err), hostWhatsapp: getHostWhatsapp_() });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const auth = validateAccess_(body.k);
    if (!auth.ok) {
      return jsonOut_({
        ok: false,
        reason: auth.reason,
        error: 'Access denied: ' + auth.reason,
        hostWhatsapp: auth.hostWhatsapp
      });
    }

    const action = String(body.action || 'update_schedule');

    if (action === 'update_schedule') {
      if (auth.role === 'view') {
        return jsonOut_({ ok: false, error: 'View-only access' });
      }
      if (!Array.isArray(body.sessions)) {
        return jsonOut_({ ok: false, error: 'Missing sessions array' });
      }

      const { file: dbFile, data: current } = readDb_();
      if (auth.role === 'join' && !slotsOnlyEditValid_(current.sessions, body.sessions)) {
        return jsonOut_({ ok: false, error: 'Join role can only update player slots.' });
      }

      const incomingTs = body.updatedAt ? new Date(body.updatedAt).getTime() : Date.now();
      const existingTs = current.updatedAt ? new Date(current.updatedAt).getTime() : 0;

      if (!body.force && existingTs > incomingTs && Array.isArray(current.sessions)) {
        return jsonOut_({
          ok: false,
          conflict: true,
          message: 'Remote data is newer',
          remote: current
        });
      }

      const nextPayload = {
        ok: true,
        version: body.version || current.version || '2026.12.22-v4',
        updatedAt: body.updatedAt || new Date().toISOString(),
        updatedBy: auth.label || 'web',
        sessions: body.sessions
      };
      dbFile.setContent(JSON.stringify(nextPayload, null, 2));
      return jsonOut_(nextPayload);
    }

    // All actions below require ADMIN (Owner or Co-Host)
    if (auth.role !== 'admin') {
      return jsonOut_({ ok: false, error: 'Admin access required' });
    }

    const { file: tokFile, data: tokData } = readTokens_();

    if (action === 'list_tokens') {
      return jsonOut_({
        ok: true,
        tokens: sortTokensNewestFirst_(tokData.tokens),
        hostWhatsapp: auth.hostWhatsapp
      });
    }

    if (action === 'create_token') {
      const label = String(body.label || 'Guest').trim().slice(0, 60) || 'Guest';
      const requestedRole = body.role === 'admin' ? 'admin' : (body.role === 'join' ? 'join' : 'view');
      if (requestedRole === 'admin' && !auth.isOwner) {
        return jsonOut_({ ok: false, error: 'Only the Owner can create Co-Host (Admin) links.' });
      }
      const role = requestedRole;
      const durationCode = ['1d', '7d', '1m', '3m', '6m', 'never'].includes(body.durationCode)
        ? body.durationCode
        : '7d';

      let token = generateToken_(12);
      const existingSet = {};
      tokData.tokens.forEach(t => { if (t && t.token) existingSet[t.token] = true; });
      while (existingSet[token]) token = generateToken_(12);

      const rec = {
        token,
        label,
        role,
        durationCode,
        createdAt: new Date().toISOString(),
        expiresAt: computeExpiryIso_(durationCode),
        revoked: false,
        lastUsedAt: null
      };
      tokData.tokens.push(rec);
      saveTokens_(tokFile, tokData.tokens);
      return jsonOut_({
        ok: true,
        token: rec,
        tokens: sortTokensNewestFirst_(tokData.tokens)
      });
    }

    if (action === 'revoke_token') {
      const target = String(body.token || '').trim();
      const rec = tokData.tokens.find(t => t && t.token === target);
      if (!rec) return jsonOut_({ ok: false, error: 'Token not found' });
      if (rec.role === 'admin' && !auth.isOwner) {
        return jsonOut_({ ok: false, error: 'Only the Owner can kick a Co-Host.' });
      }
      rec.revoked = true;
      saveTokens_(tokFile, tokData.tokens);
      return jsonOut_({ ok: true, tokens: sortTokensNewestFirst_(tokData.tokens) });
    }

    if (action === 'extend_token') {
      const target = String(body.token || '').trim();
      const durationCode = ['1d', '7d', '1m', '3m', '6m', 'never'].includes(body.durationCode)
        ? body.durationCode
        : '7d';
      const rec = tokData.tokens.find(t => t && t.token === target);
      if (!rec) return jsonOut_({ ok: false, error: 'Token not found' });
      if (rec.role === 'admin' && !auth.isOwner) {
        return jsonOut_({ ok: false, error: 'Only the Owner can extend a Co-Host.' });
      }
      rec.durationCode = durationCode;
      rec.expiresAt = computeExpiryIso_(durationCode);
      rec.revoked = false;
      saveTokens_(tokFile, tokData.tokens);
      return jsonOut_({ ok: true, token: rec, tokens: sortTokensNewestFirst_(tokData.tokens) });
    }

    if (action === 'update_token_role') {
      const target = String(body.token || '').trim();
      const role = body.role === 'admin' ? 'admin' : (body.role === 'join' ? 'join' : 'view');
      const rec = tokData.tokens.find(t => t && t.token === target);
      if (!rec) return jsonOut_({ ok: false, error: 'Token not found' });
      if ((rec.role === 'admin' || role === 'admin') && !auth.isOwner) {
        return jsonOut_({ ok: false, error: 'Only the Owner can assign or change Co-Host (Admin) role.' });
      }
      rec.role = role;
      saveTokens_(tokFile, tokData.tokens);
      return jsonOut_({ ok: true, token: rec, tokens: sortTokensNewestFirst_(tokData.tokens) });
    }

    if (action === 'delete_token') {
      const target = String(body.token || '').trim();
      const rec = tokData.tokens.find(t => t && t.token === target);
      if (!rec) return jsonOut_({ ok: false, error: 'Token not found' });
      if (rec.role === 'admin' && !auth.isOwner) {
        return jsonOut_({ ok: false, error: 'Only the Owner can delete a Co-Host link.' });
      }
      tokData.tokens = tokData.tokens.filter(t => t && t.token !== target);
      saveTokens_(tokFile, tokData.tokens);
      return jsonOut_({ ok: true, tokens: sortTokensNewestFirst_(tokData.tokens) });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
