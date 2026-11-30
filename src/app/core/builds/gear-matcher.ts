import type { ParsedItem } from '../item-parser';
import type { ParsedBuildSlot } from './build-file';

export interface ModMatchDetail {
  target: string;
  matched: boolean;
  foundText?: string;
  targetValue?: number;
  foundValue?: number;
}

export interface GearMatchResult {
  itemName: string;
  itemBase: string;
  rarity: string;
  baseMatch: boolean;
  levelReq?: number;
  levelOk: boolean;
  details: ModMatchDetail[];
  matchedCount: number;
  totalTargets: number;
  score: number;
}

/** Normaliza um mod substituindo números por `#` e removendo pontuação/espaços extras para casar padrões. */
function modPattern(text: string): string {
  return text
    .toLowerCase()
    .replace(/[+-]?\d+(?:\.\d+)?(?:\([^)]*\))?/g, '#')
    .replace(/\s+/g, ' ')
    .replace(/^[#\s%+.-]+/, (m) => m)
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

function matchSingleMod(target: string, itemLines: string[]): ModMatchDetail {
  const tPat = modPattern(target);
  const tTokens = statTokens(tPat);
  const tNums = extractNumbers(target);
  const tAvg = tNums.length ? tNums.reduce((a, b) => a + b, 0) / tNums.length : undefined;

  let bestLine: string | undefined;
  let bestScore = 0;

  for (const line of itemLines) {
    const lPat = modPattern(line);
    if (lPat === tPat) {
      bestLine = line;
      bestScore = 1;
      break;
    }
    const lTokens = new Set(statTokens(lPat));
    if (!tTokens.length) continue;
    const overlap = tTokens.filter((tok) => lTokens.has(tok)).length / tTokens.length;
    if (overlap >= 0.75 && overlap > bestScore) {
      bestScore = overlap;
      bestLine = line;
    }
  }

  if (!bestLine) {
    return { target, matched: false, targetValue: tAvg };
  }

  const fNums = extractNumbers(bestLine);
  const fAvg = fNums.length ? fNums.reduce((a, b) => a + b, 0) / fNums.length : undefined;
  return {
    target,
    matched: true,
    foundText: bestLine,
    targetValue: tAvg,
    foundValue: fAvg,
  };
}

/** Compara um item copiado do PoE2 (`parseItem`) com o slot desejado do arquivo `.build`. */
export function matchItemToSlot(item: ParsedItem, slot: ParsedBuildSlot): GearMatchResult {
  const itemLines: string[] = [];
  for (const m of item.mods) {
    for (const line of m.lines) {
      const txt = modLineText(line).trim();
      if (txt) itemLines.push(txt);
    }
  }
  // Inclui propriedades defensivas (Armour/Evasion/ES) caso o alvo peça "+X to Armour".
  for (const p of item.properties) {
    if (p.label && p.value && /^(armour|evasion|energy shield)/i.test(p.label)) {
      itemLines.push(`${p.value} ${p.label}`);
    }
  }

  const details = slot.targetMods.map((t) => matchSingleMod(t, itemLines));
  const matchedCount = details.filter((d) => d.matched).length;
  const totalTargets = details.length;

  const baseNorm = slot.baseName.toLowerCase().trim();
  const itemBaseNorm = (item.base || item.name).toLowerCase().trim();
  const baseMatch = !baseNorm || itemBaseNorm === baseNorm || itemBaseNorm.includes(baseNorm) || baseNorm.includes(itemBaseNorm);

  const levelOk = item.levelReq === undefined || (item.levelReq >= slot.levelInterval[0] && item.levelReq <= slot.levelInterval[1]);

  let score = 0;
  if (totalTargets > 0) {
    score = Math.round((matchedCount / totalTargets) * 85 + (baseMatch ? 15 : 0));
  } else {
    score = baseMatch ? 100 : 0;
  }

  return {
    itemName: item.name || item.base,
    itemBase: item.base || item.name,
    rarity: item.rarity,
    baseMatch,
    levelReq: item.levelReq,
    levelOk,
    details,
    matchedCount,
    totalTargets,
    score: Math.min(100, score),
  };
}

/** Gera uma string curta de busca/regex (<= 250 chars) para procurar o item em vendedores/stash no PoE2. */
export function buildSlotRegex(slot: ParsedBuildSlot): string {
  const parts: string[] = [];
  for (const mod of slot.targetMods) {
    const low = mod.toLowerCase();
    if (low.includes('movement speed')) parts.push('movement speed');
    else if (low.includes('level of all projectile')) parts.push('projectile skills');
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
