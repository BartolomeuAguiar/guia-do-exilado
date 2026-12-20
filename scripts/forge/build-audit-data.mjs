#!/usr/bin/env node
// Generates renderer/public/data/poe2-audit-1-0.json (schemaVersion 2) from official
// GGG Passive Tree Export + RePoE PoE2 Patch 1.0 exports (multi-skill tagSets,
// minion_types, RPN-verified recSupports, obtainable 1.0 supports, and compact BFS tree graph).
// Usage: node scripts/build-follow-audit-data.mjs [--raw-dir /path/to/raw-data]

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const argIdx = process.argv.indexOf('--raw-dir');
const rawDir =
  argIdx >= 0 && process.argv[argIdx + 1]
    ? path.resolve(process.argv[argIdx + 1])
    : fs.existsSync(path.join(root, 'raw-data', 'skill_gems.json'))
      ? path.join(root, 'raw-data')
      : '/home/antigravity/poe2-build-forge/raw-data';

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(rawDir, file), 'utf8'));

const DEV_MARKERS = ['[DNT', 'UNUSED', 'Coming Soon', 'Unimplemented'];
const isDev = (s) => DEV_MARKERS.some((m) => String(s || '').includes(m));
const norm = (s) => String(s || '').trim().toLowerCase().replace(/['’`]/g, "'").replace(/\s+/g, ' ');

function cleanMarkup(text) {
  if (!text) return '';
  return String(text)
    .replace(/\[[^|\]]+\|([^\]]+)\]/g, '$1')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/<[^>]+>\{([^}]+)\}/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractStatTexts(sk) {
  const out = [];
  const seen = new Set();
  for (const ss of sk.stat_sets || []) {
    const stMap = (ss.static || {}).stat_text || {};
    for (const txt of Object.values(stMap)) {
      const c = cleanMarkup(txt);
      if (c && !seen.has(c)) {
        seen.add(c);
        out.push(c);
      }
    }
  }
  return out;
}

function evalTagExpr(expr, tags) {
  if (!expr || !expr.length) return false;
  const stack = [];
  for (const tok of expr) {
    if (tok === 'NOT') stack.push(!(stack.pop() ?? false));
    else if (tok === 'AND') {
      const b = stack.pop() ?? false;
      const a = stack.pop() ?? false;
      stack.push(a && b);
    } else if (tok === 'OR') {
      const b = stack.pop() ?? false;
      const a = stack.pop() ?? false;
      stack.push(a || b);
    } else {
      stack.push(tags.has(tok));
    }
  }
  return stack.some(Boolean);
}

function isCompatibleWithTagSets(tagSets, sup) {
  for (const ts of tagSets) {
    const set = new Set(ts);
    if (sup.excluded.length && evalTagExpr(sup.excluded, set)) continue;
    if (!sup.allowed.length || evalTagExpr(sup.allowed, set)) return true;
  }
  return false;
}

const treeRaw = readJson('tree_data.json');
const sgRaw = readJson('skill_gems.json');
const skillsRaw = readJson('skills.json');
const basesRaw = readJson('base_items.json');

// 1. Build verified obtainable Patch 1.0 support gems
const supports = {};
const supportIdToName = {};
for (const [gid, g] of Object.entries(sgRaw)) {
  const bi = g.base_item || {};
  if (bi.release_state !== 'released' || g.gem_type !== 'support') continue;
  const name = bi.display_name || '';
  const supText = g.support_text || '';
  if (!name || gid.includes('Unique') || isDev(name) || isDev(supText)) continue;
  const gs = g.grants_skills || [];
  if (!gs.length || !skillsRaw[gs[0]]) continue;
  const btags = (basesRaw[gid] || {}).tags || [];
  const isCraftable = (g.crafting_level || 0) > 0;
  const isLineage = Boolean(g.is_lineage);
  const isRuneforged = btags.includes('runeforged');
  if (!isCraftable && !isLineage && !isRuneforged) continue;

  const sk = skillsRaw[gs[0]];
  let stats = extractStatTexts(sk);
  if (!stats.length) {
    const fb = cleanMarkup(supText);
    if (!fb) continue;
    stats = [fb];
  }

  const key = norm(name);
  supportIdToName[gid] = name;
  if (supports[key]) continue;
  const sgm = sk.support_gem || {};
  supports[key] = {
    name,
    tier: g.crafting_level || 0,
    lineage: isLineage,
    runeforged: isRuneforged,
    allowed: [...(sgm.allowed_types || [])],
    excluded: [...(sgm.excluded_types || [])],
    stats: stats.slice(0, 3),
  };
}

// 2. Build active/spirit skills with FULL multi-skill tagSets + minion_types + RPN-verified recSupports
const skills = {};
const seenActive = new Set();
let prunedRecs = 0;

for (const [gid, g] of Object.entries(sgRaw)) {
  const bi = g.base_item || {};
  if (bi.release_state !== 'released') continue;
  const gt = g.gem_type;
  if (gt !== 'active' && gt !== 'spirit') continue;
  if ((g.crafting_level || 0) <= 0) continue;
  const name = bi.display_name || '';
  if (!name || gid.includes('Unique') || isDev(name)) continue;
  const gs = g.grants_skills || [];
  if (!gs.length || !skillsRaw[gs[0]]) continue;

  const dedupKey = `${name}|${gt}`;
  if (seenActive.has(dedupKey)) continue;
  seenActive.add(dedupKey);

  // Collect separate tagSets per granted non-support sub-skill + minion_types
  const tagSets = [];
  const unionTags = [];
  const unionSet = new Set();
  for (const sid of gs) {
    const subSk = skillsRaw[sid];
    if (!subSk || subSk.is_support) continue;
    const ask = subSk.active_skill || {};
    const ts = [...(ask.types || [])];
    if (ts.length) {
      tagSets.push(ts);
      for (const t of ts) {
        if (!unionSet.has(t)) {
          unionSet.add(t);
          unionTags.push(t);
        }
      }
    }
    const mt = [...(ask.minion_types || [])];
    if (mt.length) {
      const mSet = [...new Set([...mt, 'Minion', 'CreatesMinion'])];
      tagSets.push(mSet);
      for (const t of mSet) {
        if (!unionSet.has(t)) {
          unionSet.add(t);
          unionTags.push(t);
        }
      }
    }
  }
  if (!tagSets.length) tagSets.push([]);

  // Filter recommended_supports to valid Patch 1.0 supports that actually pass RPN tagSets check!
  const rec = [];
  for (const rsid of g.recommended_supports || []) {
    const rname = supportIdToName[rsid];
    if (!rname || rec.includes(rname)) continue;
    const supObj = supports[norm(rname)];
    if (!supObj) continue;
    if (!isCompatibleWithTagSets(tagSets, supObj)) {
      prunedRecs++;
      continue;
    }
    rec.push(rname);
  }

  skills[norm(name)] = {
    name,
    gemType: gt,
    tier: g.crafting_level || 1,
    tags: unionTags,
    tagSets,
    weapons: [...(g.crafting_types || [])],
    rec: rec.slice(0, 10),
  };
}

// 3. Build compact official Patch 1.0 passive tree graph + keystones for BFS route suggestions
const nodesRaw = treeRaw.nodes || {};
const classesRaw = treeRaw.classes || [];
const classIndexToStart = {};
for (const [nid, n] of Object.entries(nodesRaw)) {
  if (nid === 'root') continue;
  if (Array.isArray(n.classStartIndex)) {
    for (const idx of n.classStartIndex) classIndexToStart[idx] = Number(nid);
  }
}
const classStarts = {};
classesRaw.forEach((cls, idx) => {
  const cname = (cls && cls.name) || '';
  if (cname && classIndexToStart[idx]) {
    classStarts[cname.toLowerCase()] = classIndexToStart[idx];
  }
});

const mainIds = Object.keys(nodesRaw).filter((nid) => {
  if (nid === 'root') return false;
  const n = nodesRaw[nid];
  return !n.ascendancyId && n.x != null && n.y != null;
});
const mainIdSet = new Set(mainIds);
const idToIdx = new Map(mainIds.map((nid, i) => [nid, i]));

const statPool = [];
const statToIdx = new Map();
const internStat = (raw) => {
  const s = cleanMarkup(raw);
  if (!s) return -1;
  if (!statToIdx.has(s)) {
    statToIdx.set(s, statPool.length);
    statPool.push(s);
  }
  return statToIdx.get(s);
};

const keystones = {};
const compactNodes = [];
for (const nid of mainIds) {
  const n = nodesRaw[nid];
  let kind = 0;
  if (n.classStartIndex != null) kind = 4;
  else if (n.isKeystone) kind = 2;
  else if (n.isNotable) kind = 1;
  else if (n.isJewelSocket) kind = 3;
  else if (n.isGenericAttribute) kind = 5;

  const sIdxs = [];
  for (const st of n.stats || []) {
    const si = internStat(st);
    if (si >= 0) sIdxs.push(si);
  }
  compactNodes.push([Number(nid), kind, n.name || '', sIdxs]);
  if (kind === 2) {
    keystones[String(nid)] = {
      name: n.name || '',
      stats: sIdxs.map((i) => statPool[i]),
    };
  }
}

const edgeKeys = new Set();
const edges = [];
for (const nid of mainIds) {
  const n = nodesRaw[nid];
  const u = idToIdx.get(nid);
  const neighbors = new Set([...(n.out || []), ...(n.in || [])].map(String));
  for (const conn of n.connections || []) {
    if (conn && conn.to != null) neighbors.add(String(conn.to));
  }
  for (const nb of neighbors) {
    if (!mainIdSet.has(nb) || nb === nid) continue;
    const v = idToIdx.get(nb);
    const a = u < v ? u : v;
    const b = u < v ? v : u;
    const ek = `${a}:${b}`;
    if (!edgeKeys.has(ek)) {
      edgeKeys.add(ek);
      edges.push([a, b]);
    }
  }
}

const out = {
  _source: 'Path of Exile 2 Patch 1.0.0 (Conquerors of Wraeclast) — GGG Passive Tree Export + RePoE obtainable 1.0 gems (multi-skill tagSets + minion_types + BFS route graph)',
  schemaVersion: 2,
  skills,
  supports,
  keystones,
  tree: {
    classStarts,
    statPool,
    nodes: compactNodes,
    edges,
  },
};

const outPath = path.join(root, 'renderer/public/data/poe2-audit-1-0.json');
fs.writeFileSync(outPath, JSON.stringify(out));
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(
  `Wrote ${outPath} (${kb} KB): ${Object.keys(skills).length} skills (pruned ${prunedRecs} stale GGG recSupports), ${Object.keys(supports).length} supports, ${Object.keys(keystones).length} keystones, ${compactNodes.length} tree nodes, ${edges.length} edges`,
);
