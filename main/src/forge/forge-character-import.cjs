'use strict';
// Imports the player's actual PoE 2 character ("Meu Char") for Build Forge from:
// 1) Official v0.12.0 /meu-personagem saved XML (userData/pob-builds/character.xml)
// 2) poe.ninja profile URL or Account#1234 + League + Character
// 3) Official GGG authenticated session (trade-auth.cjs POESESSID, realm=poe2)
// 4) PoB2 export code / pobb.in / .xml file
const fs = require('node:fs');
const path = require('node:path');
const { importBuild } = require('../follow/follow-import.cjs');
const { pobXmlOf } = require('../follow/pob-follow.cjs');
const { FollowError } = require('../follow/follow-errors.cjs');
const { CHARACTER_FILE } = require('../character/character-profile.cjs');
const { LEGACY_SITE } = require('../trade/trade-site.cjs');
const pobData = require('../pob/pob-build-data.cjs');
const { CHAR_FORMAT, defaultResPenaltyForLevel } = require('./forge-character-store.cjs');

const MAX_POB_BYTES = 16 * 1024 * 1024;
const GGG_SITE = LEGACY_SITE || 'https://www.pathofexile.com';

const GGG_SLOT_MAP = {
  weapon: 'weapon',
  weapon2: 'weapon',
  offhand: 'offhand',
  offhand2: 'offhand',
  helm: 'helmet',
  helmet: 'helmet',
  bodyarmour: 'body',
  gloves: 'gloves',
  boots: 'boots',
  amulet: 'amulet',
  ring: 'ring1',
  ring1: 'ring1',
  ring2: 'ring2',
  ring3: 'ring3',
  belt: 'belt',
};

const RARITY_BY_FRAME = {
  0: 'normal',
  1: 'magic',
  2: 'rare',
  3: 'unique',
  9: 'unique',
};

function charFail(code, message) {
  throw new FollowError(code, message || code);
}

/** Normalizes "Account#1234" -> "Account-1234" and builds the poe.ninja PoE 2 character URL. */
function buildNinjaCharacterUrl(account, league, character) {
  const acc = String(account || '')
    .trim()
    .replace(/#/g, '-');
  const lg = String(league || '').trim();
  const ch = String(character || '').trim();
  if (!acc || !ch) charFail('empty');
  const leagueSlug = lg || 'standard';
  const e = encodeURIComponent;
  return `https://poe.ninja/poe2/profile/${e(acc)}/${e(leagueSlug)}/character/${e(ch)}`;
}

/** Parses "<Build ... level="88" ...>" from PoB2 XML when available. */
function parseLevelFromPobXml(xml) {
  if (typeof xml !== 'string' || !xml) return null;
  const m = /<Build\b[^>]*\blevel="(\d+)"/i.exec(xml);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : null;
}

/** Parses per-item raw PoB text and requirements from PoB2 XML so weapon DPS / armour / requirements stay exact. */
function parsePobItemExtras(xml) {
  const out = new Map();
  if (typeof xml !== 'string' || !xml) return out;
  const re = /<Item\b[^>]*\bid="(\d+)"[^>]*>([\s\S]*?)<\/Item>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const id = Number(m[1]);
    const raw = m[2]
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
    if (!raw) continue;
    const reqs = {};
    const lv = /^LevelReq:\s*(\d+)/im.exec(raw);
    if (lv) reqs.level = parseInt(lv[1], 10);
    const ilvl = /^Item Level:\s*(\d+)/im.exec(raw);
    const corrupted = /^Corrupted$/im.test(raw);
    out.set(id, {
      raw,
      itemLevel: ilvl ? parseInt(ilvl[1], 10) : undefined,
      corrupted,
      requirements: Object.keys(reqs).length ? reqs : undefined,
    });
  }
  return out;
}

function pickBestStage(stages) {
  if (!Array.isArray(stages) || !stages.length) return null;
  for (let i = stages.length - 1; i >= 0; i--) {
    if (stages[i]?.items?.length) return stages[i];
  }
  return stages[stages.length - 1];
}

function parseNinjaUrlMeta(url) {
  const m = /poe\.ninja\/poe2\/profile\/([^/]+)\/([^/]+)\/character\/([^/?#]+)/i.exec(String(url || ''));
  if (!m) return {};
  const dec = (s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  return {
    accountName: dec(m[1]),
    league: dec(m[2]),
    name: dec(m[3]),
  };
}

/** Converts a FollowBuild (produced by importBuild / PoB XML) into { character, xml }. */
function characterFromFollowBuild(build, meta = {}) {
  const xml = meta.xml || pobXmlOf(build) || '';
  const stage = pickBestStage(build?.stages || []);
  const urlMeta = parseNinjaUrlMeta(meta.url || build?.source?.url || '');
  const xmlLevel = parseLevelFromPobXml(xml);
  const level = Math.max(1, Math.min(100, Math.round(Number(meta.level) || xmlLevel || stage?.level || 80)));

  const extrasBySlot = new Map();
  if (xml) {
    try {
      const parsed = pobData.parseItems(xml);
      const extras = parsePobItemExtras(xml);
      const activeSet = parsed.sets?.[parsed.sets.length - 1];
      if (activeSet?.slots) {
        const model = require('../follow/follow-model.cjs');
        for (const [slotName, itemId] of Object.entries(activeSet.slots)) {
          const slot = model.slotOf(slotName);
          const extra = extras.get(itemId);
          if (slot && extra) extrasBySlot.set(slot, extra);
        }
      }
    } catch {
      /* keep plain items */
    }
  }

  const items = (stage?.items || []).map((it) => {
    const extra = extrasBySlot.get(it.slot);
    return {
      ...it,
      ...(extra?.raw ? { raw: extra.raw } : {}),
      ...(extra?.itemLevel ? { itemLevel: extra.itemLevel } : {}),
      ...(extra?.corrupted ? { corrupted: true } : {}),
      ...(extra?.requirements ? { requirements: extra.requirements } : {}),
    };
  });

  const sourceKind = meta.sourceKind || (build?.source?.kind === 'ninja' ? 'ninja' : 'pob');

  const character = {
    format: CHAR_FORMAT,
    name: String(meta.name || urlMeta.name || build?.name || build?.ascendancy || build?.className || 'Meu Char').trim(),
    ...(meta.accountName || urlMeta.accountName ? { accountName: String(meta.accountName || urlMeta.accountName) } : {}),
    ...(meta.league || urlMeta.league ? { league: String(meta.league || urlMeta.league) } : {}),
    className: String(build?.className || ''),
    ascendancy: String(build?.ascendancy || ''),
    level,
    source: {
      kind: sourceKind,
      ...(meta.url || build?.source?.url ? { url: String(meta.url || build?.source?.url) } : {}),
    },
    importedAt: Date.now(),
    resPenalty: defaultResPenaltyForLevel(level),
    items,
    groups: stage?.groups || [],
    tree: stage?.tree || null,
    pobXmlPath: null,
  };

  return { character, xml: xml || null };
}

/** Checks if v0.12.0's official /meu-personagem has a saved pob-builds/character.xml file. */
function getUpstreamCharacterStatus(pobBuildsDir) {
  if (!pobBuildsDir) return { exists: false, updatedAt: null };
  const file = path.join(pobBuildsDir, CHARACTER_FILE);
  try {
    if (!fs.existsSync(file)) return { exists: false, updatedAt: null };
    const st = fs.statSync(file);
    if (!st.isFile() || st.size === 0 || st.size > MAX_POB_BYTES) return { exists: false, updatedAt: null };
    return { exists: true, updatedAt: Math.round(st.mtimeMs) };
  } catch {
    return { exists: false, updatedAt: null };
  }
}

/** Reads v0.12.0's official /meu-personagem file (pob-builds/character.xml) into a Forge character profile. */
async function importUpstreamCharacterXml(pobBuildsDir, deps) {
  if (!pobBuildsDir) charFail('not-found', 'No pob-builds folder');
  const file = path.join(pobBuildsDir, CHARACTER_FILE);
  if (!fs.existsSync(file)) charFail('not-found', 'No character imported in Meu Personagem');
  const st = await fs.promises.stat(file);
  if (!st.isFile() || st.size === 0 || st.size > MAX_POB_BYTES) charFail('invalid', 'Invalid character.xml');
  const xml = await fs.promises.readFile(file, 'utf8');
  if (!pobData.isPobXml(xml)) charFail('invalid', 'character.xml is not valid PoB2 XML');
  const build = await importBuild(xml, deps);
  return characterFromFollowBuild(build, {
    xml,
    sourceKind: 'upstream',
  });
}

function cleanGggText(s) {
  return String(s || '')
    .replace(/<<[^>]+>>/g, '')
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .trim();
}

function mapGggSlot(item, flaskCount, charmCount) {
  const inv = String(item?.inventoryId || '').toLowerCase();
  if (inv === 'flask') {
    const idx = Number.isInteger(item?.x) ? item.x + 1 : flaskCount.n++;
    return `flask${Math.max(1, Math.min(5, idx))}`;
  }
  if (inv === 'charm' || inv === 'charms') {
    const idx = Number.isInteger(item?.x) ? item.x + 1 : charmCount.n++;
    return `charm${Math.max(1, Math.min(3, idx))}`;
  }
  return GGG_SLOT_MAP[inv] || null;
}

function parseGggRequirements(rawReqs) {
  if (!Array.isArray(rawReqs)) return undefined;
  const out = {};
  for (const r of rawReqs) {
    const name = String(r?.name || '').toLowerCase();
    const val = parseInt(String(r?.values?.[0]?.[0] || ''), 10);
    if (!Number.isFinite(val) || val <= 0) continue;
    if (name.includes('level')) out.level = val;
    else if (name === 'str' || name.includes('strength')) out.str = val;
    else if (name === 'dex' || name.includes('dexterity')) out.dex = val;
    else if (name === 'int' || name.includes('intelligence')) out.int = val;
  }
  return Object.keys(out).length ? out : undefined;
}

function gggItemToRawText(item, name, base, rarity, implicits, explicits, reqs) {
  const lines = [];
  const capRarity = rarity.charAt(0).toUpperCase() + rarity.slice(1);
  lines.push(`Rarity: ${capRarity}`);
  if (name && name !== base) lines.push(name);
  if (base) lines.push(base);

  const propLines = [];
  if (Array.isArray(item?.properties)) {
    for (const p of item.properties) {
      const pname = cleanGggText(p?.name || '');
      if (!pname) continue;
      const vals = Array.isArray(p?.values) ? p.values.map((v) => String(v?.[0] ?? '')).filter(Boolean) : [];
      if (vals.length) propLines.push(`${pname}: ${vals.join(', ')}`);
    }
  }
  if (propLines.length) {
    lines.push('--------');
    lines.push(...propLines);
  }

  if (reqs && Object.keys(reqs).length) {
    lines.push('--------');
    lines.push('Requirements:');
    if (reqs.level) lines.push(`Level: ${reqs.level}`);
    if (reqs.str) lines.push(`Str: ${reqs.str}`);
    if (reqs.dex) lines.push(`Dex: ${reqs.dex}`);
    if (reqs.int) lines.push(`Int: ${reqs.int}`);
  }

  lines.push('--------');
  lines.push(`Item Level: ${Number(item?.ilvl) || 80}`);

  if (implicits.length) {
    lines.push('--------');
    lines.push(...implicits);
  }
  if (explicits.length) {
    lines.push('--------');
    lines.push(...explicits);
  }
  if (item?.corrupted) {
    lines.push('--------');
    lines.push('Corrupted');
  }
  return lines.join('\n');
}

function parseGggItemsToCharacter(itemsPayload, meta = {}, passivePayload = null) {
  const rawItems = Array.isArray(itemsPayload?.items) ? itemsPayload.items : [];
  const charInfo = itemsPayload?.character || {};
  const flaskCount = { n: 1 };
  const charmCount = { n: 1 };

  const items = [];
  const groups = [];
  const seenSlots = new Set();

  for (const raw of rawItems) {
    const slot = mapGggSlot(raw, flaskCount, charmCount);
    if (!slot || seenSlots.has(slot)) continue;
    seenSlots.add(slot);

    const name = cleanGggText(raw.name || '');
    const base = cleanGggText(raw.baseType || raw.typeLine || '');
    const rarity = RARITY_BY_FRAME[raw.frameType] || 'rare';
    const enchants = (Array.isArray(raw.enchantMods) ? raw.enchantMods : []).map(cleanGggText).filter(Boolean);
    const runes = (Array.isArray(raw.runeMods) ? raw.runeMods : []).map(cleanGggText).filter(Boolean);
    const implicits = [
      ...enchants,
      ...(Array.isArray(raw.implicitMods) ? raw.implicitMods : []).map(cleanGggText).filter(Boolean),
    ];
    const explicits = [
      ...(Array.isArray(raw.fracturedMods) ? raw.fracturedMods : []).map(cleanGggText).filter(Boolean),
      ...(Array.isArray(raw.explicitMods) ? raw.explicitMods : []).map(cleanGggText).filter(Boolean),
      ...(Array.isArray(raw.craftedMods) ? raw.craftedMods : []).map(cleanGggText).filter(Boolean),
      ...runes,
    ];
    const reqs = parseGggRequirements(raw.requirements);
    const rawText = gggItemToRawText(raw, name, base, rarity, implicits, explicits, reqs);

    items.push({
      slot,
      name: name || base,
      base,
      rarity,
      mods: [...implicits, ...explicits],
      implicitCount: implicits.length,
      raw: rawText,
      ...(Number.isFinite(Number(raw.ilvl)) && Number(raw.ilvl) > 0 ? { itemLevel: Math.round(Number(raw.ilvl)) } : {}),
      ...(raw.corrupted ? { corrupted: true } : {}),
      ...(reqs ? { requirements: reqs } : {}),
    });

    if (Array.isArray(raw.socketedItems) && raw.socketedItems.length) {
      const gems = raw.socketedItems
        .filter((g) => g && (g.typeLine || g.baseType))
        .map((g) => {
          const gName = cleanGggText(g.baseType || g.typeLine || '');
          const lvlProp = Array.isArray(g.properties) ? g.properties.find((p) => /^level$/i.test(String(p?.name || ''))) : null;
          const lvlVal = lvlProp ? parseInt(String(lvlProp?.values?.[0]?.[0] || ''), 10) : null;
          return {
            name: gName,
            support: Boolean(g.support),
            level: Number.isFinite(lvlVal) ? lvlVal : null,
            gameId: '',
          };
        })
        .filter((g) => g.name);
      if (gems.length) {
        groups.push({ label: slot, enabled: true, gems });
      }
    }
  }

  const level = Math.max(1, Math.min(100, Math.round(Number(charInfo.level || meta.level) || 1)));
  const nodes = Array.isArray(passivePayload?.hashes)
    ? passivePayload.hashes.filter((n) => Number.isInteger(n) && n >= 0)
    : [];

  return {
    format: CHAR_FORMAT,
    name: String(charInfo.name || meta.character || 'Meu Char').trim(),
    ...(meta.accountName ? { accountName: String(meta.accountName) } : {}),
    ...(charInfo.league || meta.league ? { league: String(charInfo.league || meta.league) } : {}),
    className: String(charInfo.class || meta.className || ''),
    ascendancy: String(charInfo.ascendancyClass || charInfo.class || ''),
    level,
    source: { kind: 'ggg' },
    importedAt: Date.now(),
    resPenalty: defaultResPenaltyForLevel(level),
    items,
    groups,
    tree: nodes.length ? { version: 'poe2', nodes } : null,
    pobXmlPath: null,
  };
}

async function fetchGggJson(url, fetcher) {
  let res;
  try {
    res = await fetcher(url, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    charFail('network');
  }
  if (res.status === 401) charFail('auth-required');
  if (res.status === 403) {
    const body = await res.text().catch(() => '');
    if (/private|forbidden|permission/i.test(body) && !/cloudflare|just a moment/i.test(body)) {
      charFail('profile-private');
    }
    charFail('blocked');
  }
  if (res.status === 404) charFail('not-found');
  if (res.status === 429) charFail('rate-limited');
  if (res.status < 200 || res.status >= 300) charFail('network');

  const text = await res.text().catch(() => '');
  if (!text.trim() || text.trim().startsWith('<')) charFail('blocked');
  try {
    const data = JSON.parse(text);
    if (data && data.error) {
      const code = Number(data.error.code);
      if (code === 6 || /forbidden|private/i.test(String(data.error.message || ''))) charFail('profile-private');
      if (code === 1 || /not found/i.test(String(data.error.message || ''))) charFail('not-found');
      charFail('invalid', String(data.error.message || ''));
    }
    return data;
  } catch (err) {
    if (err instanceof FollowError) throw err;
    charFail('invalid');
  }
}

function defaultGggFetcher() {
  const tradeAuth = require('../trade/trade-auth.cjs');
  return async (url, init) => {
    const signed = await tradeAuth.canSign();
    if (!signed) charFail('auth-required');
    return tradeAuth.authSession().fetch(url, init);
  };
}

async function listGggCharacters(accountName = '', deps = {}) {
  const fetcher = deps.fetch || defaultGggFetcher();
  const qs = new URLSearchParams({ realm: 'poe2' });
  const acc = String(accountName || '').trim();
  if (acc) qs.set('accountName', acc);
  const data = await fetchGggJson(`${GGG_SITE}/character-window/get-characters?${qs.toString()}`, fetcher);
  const rows = Array.isArray(data) ? data : [];
  return rows
    .filter((c) => c && typeof c.name === 'string')
    .map((c) => ({
      name: String(c.name),
      class: String(c.class || ''),
      ...(c.ascendancyClass ? { ascendancy: String(c.ascendancyClass) } : {}),
      league: String(c.league || ''),
      level: Math.max(1, Math.min(100, Math.round(Number(c.level) || 1))),
    }));
}

async function importGggCharacter({ character, accountName = '', league = '' }, deps = {}) {
  const ch = String(character || '').trim();
  if (!ch) charFail('empty');
  const fetcher = deps.fetch || defaultGggFetcher();
  const qs = new URLSearchParams({ realm: 'poe2', character: ch });
  const acc = String(accountName || '').trim();
  if (acc) qs.set('accountName', acc);

  const itemsJson = await fetchGggJson(`${GGG_SITE}/character-window/get-items?${qs.toString()}`, fetcher);
  let passiveJson = null;
  try {
    passiveJson = await fetchGggJson(`${GGG_SITE}/character-window/get-passive-skills?${qs.toString()}`, fetcher);
  } catch {
    /* passive tree is optional; items are the core */
  }
  const profile = parseGggItemsToCharacter(itemsJson, { character: ch, accountName: acc, league }, passiveJson);
  return { character: profile, xml: null };
}

async function importCharacterInput(input, deps) {
  const raw = String(input || '').trim();
  if (!raw) charFail('empty');
  const build = await importBuild(raw, deps);
  return characterFromFollowBuild(build, {
    url: build?.source?.url || '',
    sourceKind: build?.source?.kind === 'ninja' ? 'ninja' : 'pob',
  });
}

async function importNinjaCharacter({ account, league, character }, deps) {
  const url = buildNinjaCharacterUrl(account, league, character);
  const build = await importBuild(url, deps);
  return characterFromFollowBuild(build, {
    name: String(character || '').trim(),
    accountName: String(account || '').trim(),
    league: String(league || '').trim(),
    url,
    sourceKind: 'ninja',
  });
}

Object.assign(exports, {
  buildNinjaCharacterUrl,
  parseLevelFromPobXml,
  parsePobItemExtras,
  characterFromFollowBuild,
  getUpstreamCharacterStatus,
  importUpstreamCharacterXml,
  parseGggItemsToCharacter,
  listGggCharacters,
  importGggCharacter,
  importCharacterInput,
  importNinjaCharacter,
});
