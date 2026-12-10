/**
 * SheetToDashboard — Server Side (Google Apps Script)
 * MIT License — Open Source 3-Column Google Sheet Dashboard
 *
 * ZERO Drive permissions required: uses SpreadsheetApp only.
 * Plug-and-Play setup:
 *   1. Open any Google Sheet -> Extensions -> Apps Script
 *   2. Paste this file into Code.gs and Index.html into an HTML file named "Index"
 *   3. Deploy -> New deployment -> Web app (Execute as: Me)
 *
 * Optional Script Properties (Project Settings -> Script Properties):
 *   APP_PASSWORD   = optional login lock password (leave blank for instant access)
 *   SHEET_ID       = optional Spreadsheet ID if not bound directly to the Sheet
 *   TAB_NAME       = optional specific tab name (auto-selects first data sheet otherwise)
 *   SHEET_TAB_GID  = optional numeric tab GID
 */

const VERSION = 'v1.0 MIT';
const LOGIN_DAYS = 30;
const MAX_TRIES = 5;

const SHEET_COLS = {
  month: ['month', 'period'],
  client: ['client', 'category', 'habit', 'item', 'group', 'label'],
  received: ['received', 'amount', 'price', 'spent', 'total', 'count', 'hours', 'value'],
  pending: ['pending', 'due', 'balance'],
  invoice: ['invoice date', 'invoice', 'bill date', 'billing date'],
  date: ['date', 'date paid', 'paid date', 'entry date', 'logged date'],
  text: ['text', 'description', 'details', 'task', 'item name'],
  type: ['type', 'kind', 'tag'],
  tasks: ['tasks', 'task count', 'qty', 'sessions'],
  notes: ['notes', 'note', 'comment', 'comments']
};

const MON3 = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('SheetToDashboard')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = (props.getProperty('SHEET_ID') || props.getProperty('MONEY_SHEET_ID') || '').trim();
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) {}
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('Open this script via Extensions -> Apps Script inside your Google Sheet, or set SHEET_ID in Project Settings -> Script Properties.');
}

function getDataSheet_(ss) {
  const props = PropertiesService.getScriptProperties();
  const tabName = (props.getProperty('TAB_NAME') || '').trim().toLowerCase();
  const gidRaw = (props.getProperty('SHEET_TAB_GID') || props.getProperty('MONEY_TAB_GID') || '').trim();
  const sheets = ss.getSheets();
  if (tabName) {
    const byName = sheets.find(t => t.getName().trim().toLowerCase() === tabName);
    if (byName) return byName;
  }
  if (gidRaw) {
    const gid = +gidRaw;
    const byGid = sheets.find(t => t.getSheetId() === gid);
    if (byGid) return byGid;
  }
  const fallback = sheets.find(t => !/^(checklist|notes)$/i.test(t.getName().trim()));
  return fallback || sheets[0];
}

// ---------- optional password & access ----------

function hash_(t) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t)));
}

function getPassword_() {
  return (PropertiesService.getScriptProperties().getProperty('APP_PASSWORD') || '').trim();
}

function login(pw) {
  const real = getPassword_();
  if (!real) return { token: 'open-mode', openMode: true, days: LOGIN_DAYS };
  const cache = CacheService.getScriptCache();
  const fails = +(cache.get('fails') || 0);
  if (fails >= MAX_TRIES) throw new Error('Too many wrong passwords. Try again in 15 minutes.');
  Utilities.sleep(450);
  if (String(pw) !== real) {
    cache.put('fails', String(fails + 1), 900);
    throw new Error('Wrong password.' + (fails + 1 >= MAX_TRIES ? ' Locked for 15 minutes.' : ''));
  }
  cache.remove('fails');
  return issueToken_(real);
}

function autoLogin() {
  const real = getPassword_();
  if (!real) return { token: 'open-mode', openMode: true, days: LOGIN_DAYS };
  const me = Session.getEffectiveUser().getEmail();
  const who = Session.getActiveUser().getEmail();
  if (!who || !me || who !== me) return null;
  return issueToken_(real);
}

function issueToken_(real) {
  const props = PropertiesService.getScriptProperties();
  const token = Utilities.getUuid() + Utilities.getUuid();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const all = tokens_(), now = Date.now();
    Object.keys(all).forEach(k => { if (all[k].exp < now) delete all[k]; });
    all[hash_(token)] = { exp: now + LOGIN_DAYS * 864e5, pw: hash_(real) };
    props.setProperty('TOKENS', JSON.stringify(all));
  } finally {
    lock.releaseLock();
  }
  return { token: token, openMode: false, days: LOGIN_DAYS };
}

function logout(token) {
  if (!getPassword_()) return true;
  const all = tokens_();
  delete all[hash_(token)];
  PropertiesService.getScriptProperties().setProperty('TOKENS', JSON.stringify(all));
  return true;
}

function revokeAllTokens(token) {
  check_(token);
  if (!getPassword_()) return true;
  const keep = hash_(token);
  const all = tokens_();
  const next = {};
  if (all[keep]) next[keep] = all[keep];
  PropertiesService.getScriptProperties().setProperty('TOKENS', JSON.stringify(next));
  return true;
}

function check_(token) {
  const real = getPassword_();
  if (!real) return;
  const t = tokens_()[hash_(token || '')];
  if (!token || !t || t.exp < Date.now() || t.pw !== hash_(real)) throw new Error('LOCKED');
}

function tokens_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('TOKENS') || '{}'); } catch (e) { return {}; }
}

function adminOnly_() {
  const me = Session.getEffectiveUser().getEmail();
  const who = Session.getActiveUser().getEmail();
  if (!who || who !== me) throw new Error('Run this from the Apps Script editor.');
}

// ---------- main dashboard endpoint ----------

function getInsights(token) {
  check_(token);
  const ss = getSpreadsheet_();
  const sh = getDataSheet_(ss);
  const props = PropertiesService.getScriptProperties();
  const rev = props.getProperty('DASH_REV') || '0';
  const cacheKey = 'std_' + ss.getId().slice(0, 10) + '_' + sh.getSheetId() + '_' + sh.getLastRow() + '_' + sh.getLastColumn() + '_' + rev;
  const cache = CacheService.getScriptCache();
  try {
    const hit = cache.get(cacheKey);
    if (hit) return JSON.parse(hit);
  } catch (e) {}

  const sheetData = readSheetRows_(ss, sh);
  const res = {
    version: VERSION,
    openMode: !getPassword_(),
    sheetName: ss.getName(),
    tabName: sh.getName(),
    sheetUrl: ss.getUrl() + '#gid=' + sh.getSheetId(),
    money: sheetData,
    checklist: readChecklist_(ss),
    studioNotes: readStudioNotes_(ss),
    audit: auditRows_(sheetData.rows),
    at: new Date().toISOString()
  };

  try {
    const json = JSON.stringify(res);
    if (json.length < 95000) cache.put(cacheKey, json, 300);
  } catch (e) {}
  return res;
}

function readSheetRows_(ss, sh) {
  if (sh.getLastRow() < 2) return { rows: [], missing: [], headers: [] };
  const all = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const rawHead = all[0].map(h => String(h || '').trim());
  const head = rawHead.map(h => h.toLowerCase());

  const at = {}, missing = [];
  Object.keys(SHEET_COLS).forEach(k => {
    const idx = head.findIndex(h => SHEET_COLS[k].indexOf(h) >= 0);
    at[k] = idx;
    if (idx < 0) missing.push(k);
  });

  const tz = Session.getScriptTimeZone();
  const num = v => {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const cleaned = String(v || '').replace(/[^0-9.-]/g, '');
    const n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
  };
  const get = (r, k) => (at[k] >= 0 ? r[at[k]] : '');

  const parseMonth = v => {
    if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM');
    const s = String(v || '').trim();
    if (!s) return '';
    const iso = /^(\d{4})[-/](\d{1,2})/.exec(s);
    if (iso) return iso[1] + '-' + ('0' + +iso[2]).slice(-2);
    const m = /([a-z]{3})[a-z]*[^0-9]*(\d{2,4})/i.exec(s);
    if (!m || !MON3[m[1].toLowerCase()]) return '';
    const y = m[2].length === 2 ? 2000 + +m[2] : +m[2];
    return y + '-' + ('0' + MON3[m[1].toLowerCase()]).slice(-2);
  };

  const parseDay = (v, mon) => {
    if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
    const s = String(v || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = /(\d{1,2})\s*([a-z]{3})[a-z]*\s*(\d{2,4})?/i.exec(s);
    if (!m || !MON3[m[2].toLowerCase()] || !mon) return '';
    const mm = MON3[m[2].toLowerCase()], my = +mon.slice(0, 4), mo = +mon.slice(5);
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : (mm < mo - 6 ? my + 1 : mm > mo + 6 ? my - 1 : my);
    return y + '-' + ('0' + mm).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  };

  const rows = [];
  for (let i = 1; i < all.length; i++) {
    const r = all[i];
    const cat = String(get(r, 'client') || '').trim();
    let mon = parseMonth(get(r, 'month'));
    if (!mon && at.date >= 0) mon = parseMonth(get(r, 'date'));
    if (!mon || !cat) continue;
    const received = num(get(r, 'received'));
    const pending = num(get(r, 'pending'));
    const tasksRaw = Math.round(num(get(r, 'tasks')));
    rows.push({
      month: mon,
      invoice: parseDay(get(r, 'invoice'), mon),
      date: parseDay(get(r, 'date'), mon),
      client: cat,
      text: String(get(r, 'text') || '').trim(),
      type: String(get(r, 'type') || '').trim(),
      received: received,
      pending: pending,
      tasks: tasksRaw > 0 ? tasksRaw : 1,
      notes: String(get(r, 'notes') || '').trim(),
      row: i + 1
    });
  }
  return {
    rows: rows,
    missing: missing,
    headers: rawHead,
    url: ss.getUrl() + '#gid=' + sh.getSheetId()
  };
}

function auditRows_(rows) {
  const issues = [];
  rows.forEach(r => {
    if (r.received < 0 || r.pending < 0) {
      issues.push({ row: r.row, month: r.month, client: r.client, text: r.text, severity: 'red', issue: 'Negative value found in Amount / Pending column' });
    }
  });
  return issues;
}

// ---------- One-click Google Sheet Rules helper (run once from Apps Script editor) ----------
function setupSheetRules() {
  adminOnly_();
  const ss = getSpreadsheet_();
  const sh = getDataSheet_(ss);
  const maxR = Math.max(sh.getMaxRows(), 200);
  const maxC = Math.max(sh.getLastColumn(), 3);
  const head = sh.getRange(1, 1, 1, maxC).getValues()[0].map(h => String(h || '').trim().toLowerCase());
  const idx = k => head.findIndex(h => SHEET_COLS[k].indexOf(h) >= 0) + 1;
  const colLetter = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - m) / 26); } return s; };

  const cRec = idx('received'), cPend = idx('pending');
  const rules = [];
  const fullRange = sh.getRange(2, 1, maxR - 1, maxC);
  if (cRec > 0) {
    const rCol = colLetter(cRec);
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$' + rCol + '2<0')
      .setBackground('#fce8e6').setFontColor('#b3261e').setRanges([fullRange]).build());
  }
  if (cPend > 0) {
    const pCol = colLetter(cPend);
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$' + pCol + '2<0')
      .setBackground('#fce8e6').setFontColor('#b3261e').setRanges([fullRange]).build());
  }
  if (rules.length) sh.setConditionalFormatRules(rules);

  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, maxC).setFontWeight('bold');
  const p = sh.getRange(1, 1, 1, maxC).protect().setDescription('Locked Header Row');
  p.setWarningOnly(true);
  Logger.log('Header frozen + negative-number highlight rules applied to "' + sh.getName() + '".');
}

// ---------- Server-side PDF conversion (returns base64 for client download or password lock) ----------
function generateReportPdf(token, filename, html) {
  check_(token);
  const safeName = String(filename || 'SheetToDashboard-Report.pdf')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'SheetToDashboard-Report.pdf';
  const finalName = /\.pdf$/i.test(safeName) ? safeName : safeName + '.pdf';
  const body = String(html || '');
  if (!body || body.length > 1500000) throw new Error('Report HTML is empty or too large.');
  const blob = Utilities.newBlob(body, 'text/html', 'report.html').getAs('application/pdf');
  blob.setName(finalName);
  return { filename: finalName, base64: Utilities.base64Encode(blob.getBytes()) };
}

// ---------- Two-way synced Checklist & Notes tabs ----------
function bumpDashRev_() {
  PropertiesService.getScriptProperties().setProperty('DASH_REV', String(Date.now()));
}

function ensureChecklistSheet_(ss) {
  let sh = ss.getSheetByName('Checklist');
  if (!sh) {
    sh = ss.insertSheet('Checklist');
    sh.appendRow(['Item', 'Done', 'Updated']);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 3).setFontWeight('bold');
    sh.setColumnWidth(1, 380);
    sh.setColumnWidth(2, 80);
    sh.setColumnWidth(3, 130);
    const cbRule = SpreadsheetApp.newDataValidation().requireCheckbox().build();
    sh.getRange(2, 2, 200, 1).setDataValidation(cbRule);
  }
  return sh;
}

function ensureNotesSheet_(ss) {
  let sh = ss.getSheetByName('Notes');
  if (!sh) {
    sh = ss.insertSheet('Notes');
    sh.appendRow(['Date', 'Category', 'Status', 'Note']);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 4).setFontWeight('bold');
    sh.setColumnWidth(1, 110);
    sh.setColumnWidth(2, 180);
    sh.setColumnWidth(3, 130);
    sh.setColumnWidth(4, 380);
  }
  return sh;
}

function readChecklist_(ss) {
  const sh = ensureChecklistSheet_(ss);
  if (sh.getLastRow() < 2) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
  const out = [];
  for (let i = 0; i < vals.length; i++) {
    const text = String(vals[i][0] || '').trim();
    if (!text) continue;
    const rawDone = vals[i][1];
    const done = rawDone === true || String(rawDone).toLowerCase() === 'true' || String(rawDone).toLowerCase() === 'yes';
    out.push({ id: 'sr' + (i + 2), text: text, done: done, updated: String(vals[i][2] || '').trim() });
  }
  return out;
}

function saveChecklist(token, items) {
  check_(token);
  const ss = getSpreadsheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = ensureChecklistSheet_(ss);
    const list = Array.isArray(items) ? items : [];
    const tz = Session.getScriptTimeZone();
    const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
    const clean = [];
    for (let i = 0; i < list.length; i++) {
      const text = String((list[i] && list[i].text) || '').trim();
      if (!text) continue;
      clean.push([text, Boolean(list[i].done), String(list[i].updated || nowStr)]);
    }
    const maxOld = Math.max(sh.getLastRow() - 1, 0);
    if (maxOld > 0) sh.getRange(2, 1, maxOld, 3).clearContent();
    if (clean.length > 0) {
      sh.getRange(2, 1, clean.length, 3).setValues(clean);
      const cbRule = SpreadsheetApp.newDataValidation().requireCheckbox().build();
      sh.getRange(2, 2, Math.max(clean.length + 20, 50), 1).setDataValidation(cbRule);
    }
    bumpDashRev_();
    return readChecklist_(ss);
  } finally {
    lock.releaseLock();
  }
}

function readStudioNotes_(ss) {
  const sh = ensureNotesSheet_(ss);
  if (sh.getLastRow() < 2) return [];
  const tz = Session.getScriptTimeZone();
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
  const out = [];
  for (let i = 0; i < vals.length; i++) {
    const note = String(vals[i][3] || '').trim();
    const cat = String(vals[i][1] || '').trim();
    if (!note && !cat) continue;
    const rawD = vals[i][0];
    const dateStr = rawD instanceof Date ? Utilities.formatDate(rawD, tz, 'yyyy-MM-dd') : String(rawD || '').trim();
    out.push({ row: i + 2, date: dateStr, client: cat || 'General', status: String(vals[i][2] || '').trim() || 'Active', note: note });
  }
  return out;
}

function saveStudioNote(token, entry) {
  check_(token);
  const ss = getSpreadsheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = ensureNotesSheet_(ss);
    const tz = Session.getScriptTimeZone();
    const d = String((entry && entry.date) || '').trim() || Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    const c = String((entry && entry.client) || '').trim() || 'General';
    const st = String((entry && entry.status) || '').trim() || 'Active';
    const nt = String((entry && entry.note) || '').trim();
    if (!nt) throw new Error('Note text cannot be empty.');
    const row = +(entry && entry.row || 0);
    if (row >= 2 && row <= sh.getLastRow()) {
      sh.getRange(row, 1, 1, 4).setValues([[d, c, st, nt]]);
    } else {
      sh.appendRow([d, c, st, nt]);
    }
    bumpDashRev_();
    return readStudioNotes_(ss);
  } finally {
    lock.releaseLock();
  }
}

function deleteStudioNote(token, row) {
  check_(token);
  const ss = getSpreadsheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = ensureNotesSheet_(ss);
    const r = +row;
    if (r >= 2 && r <= sh.getLastRow()) sh.deleteRow(r);
    bumpDashRev_();
    return readStudioNotes_(ss);
  } finally {
    lock.releaseLock();
  }
}

function testConnection() {
  adminOnly_();
  const ss = getSpreadsheet_();
  const sh = getDataSheet_(ss);
  const data = readSheetRows_(ss, sh);
  Logger.log('Connected Spreadsheet: ' + ss.getName());
  Logger.log('Active Data Tab: ' + sh.getName());
  Logger.log('Rows read: ' + data.rows.length + ' | Missing optional headers: ' + (data.missing.join(', ') || 'none'));
  Logger.log('Open mode (no APP_PASSWORD): ' + !getPassword_());
}
