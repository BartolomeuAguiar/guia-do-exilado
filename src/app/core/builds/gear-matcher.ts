import type { ModKind, ParsedItem } from '../item-parser';
import type { AffixKind, DefenseType, ParsedBuildSlot } from './build-file';

export interface ModMatchDetail {
  target: string;
  affixKind: AffixKind;
  matched: boolean;
  foundText?: string;
  foundKind?: ModKind;
  targetValue?: number;
  foundValue?: number;
}

export interface GearMatchResult {
  itemName: string;
  itemBase: string;
  rarity: string;
  baseMatch: boolean;
  defenseMatch: boolean;
  defenseType: DefenseType;
  levelReq?: number;
  levelOk: boolean;
  advanced: boolean;
  prefixesUsed: number;
  suffixesUsed: number;
  maxAffixes: number;
  openPrefixes: number | null;
  openSuffixes: number | null;
  prefixMatched: number;
  prefixTotal: number;
  suffixMatched: number;
  suffixTotal: number;
  details: ModMatchDetail[];
  matchedCount: number;
  totalTargets: number;
  score: number;
}

export interface CandidateComparison {
  scoreDelta: number;
  gainedMods: string[];
  lostMods: string[];
}

/** Normaliza um mod substituindo números por `#` e removendo pontuação/espaços extras para casar padrões. */
function modPattern(text: string): string {
  return text
    .toLowerCase()
    .replace(/[+-]?\d+(?:\.\d+)?(?:\([^)]*\))?/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNumbers(text: string): number[] {
  const nums: number[] = [];
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)(?:\([^)]*\))?/g)) {
    const v = parseFloat(m[1]);
    if (!Number.isNaN(v)) nums.push(v);
  }
  return nums;
}

function modLineText(parts: { text?: string; shown?: string; value?: number }[]): string {
  return parts.map((p) => p.text ?? p.shown ?? (p.value !== undefined ? String(p.value) : '')).join('');
}

/** Palavras-chave significativas de um mod para matching flexível (ex.: "maximum life", "fire resistance"). */
function statTokens(pattern: string): string[] {
  const stop = new Set(['to', 'of', 'all', 'the', 'and', 'in', 'on', 'with', 'also', 'applies', '#']);
  return pattern
    .replace(/[#%+,.:()]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !stop.has(w));
}

interface ItemLineEntry {
  text: string;
  kind?: ModKind;
}

function matchSingleMod(target: string, affixKind: AffixKind, itemLines: ItemLineEntry[]): ModMatchDetail {
  const tPat = modPattern(target);
  const tTokens = statTokens(tPat);
  const tNums = extractNumbers(target);
  const tAvg = tNums.length ? tNums.reduce((a, b) => a + b, 0) / tNums.length : undefined;

  let bestEntry: ItemLineEntry | undefined;
  let bestScore = 0;

  for (const entry of itemLines) {
    const lPat = modPattern(entry.text);
    if (lPat === tPat) {
      bestEntry = entry;
      bestScore = 1;
      break;
    }
    const lTokens = new Set(statTokens(lPat));
    if (!tTokens.length) continue;
    const overlap = tTokens.filter((tok) => lTokens.has(tok)).length / tTokens.length;
    if (overlap >= 0.72 && overlap > bestScore) {
      bestScore = overlap;
      bestEntry = entry;
    }
  }

  if (!bestEntry) {
    return { target, affixKind, matched: false, targetValue: tAvg };
  }

  const fNums = extractNumbers(bestEntry.text);
  const fAvg = fNums.length ? fNums.reduce((a, b) => a + b, 0) / fNums.length : undefined;
  return {
    target,
    affixKind,
    matched: true,
    foundText: bestEntry.text,
    foundKind: bestEntry.kind,
    targetValue: tAvg,
    foundValue: fAvg,
  };
}

function checkDefenseType(item: ParsedItem, defenseType: DefenseType): boolean {
  if (defenseType === 'any') return true;
  const has = (re: RegExp) => item.properties.some((p) => re.test(p.label));
  if (defenseType === 'es') return has(/energy shield/i);
  if (defenseType === 'armour') return has(/^armour/i);
  if (defenseType === 'evasion') return has(/evasion/i);
  return true;
}

/** Compara um item copiado do PoE2 (`parseItem`) com o slot/modelo desejado. */
export function matchItemToSlot(item: ParsedItem, slot: ParsedBuildSlot): GearMatchResult {
  const itemLines: ItemLineEntry[] = [];
  for (const m of item.mods) {
    for (const line of m.lines) {
      const txt = modLineText(line).trim();
      if (txt) itemLines.push({ text: txt, kind: m.kind });
    }
  }
  for (const p of item.properties) {
    if (p.label && p.value && /^(armour|evasion|energy shield)/i.test(p.label)) {
      itemLines.push({ text: `${p.value} ${p.label}` });
    }
  }

  const targets = slot.affixTargets?.length
    ? slot.affixTargets
    : slot.targetMods.map((text) => ({ text, kind: 'any' as AffixKind }));

  const details = targets.map((t) => matchSingleMod(t.text, t.kind, itemLines));
  const matchedCount = details.filter((d) => d.matched).length;
  const totalTargets = details.length;

  const prefixTargets = details.filter((d) => d.affixKind === 'prefix');
  const suffixTargets = details.filter((d) => d.affixKind === 'suffix');
  const prefixMatched = prefixTargets.filter((d) => d.matched).length;
  const suffixMatched = suffixTargets.filter((d) => d.matched).length;

  const baseNorm = slot.baseName.toLowerCase().trim();
  const itemBaseNorm = (item.base || item.name).toLowerCase().trim();
  const baseMatch = !baseNorm || itemBaseNorm === baseNorm || itemBaseNorm.includes(baseNorm) || baseNorm.includes(itemBaseNorm);

  const defenseType = slot.defenseType ?? 'any';
  const defenseMatch = checkDefenseType(item, defenseType);

  const levelOk = item.levelReq === undefined || (item.levelReq >= slot.levelInterval[0] && item.levelReq <= slot.levelInterval[1]);

  let score = 0;
  if (totalTargets > 0) {
    const modWeight = baseNorm || defenseType !== 'any' ? 85 : 100;
    const baseWeight = baseNorm || defenseType !== 'any' ? 15 : 0;
    const baseOk = baseMatch && defenseMatch;
    score = Math.round((matchedCount / totalTargets) * modWeight + (baseOk ? baseWeight : 0));
  } else {
    score = baseMatch && defenseMatch ? 100 : 0;
  }

  const openPrefixes = item.advanced && item.maxAffixes > 0 ? Math.max(0, item.maxAffixes - item.prefixes) : null;
  const openSuffixes = item.advanced && item.maxAffixes > 0 ? Math.max(0, item.maxAffixes - item.suffixes) : null;

  return {
    itemName: item.name || item.base,
    itemBase: item.base || item.name,
    rarity: item.rarity,
    baseMatch,
    defenseMatch,
    defenseType,
    levelReq: item.levelReq,
    levelOk,
    advanced: item.advanced,
    prefixesUsed: item.prefixes,
    suffixesUsed: item.suffixes,
    maxAffixes: item.maxAffixes,
    openPrefixes,
    openSuffixes,
    prefixMatched,
    prefixTotal: prefixTargets.length,
    suffixMatched,
    suffixTotal: suffixTargets.length,
    details,
    matchedCount,
    totalTargets,
    score: Math.min(100, score),
  };
}

/** Compara um item candidato com o item atualmente equipado no mesmo modelo de slot. */
export function compareCandidateWithEquipped(candidate: GearMatchResult, equipped?: GearMatchResult | null): CandidateComparison | null {
  if (!equipped) return null;
  const eqMatched = new Set(equipped.details.filter((d) => d.matched).map((d) => d.target));
  const candMatched = new Set(candidate.details.filter((d) => d.matched).map((d) => d.target));
  const gainedMods = candidate.details.filter((d) => d.matched && !eqMatched.has(d.target)).map((d) => d.target);
  const lostMods = equipped.details.filter((d) => d.matched && !candMatched.has(d.target)).map((d) => d.target);
  return {
    scoreDelta: candidate.score - equipped.score,
    gainedMods,
    lostMods,
  };
}

/** Gera uma string curta de busca/regex (<= 250 chars) para procurar o item em vendedores/stash no PoE2. */
export function buildSlotRegex(slot: ParsedBuildSlot): string {
  const parts: string[] = [];
  if (slot.defenseType === 'es') parts.push('energy shield');
  else if (slot.defenseType === 'armour') parts.push('armour');
  else if (slot.defenseType === 'evasion') parts.push('evasion');

  const modTexts = slot.affixTargets?.length ? slot.affixTargets.map((a) => a.text) : slot.targetMods;
  for (const mod of modTexts) {
    const low = mod.toLowerCase();
    if (low.includes('movement speed')) parts.push('movement speed');
    else if (low.includes('minion')) parts.push('minion');
    else if (low.includes('level of all projectile')) parts.push('projectile skills');
    else if (low.includes('level of all')) parts.push('level of all');
    else if (low.includes('energy shield')) parts.push('energy shield');
    else if (low.includes('intelligence')) parts.push('intelligence');
    else if (low.includes('strength')) parts.push('strength');
    else if (low.includes('dexterity')) parts.push('dexterity');
    else if (low.includes('maximum life')) parts.push('maximum life');
    else if (low.includes('all elemental resistances')) parts.push('all elemental');
    else if (low.includes('fire resistance')) parts.push('fire res');
    else if (low.includes('cold resistance')) parts.push('cold res');
    else if (low.includes('lightning resistance')) parts.push('lightning res');
    else if (low.includes('attack speed')) parts.push('attack speed');
    else if (low.includes('physical damage')) parts.push('physical damage');
    else if (low.includes('armour also applies')) parts.push('armour also applies');
  }
  const unique = [...new Set(parts)];
  if (!unique.length && slot.baseName) return `"${slot.baseName.toLowerCase()}"`;
  const joined = `"${unique.slice(0, 5).join('|')}"`;
  return joined.slice(0, 250);
}
