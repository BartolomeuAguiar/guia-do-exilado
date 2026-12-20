import type { FollowBuild, FollowItem, FollowSlot, FollowStage } from '../../../../ipc/models';
import type {
  ForgeCharacterItem as CharacterItem,
  ForgeCharacterItemRequirements as CharacterItemRequirements,
  ForgeCharacterProfile as MyCharacterProfile,
} from '../../../../ipc/forge-types';
import { parseItem, type ModPart, type ParsedItem } from '../../parser/item-parser';
import { detectStageArchetype, type AuditDataset, type BuildArchetype } from './forge-audit';
import {
  detectTargetSlots,
  evaluatePastedItem,
  extractItemStats,
  type EquipStatSummary,
  type ItemEvalReport,
} from './forge-item-eval';
import { followItemToRawText, inferFollowItemClass } from './forge-item-trade';

export type CharacterVerdict = 'big-upgrade' | 'upgrade' | 'sidegrade' | 'downgrade' | 'breaks-char';

export type ResCapState =
  | 'cap-broken'
  | 'cap-reached'
  | 'below-cap-up'
  | 'below-cap-down'
  | 'overcap-only'
  | 'unchanged';

export interface CharacterResChange {
  key: 'fire' | 'cold' | 'lightning' | 'chaos';
  labelPt: string;
  labelEn: string;
  cap: number;
  beforeNet: number;
  afterNet: number;
  beforeCapped: number;
  afterCapped: number;
  delta: number;
  state: ResCapState;
}

export interface CharacterTotals {
  itemCount: number;
  resPenalty: number;
  fireResNet: number;
  coldResNet: number;
  lightResNet: number;
  chaosResNet: number;
  fireResCapped: number;
  coldResCapped: number;
  lightResCapped: number;
  chaosResCapped: number;
  gearLife: number;
  estimatedLife: number;
  armour: number;
  evasion: number;
  energyShield: number;
  spirit: number;
  movementSpeed: number;
  str: number;
  dex: number;
  int: number;
  maxReqLevel: number;
  maxReqStr: number;
  maxReqDex: number;
  maxReqInt: number;
  weaponDps: number;
  skillLevels: number;
}

export interface CharacterWarning {
  severity: 'critical' | 'warn';
  textPt: string;
  textEn: string;
}

export interface CharacterEvalReport {
  valid: boolean;
  errorPt?: string;
  errorEn?: string;
  slotReport: ItemEvalReport;
  candidateItem: CharacterItem | null;
  before: CharacterTotals;
  after: CharacterTotals;
  resChanges: CharacterResChange[];
  estimatedDpsDeltaPct: number | null;
  charVerdict: CharacterVerdict;
  charScore: number;
  reasonsPt: string[];
  reasonsEn: string[];
  warnings: CharacterWarning[];
  makesDifference: boolean;
}

const RES_CAP = 75;
const SPIRIT_CRITICAL_SLOTS = new Set(['body', 'amulet', 'weapon', 'offhand']);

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

/** Extracts Level / Str / Dex / Int requirements from raw PoE 2 clipboard or PoB item text. */
export function parseRequirementsFromRaw(raw: string): CharacterItemRequirements | undefined {
  if (!raw) return undefined;
  const reqs: CharacterItemRequirements = {};
  const reqBlockMatch = /Requirements:\s*\r?\n([\s\S]*?)(?:\r?\n-{4,}|$)/i.exec(raw);
  const searchIn = reqBlockMatch ? reqBlockMatch[1] : raw;

  const lvl = /(?:^|\n)\s*(?:Level|LevelReq):\s*(\d+)/i.exec(searchIn);
  if (lvl) reqs.level = parseInt(lvl[1], 10);
  const str = /(?:^|\n)\s*(?:Str|Strength):\s*(\d+)/i.exec(searchIn);
  if (str) reqs.str = parseInt(str[1], 10);
  const dex = /(?:^|\n)\s*(?:Dex|Dexterity):\s*(\d+)/i.exec(searchIn);
  if (dex) reqs.dex = parseInt(dex[1], 10);
  const intM = /(?:^|\n)\s*(?:Int|Intelligence):\s*(\d+)/i.exec(searchIn);
  if (intM) reqs.int = parseInt(intM[1], 10);

  return Object.keys(reqs).length ? reqs : undefined;
}

function parseRawWithFallback(rawText: string): ParsedItem | null {
  const trimmed = String(rawText || '').trim();
  if (!trimmed || !/Rarity:/i.test(trimmed)) return null;
  const normalized = /Item Level:\s*\d+/i.test(trimmed)
    ? trimmed
    : trimmed.replace(/\r?\n-{8}\r?\n/, '\n--------\nItem Level: 80\n--------\n');
  let parsed = parseItem(trimmed);
  if ((!parsed || parsed.mods.length === 0) && normalized !== trimmed) {
    const retry = parseItem(normalized);
    if (retry && retry.mods.length > 0) {
      parsed = { ...retry, properties: parsed?.properties.length ? parsed.properties : retry.properties };
    }
  }
  return parsed;
}

/** Converts a copied PoE 2 item text (already in English) into a CharacterItem ready for saving into "Meu Char". */
export function rawItemToCharacterItem(rawText: string, slotOverride?: string): CharacterItem | null {
  const parsed = parseRawWithFallback(rawText);
  if (!parsed || !parsed.rarity || (!parsed.base && !parsed.name)) return null;

  const candidates = detectTargetSlots(parsed);
  const slot = (slotOverride && candidates.includes(slotOverride) ? slotOverride : slotOverride || candidates[0]) as FollowSlot;
  if (!slot) return null;

  const implicits: string[] = [];
  const explicits: string[] = [];
  for (const m of parsed.mods || []) {
    const lines = (m.lines || []).map(partsText).filter(Boolean);
    if (m.kind === 'implicit' || m.kind === 'enchant') implicits.push(...lines);
    else explicits.push(...lines);
  }
  const reqs = parseRequirementsFromRaw(rawText);
  const ilvlMatch = /Item Level:\s*(\d+)/i.exec(rawText);

  return {
    slot,
    name: parsed.name || parsed.base || '',
    base: parsed.base || parsed.name || '',
    rarity: String(parsed.rarity || 'rare').toLowerCase(),
    mods: [...implicits, ...explicits],
    implicitCount: implicits.length,
    raw: rawText.trim(),
    ...(ilvlMatch ? { itemLevel: parseInt(ilvlMatch[1], 10) } : {}),
    ...(parsed.corrupted ? { corrupted: true } : {}),
    ...(reqs ? { requirements: reqs } : {}),
  };
}

/** Extracts EquipStatSummary from a CharacterItem, using raw clipboard/PoB/GGG text when available. */
export function extractCharacterItemStats(item: CharacterItem, arch?: BuildArchetype): EquipStatSummary {
  const raw = item.raw || followItemToRawText(item);
  const parsed = parseRawWithFallback(raw) || parseItem(followItemToRawText(item));
  if (parsed && !parsed.itemClass) parsed.itemClass = inferFollowItemClass(item);
  return parsed
    ? extractItemStats(parsed, arch)
    : extractItemStats({
        raw: '',
        rarity: 'normal',
        name: item.name,
        base: item.base,
        itemClass: inferFollowItemClass(item),
        properties: [],
        mods: [],
        corrupted: false,
      } as unknown as ParsedItem, arch);
}

/** Aggregates stats across ALL equipped items on the player's real character. */
export function computeCharacterTotals(char: MyCharacterProfile, arch?: BuildArchetype): CharacterTotals {
  const penalty = Number.isFinite(char.resPenalty) ? char.resPenalty : -60;
  let fire = 0;
  let cold = 0;
  let light = 0;
  let chaos = 0;
  let gearLife = 0;
  let armour = 0;
  let evasion = 0;
  let energyShield = 0;
  let spirit = 0;
  let movementSpeed = 0;
  let str = 0;
  let dex = 0;
  let intStat = 0;
  let maxReqLevel = 0;
  let maxReqStr = 0;
  let maxReqDex = 0;
  let maxReqInt = 0;
  let weaponDps = 0;
  let skillLevels = 0;

  for (const item of char.items || []) {
    const st = extractCharacterItemStats(item, arch);
    fire += st.fireRes;
    cold += st.coldRes;
    light += st.lightRes;
    chaos += st.chaosRes;
    gearLife += st.maxLife;
    armour += st.armour;
    evasion += st.evasion;
    energyShield += st.energyShield;
    spirit += st.spirit;
    movementSpeed += st.movementSpeed;
    str += st.str;
    dex += st.dex;
    intStat += st.int;
    skillLevels += st.gemLevels;
    if (item.slot === 'weapon' && st.totalDps > 0) weaponDps = st.totalDps;

    const reqs = item.requirements || (item.raw ? parseRequirementsFromRaw(item.raw) : undefined);
    if (reqs) {
      if (reqs.level && reqs.level > maxReqLevel) maxReqLevel = reqs.level;
      if (reqs.str && reqs.str > maxReqStr) maxReqStr = reqs.str;
      if (reqs.dex && reqs.dex > maxReqDex) maxReqDex = reqs.dex;
      if (reqs.int && reqs.int > maxReqInt) maxReqInt = reqs.int;
    }
  }

  const fireResNet = Math.round(fire + penalty);
  const coldResNet = Math.round(cold + penalty);
  const lightResNet = Math.round(light + penalty);
  const chaosResNet = Math.round(chaos);

  const lv = Math.max(1, Math.min(100, Number(char.level) || 1));
  // PoE 2 baseline life: 38 base + 12/level + flat gear life + STR * 2.
  const estimatedLife = Math.round(38 + (lv - 1) * 12 + gearLife + str * 2);

  return {
    itemCount: (char.items || []).length,
    resPenalty: penalty,
    fireResNet,
    coldResNet,
    lightResNet,
    chaosResNet,
    fireResCapped: Math.min(RES_CAP, fireResNet),
    coldResCapped: Math.min(RES_CAP, coldResNet),
    lightResCapped: Math.min(RES_CAP, lightResNet),
    chaosResCapped: Math.min(RES_CAP, chaosResNet),
    gearLife: Math.round(gearLife),
    estimatedLife,
    armour: Math.round(armour),
    evasion: Math.round(evasion),
    energyShield: Math.round(energyShield),
    spirit: Math.round(spirit),
    movementSpeed: round1(movementSpeed),
    str: Math.round(str),
    dex: Math.round(dex),
    int: Math.round(intStat),
    maxReqLevel,
    maxReqStr,
    maxReqDex,
    maxReqInt,
    weaponDps: round1(weaponDps),
    skillLevels: Math.round(skillLevels),
  };
}

function classifyResChange(beforeNet: number, afterNet: number, cap: number): ResCapState {
  if (beforeNet === afterNet) return 'unchanged';
  if (beforeNet >= cap && afterNet < cap) return 'cap-broken';
  if (beforeNet < cap && afterNet >= cap) return 'cap-reached';
  if (beforeNet >= cap && afterNet >= cap) return 'overcap-only';
  return afterNet > beforeNet ? 'below-cap-up' : 'below-cap-down';
}

/** Estimates percentage DPS difference on the character's main skill from slot stat deltas. */
function estimateDpsDeltaPct(slot: string, before: EquipStatSummary, after: EquipStatSummary, arch: BuildArchetype): number | null {
  const gemLvlDelta = after.gemLevels - before.gemLevels;
  const speedDelta = after.speedPct - before.speedPct;
  const incDelta = after.incDamagePct - before.incDamagePct;
  const critChanceDelta = after.critChance - before.critChance;
  const critBonusDelta = after.critBonus - before.critBonus;
  const flatDelta = after.flatAttackAvg - before.flatAttackAvg;

  if (slot === 'weapon' && before.totalDps > 0 && after.totalDps > 0) {
    let mult = after.totalDps / before.totalDps;
    mult *= Math.pow(1.11, gemLvlDelta);
    mult *= 1 + (critBonusDelta * (arch.isCrit ? 0.004 : 0.0012));
    mult *= 1 + (incDelta * 0.0015);
    return round1((mult - 1) * 100);
  }

  // Non-weapon slot (or weapon without DPS header on baseline): sum multiplicative approximations.
  const hasAnyOffense =
    gemLvlDelta !== 0 ||
    speedDelta !== 0 ||
    incDelta !== 0 ||
    flatDelta !== 0 ||
    critChanceDelta !== 0 ||
    critBonusDelta !== 0;
  if (!hasAnyOffense) return null;

  let pct = 0;
  pct += gemLvlDelta * 11;
  pct += speedDelta * 0.65;
  pct += incDelta * 0.18;
  pct += flatDelta * (arch.isAttack ? 0.25 : 0.05);
  pct += critChanceDelta * (arch.isCrit ? 0.22 : 0.06);
  pct += critBonusDelta * (arch.isCrit ? 0.35 : 0.08);
  return round1(pct);
}

/**
 * Evaluates a pasted PoE 2 item against the player's ENTIRE imported character ("Meu Char").
 * Computes full-character resistances & caps, defenses, Spirit, attribute/level requirements,
 * estimated % DPS impact, and a clear verdict answering "Does this item make a difference?".
 */
export function evaluateItemForCharacter(
  rawText: string,
  char: MyCharacterProfile,
  guideStage?: FollowStage | null,
  guideBuild?: FollowBuild | null,
  dataset?: AuditDataset | null,
  forcedSlot?: string,
): CharacterEvalReport {
  const charStage: FollowStage = {
    id: 'my-char',
    title: char.name || 'Meu Char',
    level: char.level,
    levelFrom: 'source',
    act: null,
    userLevel: char.level,
    groups: char.groups?.length ? char.groups : guideStage?.groups || [],
    tree: char.tree || guideStage?.tree || null,
    items: char.items as FollowItem[],
    notes: '',
  };

  const effectiveBuild: FollowBuild | null = guideBuild ?? {
    format: 1,
    id: 'my-char',
    name: char.name,
    className: char.className,
    ascendancy: char.ascendancy,
    source: { kind: 'pob', url: '' },
    importedAt: char.importedAt,
    notes: '',
    stages: [charStage],
  };

  const slotReport = evaluatePastedItem(rawText, charStage, effectiveBuild, dataset ?? null, forcedSlot);
  const arch = detectStageArchetype(charStage, effectiveBuild, dataset ?? null);
  const before = computeCharacterTotals(char, arch);

  if (!slotReport.valid) {
    return {
      valid: false,
      errorPt: slotReport.errorPt,
      errorEn: slotReport.errorEn,
      slotReport,
      candidateItem: null,
      before,
      after: before,
      resChanges: [],
      estimatedDpsDeltaPct: null,
      charVerdict: 'sidegrade',
      charScore: 0,
      reasonsPt: [],
      reasonsEn: [],
      warnings: [],
      makesDifference: false,
    };
  }

  const candidateItem = rawItemToCharacterItem(rawText, slotReport.slot);
  const nextItems: CharacterItem[] = candidateItem
    ? [...char.items.filter((it) => it.slot !== slotReport.slot), candidateItem]
    : char.items;
  const nextChar: MyCharacterProfile = { ...char, items: nextItems };
  const after = computeCharacterTotals(nextChar, arch);

  const resChanges: CharacterResChange[] = [
    {
      key: 'fire',
      labelPt: 'Fogo',
      labelEn: 'Fire',
      cap: RES_CAP,
      beforeNet: before.fireResNet,
      afterNet: after.fireResNet,
      beforeCapped: before.fireResCapped,
      afterCapped: after.fireResCapped,
      delta: after.fireResNet - before.fireResNet,
      state: classifyResChange(before.fireResNet, after.fireResNet, RES_CAP),
    },
    {
      key: 'cold',
      labelPt: 'Gelo',
      labelEn: 'Cold',
      cap: RES_CAP,
      beforeNet: before.coldResNet,
      afterNet: after.coldResNet,
      beforeCapped: before.coldResCapped,
      afterCapped: after.coldResCapped,
      delta: after.coldResNet - before.coldResNet,
      state: classifyResChange(before.coldResNet, after.coldResNet, RES_CAP),
    },
    {
      key: 'lightning',
      labelPt: 'Raio',
      labelEn: 'Lightning',
      cap: RES_CAP,
      beforeNet: before.lightResNet,
      afterNet: after.lightResNet,
      beforeCapped: before.lightResCapped,
      afterCapped: after.lightResCapped,
      delta: after.lightResNet - before.lightResNet,
      state: classifyResChange(before.lightResNet, after.lightResNet, RES_CAP),
    },
    {
      key: 'chaos',
      labelPt: 'Caos',
      labelEn: 'Chaos',
      cap: RES_CAP,
      beforeNet: before.chaosResNet,
      afterNet: after.chaosResNet,
      beforeCapped: before.chaosResCapped,
      afterCapped: after.chaosResCapped,
      delta: after.chaosResNet - before.chaosResNet,
      state: classifyResChange(before.chaosResNet, after.chaosResNet, RES_CAP),
    },
  ];

  const warnings: CharacterWarning[] = [];
  const reasonsPt: string[] = [];
  const reasonsEn: string[] = [];

  // 1. Resistance cap analysis (only count REAL effective resistance gain/loss — overcap gains don't inflate score!)
  let resScore = 0;
  let brokenEleCaps = 0;
  let reachedEleCaps = 0;
  let overcapOnlyRes = 0;

  for (const r of resChanges) {
    const isChaos = r.key === 'chaos';
    const effectiveDelta = r.afterCapped - r.beforeCapped;
    if (r.state === 'cap-broken') {
      if (!isChaos) brokenEleCaps++;
      resScore -= isChaos ? 18 : 42 + Math.abs(effectiveDelta) * 1.4;
      warnings.push({
        severity: isChaos ? 'warn' : 'critical',
        textPt: `Quebra o cap de ${r.labelPt}: ${r.beforeNet}% → ${r.afterNet}% (cap ${r.cap}%).`,
        textEn: `Breaks ${r.labelEn} cap: ${r.beforeNet}% → ${r.afterNet}% (${r.cap}% cap).`,
      });
    } else if (r.state === 'cap-reached') {
      if (!isChaos) reachedEleCaps++;
      resScore += (isChaos ? 20 : 28) + effectiveDelta * 1.1;
      reasonsPt.push(`Fecha o cap de ${r.labelPt} (${r.beforeNet}% → ${r.afterNet}%).`);
      reasonsEn.push(`Caps ${r.labelEn} Resistance (${r.beforeNet}% → ${r.afterNet}%).`);
    } else if (r.state === 'below-cap-up') {
      resScore += effectiveDelta * (isChaos ? 1.1 : 1.0);
      if (effectiveDelta >= 12) {
        reasonsPt.push(`+${effectiveDelta}% Res de ${r.labelPt} efetiva (${r.beforeNet}% → ${r.afterNet}%).`);
        reasonsEn.push(`+${effectiveDelta}% effective ${r.labelEn} Res (${r.beforeNet}% → ${r.afterNet}%).`);
      }
    } else if (r.state === 'below-cap-down') {
      resScore += effectiveDelta * (isChaos ? 1.0 : 1.25);
      if (effectiveDelta <= -12) {
        warnings.push({
          severity: 'warn',
          textPt: `Perde ${Math.abs(effectiveDelta)}% de Res de ${r.labelPt} abaixo do cap (${r.beforeNet}% → ${r.afterNet}%).`,
          textEn: `Loses ${Math.abs(effectiveDelta)}% ${r.labelEn} Res below cap (${r.beforeNet}% → ${r.afterNet}%).`,
        });
      }
    } else if (r.state === 'overcap-only' && r.delta > 0) {
      overcapOnlyRes++;
      // Tiny buffer value only — prevents false upgrades from redundant overcap res.
      resScore += Math.min(2, r.delta * 0.05);
    }
  }

  if (overcapOnlyRes > 0 && reachedEleCaps === 0 && brokenEleCaps === 0) {
    reasonsPt.push('Resistências ganhas são apenas overcap (você já está acima de 75%).');
    reasonsEn.push('Gained resistances are overcap only (already above 75% cap).');
  }

  // 2. Character level & attribute requirements check
  let levelBlocked = false;
  let attrRisk = false;
  const req = candidateItem?.requirements;
  if (req?.level && req.level > char.level) {
    levelBlocked = true;
    warnings.push({
      severity: 'critical',
      textPt: `Exige nível ${req.level}, mas seu char está no nível ${char.level}.`,
      textEn: `Requires level ${req.level}, but your character is level ${char.level}.`,
    });
  }

  const attrChecks: Array<{
    key: 'str' | 'dex' | 'int';
    label: string;
    beforeVal: number;
    afterVal: number;
    maxReq: number;
    itemReq: number;
  }> = [
    { key: 'str', label: 'STR', beforeVal: before.str, afterVal: after.str, maxReq: after.maxReqStr, itemReq: req?.str || 0 },
    { key: 'dex', label: 'DEX', beforeVal: before.dex, afterVal: after.dex, maxReq: after.maxReqDex, itemReq: req?.dex || 0 },
    { key: 'int', label: 'INT', beforeVal: before.int, afterVal: after.int, maxReq: after.maxReqInt, itemReq: req?.int || 0 },
  ];

  for (const a of attrChecks) {
    const delta = a.afterVal - a.beforeVal;
    if (delta <= -15 && a.maxReq >= 70) {
      attrRisk = true;
      warnings.push({
        severity: 'warn',
        textPt: `Perde ${Math.abs(delta)} de ${a.label} (seu equipamento exige até ${a.maxReq} ${a.label}). Confira se não falta atributo.`,
        textEn: `Loses ${Math.abs(delta)} ${a.label} (your gear requires up to ${a.maxReq} ${a.label}). Check attribute requirements.`,
      });
    } else if (a.itemReq >= 100 && a.afterVal < a.itemReq * 0.4 && delta < 0) {
      attrRisk = true;
      warnings.push({
        severity: 'warn',
        textPt: `Este item exige ${a.itemReq} ${a.label} e reduz seu ${a.label} em ${Math.abs(delta)}.`,
        textEn: `This item requires ${a.itemReq} ${a.label} and lowers your ${a.label} by ${Math.abs(delta)}.`,
      });
    }
  }

  // 3. Spirit check (losing Spirit on Body/Amulet/Weapon/Offhand can disable Buffs/Auras!)
  const spiritDelta = after.spirit - before.spirit;
  if (spiritDelta < 0 && SPIRIT_CRITICAL_SLOTS.has(slotReport.slot) && before.spirit > 0) {
    warnings.push({
      severity: 'warn',
      textPt: `Perde ${Math.abs(spiritDelta)} de Spirit (${before.spirit} → ${after.spirit}) — pode desativar skills de reserva (Heralds/Auras).`,
      textEn: `Loses ${Math.abs(spiritDelta)} Spirit (${before.spirit} → ${after.spirit}) — may disable Spirit reservations.`,
    });
  } else if (spiritDelta >= 20) {
    reasonsPt.push(`+${spiritDelta} de Spirit total (${before.spirit} → ${after.spirit}).`);
    reasonsEn.push(`+${spiritDelta} total Spirit (${before.spirit} → ${after.spirit}).`);
  }

  // 4. Offense & DPS impact
  const estimatedDpsDeltaPct = estimateDpsDeltaPct(slotReport.slot, slotReport.currentStats, slotReport.pastedStats, arch);
  if (estimatedDpsDeltaPct !== null && Math.abs(estimatedDpsDeltaPct) >= 3) {
    const sign = estimatedDpsDeltaPct > 0 ? '+' : '';
    const extra =
      slotReport.slot === 'weapon' && slotReport.currentStats.totalDps > 0 && slotReport.pastedStats.totalDps > 0
        ? ` (${slotReport.currentStats.totalDps} → ${slotReport.pastedStats.totalDps} DPS)`
        : '';
    reasonsPt.push(`Impacto estimado no dano: ${sign}${estimatedDpsDeltaPct}% DPS${extra}.`);
    reasonsEn.push(`Estimated damage impact: ${sign}${estimatedDpsDeltaPct}% DPS${extra}.`);
  }

  // 5. Life / ES / Evasion / Armour / Movement Speed highlights
  const lifeDelta = after.estimatedLife - before.estimatedLife;
  if (Math.abs(lifeDelta) >= 35) {
    reasonsPt.push(`${lifeDelta > 0 ? '+' : ''}${lifeDelta} de Vida estimada (${before.estimatedLife} → ${after.estimatedLife}).`);
    reasonsEn.push(`${lifeDelta > 0 ? '+' : ''}${lifeDelta} estimated Life (${before.estimatedLife} → ${after.estimatedLife}).`);
  }
  const esDelta = after.energyShield - before.energyShield;
  if (Math.abs(esDelta) >= 60) {
    reasonsPt.push(`${esDelta > 0 ? '+' : ''}${esDelta} Energy Shield de gear (${before.energyShield} → ${after.energyShield}).`);
    reasonsEn.push(`${esDelta > 0 ? '+' : ''}${esDelta} gear Energy Shield (${before.energyShield} → ${after.energyShield}).`);
  }
  const msDelta = round1(after.movementSpeed - before.movementSpeed);
  if (Math.abs(msDelta) >= 5) {
    reasonsPt.push(`${msDelta > 0 ? '+' : ''}${msDelta}% Velocidade de Movimento (${before.movementSpeed}% → ${after.movementSpeed}%).`);
    reasonsEn.push(`${msDelta > 0 ? '+' : ''}${msDelta}% Movement Speed (${before.movementSpeed}% → ${after.movementSpeed}%).`);
  }

  // 6. Compute holistic character score & verdict
  // Replace raw slot res score with true character-wide cap-aware resScore!
  const rawEleDelta = slotReport.pastedStats.totalEleRes - slotReport.currentStats.totalEleRes;
  const rawChaosDelta = slotReport.pastedStats.chaosRes - slotReport.currentStats.chaosRes;
  const rawSlotResContribution = rawEleDelta * 0.55 + rawChaosDelta * 0.9;
  const adjustedScore = round1(
    slotReport.overallDelta - rawSlotResContribution + resScore - (levelBlocked ? 80 : 0) - (attrRisk ? 12 : 0),
  );

  const hasCritTrap = slotReport.newIssues.some((f) => f.severity === 'critical');

  let charVerdict: CharacterVerdict;
  if (levelBlocked || hasCritTrap || brokenEleCaps > 0) {
    charVerdict = 'breaks-char';
  } else if (
    (estimatedDpsDeltaPct !== null && estimatedDpsDeltaPct >= 10 && adjustedScore >= 12) ||
    (reachedEleCaps > 0 && adjustedScore >= 20) ||
    adjustedScore >= 32
  ) {
    charVerdict = 'big-upgrade';
  } else if (adjustedScore >= 9 || (estimatedDpsDeltaPct !== null && estimatedDpsDeltaPct >= 4 && adjustedScore >= 4)) {
    charVerdict = 'upgrade';
  } else if (adjustedScore > -9) {
    charVerdict = 'sidegrade';
  } else {
    charVerdict = 'downgrade';
  }

  if (!reasonsPt.length) {
    reasonsPt.push('Mudança mínima nos totais do seu personagem (diferença pouco perceptível em combate).');
    reasonsEn.push('Minimal change to your character totals (barely noticeable in combat).');
  }

  return {
    valid: true,
    slotReport,
    candidateItem,
    before,
    after,
    resChanges,
    estimatedDpsDeltaPct,
    charVerdict,
    charScore: adjustedScore,
    reasonsPt,
    reasonsEn,
    warnings,
    makesDifference: charVerdict === 'big-upgrade' || charVerdict === 'upgrade',
  };
}
