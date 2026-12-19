'use strict';
const os = require('node:os');
const path = require('node:path');
const { app } = require('electron');
const fs = require('node:fs');
const { redactSecrets } = require('./security.cjs');

let debugFile = null;
let linesSinceCheck = 0;

// Sent for support: the Windows user folder (holds the account name) becomes "~" in every spelling.
let homePatterns = null;
function scrubPersonal(line) {
  if (!homePatterns) {
    const home = os.homedir() || '';
    const spellings = home ? [...new Set([JSON.stringify(home).slice(1, -1), home, home.split('\\').join('/')])] : [];
    homePatterns = spellings.map((h) => new RegExp(h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'));
  }
  let out = line;
  for (const re of homePatterns) out = out.replace(re, '~');
  return redactSecrets(out);
}

const DEV_CONSOLE_DIAG = /^(inicio|foco|atalho|jogo como administrador|jogo não encontrado|ipc recusado|overlay:|.+: janela não|.+: erro)/i;

function dlog(...args) {
  try {
    if (!debugFile) debugFile = path.join(app.getPath('userData'), 'debug.log');
    // Kept sync so a crash line still lands; the size check runs every 200 lines.
    if (linesSinceCheck-- <= 0) {
      linesSinceCheck = 200;
      if (fs.existsSync(debugFile) && fs.statSync(debugFile).size > 512 * 1024) fs.renameSync(debugFile, debugFile + '.old');
    }
    const line = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
    const safe = scrubPersonal(line);
    fs.appendFileSync(debugFile, new Date().toISOString() + ' ' + safe + '\n');
    if (process.env.ELECTRON_DEV_URL && DEV_CONSOLE_DIAG.test(String(args[0] || ''))) {
      console.log('[dev-diag]', safe);
    }
  } catch {
    /* ignore */
  }
}

Object.assign(exports, { dlog });
