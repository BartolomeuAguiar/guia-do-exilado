import type { FollowBuild, FollowItem, FollowStage } from '../../../../../ipc/models';
import { parseItem, type ItemMod, type ModPart, type ParsedItem } from '../../../parser/item-parser';
import {
  auditFollowStage,
  detectStageArchetype,
  type AuditDataset,
  type AuditFinding,
  type BuildArchetype,
} from './follow-audit';
import { followItemToRawText, inferFollowItemClass } from './follow-item-trade';

export type EvalVerdict = 'strong-upgrade' | 'upgrade' | 'sidegrade' | 'downgrade' | 'trap';
export type DeltaGroup = 'offense' | 'defense' | 'res_attr';
export type ModSynergyKind = 'useful' | 'neutral' | 'dead' | 'trap';

export interface EquipStatSummary {
  physDps: number;
  elemDps: number;
  chaosDps: number;
  totalDps: number;
  aps: number;
  critChance: number;
  critBonus: number;
  gemLevels: number;
  incDamagePct: number;
  speedPct: number;
  flatAttackAvg: number;
  accuracy: number;
  armour: number;
  evasion: number;
  energyShield: number;
  block: number;
  maxLife: number;
  maxMana: number;
  spirit: number;
  movementSpeed: number;
  fireRes: number;
  coldRes: number;
  lightRes: number;
  chaosRes: number;
  totalEleRes: number;
  str: number;
  dex: number;
  int: number;
  rarityPct: number;
}

export interface StatDeltaRow {
  key: keyof EquipStatSummary;
  group: DeltaGroup;
  labelPt: string;
  labelEn: string;
  unit: string;
  before: number;
  after: number;
  delta: number;
  deltaPct: number | null;
  direction: 'up' | 'down' | 'neutral';
}

export interface EvaluatedModLine {
  text: string;
  kind: ModSynergyKind;
  reasonPt: string;
  reasonEn: string;
}

export interface ItemEvalReport {
  valid: boolean;
  errorPt?: string;
  errorEn?: string;
  slot: string;
  candidateSlots: string[];
  pastedName: string;
  pastedBase: string;
  pastedRarity: string;
  pastedClass: string;
  currentItem: FollowItem | null;
  currentStats: EquipStatSummary;
  pastedStats: EquipStatSummary;
  deltas: StatDeltaRow[];
  mods: EvaluatedModLine[];
  resolvedIssues: AuditFinding[];
  newIssues: AuditFinding[];
  verdict: EvalVerdict;
  offenseScore: number;
  defenseScore: number;
  utilityScore: number;
  overallDelta: number;
  summaryPt: string;
  summaryEn: string;
}

function emptyStats(): EquipStatSummary {
  return {
    physDps: 0,
    elemDps: 0,
    chaosDps: 0,
    totalDps: 0,
    aps: 0,
    critChance: 0,
    critBonus: 0,
    gemLevels: 0,
    incDamagePct: 0,
    speedPct: 0,
    flatAttackAvg: 0,
    accuracy: 0,
    armour: 0,
    evasion: 0,
    energyShield: 0,
    block: 0,
    maxLife: 0,
    maxMana: 0,
    spirit: 0,
    movementSpeed: 0,
    fireRes: 0,
    coldRes: 0,
    lightRes: 0,
    chaosRes: 0,
    totalEleRes: 0,
    str: 0,
    dex: 0,
    int: 0,
    rarityPct: 0,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function partsText(parts: ModPart[]): string {
  return parts
    .map((p) => (p.shown !== undefined ? p.shown : p.value !== undefined ? String(p.value) : (p.text ?? '')))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRangeAvg(text: string): number {
  let sum = 0;
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/g)) {
    sum += (parseFloat(m[1]) + parseFloat(m[2])) / 2;
  }
  return sum;
}

function parseFirstNum(text: string): number {
  const m = /[+-]?\d+(?:\.\d+)?/.exec(text);
  return m ? parseFloat(m[0]) : 0;
}

/** Detects which FollowStage slot(s) a parsed PoE 2 item belongs to. */
export function detectTargetSlots(parsed: ParsedItem): string[] {
  const cls = String(parsed.itemClass || '').toLowerCase();
  const base = `${parsed.base || ''} ${parsed.name || ''}`.toLowerCase();
  if (cls.includes('helmet')) return ['helmet'];
  if (cls.includes('body armour')) return ['body'];
  if (cls.includes('glove')) return ['gloves'];
  if (cls.includes('boot')) return ['boots'];
  if (cls.includes('amulet')) return ['amulet'];
  if (cls.includes('ring')) return ['ring1', 'ring2'];
  if (cls.includes('belt')) return ['belt'];
  if (cls.includes('quiver') || cls.includes('focus') || cls.includes('foci') || cls.includes('shield') || cls.includes('buckler') || cls.includes('targe')) {
    return ['offhand'];
  }
  if (cls.includes('flask')) return ['flask'];
  if (cls.includes('charm')) return ['charm'];
  if (/(bow|crossbow|wand|sceptre|staff|staves|mace|axe|sword|spear|dagger|claw|flail|talisman|trap)/.test(cls)) {
    return ['weapon'];
  }
  // Fallback by base name
  if (/quiver|focus|buckler|shield|targe/.test(base)) return ['offhand'];
  if (/helmet|helm|hood|mask|crown|circlet|cap/.test(base)) return ['helmet'];
  if (/boots|greaves|shoes|slippers|sabaton|sandals/.test(base)) return ['boots'];
  if (/gloves|gauntlets|mitts|wraps|bracers/.test(base)) return ['gloves'];
  if (/amulet|talisman/.test(base)) return ['amulet'];
  if (/\bring\b/.test(base)) return ['ring1', 'ring2'];
  if (/belt|sash/.test(base)) return ['belt'];
  return ['weapon'];
}

function parseModLineIntoStats(line: string, out: EquipStatSummary, arch?: BuildArchetype): void {
  const t = line.trim();
  const low = t.toLowerCase();

  // +Level to Skills
  const lvlMatch = /\+(\d+)\s+to\s+level\s+of\s+all\s+(.+?)\s*skills?/i.exec(t);
  if (lvlMatch) {
    const n = parseInt(lvlMatch[1], 10);
    const kind = lvlMatch[2].toLowerCase();
    const relevant =
      !arch ||
      kind.includes('all') ||
      (arch.isProjectile && kind.includes('projectile')) ||
      (arch.isAttack && (kind.includes('attack') || kind.includes('melee') || kind.includes('projectile'))) ||
      (arch.isSpell && kind.includes('spell')) ||
      (arch.isMinion && kind.includes('minion')) ||
      kind.includes(arch.elem);
    if (relevant) out.gemLevels += n;
  }

  // Movement speed
  const msMatch = /(\d+(?:\.\d+)?)%\s+increased\s+movement\s+speed/i.exec(t);
  if (msMatch) out.movementSpeed += parseFloat(msMatch[1]);

  // Life, Mana, Spirit
  const lifeMatch = /\+(\d+)\s+to\s+maximum\s+life/i.exec(t);
  if (lifeMatch) out.maxLife += parseInt(lifeMatch[1], 10);
  const manaMatch = /\+(\d+)\s+to\s+maximum\s+mana/i.exec(t);
  if (manaMatch) out.maxMana += parseInt(manaMatch[1], 10);
  const spiritMatch = /\+(\d+)\s+to\s+spirit/i.exec(t);
  if (spiritMatch) out.spirit += parseInt(spiritMatch[1], 10);

  // Flat Armour / Evasion / ES (only when not already read from properties on full copied item)
  const flatAr = /\+(\d+)\s+to\s+armour\b/i.exec(t);
  if (flatAr && out.armour === 0) out.armour += parseInt(flatAr[1], 10);
  const flatEv = /\+(\d+)\s+to\s+evasion\s+rating\b/i.exec(t);
  if (flatEv && out.evasion === 0) out.evasion += parseInt(flatEv[1], 10);
  const flatEs = /\+(\d+)\s+to\s+maximum\s+energy\s+shield\b/i.exec(t);
  if (flatEs && out.energyShield === 0) out.energyShield += parseInt(flatEs[1], 10);

  // Resistances
  const allEle = /([+-]?\d+)%\s+to\s+all\s+elemental\s+resistances/i.exec(t);
  if (allEle) {
    const v = parseInt(allEle[1], 10);
    out.fireRes += v;
    out.coldRes += v;
    out.lightRes += v;
  }
  const fireR = /([+-]?\d+)%\s+to\s+fire\s+resistance/i.exec(t);
  if (fireR) out.fireRes += parseInt(fireR[1], 10);
  const coldR = /([+-]?\d+)%\s+to\s+cold\s+resistance/i.exec(t);
  if (coldR) out.coldRes += parseInt(coldR[1], 10);
  const lightR = /([+-]?\d+)%\s+to\s+lightning\s+resistance/i.exec(t);
  if (lightR) out.lightRes += parseInt(lightR[1], 10);
  const chaosR = /([+-]?\d+)%\s+to\s+chaos\s+resistance/i.exec(t);
  if (chaosR) out.chaosRes += parseInt(chaosR[1], 10);

  // Dual resistances (e.g. "+15% to Fire and Cold Resistances")
  const dualR = /([+-]?\d+)%\s+to\s+(fire|cold|lightning)\s+and\s+(fire|cold|lightning)\s+resistances/i.exec(t);
  if (dualR) {
    const v = parseInt(dualR[1], 10);
    for (const el of [dualR[2].toLowerCase(), dualR[3].toLowerCase()]) {
      if (el === 'fire') out.fireRes += v;
      if (el === 'cold') out.coldRes += v;
      if (el === 'lightning') out.lightRes += v;
    }
  }

  // Attributes
  const allAttr = /\+(\d+)\s+to\s+all\s+attributes/i.exec(t);
  if (allAttr) {
    const v = parseInt(allAttr[1], 10);
    out.str += v;
    out.dex += v;
    out.int += v;
  }
  const strM = /\+(\d+)\s+to\s+strength\b/i.exec(t);
  if (strM) out.str += parseInt(strM[1], 10);
  const dexM = /\+(\d+)\s+to\s+dexterity\b/i.exec(t);
  if (dexM) out.dex += parseInt(dexM[1], 10);
  const intM = /\+(\d+)\s+to\s+intelligence\b/i.exec(t);
  if (intM) out.int += parseInt(intM[1], 10);

  // Accuracy & Rarity
  const accM = /\+(\d+)\s+to\s+accuracy\s+rating/i.exec(t);
  if (accM) out.accuracy += parseInt(accM[1], 10);
  const rarM = /(\d+)%\s+increased\s+rarity\s+of\s+items\s+found/i.exec(t);
  if (rarM) out.rarityPct += parseInt(rarM[1], 10);

  // Crit chance / Crit damage bonus
  const critChanceM = /(\d+(?:\.\d+)?)%\s+increased\s+critical\s+hit\s+chance/i.exec(t);
  if (critChanceM && !low.includes('spell') || (critChanceM && arch?.isSpell)) {
    out.critChance += parseFloat(critChanceM[1]);
  }
  const critBonusM = /\+?(\d+(?:\.\d+)?)%?\s+(?:to\s+)?critical\s+damage\s+bonus|(\d+(?:\.\d+)?)%\s+increased\s+critical\s+damage\s+bonus/i.exec(t);
  if (critBonusM) out.critBonus += parseFloat(critBonusM[1] || critBonusM[2] || '0');

  // Attack / Cast Speed
  const spdM = /(\d+(?:\.\d+)?)%\s+increased\s+(attack|cast|skill)\s+speed/i.exec(t);
  if (spdM) {
    const skind = spdM[2].toLowerCase();
    if (!arch || skind === 'skill' || (skind === 'attack' && arch.isAttack) || (skind === 'cast' && arch.isSpell)) {
      out.speedPct += parseFloat(spdM[1]);
    }
  }

  // Flat added damage to attacks
  const flatDmgM = /adds\s+(\d+)\s+to\s+(\d+)\s+(physical|cold|fire|lightning|chaos)\s+damage(?:\s+to\s+attacks)?/i.exec(t);
  if (flatDmgM) {
    const avg = (parseFloat(flatDmgM[1]) + parseFloat(flatDmgM[2])) / 2;
    const dtype = flatDmgM[3].toLowerCase();
    if (!arch || arch.isAttack || dtype === arch.elem) {
      out.flatAttackAvg += avg;
    }
  }

  // Increased damage %
  const incDmgM = /(\d+(?:\.\d+)?)%\s+increased\s+(physical|elemental|cold|fire|lightning|chaos|spell|attack|projectile|bow|melee|area|minion)\s+damage(?:\s+with\s+attacks)?/i.exec(t);
  if (incDmgM) {
    const v = parseFloat(incDmgM[1]);
    const kind = incDmgM[2].toLowerCase();
    const relevant =
      !arch ||
      (kind === 'physical' && (arch.isAttack || arch.elem === 'physical')) ||
      (kind === 'elemental' && (arch.elem === 'cold' || arch.elem === 'fire' || arch.elem === 'lightning')) ||
      (kind === arch.elem) ||
      (kind === 'spell' && arch.isSpell) ||
      ((kind === 'attack' || kind === 'bow' || kind === 'projectile') && arch.isAttack) ||
      (kind === 'melee' && arch.isMelee) ||
      (kind === 'area' && arch.isArea) ||
      (kind === 'minion' && arch.isMinion);
    if (relevant) out.incDamagePct += v;
  }
}

/** Extracts structured offensive, defensive, resistance, and attribute stats from a ParsedItem. */
export function extractItemStats(parsed: ParsedItem, arch?: BuildArchetype): EquipStatSummary {
  const out = emptyStats();

  // 1. Read weapon & armour properties directly from header block (Ctrl+C from PoE 2)
  let physAvg = 0;
  let elemAvg = 0;
  let chaosAvg = 0;
  for (const prop of parsed.properties || []) {
    const lbl = prop.label.toLowerCase();
    const val = prop.value || '';
    if (lbl === 'physical damage') physAvg = parseRangeAvg(val);
    else if (lbl === 'elemental damage') elemAvg = parseRangeAvg(val);
    else if (lbl === 'chaos damage') chaosAvg = parseRangeAvg(val);
    else if (lbl === 'attacks per second') out.aps = parseFirstNum(val);
    else if (lbl === 'critical hit chance' || lbl === 'critical strike chance') out.critChance = parseFirstNum(val);
    else if (lbl === 'armour') out.armour = parseFirstNum(val);
    else if (lbl === 'evasion rating') out.evasion = parseFirstNum(val);
    else if (lbl === 'energy shield') out.energyShield = parseFirstNum(val);
    else if (lbl === 'block chance' || lbl === 'chance to block') out.block = parseFirstNum(val);
  }
  if (out.aps > 0 && (physAvg > 0 || elemAvg > 0 || chaosAvg > 0)) {
    out.physDps = round1(physAvg * out.aps);
    out.elemDps = round1(elemAvg * out.aps);
    out.chaosDps = round1(chaosAvg * out.aps);
    out.totalDps = round1((physAvg + elemAvg + chaosAvg) * out.aps);
  }

  // 2. Read all mod lines
  for (const mod of parsed.mods || []) {
    for (const line of mod.lines || []) {
      const txt = partsText(line);
      if (txt) parseModLineIntoStats(txt, out, arch);
    }
  }

  out.totalEleRes = out.fireRes + out.coldRes + out.lightRes;
  return out;
}

/** Evaluates each modifier line against the build's archetype to highlight useful vs dead/trap affixes. */
function evaluateModLines(parsed: ParsedItem, arch: BuildArchetype): EvaluatedModLine[] {
  const out: EvaluatedModLine[] = [];
  for (const mod of parsed.mods || []) {
    for (const line of mod.lines || []) {
      const text = partsText(line);
      if (!text) continue;
      const low = text.toLowerCase();

      if (arch.isAttack && /increased spell damage|gain .* as extra .* spell|cast speed/.test(low) && !/attack/.test(low)) {
        out.push({
          text,
          kind: 'dead',
          reasonPt: 'Mod exclusivo de Spell em build de Ataque (0% benefício).',
          reasonEn: 'Spell-only mod on an Attack build (0% benefit).',
        });
        continue;
      }
      if (arch.isSpell && /damage to attacks|attack speed|accuracy rating|physical attack damage leeched/.test(low)) {
        out.push({
          text,
          kind: 'dead',
          reasonPt: 'Mod exclusivo de Ataque em build de Spell (0% benefício).',
          reasonEn: 'Attack-only mod on a Spell build (0% benefit).',
        });
        continue;
      }
      if (arch.elem === 'cold' && /physical attack damage leeched/.test(low)) {
        out.push({
          text,
          kind: 'dead',
          reasonPt: 'Physical Leech quase nulo em habilidades convertidas para Cold.',
          reasonEn: 'Physical Leech is nearly useless on Cold-converted skills.',
        });
        continue;
      }
      if (!arch.isMinion && /minions? (?:deal|have|gain)/.test(low)) {
        out.push({
          text,
          kind: 'dead',
          reasonPt: 'Mod de Minion fora do arquétipo da build.',
          reasonEn: 'Minion mod outside your build archetype.',
        });
        continue;
      }
      if (
        /level of all|movement speed|maximum life|maximum energy shield|spirit|additional arrow|additional projectile|resistance|critical|attack speed|cast speed|physical damage|elemental damage|cold damage|fire damage|lightning damage|chaos damage|increased armour|increased evasion/.test(low)
      ) {
        out.push({
          text,
          kind: 'useful',
          reasonPt: 'Sinergia direta com sua build.',
          reasonEn: 'Direct synergy with your build.',
        });
        continue;
      }
      out.push({
        text,
        kind: 'neutral',
        reasonPt: 'Atributo utilitário / secundário.',
        reasonEn: 'Utility / secondary stat.',
      });
    }
  }
  return out;
}

const DELTA_SPECS: Array<{
  key: keyof EquipStatSummary;
  group: DeltaGroup;
  labelPt: string;
  labelEn: string;
  unit: string;
}> = [
  { key: 'totalDps', group: 'offense', labelPt: 'DPS da Arma', labelEn: 'Weapon DPS', unit: '' },
  { key: 'physDps', group: 'offense', labelPt: 'DPS Físico', labelEn: 'Physical DPS', unit: '' },
  { key: 'elemDps', group: 'offense', labelPt: 'DPS Elemental', labelEn: 'Elemental DPS', unit: '' },
  { key: 'aps', group: 'offense', labelPt: 'Ataques/seg (APS)', labelEn: 'Attacks/sec (APS)', unit: '' },
  { key: 'gemLevels', group: 'offense', labelPt: '+Nível de Skills', labelEn: '+Level to Skills', unit: '' },
  { key: 'incDamagePct', group: 'offense', labelPt: '% Dano Relevante', labelEn: '% Relevant Damage', unit: '%' },
  { key: 'flatAttackAvg', group: 'offense', labelPt: 'Dano Flat Médio', labelEn: 'Avg Flat Damage', unit: '' },
  { key: 'critChance', group: 'offense', labelPt: 'Chance de Crítico', labelEn: 'Crit Chance', unit: '%' },
  { key: 'critBonus', group: 'offense', labelPt: 'Bônus de Dano Crítico', labelEn: 'Crit Damage Bonus', unit: '%' },
  { key: 'speedPct', group: 'offense', labelPt: 'Velocidade de Ataque/Cast', labelEn: 'Attack/Cast Speed', unit: '%' },
  { key: 'accuracy', group: 'offense', labelPt: 'Accuracy', labelEn: 'Accuracy', unit: '' },
  { key: 'maxLife', group: 'defense', labelPt: 'Vida Máxima', labelEn: 'Maximum Life', unit: '' },
  { key: 'energyShield', group: 'defense', labelPt: 'Energy Shield', labelEn: 'Energy Shield', unit: '' },
  { key: 'evasion', group: 'defense', labelPt: 'Evasion', labelEn: 'Evasion', unit: '' },
  { key: 'armour', group: 'defense', labelPt: 'Armour', labelEn: 'Armour', unit: '' },
  { key: 'block', group: 'defense', labelPt: 'Block Chance', labelEn: 'Block Chance', unit: '%' },
  { key: 'spirit', group: 'defense', labelPt: 'Spirit', labelEn: 'Spirit', unit: '' },
  { key: 'maxMana', group: 'defense', labelPt: 'Mana Máxima', labelEn: 'Maximum Mana', unit: '' },
  { key: 'movementSpeed', group: 'defense', labelPt: 'Movement Speed', labelEn: 'Movement Speed', unit: '%' },
  { key: 'fireRes', group: 'res_attr', labelPt: 'Resistência a Fogo', labelEn: 'Fire Resistance', unit: '%' },
  { key: 'coldRes', group: 'res_attr', labelPt: 'Resistência a Gelo', labelEn: 'Cold Resistance', unit: '%' },
  { key: 'lightRes', group: 'res_attr', labelPt: 'Resistência a Raio', labelEn: 'Lightning Resistance', unit: '%' },
  { key: 'chaosRes', group: 'res_attr', labelPt: 'Resistência a Caos', labelEn: 'Chaos Resistance', unit: '%' },
  { key: 'str', group: 'res_attr', labelPt: 'Strength', labelEn: 'Strength', unit: '' },
  { key: 'dex', group: 'res_attr', labelPt: 'Dexterity', labelEn: 'Dexterity', unit: '' },
  { key: 'int', group: 'res_attr', labelPt: 'Intelligence', labelEn: 'Intelligence', unit: '' },
  { key: 'rarityPct', group: 'res_attr', labelPt: 'Item Rarity', labelEn: 'Item Rarity', unit: '%' },
];

function parsedToFollowItem(parsed: ParsedItem, slot: string): FollowItem {
  const implicits: string[] = [];
  const explicits: string[] = [];
  for (const m of parsed.mods || []) {
    const target = m.kind === 'implicit' ? implicits : explicits;
    for (const line of m.lines || []) {
      const txt = partsText(line);
      if (txt) target.push(txt);
    }
  }
  return {
    slot: slot as FollowItem['slot'],
    name: parsed.name || parsed.base || '',
    base: parsed.base || parsed.name || '',
    rarity: String(parsed.rarity || 'rare').toLowerCase(),
    mods: [...implicits, ...explicits],
    implicitCount: implicits.length,
  };
}

/** Evaluates a pasted PoE 2 item (Ctrl+C from game, English text) against the selected FollowStage & BuildArchetype. */
export function evaluatePastedItem(
  rawEn: string,
  stage: FollowStage | null,
  build: FollowBuild | null,
  dataset: AuditDataset | null,
  forcedSlot?: string,
): ItemEvalReport {
  const trimmed = String(rawEn || '').trim();
  const baseEmpty: ItemEvalReport = {
    valid: false,
    slot: '',
    candidateSlots: [],
    pastedName: '',
    pastedBase: '',
    pastedRarity: 'normal',
    pastedClass: '',
    currentItem: null,
    currentStats: emptyStats(),
    pastedStats: emptyStats(),
    deltas: [],
    mods: [],
    resolvedIssues: [],
    newIssues: [],
    verdict: 'sidegrade',
    offenseScore: 0,
    defenseScore: 0,
    utilityScore: 0,
    overallDelta: 0,
    summaryPt: '',
    summaryEn: '',
  };

  if (!trimmed || !/Rarity:/i.test(trimmed)) {
    return {
      ...baseEmpty,
      errorPt: 'Cole o texto copiado de um item do Path of Exile 2 (Ctrl+C sobre o item no jogo).',
      errorEn: 'Paste the text copied from a Path of Exile 2 item (Ctrl+C over the item in-game).',
    };
  }

  const normalizedInput = /Item Level:\s*\d+/i.test(trimmed)
    ? trimmed
    : trimmed.replace(/\r?\n-{8}\r?\n/, '\n--------\nItem Level: 80\n--------\n');
  let parsed = parseItem(trimmed);
  if ((!parsed || parsed.mods.length === 0) && normalizedInput !== trimmed) {
    const retry = parseItem(normalizedInput);
    if (retry && retry.mods.length > 0) {
      // Keep properties extracted from original before Item Level
      parsed = { ...retry, properties: parsed?.properties.length ? parsed.properties : retry.properties };
    }
  }
  if (!parsed || !parsed.rarity || (!parsed.base && !parsed.name)) {
    return {
      ...baseEmpty,
      errorPt: 'Não foi possível ler os atributos desse item. Copie novamente com Ctrl+C dentro do jogo.',
      errorEn: 'Could not parse this item. Copy it again with Ctrl+C inside the game.',
    };
  }

  const arch = detectStageArchetype(stage, build, dataset);
  const candidateSlots = detectTargetSlots(parsed);
  const slot = forcedSlot && candidateSlots.includes(forcedSlot) ? forcedSlot : candidateSlots[0];
  const currentItem = stage?.items.find((it) => it.slot === slot) ?? null;

  const pastedStats = extractItemStats(parsed, arch);
  const currentRaw = currentItem
    ? ((currentItem as FollowItem & { raw?: string }).raw || followItemToRawText(currentItem))
    : '';
  const currentParsed = currentRaw ? parseItem(currentRaw) : null;
  if (currentParsed && currentItem && !currentParsed.itemClass) {
    currentParsed.itemClass = inferFollowItemClass(currentItem);
  }
  const currentStats = currentParsed ? extractItemStats(currentParsed, arch) : emptyStats();

  // Compute deltas for every non-zero stat
  const deltas: StatDeltaRow[] = [];
  for (const sp of DELTA_SPECS) {
    const before = currentStats[sp.key];
    const after = pastedStats[sp.key];
    if (before === 0 && after === 0) continue;
    const delta = round1(after - before);
    const deltaPct = before > 0 ? round1(((after - before) / before) * 100) : null;
    deltas.push({
      key: sp.key,
      group: sp.group,
      labelPt: sp.labelPt,
      labelEn: sp.labelEn,
      unit: sp.unit,
      before: round1(before),
      after: round1(after),
      delta,
      deltaPct,
      direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral',
    });
  }

  // Simulate equipping the pasted item into the stage and diff Audit 1.0 findings!
  let resolvedIssues: AuditFinding[] = [];
  let newIssues: AuditFinding[] = [];
  if (stage) {
    const beforeAudit = auditFollowStage(stage, build, dataset);
    const simItem = parsedToFollowItem(parsed, slot);
    const nextItems = currentItem
      ? stage.items.map((it) => (it.slot === slot ? simItem : it))
      : [...stage.items, simItem];
    const simStage: FollowStage = { ...stage, items: nextItems };
    const afterAudit = auditFollowStage(simStage, build, dataset);

    const keyOf = (f: AuditFinding) => `${f.category}|${f.titleEn}`;
    const beforeKeys = new Set(beforeAudit.findings.filter((f) => f.category === 'gear').map(keyOf));
    const afterKeys = new Set(afterAudit.findings.filter((f) => f.category === 'gear').map(keyOf));
    resolvedIssues = beforeAudit.findings.filter((f) => f.category === 'gear' && !afterKeys.has(keyOf(f)));
    newIssues = afterAudit.findings.filter((f) => f.category === 'gear' && !beforeKeys.has(keyOf(f)));
  }

  const mods = evaluateModLines(parsed, arch);

  // Weighted impact scoring (archetype-aware)
  let offenseScore = 0;
  let defenseScore = 0;
  let utilityScore = 0;

  if (pastedStats.totalDps > 0 && currentStats.totalDps > 0) {
    offenseScore += ((pastedStats.totalDps - currentStats.totalDps) / Math.max(1, currentStats.totalDps)) * 120;
  } else if (pastedStats.totalDps > 0 && currentStats.totalDps === 0 && slot === 'weapon') {
    // Current stage item from guide had no raw Weapon DPS header: compare mods instead
    offenseScore += (pastedStats.incDamagePct - currentStats.incDamagePct) * 0.4;
    offenseScore += (pastedStats.flatAttackAvg - currentStats.flatAttackAvg) * 0.6;
  } else {
    offenseScore += (pastedStats.incDamagePct - currentStats.incDamagePct) * 0.45;
    offenseScore += (pastedStats.flatAttackAvg - currentStats.flatAttackAvg) * 0.7;
  }
  offenseScore += (pastedStats.gemLevels - currentStats.gemLevels) * 28;
  offenseScore += (pastedStats.speedPct - currentStats.speedPct) * 1.1;
  offenseScore += (pastedStats.critChance - currentStats.critChance) * (arch.isCrit ? 1.4 : 0.4);
  offenseScore += (pastedStats.critBonus - currentStats.critBonus) * (arch.isCrit ? 0.9 : 0.25);

  defenseScore += (pastedStats.maxLife - currentStats.maxLife) * 0.55;
  defenseScore += (pastedStats.energyShield - currentStats.energyShield) * (arch.defPref === 'es' ? 0.16 : 0.08);
  defenseScore += (pastedStats.evasion - currentStats.evasion) * (arch.defPref === 'ev_es' || arch.defPref === 'ev' ? 0.04 : 0.015);
  defenseScore += (pastedStats.armour - currentStats.armour) * (arch.defPref === 'ar' ? 0.04 : 0.015);
  defenseScore += (pastedStats.spirit - currentStats.spirit) * 1.4;
  defenseScore += (pastedStats.totalEleRes - currentStats.totalEleRes) * 0.55;
  defenseScore += (pastedStats.chaosRes - currentStats.chaosRes) * 0.9;
  if (slot === 'boots') {
    defenseScore += (pastedStats.movementSpeed - currentStats.movementSpeed) * 2.2;
  } else {
    utilityScore += (pastedStats.movementSpeed - currentStats.movementSpeed) * 1.2;
  }

  utilityScore += (pastedStats.str + pastedStats.dex + pastedStats.int - (currentStats.str + currentStats.dex + currentStats.int)) * 0.25;
  utilityScore += (pastedStats.maxMana - currentStats.maxMana) * 0.15;
  utilityScore += (pastedStats.rarityPct - currentStats.rarityPct) * 0.25;

  const hasCritTrap = newIssues.some((f) => f.severity === 'critical');
  const hasHighTrap = newIssues.some((f) => f.severity === 'high');
  const deadModsCount = mods.filter((m) => m.kind === 'dead').length;
  const trapPenalty = (hasCritTrap ? 65 : 0) + (hasHighTrap ? 30 : 0) + deadModsCount * 8;
  const resolvedBonus = resolvedIssues.length * 22;

  const overallDelta = round1(offenseScore + defenseScore + utilityScore + resolvedBonus - trapPenalty);

  let verdict: EvalVerdict;
  if (hasCritTrap) verdict = 'trap';
  else if (overallDelta >= 28) verdict = 'strong-upgrade';
  else if (overallDelta >= 8) verdict = 'upgrade';
  else if (overallDelta > -8) verdict = 'sidegrade';
  else verdict = 'downgrade';

  const highlightsPt: string[] = [];
  const highlightsEn: string[] = [];
  for (const d of deltas) {
    if (d.key === 'totalDps' && d.deltaPct !== null && Math.abs(d.deltaPct) >= 5) {
      highlightsPt.push(`DPS ${d.deltaPct > 0 ? '+' : ''}${d.deltaPct}%`);
      highlightsEn.push(`DPS ${d.deltaPct > 0 ? '+' : ''}${d.deltaPct}%`);
    } else if (d.key === 'gemLevels' && d.delta !== 0) {
      highlightsPt.push(`${d.delta > 0 ? '+' : ''}${d.delta} Nv Skills`);
      highlightsEn.push(`${d.delta > 0 ? '+' : ''}${d.delta} Skill Lv`);
    } else if (d.key === 'maxLife' && Math.abs(d.delta) >= 15) {
      highlightsPt.push(`${d.delta > 0 ? '+' : ''}${d.delta} Vida`);
      highlightsEn.push(`${d.delta > 0 ? '+' : ''}${d.delta} Life`);
    } else if (d.key === 'movementSpeed' && d.delta !== 0) {
      highlightsPt.push(`${d.delta > 0 ? '+' : ''}${d.delta}% MS`);
      highlightsEn.push(`${d.delta > 0 ? '+' : ''}${d.delta}% MS`);
    }
  }
  const eleDelta = pastedStats.totalEleRes - currentStats.totalEleRes;
  if (Math.abs(eleDelta) >= 10) {
    highlightsPt.push(`${eleDelta > 0 ? '+' : ''}${eleDelta}% Res Ele`);
    highlightsEn.push(`${eleDelta > 0 ? '+' : ''}${eleDelta}% Ele Res`);
  }

  const summaryPt = hasCritTrap
    ? `Atenção: este item introduz uma armadilha crítica na build (${newIssues[0]?.titlePt || 'conflito de arquétipo'}).`
    : highlightsPt.length
      ? `Principais mudanças no slot: ${highlightsPt.slice(0, 4).join(' · ')}.`
      : currentItem
        ? 'Atributos equivalentes ao item atual da etapa.'
        : 'Item analisado isoladamente (slot vazio nesta etapa da build).';

  const summaryEn = hasCritTrap
    ? `Warning: this item introduces a critical trap (${newIssues[0]?.titleEn || 'archetype conflict'}).`
    : highlightsEn.length
      ? `Key changes for this slot: ${highlightsEn.slice(0, 4).join(' · ')}.`
      : currentItem
        ? 'Stats are roughly equivalent to the current stage item.'
        : 'Item evaluated standalone (slot is empty in this build stage).';

  return {
    valid: true,
    slot,
    candidateSlots,
    pastedName: parsed.name || parsed.base || '',
    pastedBase: parsed.base || parsed.name || '',
    pastedRarity: String(parsed.rarity || 'rare').toLowerCase(),
    pastedClass: parsed.itemClass || inferFollowItemClass({ slot, base: parsed.base, name: parsed.name }),
    currentItem,
    currentStats,
    pastedStats,
    deltas,
    mods,
    resolvedIssues,
    newIssues,
    verdict,
    offenseScore: round1(offenseScore),
    defenseScore: round1(defenseScore),
    utilityScore: round1(utilityScore),
    overallDelta,
    summaryPt,
    summaryEn,
  };
}
