'use strict';
// Isolated persistence for Build Forge's "Meu Char" (userData/forge/character.json + userData/pob-builds/forge-character.xml).
// Completely separate from v0.12.0's official /meu-personagem (pob-builds/character.xml) and Build do Guia.
const fs = require('node:fs');
const path = require('node:path');
const { isPobXml } = require('../pob/pob-build-data.cjs');

const CHAR_FORMAT = 1;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_POB_BYTES = 16 * 1024 * 1024;
const MAX = { groups: 40, gems: 12, nodes: 3000, items: 40, mods: 40, text: 300, raw: 12000 };
const SOURCE_KINDS = new Set(['ninja', 'ggg', 'pob', 'upstream', 'manual']);
const RE_SLOT = /^(?:weapon|offhand|helmet|body|gloves|boots|amulet|ring[123]|belt|flask\d|charm\d)$/;

let forgeDir = '';
let pobDir = '';

function initCharacterStore(dir, pobBuildsDir = '') {
  forgeDir = String(dir || '');
  pobDir = String(pobBuildsDir || '');
  if (forgeDir) fs.mkdirSync(forgeDir, { recursive: true });
}

const charFile = () => path.join(forgeDir, 'character.json');
const charXmlFile = () => (pobDir ? path.join(pobDir, 'forge-character.xml') : '');
const getPobDir = () => pobDir;

const str = (v, max = MAX.text) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v) => (Number.isInteger(v) ? v : null);
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Default PoE 2 elemental resistance penalty inferred from character level. */
function defaultResPenaltyForLevel(level) {
  const lv = Number(level);
  if (!Number.isFinite(lv) || lv <= 0) return -60;
  if (lv <= 20) return 0;
  if (lv <= 35) return -10;
  if (lv <= 48) return -20;
  if (lv <= 58) return -30;
  if (lv <= 64) return -40;
  return -60;
}

function clampResPenalty(v, fallbackLevel = 80) {
  const n = Number(v);
  if (!Number.isFinite(n)) return defaultResPenaltyForLevel(fallbackLevel);
  return Math.max(-80, Math.min(0, Math.round(n)));
}

function cleanRequirements(r) {
  if (!isObj(r)) return undefined;
  const out = {};
  if (Number.isFinite(Number(r.level)) && Number(r.level) > 0) out.level = Math.round(Number(r.level));
  if (Number.isFinite(Number(r.str)) && Number(r.str) > 0) out.str = Math.round(Number(r.str));
  if (Number.isFinite(Number(r.dex)) && Number(r.dex) > 0) out.dex = Math.round(Number(r.dex));
  if (Number.isFinite(Number(r.int)) && Number(r.int) > 0) out.int = Math.round(Number(r.int));
  return Object.keys(out).length ? out : undefined;
}

function cleanCharacterItem(i) {
  if (!isObj(i) || !RE_SLOT.test(str(i.slot))) return null;
  const mods = list(i.mods, MAX.mods).filter((m) => typeof m === 'string').map((m) => str(m));
  if (!str(i.name) && !str(i.base) && !mods.length) return null;
  const item = {
    slot: i.slot,
    name: str(i.name),
    base: str(i.base),
    rarity: str(i.rarity) || 'rare',
    mods,
    implicitCount: Math.max(0, int(i.implicitCount) ?? 0),
  };
  if (typeof i.raw === 'string' && i.raw.trim()) item.raw = str(i.raw, MAX.raw);
  if (Number.isFinite(Number(i.itemLevel)) && Number(i.itemLevel) > 0) item.itemLevel = Math.round(Number(i.itemLevel));
  if (i.corrupted === true) item.corrupted = true;
  const reqs = cleanRequirements(i.requirements);
  if (reqs) item.requirements = reqs;
  return item;
}

function cleanGem(g) {
  if (!isObj(g) || !str(g.name)) return null;
  return { name: str(g.name), support: g.support === true, level: int(g.level), gameId: str(g.gameId) };
}

function cleanGroup(g) {
  if (!isObj(g)) return null;
  const gems = list(g.gems, MAX.gems).map(cleanGem).filter(Boolean);
  return gems.length ? { label: str(g.label), enabled: g.enabled !== false, gems } : null;
}

function cleanTree(t) {
  if (!isObj(t)) return null;
  const nodes = list(t.nodes, MAX.nodes).filter((n) => Number.isInteger(n) && n >= 0);
  if (!nodes.length) return null;
  const out = { version: str(t.version), nodes };
  if (Number.isInteger(t.classId)) out.classId = t.classId;
  if (Number.isInteger(t.ascendClassId)) out.ascendClassId = t.ascendClassId;
  return out;
}

function cleanCharacter(raw) {
  if (!isObj(raw) || raw.format !== CHAR_FORMAT) return null;
  const level = Math.max(1, Math.min(100, Math.round(Number(raw.level) || 1)));
  const source = isObj(raw.source) ? raw.source : {};
  const kind = SOURCE_KINDS.has(source.kind) ? source.kind : 'manual';
  const url = str(source.url, 2000);
  const pobXmlPath =
    typeof raw.pobXmlPath === 'string' && raw.pobXmlPath.trim() && /\.xml$/i.test(raw.pobXmlPath)
      ? raw.pobXmlPath.slice(0, 1000)
      : null;

  return {
    format: CHAR_FORMAT,
    name: str(raw.name) || 'Meu Char',
    ...(str(raw.accountName) ? { accountName: str(raw.accountName) } : {}),
    ...(str(raw.league) ? { league: str(raw.league) } : {}),
    className: str(raw.className),
    ascendancy: str(raw.ascendancy),
    level,
    source: url ? { kind, url } : { kind },
    importedAt: Number.isFinite(raw.importedAt) ? raw.importedAt : Date.now(),
    resPenalty: clampResPenalty(raw.resPenalty, level),
    items: list(raw.items, MAX.items).map(cleanCharacterItem).filter(Boolean),
    groups: list(raw.groups, MAX.groups).map(cleanGroup).filter(Boolean),
    tree: cleanTree(raw.tree),
    pobXmlPath,
  };
}

function loadCharacter() {
  if (!forgeDir) return null;
  try {
    const file = charFile();
    if (!fs.existsSync(file)) return null;
    if (fs.statSync(file).size > MAX_FILE_BYTES) return null;
    const loaded = cleanCharacter(JSON.parse(fs.readFileSync(file, 'utf8')));
    if (!loaded) return null;
    if (loaded.pobXmlPath && !fs.existsSync(loaded.pobXmlPath)) loaded.pobXmlPath = null;
    return loaded;
  } catch {
    return null;
  }
}

function writeXmlIfProvided(xml) {
  if (!xml || typeof xml !== 'string' || !pobDir) return null;
  if (Buffer.byteLength(xml, 'utf8') > MAX_POB_BYTES) return null;
  if (!isPobXml(xml)) return null;
  try {
    fs.mkdirSync(pobDir, { recursive: true });
    const target = charXmlFile();
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, xml, 'utf8');
    fs.renameSync(tmp, target);
    return target;
  } catch {
    return null;
  }
}

function removeSavedXml() {
  try {
    const target = charXmlFile();
    if (target && fs.existsSync(target)) fs.unlinkSync(target);
  } catch {
    /* best effort */
  }
}

function saveCharacter(raw, { xml = null, keepXml = false } = {}) {
  if (!forgeDir) return null;
  const cleaned = cleanCharacter(raw);
  if (!cleaned) return null;

  if (xml) {
    cleaned.pobXmlPath = writeXmlIfProvided(xml);
  } else if (!keepXml) {
    removeSavedXml();
    cleaned.pobXmlPath = null;
  } else if (cleaned.pobXmlPath && !fs.existsSync(cleaned.pobXmlPath)) {
    cleaned.pobXmlPath = null;
  }

  try {
    fs.mkdirSync(forgeDir, { recursive: true });
    const file = charFile();
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cleaned, null, 2), 'utf8');
    fs.renameSync(tmp, file);
    return cleaned;
  } catch {
    return null;
  }
}

function clearCharacter() {
  if (!forgeDir) return false;
  removeSavedXml();
  try {
    const file = charFile();
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return true;
  } catch {
    return false;
  }
}

Object.assign(exports, {
  CHAR_FORMAT,
  initCharacterStore,
  getPobDir,
  defaultResPenaltyForLevel,
  clampResPenalty,
  cleanCharacter,
  cleanCharacterItem,
  loadCharacter,
  saveCharacter,
  clearCharacter,
});
