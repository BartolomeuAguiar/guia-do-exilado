import type { FollowBuild, FollowGem, FollowGroup, FollowItem, FollowStage, FollowTree } from '../../../../../ipc/models';

export type AuditSeverity = 'critical' | 'high' | 'warn' | 'info';
export type AuditCategory = 'patch10' | 'support' | 'gear' | 'tree';
export type GemBadgeKind = 'removed' | 'zero' | 'trap' | 'dup' | 'renamed';

export interface AuditSkillEntry {
  name: string;
  gemType: string;
  tier: number;
  tags: string[];
  tagSets?: string[][];
  weapons: string[];
  rec: string[];
}

export interface AuditSupportEntry {
  name: string;
  tier: number;
  lineage: boolean;
  runeforged: boolean;
  allowed: string[];
  excluded: string[];
  stats: string[];
}

export interface AuditKeystoneEntry {
  name: string;
  stats: string[];
}

export interface AuditTreeData {
  classStarts: Record<string, number>;
  statPool: string[];
  /** [nodeId, kind (0=small, 1=notable, 2=keystone, 3=jewel, 4=start, 5=attr), name, statIdxs] */
  nodes: Array<[number, number, string, number[]]>;
  edges: Array<[number, number]>;
}

export interface AuditDataset {
  schemaVersion: number;
  skills: Record<string, AuditSkillEntry>;
  supports: Record<string, AuditSupportEntry>;
  keystones: Record<string, AuditKeystoneEntry>;
  tree?: AuditTreeData;
}

export interface GemAuditBadge {
  severity: AuditSeverity;
  kind: GemBadgeKind;
  shortPt: string;
  shortEn: string;
  titlePt: string;
  titleEn: string;
  detailPt: string;
  detailEn: string;
  fixPt: string;
  fixEn: string;
}

export interface AuditFinding {
  id: string;
  category: AuditCategory;
  severity: AuditSeverity;
  badgeKind?: GemBadgeKind;
  groupIndex?: number;
  gemName?: string;
  skillName?: string;
  before?: string;
  after?: string;
  titlePt: string;
  titleEn: string;
  detailPt: string;
  detailEn: string;
  fixPt: string;
  fixEn: string;
}

export interface SanitizedGemItem {
  name: string;
  support: boolean;
  level: number | null;
  status: 'kept' | 'replaced' | 'added';
  replacedFrom?: string;
  notePt?: string;
  noteEn?: string;
}

export interface SanitizedSkillGroup {
  groupIndex: number;
  label: string;
  activeNames: string[];
  gems: SanitizedGemItem[];
  removedNames: string[];
  changedCount: number;
}

export interface TreeRouteStep {
  nodeId: number;
  name: string;
  role: 'offense' | 'defense' | 'crit' | 'refund';
  pointCost: number;
  cumulativeCost: number;
  stats: string[];
  pathIds: number[];
  pathNames: string[];
}

export interface TreeRouteSuggestion {
  mode: 'upgrade' | 'starter';
  refundNodes: TreeRouteStep[];
  steps: TreeRouteStep[];
  totalAddedPoints: number;
  totalRefundPoints: number;
  addedNodeIds: number[];
  sanitizedTree: FollowTree | null;
}

export interface StageAuditReport {
  score: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  counts: { critical: number; high: number; warn: number; info: number };
  findings: AuditFinding[];
  /** Keyed by `${groupIndex}:${normExact(gemName)}` so FollowGemsComponent highlights exact problematic chips inline. */
  gemBadges: Record<string, GemAuditBadge>;
  sanitizedGroups: SanitizedSkillGroup[];
  sanitizedStage: FollowStage | null;
  treeRoute: TreeRouteSuggestion;
}

const SEV_RANK: Record<AuditSeverity, number> = { critical: 4, high: 3, warn: 2, info: 1 };
const SEV_PENALTY: Record<AuditSeverity, number> = { critical: 18, high: 10, warn: 4, info: 0 };

export function normExact(s: string): string {
  return String(s || '')
    .replace(/\s+support$/i, '')
    .replace(/['’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function stripRomanTier(s: string): string {
  return normExact(s).replace(/\s+(i|ii|iii|iv|v)$/i, '').trim();
}

interface RemovedEntry {
  severity: AuditSeverity;
  replace: string;
  notePt: string;
  noteEn: string;
}

/** Suportes aposentados/removidos no Patch 1.0 (e pré-1.0) — não podem mais ser obtidos em Uncut Support Gems. */
export const REMOVED_SUPPORTS_1_0: Record<string, RemovedEntry> = {
  volatility: {
    severity: 'critical',
    replace: 'Elemental Armament II',
    notePt: 'Volatility foi removida na 1.0 e cópias existentes são DELETADAS ao fazer login.',
    noteEn: 'Volatility was removed in 1.0 and existing copies are DELETED on login.',
  },
  'volatile power': {
    severity: 'critical',
    replace: 'Supercritical',
    notePt: 'Volatile Power foi removida junto com a mecânica Volatility na 1.0 e deletada ao logar.',
    noteEn: 'Volatile Power was removed with Volatility in 1.0 and deleted on login.',
  },
  catharsis: {
    severity: 'critical',
    replace: 'Efficiency II',
    notePt: 'Catharsis foi removida na 1.0 e deletada ao fazer login.',
    noteEn: 'Catharsis was removed in 1.0 and deleted on login.',
  },
  'cold penetration': {
    severity: 'high',
    replace: 'Elemental Penetration',
    notePt: 'Cold Penetration foi fundida na nova gema Elemental Penetration no Patch 1.0.',
    noteEn: 'Cold Penetration was merged into Elemental Penetration in Patch 1.0.',
  },
  'fire penetration': {
    severity: 'high',
    replace: 'Elemental Penetration',
    notePt: 'Fire Penetration foi fundida na nova gema Elemental Penetration no Patch 1.0.',
    noteEn: 'Fire Penetration was merged into Elemental Penetration in Patch 1.0.',
  },
  'fire penetration i': {
    severity: 'high',
    replace: 'Elemental Penetration',
    notePt: 'Fire Penetration foi fundida na nova gema Elemental Penetration no Patch 1.0.',
    noteEn: 'Fire Penetration was merged into Elemental Penetration in Patch 1.0.',
  },
  'fire penetration ii': {
    severity: 'high',
    replace: 'Elemental Penetration',
    notePt: 'Fire Penetration II não pode mais ser obtida na 1.0 — use Elemental Penetration.',
    noteEn: 'Fire Penetration II can no longer be obtained in 1.0 — use Elemental Penetration.',
  },
  'lightning penetration': {
    severity: 'high',
    replace: 'Elemental Penetration',
    notePt: 'Lightning Penetration foi fundida na nova gema Elemental Penetration no Patch 1.0.',
    noteEn: 'Lightning Penetration was merged into Elemental Penetration in Patch 1.0.',
  },
  'bleed i': { severity: 'high', replace: 'Open Wound II', notePt: 'Bleed I–IV foram removidas no Patch 1.0.', noteEn: 'Bleed I–IV can no longer be obtained in Patch 1.0.' },
  'bleed ii': { severity: 'high', replace: 'Open Wound II', notePt: 'Bleed I–IV foram removidas no Patch 1.0.', noteEn: 'Bleed I–IV can no longer be obtained in Patch 1.0.' },
  'bleed iii': { severity: 'high', replace: 'Open Wound II', notePt: 'Bleed I–IV foram removidas no Patch 1.0.', noteEn: 'Bleed I–IV can no longer be obtained in Patch 1.0.' },
  'bleed iv': { severity: 'high', replace: 'Open Wound II', notePt: 'Bleed I–IV foram removidas no Patch 1.0.', noteEn: 'Bleed I–IV can no longer be obtained in Patch 1.0.' },
  'poison i': { severity: 'high', replace: 'Deadly Poison II', notePt: 'Poison I–III foram removidas na 1.0 (use Deadly Poison I/II ou Escalating Poison).', noteEn: 'Poison I–III can no longer be obtained in 1.0 (use Deadly Poison I/II or Escalating Poison).' },
  'poison ii': { severity: 'high', replace: 'Deadly Poison II', notePt: 'Poison I–III foram removidas no Patch 1.0.', noteEn: 'Poison I–III can no longer be obtained in Patch 1.0.' },
  'poison iii': { severity: 'high', replace: 'Deadly Poison II', notePt: 'Poison I–III foram removidas no Patch 1.0.', noteEn: 'Poison I–III can no longer be obtained in Patch 1.0.' },
  'pin ii': { severity: 'high', replace: 'Pin', notePt: 'Pin II e Pin III foram removidas na 1.0 — use Pin (Tier I) ou Pinned.', noteEn: 'Pin II and Pin III were removed in 1.0 — use Pin (Tier I) or Pinned.' },
  'pin iii': { severity: 'high', replace: 'Pin', notePt: 'Pin II e Pin III foram removidas na 1.0 — use Pin (Tier I) ou Pinned.', noteEn: 'Pin II and Pin III were removed in 1.0 — use Pin (Tier I) or Pinned.' },
  'pinpoint critical': { severity: 'high', replace: 'Find Weakness', notePt: 'Pinpoint Critical não pode mais ser obtida na 1.0 — troque por Find Weakness ou Supercritical.', noteEn: 'Pinpoint Critical can no longer be obtained in 1.0 — use Find Weakness or Supercritical.' },
  'inexorable critical': { severity: 'high', replace: 'Supercritical', notePt: 'Inexorable Critical não pode mais ser obtida na 1.0.', noteEn: 'Inexorable Critical can no longer be obtained in 1.0.' },
  'inexorable critical i': { severity: 'high', replace: 'Supercritical', notePt: 'Inexorable Critical I/II não podem mais ser obtidas na 1.0.', noteEn: 'Inexorable Critical I/II can no longer be obtained in 1.0.' },
  'inexorable critical ii': { severity: 'high', replace: 'Supercritical', notePt: 'Inexorable Critical I/II não podem mais ser obtidas na 1.0.', noteEn: 'Inexorable Critical I/II can no longer be obtained in 1.0.' },
  'avowed inexorable critical': { severity: 'high', replace: 'Supercritical', notePt: 'Avowed Inexorable Critical não pode mais ser obtida na 1.0.', noteEn: 'Avowed Inexorable Critical can no longer be obtained in 1.0.' },
  'armour break': { severity: 'high', replace: 'Break Endurance', notePt: 'Armour Break I–III foram removidas na 1.0 (cópias antigas viraram Break Endurance).', noteEn: 'Armour Break I–III can no longer be obtained in 1.0 (existing copies behave like Break Endurance).' },
  'armour break i': { severity: 'high', replace: 'Break Endurance', notePt: 'Armour Break I–III foram removidas na 1.0.', noteEn: 'Armour Break I–III can no longer be obtained in 1.0.' },
  'armour break ii': { severity: 'high', replace: 'Break Endurance', notePt: 'Armour Break I–III foram removidas na 1.0.', noteEn: 'Armour Break I–III can no longer be obtained in 1.0.' },
  'armour break iii': { severity: 'high', replace: 'Break Endurance', notePt: 'Armour Break I–III foram removidas na 1.0.', noteEn: 'Armour Break I–III can no longer be obtained in 1.0.' },
  'rapid attacks iii': { severity: 'high', replace: 'Rapid Attacks II', notePt: 'Rapid Attacks III (Frantic Rapid Attacks) foi removida na 1.0 — use Rapid Attacks II.', noteEn: 'Rapid Attacks III (Frantic Rapid Attacks) was removed in 1.0 — use Rapid Attacks II.' },
  'frantic rapid attacks': { severity: 'high', replace: 'Rapid Attacks II', notePt: 'Frantic Rapid Attacks (ex-Rapid Attacks III) foi removida na 1.0.', noteEn: 'Frantic Rapid Attacks (formerly Rapid Attacks III) can no longer be obtained in 1.0.' },
  'projectile acceleration iii': { severity: 'high', replace: 'Projectile Acceleration', notePt: 'Projectile Acceleration III (Ballistics) foi removida na 1.0.', noteEn: 'Projectile Acceleration III (Ballistics) can no longer be obtained in 1.0.' },
  ballistics: { severity: 'high', replace: 'Projectile Acceleration', notePt: 'Ballistics foi removida na 1.0.', noteEn: 'Ballistics can no longer be obtained in 1.0.' },
  'alignment i': { severity: 'high', replace: 'Longshot II', notePt: 'Alignment I–III foram removidas na 1.0.', noteEn: 'Alignment I–III can no longer be obtained in 1.0.' },
  'alignment ii': { severity: 'high', replace: 'Longshot II', notePt: 'Alignment I–III foram removidas na 1.0.', noteEn: 'Alignment I–III can no longer be obtained in 1.0.' },
  'alignment iii': { severity: 'high', replace: 'Longshot II', notePt: 'Alignment I–III foram removidas na 1.0.', noteEn: 'Alignment I–III can no longer be obtained in 1.0.' },
  admixture: { severity: 'high', replace: 'Elemental Armament II', notePt: 'Admixture não pode mais ser obtida na 1.0.', noteEn: 'Admixture can no longer be obtained in 1.0.' },
  'barbs iii': { severity: 'high', replace: 'Barbs II', notePt: 'Barbs III não pode mais ser obtida na 1.0.', noteEn: 'Barbs III can no longer be obtained in 1.0.' },
  blindside: { severity: 'high', replace: 'Surprise Attack', notePt: 'Blindside não pode mais ser obtida na 1.0.', noteEn: 'Blindside can no longer be obtained in 1.0.' },
  'bounty ii': { severity: 'high', replace: 'Efficiency II', notePt: 'Bounty II não pode mais ser obtida na 1.0.', noteEn: 'Bounty II can no longer be obtained in 1.0.' },
  'branching fissures': { severity: 'high', replace: 'Aftershock II', notePt: 'Branching Fissures I/II foram removidas na 1.0.', noteEn: 'Branching Fissures I/II can no longer be obtained in 1.0.' },
  'branching fissures i': { severity: 'high', replace: 'Aftershock II', notePt: 'Branching Fissures I/II foram removidas na 1.0.', noteEn: 'Branching Fissures I/II can no longer be obtained in 1.0.' },
  'branching fissures ii': { severity: 'high', replace: 'Aftershock II', notePt: 'Branching Fissures I/II foram removidas na 1.0.', noteEn: 'Branching Fissures I/II can no longer be obtained in 1.0.' },
  "brutus' brain": { severity: 'high', replace: 'Minion Mastery', notePt: "Brutus' Brain não pode mais ser obtida na 1.0.", noteEn: "Brutus' Brain can no longer be obtained in 1.0." },
  "catha's brilliance": { severity: 'high', replace: 'Arcane Surge', notePt: "Catha's Brilliance não pode mais ser obtida na 1.0.", noteEn: "Catha's Brilliance can no longer be obtained in 1.0." },
  commiserate: { severity: 'high', replace: 'Swift Affliction II', notePt: 'Commiserate não pode mais ser obtida na 1.0.', noteEn: 'Commiserate can no longer be obtained in 1.0.' },
  'crackling barrier': { severity: 'high', replace: 'Lightning Attunement', notePt: 'Crackling Barrier não pode mais ser obtida na 1.0.', noteEn: 'Crackling Barrier can no longer be obtained in 1.0.' },
  excise: { severity: 'high', replace: 'Cooldown Recovery II', notePt: 'Excise não pode mais ser obtida na 1.0.', noteEn: 'Excise can no longer be obtained in 1.0.' },
  execrate: { severity: 'high', replace: 'Heightened Curse', notePt: 'Execrate não pode mais ser obtida na 1.0.', noteEn: 'Execrate can no longer be obtained in 1.0.' },
  incision: { severity: 'high', replace: 'Open Wound II', notePt: 'Incision não pode mais ser obtida na 1.0.', noteEn: 'Incision can no longer be obtained in 1.0.' },
  overreach: { severity: 'high', replace: 'Magnified Area II', notePt: 'Overreach não pode mais ser obtida na 1.0.', noteEn: 'Overreach can no longer be obtained in 1.0.' },
  overextend: { severity: 'high', replace: 'Supercritical', notePt: 'Overextend não pode mais ser obtida (removida antes da 1.0).', noteEn: 'Overextend can no longer be obtained.' },
  'persistent ground iii': { severity: 'high', replace: 'Prolonged Duration II', notePt: 'Persistent Ground III não pode mais ser obtida na 1.0.', noteEn: 'Persistent Ground III can no longer be obtained in 1.0.' },
  'practical magic ii': { severity: 'high', replace: 'Efficiency II', notePt: 'Practical Magic II não pode mais ser obtida na 1.0.', noteEn: 'Practical Magic II can no longer be obtained in 1.0.' },
  premeditation: { severity: 'high', replace: 'Cooldown Recovery II', notePt: 'Premeditation não é mais craftável via Uncut Support Gem na 1.0.', noteEn: 'Premeditation can no longer be crafted from Uncut Support Gems in 1.0.' },
  'reinforced totems i': { severity: 'high', replace: 'Overabundance II', notePt: 'Reinforced Totems I/II foram removidas na 1.0.', noteEn: 'Reinforced Totems I/II can no longer be obtained in 1.0.' },
  'reinforced totems ii': { severity: 'high', replace: 'Overabundance II', notePt: 'Reinforced Totems I/II foram removidas na 1.0.', noteEn: 'Reinforced Totems I/II can no longer be obtained in 1.0.' },
  'remnant potency iii': { severity: 'high', replace: 'Remnant Potency II', notePt: 'Remnant Potency III não pode mais ser obtida na 1.0.', noteEn: 'Remnant Potency III can no longer be obtained in 1.0.' },
  'rending apex': { severity: 'high', replace: 'Brutality II', notePt: 'Rending Apex não pode mais ser obtida na 1.0.', noteEn: 'Rending Apex can no longer be obtained in 1.0.' },
  'ricochet iii': { severity: 'high', replace: 'Ricochet II', notePt: 'Ricochet III não pode mais ser obtida na 1.0 — use Ricochet II.', noteEn: 'Ricochet III can no longer be obtained in 1.0 — use Ricochet II.' },
  'shock conduction ii': { severity: 'high', replace: 'Shock Conduction I', notePt: 'Shock Conduction II não pode mais ser obtida — use Shock Conduction I.', noteEn: 'Shock Conduction II can no longer be obtained — use Shock Conduction I.' },
  syzygy: { severity: 'high', replace: 'Aftershock II', notePt: 'Syzygy não pode mais ser obtida na 1.0.', noteEn: 'Syzygy can no longer be obtained in 1.0.' },
  'upwelling i': { severity: 'high', replace: 'Clarity II', notePt: 'Upwelling I/II foram removidas na 1.0.', noteEn: 'Upwelling I/II can no longer be obtained in 1.0.' },
  'upwelling ii': { severity: 'high', replace: 'Clarity II', notePt: 'Upwelling I/II foram removidas na 1.0.', noteEn: 'Upwelling I/II can no longer be obtained in 1.0.' },
  'urgent totems iii': { severity: 'high', replace: 'Urgent Totems II', notePt: 'Urgent Totems III não pode mais ser obtida na 1.0.', noteEn: 'Urgent Totems III can no longer be obtained in 1.0.' },
  'infernal legion iii': { severity: 'high', replace: 'Infernal Legion II', notePt: 'Infernal Legion III não pode mais ser obtida — use Infernal Legion II.', noteEn: 'Infernal Legion III can no longer be obtained — use Infernal Legion II.' },
  'overabundance iii': { severity: 'high', replace: 'Overabundance II', notePt: 'Overabundance III não pode mais ser obtida — use Overabundance II.', noteEn: 'Overabundance III can no longer be obtained — use Overabundance II.' },
  'prolonged duration iii': { severity: 'high', replace: 'Prolonged Duration II', notePt: 'Prolonged Duration III não pode mais ser obtida — use Prolonged Duration II.', noteEn: 'Prolonged Duration III can no longer be obtained — use Prolonged Duration II.' },
};

export const RENAMED_SUPPORTS_1_0: Record<string, { now: string; notePt: string; noteEn: string }> = {
  'elemental armament iii': {
    now: 'Elemental Confluence',
    notePt: 'Na 1.0, Elemental Armament III virou Elemental Confluence e bloqueia Ailments (quebra Freeze/Shock/Ignite). Use Elemental Armament II na skill aplicadora.',
    noteEn: 'In 1.0, Elemental Armament III became Elemental Confluence and blocks Ailments (breaks Freeze/Shock/Ignite). Use Elemental Armament II instead.',
  },
  'martial tempo': { now: 'Rapid Attacks II', notePt: 'Atualizada na 1.0 para Rapid Attacks I/II (Tier III foi removida).', noteEn: 'Updated in 1.0 to Rapid Attacks I/II (Tier III was removed).' },
  'arcane tempo': { now: 'Rapid Casting II', notePt: 'Atualizada na 1.0 para Rapid Casting I/II.', noteEn: 'Updated in 1.0 to Rapid Casting I/II.' },
  scattershot: { now: 'Multishot II', notePt: 'Renomeada na 1.0 para Multishot I/II.', noteEn: 'Renamed in 1.0 to Multishot I/II.' },
  ambush: { now: 'Find Weakness', notePt: 'Renomeada na 1.0 para Find Weakness.', noteEn: 'Renamed in 1.0 to Find Weakness.' },
  blind: { now: 'Surprise Attack', notePt: 'Blind I foi renomeada na 1.0 para Surprise Attack (ou Blinding Potency).', noteEn: 'Blind I was renamed in 1.0 to Surprise Attack (or Blinding Potency).' },
  'blind i': { now: 'Surprise Attack', notePt: 'Blind I foi renomeada na 1.0 para Surprise Attack.', noteEn: 'Blind I was renamed in 1.0 to Surprise Attack.' },
  rupture: { now: 'Compound Fracture', notePt: 'Renomeada na 1.0 para Compound Fracture.', noteEn: 'Renamed in 1.0 to Compound Fracture.' },
  overcharge: { now: 'Overamplification', notePt: 'Renomeada na 1.0 para Overamplification.', noteEn: 'Renamed in 1.0 to Overamplification.' },
  'projectile deceleration': { now: 'Heavy Projectiles', notePt: 'Renomeada na 1.0 para Heavy Projectiles.', noteEn: 'Renamed in 1.0 to Heavy Projectiles.' },
  'brutality iii': { now: 'Pure Brutality', notePt: 'Renomeada na 1.0 para Pure Brutality.', noteEn: 'Renamed in 1.0 to Pure Brutality.' },
  'eternal flame iii': { now: 'Inferno', notePt: 'Renomeada na 1.0 para Inferno.', noteEn: 'Renamed in 1.0 to Inferno.' },
  'accelerated growth ii': { now: 'Malignant Growth', notePt: 'Renomeada na 1.0 para Malignant Growth.', noteEn: 'Renamed in 1.0 to Malignant Growth.' },
};

/** Evaluates GGG/RePoE postfix RPN boolean tag expressions (AND / OR / NOT). */
export function evalTagExpr(expr: string[], skillTags: Set<string>): boolean {
  if (!expr.length) return false;
  const stack: boolean[] = [];
  for (const tok of expr) {
    if (tok === 'NOT') {
      const a = stack.pop() ?? false;
      stack.push(!a);
    } else if (tok === 'AND') {
      const b = stack.pop() ?? false;
      const a = stack.pop() ?? false;
      stack.push(a && b);
    } else if (tok === 'OR') {
      const b = stack.pop() ?? false;
      const a = stack.pop() ?? false;
      stack.push(a || b);
    } else {
      stack.push(skillTags.has(tok));
    }
  }
  return stack.some(Boolean);
}

/**
 * True when GGG's RePoE 1.0 allowed/excluded tag rules allow `sup` to support `skill`
 * on AT LEAST ONE of the gem's granted sub-skills (grants_skills[0..N] + minion_types).
 */
export function isSupportCompatible(skill: AuditSkillEntry, sup: AuditSupportEntry): boolean {
  const sets = skill.tagSets && skill.tagSets.length ? skill.tagSets : [skill.tags || []];
  for (const rawTags of sets) {
    const tags = new Set(rawTags);
    if (sup.excluded.length && evalTagExpr(sup.excluded, tags)) continue;
    if (!sup.allowed.length || evalTagExpr(sup.allowed, tags)) return true;
  }
  return false;
}

/** For Meta/Trigger groups with 2+ active skills, a support is valid if it supports ANY active skill in the group. */
export function isSupportCompatibleWithAny(skills: AuditSkillEntry[], sup: AuditSupportEntry): boolean {
  if (!skills.length) return true;
  return skills.some((sk) => isSupportCompatible(sk, sup));
}

function lookupSkill(name: string, dataset: AuditDataset | null): AuditSkillEntry | null {
  if (!dataset) return null;
  return dataset.skills[normExact(name)] ?? null;
}

function lookupSupport(name: string, dataset: AuditDataset | null): AuditSupportEntry | null {
  if (!dataset) return null;
  const k = normExact(name);
  if (dataset.supports[k]) return dataset.supports[k];
  if (dataset.supports[`${k} ii`]) return dataset.supports[`${k} ii`];
  if (dataset.supports[`${k} i`]) return dataset.supports[`${k} i`];
  return null;
}

type ElemKind = 'cold' | 'fire' | 'lightning' | 'chaos' | 'physical';

function skillElement(skill: AuditSkillEntry | null, skillName: string): ElemKind {
  const tags = new Set(skill?.tags ?? []);
  const nl = skillName.toLowerCase();
  if (tags.has('Cold') || /\b(ice|frost|cold|glacial|freeze|frozen|hail|comet)\b/.test(nl)) return 'cold';
  if (tags.has('Lightning') || /\b(lightning|spark|arc|shock|volt|storm|thunder|tempest|electrocut)\b/.test(nl)) return 'lightning';
  if (tags.has('Fire') || /\b(fire|flame|ignite|incinerate|explosive|oil grenade|solar|molten|ash|ember|infernal)\b/.test(nl)) return 'fire';
  if (tags.has('Chaos') || /\b(chaos|poison|contagion|essence drain|wither|despair|toxic|gas|hexblast)\b/.test(nl)) return 'chaos';
  return 'physical';
}

function skillNeedsAilment(skill: AuditSkillEntry | null, skillName: string, elem: ElemKind): boolean {
  const nl = skillName.toLowerCase();
  if (elem === 'physical' || elem === 'chaos') return false;
  if (/\b(ice shot|ice-tipped|freezing salvo|lightning arrow|spark|arc|explosive grenade|oil grenade|herald of ice|herald of ash|herald of thunder|incinerate|flameblast|frostbolt|glacial)\b/.test(nl)) {
    return true;
  }
  const tags = new Set(skill?.tags ?? []);
  return tags.has('Cold') || tags.has('Fire') || tags.has('Lightning');
}

function inferCritBuild(stage: FollowStage, build: FollowBuild | null): boolean {
  const modsText = stage.items
    .flatMap((it) => it.mods || [])
    .join(' ')
    .toLowerCase();
  if (modsText.includes('critical hit') || modsText.includes('critical damage')) return true;
  const nameL = `${build?.name ?? ''} ${build?.ascendancy ?? ''}`.toLowerCase();
  if (/\b(crit|deadeye|assassin|invoker|blood mage|stormweaver|amazon)\b/.test(nameL)) return true;
  return false;
}

interface GroupContext {
  skillName: string;
  activeObjs: AuditSkillEntry[];
  skTags: Set<string>;
  elem: ElemKind;
  isElemental: boolean;
  isPhysical: boolean;
  needsAilment: boolean;
  isMain: boolean;
  isUtility: boolean;
  isFreezeConsumer: boolean;
  isCrit: boolean;
  hasChain: boolean;
  hasBrutality: boolean;
}

function isCandidateTrap(sup: AuditSupportEntry, ctx: GroupContext): boolean {
  const fam = stripRomanTier(sup.name);
  const txt = (sup.stats || []).join(' ').toLowerCase();

  if (ctx.isElemental && (fam === 'brutality' || fam === 'pure brutality' || txt.includes('deal no elemental damage') || txt.includes('less elemental damage'))) {
    return true;
  }
  if (ctx.needsAilment && (fam === 'elemental confluence' || fam === 'elemental focus' || txt.includes('cannot inflict elemental ailments'))) {
    return true;
  }
  if (ctx.elem === 'cold' && !ctx.isFreezeConsumer && fam === 'biting frost') return true;
  if (/\bice shot\b/i.test(ctx.skillName) && fam === 'multishot') return true;
  if (/\bice shot\b/i.test(ctx.skillName) && fam === 'pierce' && ctx.hasChain) return true;
  if (ctx.isCrit && fam === 'controlled destruction') return true;
  if (ctx.isMain && fam === 'hourglass' && !ctx.skTags.has('Cooldown')) return true;
  if (ctx.isPhysical && ctx.hasBrutality && (fam === 'elemental armament' || fam === 'elemental penetration' || fam === 'elemental focus' || fam.endsWith('attunement'))) {
    return true;
  }
  if ((ctx.elem === 'cold' && fam === 'cold inhibitor') || (ctx.elem === 'fire' && fam === 'fire inhibitor') || (ctx.elem === 'lightning' && fam === 'lightning inhibitor')) {
    return true;
  }
  if (ctx.isUtility && fam === 'concentrated area') return true;
  // Avoid off-element attunements/exposures/masteries
  if (ctx.elem === 'cold' && /\b(fire|lightning|chaos)\s+(attunement|exposure|mastery|inhibitor)\b/.test(fam)) return true;
  if (ctx.elem === 'lightning' && /\b(fire|cold|chaos)\s+(attunement|exposure|mastery|inhibitor)\b/.test(fam)) return true;
  if (ctx.elem === 'fire' && /\b(cold|lightning|chaos)\s+(attunement|exposure|mastery|inhibitor)\b/.test(fam)) return true;
  if (ctx.isElemental && /\b(poison|bleed|open wound|deadly poison|void manipulation|chaos)\b/.test(fam)) return true;
  return false;
}

function scoreFallbackSupport(sup: AuditSupportEntry, ctx: GroupContext): number {
  let score = 0;
  // Prefer craftable Uncut Support Gems (tiers 1..5) over drop-only Lineage/Runeforged
  if (sup.tier > 0 && !sup.lineage && !sup.runeforged) score += 40 + sup.tier * 2;
  else if (sup.lineage) score += 5;
  else score += 10;

  const txt = (sup.stats || []).join(' ').toLowerCase();
  const fam = stripRomanTier(sup.name);

  if (txt.includes('more ') && txt.includes('damage')) score += 32;
  if (txt.includes('extra ') && txt.includes('damage')) score += 26;
  if (txt.includes('penetrates')) score += 24;
  if (txt.includes('exposure')) score += 22;
  if (ctx.isCrit && (txt.includes('critical') || fam === 'supercritical' || fam === 'find weakness')) score += 22;
  if (ctx.elem === 'cold' && (txt.includes('cold') || txt.includes('freeze') || fam === 'ice bite')) score += 20;
  if (ctx.elem === 'lightning' && (txt.includes('lightning') || txt.includes('shock') || fam === 'living lightning')) score += 20;
  if (ctx.elem === 'fire' && (txt.includes('fire') || txt.includes('ignite'))) score += 20;
  if (ctx.elem === 'physical' && (txt.includes('physical') || fam === 'heft' || fam === 'brutality' || fam === 'aftershock')) score += 20;
  if (ctx.skTags.has('Attack') && (txt.includes('attack speed') || fam === 'rapid attacks' || fam === 'longshot')) score += 16;
  if (ctx.skTags.has('Spell') && (txt.includes('cast speed') || fam === 'rapid casting' || fam === 'considered casting')) score += 16;
  if (ctx.skTags.has('Cooldown') && (fam === 'cooldown recovery' || fam === 'second wind')) score += 18;
  if (ctx.skTags.has('Duration') && fam === 'prolonged duration') score += 14;
  if (ctx.skTags.has('Area') && fam === 'magnified area') score += 12;
  if (txt.includes('less damage')) score -= 18;
  if (txt.includes('cannot ')) score -= 12;
  return score;
}

/**
 * Picks a SINGLE, 100% compatible, trap-free Patch 1.0 support gem that:
 *  - is NOT already equipped on this skill (reservedFams)
 *  - has NOT already been suggested for another socket on this skill (reservedFams)
 *  - is NOT already used/suggested on another skill of this character (globalReservedExact, unless Gemling)
 * Immediately marks the chosen gem as reserved so no duplicate suggestion can ever happen.
 */
function pickUniqueReplacement(
  ctx: GroupContext,
  dataset: AuditDataset | null,
  reservedFams: Set<string>,
  globalReservedExact: Set<string>,
  isGemling: boolean,
  preferredNames: string[] = [],
): string | null {
  if (!dataset) return null;

  const canUse = (sup: AuditSupportEntry | null): sup is AuditSupportEntry => {
    if (!sup) return false;
    const exact = normExact(sup.name);
    const fam = stripRomanTier(sup.name);
    if (reservedFams.has(fam)) return false;
    if (!isGemling && globalReservedExact.has(exact)) return false;
    if (ctx.activeObjs.length && !isSupportCompatibleWithAny(ctx.activeObjs, sup)) return false;
    if (isCandidateTrap(sup, ctx)) return false;
    return true;
  };

  const reserve = (sup: AuditSupportEntry): string => {
    reservedFams.add(stripRomanTier(sup.name));
    if (!isGemling) globalReservedExact.add(normExact(sup.name));
    return sup.name;
  };

  // 1. Explicit preferred candidates (e.g., direct 1.0 replacement for a retired gem)
  for (const pref of preferredNames) {
    const sup = lookupSupport(pref, dataset);
    if (canUse(sup)) return reserve(sup);
  }

  // 2. Official compatible recommended supports from any active skill in the group
  for (const sk of ctx.activeObjs) {
    for (const rname of sk.rec || []) {
      const sup = lookupSupport(rname, dataset);
      if (canUse(sup)) return reserve(sup);
    }
  }

  // 3. Ranked fallback search across all 583 obtainable Patch 1.0 supports
  let best: AuditSupportEntry | null = null;
  let bestScore = -Infinity;
  for (const sup of Object.values(dataset.supports)) {
    if (!canUse(sup)) continue;
    const sc = scoreFallbackSupport(sup, ctx);
    if (sc > bestScore) {
      bestScore = sc;
      best = sup;
    }
  }
  return best ? reserve(best) : null;
}

// =========================================================================
// PASSIVE TREE BFS ROUTE PLANNER (cached graph index per dataset)
// =========================================================================
interface TreeGraphCache {
  idToIdx: Map<number, number>;
  adj: number[][];
  nodeStatsLower: string[];
}

const treeCache = new WeakMap<AuditTreeData, TreeGraphCache>();

function getTreeGraph(tree: AuditTreeData): TreeGraphCache {
  const existing = treeCache.get(tree);
  if (existing) return existing;

  const idToIdx = new Map<number, number>();
  const nLen = tree.nodes.length;
  const adj: number[][] = Array.from({ length: nLen }, () => []);
  const nodeStatsLower: string[] = new Array(nLen);

  for (let i = 0; i < nLen; i++) {
    const [id, , , sIdxs] = tree.nodes[i];
    idToIdx.set(id, i);
    nodeStatsLower[i] = sIdxs.map((si) => tree.statPool[si] || '').join(' | ').toLowerCase();
  }
  for (const [a, b] of tree.edges) {
    if (a >= 0 && a < nLen && b >= 0 && b < nLen) {
      adj[a].push(b);
      adj[b].push(a);
    }
  }
  const built = { idToIdx, adj, nodeStatsLower };
  treeCache.set(tree, built);
  return built;
}

export interface BuildArchetype {
  elem: ElemKind;
  isAttack: boolean;
  isSpell: boolean;
  isBow: boolean;
  isProjectile: boolean;
  isMelee: boolean;
  isMinion: boolean;
  isArea: boolean;
  isCrit: boolean;
  defPref: 'ev_es' | 'es' | 'ar' | 'ev';
}

function scoreNotableForArchetype(
  statsL: string,
  arch: BuildArchetype,
): { score: number; role: 'offense' | 'defense' | 'crit' } {
  let off = 0;
  let def = 0;
  let crit = 0;

  // Offense matching
  if (arch.elem === 'cold' && (statsL.includes('cold damage') || statsL.includes('cold resistance') && statsL.includes('penetrates') || statsL.includes('freeze'))) off += 30;
  if (arch.elem === 'lightning' && (statsL.includes('lightning damage') || statsL.includes('lightning resistance') && statsL.includes('penetrates') || statsL.includes('shock'))) off += 30;
  if (arch.elem === 'fire' && (statsL.includes('fire damage') || statsL.includes('fire resistance') && statsL.includes('penetrates') || statsL.includes('ignite'))) off += 30;
  if (arch.elem === 'chaos' && (statsL.includes('chaos damage') || statsL.includes('poison'))) off += 30;
  if (arch.elem === 'physical' && statsL.includes('physical damage')) off += 28;
  if ((arch.elem === 'cold' || arch.elem === 'fire' || arch.elem === 'lightning') && (statsL.includes('elemental damage') || statsL.includes('elemental resistances') && statsL.includes('penetrates'))) {
    off += 24;
  }

  if (arch.isBow && (statsL.includes('bow') || statsL.includes('quiver'))) off += 32;
  if (arch.isProjectile && (statsL.includes('projectile damage') || statsL.includes('projectile speed') || statsL.includes('additional arrow') || statsL.includes('additional projectile'))) {
    off += 24;
  }
  if (arch.isAttack && (statsL.includes('attack damage') || statsL.includes('attack speed') || statsL.includes('accuracy'))) off += 20;
  if (arch.isSpell && (statsL.includes('spell damage') || statsL.includes('cast speed'))) off += 26;
  if (arch.isMelee && (statsL.includes('melee') || statsL.includes('two handed') || statsL.includes('slam') || statsL.includes('mace'))) off += 26;
  if (arch.isMinion && statsL.includes('minion')) off += 36;
  if (arch.isArea && statsL.includes('area damage')) off += 14;

  // Crit
  if (arch.isCrit && (statsL.includes('critical hit chance') || statsL.includes('critical damage bonus'))) {
    crit += 30;
  }

  // Defense
  if (statsL.includes('maximum life') && !statsL.includes('minion')) def += 22;
  if (statsL.includes('movement speed')) def += 24;
  if (statsL.includes('all elemental resistances') || statsL.includes('chaos resistance')) def += 18;
  if (statsL.includes('ailment threshold') || statsL.includes('deflection')) def += 16;
  if ((arch.defPref === 'ev_es' || arch.defPref === 'ev') && statsL.includes('evasion')) def += 22;
  if ((arch.defPref === 'ev_es' || arch.defPref === 'es') && statsL.includes('energy shield')) def += 22;
  if (arch.defPref === 'ar' && statsL.includes('armour') && !statsL.includes('break')) def += 22;

  // Penalties for mismatched archetype stats
  if (arch.isAttack && statsL.includes('spell damage') && !statsL.includes('attack')) off -= 35;
  if (arch.isSpell && (statsL.includes('attack damage') || statsL.includes('bow') || statsL.includes('melee'))) off -= 35;
  if (!arch.isMinion && statsL.includes('minion')) off -= 40;
  if (arch.elem === 'cold' && (statsL.includes('fire damage') || statsL.includes('lightning damage') || statsL.includes('chaos damage')) && !statsL.includes('elemental')) {
    off -= 18;
  }
  if (arch.elem === 'physical' && (statsL.includes('elemental damage') || statsL.includes('fire damage') || statsL.includes('cold damage') || statsL.includes('lightning damage'))) {
    off -= 22;
  }

  const total = Math.max(0, off + crit + def);
  const role: 'offense' | 'defense' | 'crit' =
    def >= off + crit ? 'defense' : crit >= off && crit > 0 ? 'crit' : 'offense';
  return { score: total, role };
}

function buildTreeRouteSuggestion(
  stage: FollowStage,
  build: FollowBuild | null,
  dataset: AuditDataset | null,
  arch: BuildArchetype,
  refundIds: Set<number>,
): TreeRouteSuggestion {
  const empty: TreeRouteSuggestion = {
    mode: 'upgrade',
    refundNodes: [],
    steps: [],
    totalAddedPoints: 0,
    totalRefundPoints: 0,
    addedNodeIds: [],
    sanitizedTree: stage.tree ? { ...stage.tree, nodes: stage.tree.nodes.filter((n) => !refundIds.has(n)) } : null,
  };

  const treeData = dataset?.tree;
  if (!treeData || !treeData.nodes.length) return empty;
  const graph = getTreeGraph(treeData);

  // Build refund step descriptors
  const refundNodes: TreeRouteStep[] = [];
  for (const rid of refundIds) {
    const idx = graph.idToIdx.get(rid);
    const ks = dataset.keystones[String(rid)];
    const name = ks?.name || (idx !== undefined ? treeData.nodes[idx][2] : `Node ${rid}`);
    const stats = ks?.stats || (idx !== undefined ? treeData.nodes[idx][3].map((si) => treeData.statPool[si]).filter(Boolean) : []);
    refundNodes.push({
      nodeId: rid,
      name,
      role: 'refund',
      pointCost: 1,
      cumulativeCost: refundNodes.length + 1,
      stats,
      pathIds: [rid],
      pathNames: [name],
    });
  }

  // Initial frontier: allocated main-tree nodes (excluding refunded traps), or class start node
  const baseAllocatedIds = (stage.tree?.nodes || []).filter((id) => !refundIds.has(id));
  const currentSet = new Set<number>();
  for (const id of baseAllocatedIds) {
    const idx = graph.idToIdx.get(id);
    if (idx !== undefined) currentSet.add(idx);
  }

  let mode: 'upgrade' | 'starter' = 'upgrade';
  if (currentSet.size === 0) {
    mode = 'starter';
    const clsKey = (build?.className || '').toLowerCase().trim();
    const startId = treeData.classStarts[clsKey] ?? treeData.classStarts['ranger'] ?? 50459;
    const startIdx = graph.idToIdx.get(startId);
    if (startIdx !== undefined) currentSet.add(startIdx);
  }
  if (currentSet.size === 0) return empty;

  const MAX_STEPS = 6;
  const MAX_DEPTH = mode === 'starter' ? 9 : 7;
  const MAX_TOTAL_POINTS = mode === 'starter' ? 28 : 22;

  const steps: TreeRouteStep[] = [];
  const addedNodeIds: number[] = [];
  const addedSet = new Set<number>();
  let totalAdded = 0;
  let defCount = 0;

  for (let round = 0; round < MAX_STEPS; round++) {
    const remainingBudget = MAX_TOTAL_POINTS - totalAdded;
    if (remainingBudget < 2) break;

    // Multi-source BFS from currentSet
    const nLen = treeData.nodes.length;
    const dist = new Int16Array(nLen).fill(-1);
    const parent = new Int32Array(nLen).fill(-1);
    const queue: number[] = [];
    for (const idx of currentSet) {
      dist[idx] = 0;
      queue.push(idx);
    }

    let bestIdx = -1;
    let bestEfficiency = 0;
    let bestRole: 'offense' | 'defense' | 'crit' = 'offense';

    for (let head = 0; head < queue.length; head++) {
      const u = queue[head];
      const d = dist[u];
      if (d >= Math.min(MAX_DEPTH, remainingBudget)) continue;

      for (const v of graph.adj[u]) {
        if (dist[v] !== -1) continue;
        dist[v] = d + 1;
        parent[v] = u;
        queue.push(v);

        const [, kind] = treeData.nodes[v];
        // Target only Notables (kind === 1)
        if (kind !== 1) continue;
        const evalRes = scoreNotableForArchetype(graph.nodeStatsLower[v], arch);
        if (evalRes.score < 22) continue;

        // Slight balance bonus for picking at least 2 defensive Notables
        const balBoost = evalRes.role === 'defense' && defCount < 2 ? 1.2 : 1.0;
        const efficiency = (evalRes.score * balBoost) / (dist[v] + 0.65);
        if (efficiency > bestEfficiency) {
          bestEfficiency = efficiency;
          bestIdx = v;
          bestRole = evalRes.role;
        }
      }
    }

    if (bestIdx < 0) break;

    // Reconstruct shortest path from allocated frontier to bestIdx
    const pathIdxs: number[] = [];
    let cur = bestIdx;
    while (cur !== -1 && dist[cur] > 0) {
      pathIdxs.push(cur);
      cur = parent[cur];
    }
    pathIdxs.reverse();
    const anchorIdx = cur;

    for (const pi of pathIdxs) {
      currentSet.add(pi);
      const nid = treeData.nodes[pi][0];
      if (!addedSet.has(nid)) {
        addedSet.add(nid);
        addedNodeIds.push(nid);
      }
    }
    totalAdded += pathIdxs.length;
    if (bestRole === 'defense') defCount++;

    const [targetId, , targetName, targetStatIdxs] = treeData.nodes[bestIdx];
    const pathNames = [
      ...(anchorIdx >= 0 && treeData.nodes[anchorIdx][2] ? [treeData.nodes[anchorIdx][2]] : []),
      ...pathIdxs.map((pi) => treeData.nodes[pi][2] || `Passiva`),
    ];
    steps.push({
      nodeId: targetId,
      name: targetName || `Notable #${targetId}`,
      role: bestRole,
      pointCost: pathIdxs.length,
      cumulativeCost: totalAdded,
      stats: targetStatIdxs.map((si) => treeData.statPool[si]).filter(Boolean),
      pathIds: pathIdxs.map((pi) => treeData.nodes[pi][0]),
      pathNames,
    });
  }

  const sanitizedNodeSet = new Set<number>(baseAllocatedIds);
  if (mode === 'starter') {
    for (const idx of currentSet) sanitizedNodeSet.add(treeData.nodes[idx][0]);
  }
  for (const nid of addedNodeIds) sanitizedNodeSet.add(nid);

  const sanitizedTree: FollowTree | null =
    stage.tree
      ? {
          ...stage.tree,
          nodes: [...sanitizedNodeSet],
        }
      : sanitizedNodeSet.size > 0
        ? {
            version: '1_0',
            nodes: [...sanitizedNodeSet],
          }
        : null;

  return {
    mode,
    refundNodes,
    steps,
    totalAddedPoints: totalAdded,
    totalRefundPoints: refundNodes.length,
    addedNodeIds,
    sanitizedTree,
  };
}

function setBadge(map: Record<string, GemAuditBadge>, key: string, badge: GemAuditBadge): void {
  const prev = map[key];
  if (!prev || SEV_RANK[badge.severity] > SEV_RANK[prev.severity]) {
    map[key] = badge;
  }
}

/**
 * Audits a Followed Build stage against official Patch 1.0 RePoE rules, produces a
 * sanitized copy of the stage with unique 1.0 support replacements (obeying 1-copy-per-skill
 * and 1-copy-per-character rules), and computes a shortest-path BFS passive tree route suggestion.
 */
export function auditFollowStage(
  stage: FollowStage | null,
  build: FollowBuild | null,
  dataset: AuditDataset | null,
): StageAuditReport {
  const findings: AuditFinding[] = [];
  const gemBadges: Record<string, GemAuditBadge> = {};
  const emptyRoute: TreeRouteSuggestion = {
    mode: 'upgrade',
    refundNodes: [],
    steps: [],
    totalAddedPoints: 0,
    totalRefundPoints: 0,
    addedNodeIds: [],
    sanitizedTree: null,
  };

  if (!stage) {
    return {
      score: 100,
      grade: 'S',
      counts: { critical: 0, high: 0, warn: 0, info: 0 },
      findings,
      gemBadges,
      sanitizedGroups: [],
      sanitizedStage: null,
      treeRoute: emptyRoute,
    };
  }

  let seq = 0;
  const push = (f: Omit<AuditFinding, 'id'>) => {
    findings.push({ ...f, id: `f-${++seq}` });
  };

  const level = stage.userLevel ?? stage.level ?? 1;
  const isEndgame = level >= 65 || /endgame|map|t1[0-6]|boss|uber|pinnacle|final/i.test(stage.title || '');
  const isCrit = inferCritBuild(stage, build);
  const ascL = `${build?.ascendancy ?? ''}`.toLowerCase();
  const isGemling = ascL.includes('gemling');

  // Split every enabled group into active skills vs support gems (supports Meta/Trigger groups with 2+ active skills!)
  const enabledGroups: Array<{
    group: FollowGroup;
    index: number;
    actives: FollowGem[];
    supports: FollowGem[];
  }> = [];
  stage.groups.forEach((group, index) => {
    if (!group.enabled || !group.gems.length) return;
    const actives = group.gems.filter((g) => !g.support);
    const supports = group.gems.filter((g) => g.support);
    enabledGroups.push({ group, index, actives, supports });
  });

  const mainEntry =
    [...enabledGroups]
      .filter((e) => e.actives.length > 0)
      .sort((a, b) => b.supports.length - a.supports.length)[0] ?? enabledGroups[0] ?? null;

  const mainSkillName = mainEntry?.actives[0]?.name ?? '';
  const mainSkillObj = mainSkillName ? lookupSkill(mainSkillName, dataset) : null;
  const mainElem = skillElement(mainSkillObj, mainSkillName);
  const mainTags = new Set(mainSkillObj?.tags ?? []);
  const mainIsSpell =
    mainTags.has('Spell') && !mainTags.has('Attack')
      ? true
      : !mainTags.has('Attack') && /\b(spark|arc|fireball|comet|frostbolt|essence drain|contagion|bonestorm|ember|flameblast)\b/i.test(mainSkillName);
  const mainIsAttack =
    !mainIsSpell &&
    (mainTags.has('Attack') || /\b(shot|arrow|grenade|slam|sunder|strike|bolt|spear|snipe|barrage|cleave|cyclone|whirlwind)\b/i.test(mainSkillName));

  // Pre-seed globalReservedExact with ALL currently equipped supports across enabled groups
  // so no suggested replacement creates a cross-skill duplicate on non-Gemling builds!
  const globalReservedExact = new Set<string>();
  const globalSupportUsage = new Map<string, Array<{ groupIndex: number; skillName: string; rawName: string }>>();
  for (const entry of enabledGroups) {
    for (const sup of entry.supports) {
      const exact = normExact(sup.name);
      globalReservedExact.add(exact);
    }
  }

  const sanitizedGroups: SanitizedSkillGroup[] = [];
  const sanitizedGroupsByIndex = new Map<number, FollowGroup>();

  // =========================================================================
  // 1. AUDIT EVERY ENABLED SKILL GROUP & BUILD ITS SANITIZED COPY
  // =========================================================================
  for (const entry of enabledGroups) {
    const activeNames = entry.actives.map((a) => a.name);
    const skillName = activeNames.join(' + ') || entry.group.label || 'Skill';
    const activeObjs = entry.actives.map((a) => lookupSkill(a.name, dataset)).filter((x): x is AuditSkillEntry => x !== null);
    const primaryObj = activeObjs[0] ?? null;
    const skTags = new Set(activeObjs.flatMap((a) => a.tags || []));
    const elem = skillElement(primaryObj, activeNames[0] || skillName);
    const isElemental = elem === 'cold' || elem === 'fire' || elem === 'lightning';
    const isPhysical = elem === 'physical';
    const needsAilment = skillNeedsAilment(primaryObj, activeNames[0] || skillName, elem);
    const isMain = entry === mainEntry;
    const isUtility = /\b(oil grenade|flash grenade|frost bomb|mark|curse|weakness|conductivity|flammability|hypothermia|blink|escape shot)\b/i.test(skillName);
    const isFreezeConsumer = skTags.has('SkillConsumesFreeze') || /\bsnipe\b/i.test(skillName);

    const hasChain = entry.supports.some((s) => stripRomanTier(s.name) === 'chain');
    const hasBrutality = entry.supports.some((s) => {
      const f = stripRomanTier(s.name);
      return f === 'brutality' || f === 'pure brutality';
    });

    const ctx: GroupContext = {
      skillName,
      activeObjs,
      skTags,
      elem,
      isElemental,
      isPhysical,
      needsAilment,
      isMain,
      isUtility,
      isFreezeConsumer,
      isCrit,
      hasChain,
      hasBrutality,
    };

    // Reserve all currently equipped families on this skill AND add every suggested replacement's family!
    const reservedFams = new Set<string>(entry.supports.map((s) => stripRomanTier(s.name)));
    const seenFams = new Set<string>();

    const sanGems: SanitizedGemItem[] = entry.actives.map((a) => ({
      name: a.name,
      support: false,
      level: a.level,
      status: 'kept',
    }));
    const removedNames: string[] = [];
    let changedCount = 0;

    for (const sup of entry.supports) {
      const rawName = sup.name;
      const exact = normExact(rawName);
      const fam = stripRomanTier(rawName);
      const badgeKey = `${entry.index}:${exact}`;

      const recordReplacement = (
        repl: string | null,
        notePt: string,
        noteEn: string,
      ) => {
        changedCount++;
        if (repl) {
          sanGems.push({
            name: repl,
            support: true,
            level: sup.level,
            status: 'replaced',
            replacedFrom: rawName,
            notePt,
            noteEn,
          });
        } else {
          removedNames.push(rawName);
        }
      };

      // 1A. Removed / Retired Patch 1.0 Support Gem
      const removed = REMOVED_SUPPORTS_1_0[exact];
      if (removed) {
        const repl = pickUniqueReplacement(ctx, dataset, reservedFams, globalReservedExact, isGemling, [removed.replace]);
        const fixPt = repl ? `Troque ${rawName} por ${repl}.` : `Remova ${rawName} (sem equivalente livre nesta skill).`;
        const fixEn = repl ? `Replace ${rawName} with ${repl}.` : `Remove ${rawName} (no unused replacement needed).`;
        const badge: GemAuditBadge = {
          severity: removed.severity,
          kind: 'removed',
          shortPt: 'REM 1.0',
          shortEn: 'REM 1.0',
          titlePt: `Suporte removido na 1.0 em ${skillName}: ${rawName}`,
          titleEn: `Removed in Patch 1.0 on ${skillName}: ${rawName}`,
          detailPt: removed.notePt,
          detailEn: removed.noteEn,
          fixPt,
          fixEn,
        };
        setBadge(gemBadges, badgeKey, badge);
        push({
          category: 'patch10',
          severity: removed.severity,
          badgeKind: 'removed',
          groupIndex: entry.index,
          gemName: rawName,
          skillName,
          before: `${skillName}: ${rawName}`,
          after: repl ? `${skillName}: ${repl}` : `Remover ${rawName}`,
          titlePt: badge.titlePt,
          titleEn: badge.titleEn,
          detailPt: badge.detailPt,
          detailEn: badge.detailEn,
          fixPt,
          fixEn,
        });
        recordReplacement(repl, removed.notePt, removed.noteEn);
        continue;
      }

      // 1B. Renamed Patch 1.0 Support Gem
      const renamed = RENAMED_SUPPORTS_1_0[exact];
      if (renamed) {
        const isConfluenceTrap = exact === 'elemental armament iii' && needsAilment;
        const sev: AuditSeverity = isConfluenceTrap ? 'critical' : 'info';
        const target = isConfluenceTrap
          ? pickUniqueReplacement(ctx, dataset, reservedFams, globalReservedExact, isGemling, ['Elemental Armament II'])
          : pickUniqueReplacement(ctx, dataset, reservedFams, globalReservedExact, isGemling, [renamed.now]);
        const afterName = target ?? (isConfluenceTrap ? 'Elemental Armament II' : renamed.now);
        const badge: GemAuditBadge = {
          severity: sev,
          kind: isConfluenceTrap ? 'trap' : 'renamed',
          shortPt: isConfluenceTrap ? 'QUEBRA' : '1.0',
          shortEn: isConfluenceTrap ? 'BREAKS' : '1.0',
          titlePt: `Gema renomeada na 1.0 em ${skillName}: ${rawName} → ${renamed.now}`,
          titleEn: `Renamed in Patch 1.0 on ${skillName}: ${rawName} → ${renamed.now}`,
          detailPt: renamed.notePt,
          detailEn: renamed.noteEn,
          fixPt: `Atualize para ${afterName}.`,
          fixEn: `Update to ${afterName}.`,
        };
        setBadge(gemBadges, badgeKey, badge);
        push({
          category: 'patch10',
          severity: sev,
          badgeKind: badge.kind,
          groupIndex: entry.index,
          gemName: rawName,
          skillName,
          before: `${skillName}: ${rawName}`,
          after: `${skillName}: ${afterName}`,
          titlePt: badge.titlePt,
          titleEn: badge.titleEn,
          detailPt: badge.detailPt,
          detailEn: badge.detailEn,
          fixPt: badge.fixPt,
          fixEn: badge.fixEn,
        });
        recordReplacement(target, renamed.notePt, renamed.noteEn);
        continue;
      }

      // 1C. Duplicate support family inside the SAME skill (0% benefit for 2nd copy!)
      if (seenFams.has(fam)) {
        const repl = pickUniqueReplacement(ctx, dataset, reservedFams, globalReservedExact, isGemling);
        const fixPt = repl ? `Remova a cópia extra de ${rawName} e coloque ${repl}.` : `Remova a cópia duplicada de ${rawName}.`;
        const fixEn = repl ? `Remove the extra copy of ${rawName} and slot ${repl}.` : `Remove the duplicate copy of ${rawName}.`;
        const badge: GemAuditBadge = {
          severity: 'high',
          kind: 'dup',
          shortPt: 'DUP',
          shortEn: 'DUP',
          titlePt: `Suporte duplicado na mesma skill (${skillName}): ${rawName}`,
          titleEn: `Duplicate support family on ${skillName}: ${rawName}`,
          detailPt: `No PoE 2, duas gemas da mesma família ("${fam}") na mesma habilidade não acumulam — este socket entrega 0% de benefício.`,
          detailEn: `In PoE 2, two supports of the same family ("${fam}") on the same skill do not stack — this socket gives 0% benefit.`,
          fixPt,
          fixEn,
        };
        setBadge(gemBadges, badgeKey, badge);
        push({
          category: 'support',
          severity: 'high',
          badgeKind: 'dup',
          groupIndex: entry.index,
          gemName: rawName,
          skillName,
          before: `${skillName}: ${rawName} (duplicado)`,
          after: repl ? `${skillName}: ${repl}` : `Remover ${rawName}`,
          titlePt: badge.titlePt,
          titleEn: badge.titleEn,
          detailPt: badge.detailPt,
          detailEn: badge.detailEn,
          fixPt,
          fixEn,
        });
        recordReplacement(repl, badge.detailPt, badge.detailEn);
        continue;
      } else {
        seenFams.add(fam);
      }

      // Track global usage across skills
      const usageList = globalSupportUsage.get(exact) ?? [];
      usageList.push({ groupIndex: entry.index, skillName, rawName });
      globalSupportUsage.set(exact, usageList);

      // 1D. Real RePoE Patch 1.0 Tag Compatibility Check across ALL granted sub-skills + minion_types!
      const supObj = lookupSupport(rawName, dataset);
      if (activeObjs.length && supObj && !isSupportCompatibleWithAny(activeObjs, supObj)) {
        const repl = pickUniqueReplacement(ctx, dataset, reservedFams, globalReservedExact, isGemling);
        const allowedStr = supObj.allowed.filter((t) => t !== 'AND' && t !== 'OR' && t !== 'NOT').slice(0, 4).join(', ');
        const fixPt = repl ? `Substitua ${rawName} por ${repl}.` : `Remova ${rawName} desta habilidade.`;
        const fixEn = repl ? `Replace ${rawName} with ${repl}.` : `Remove ${rawName} from this skill.`;
        const badge: GemAuditBadge = {
          severity: 'critical',
          kind: 'zero',
          shortPt: '0% DPS',
          shortEn: '0% DPS',
          titlePt: `Benefício ZERO em ${skillName}: ${rawName} é incompatível`,
          titleEn: `ZERO benefit on ${skillName}: ${rawName} is incompatible`,
          detailPt: `${rawName} não funciona com as tags oficiais de ${skillName} (${[...skTags].slice(0, 5).join(', ')})${allowedStr ? ` — exige ${allowedStr}` : ''}. Este socket não entrega nenhum bônus.`,
          detailEn: `${rawName} does not match ${skillName}'s official tags (${[...skTags].slice(0, 5).join(', ')})${allowedStr ? ` — requires ${allowedStr}` : ''}. This socket grants zero benefit.`,
          fixPt,
          fixEn,
        };
        setBadge(gemBadges, badgeKey, badge);
        push({
          category: 'support',
          severity: 'critical',
          badgeKind: 'zero',
          groupIndex: entry.index,
          gemName: rawName,
          skillName,
          before: `${skillName}: ${rawName} (0% benefício)`,
          after: repl ? `${skillName}: ${repl}` : `Remover ${rawName}`,
          titlePt: badge.titlePt,
          titleEn: badge.titleEn,
          detailPt: badge.detailPt,
          detailEn: badge.detailEn,
          fixPt,
          fixEn,
        });
        recordReplacement(repl, badge.detailPt, badge.detailEn);
        continue;
      }

      // 1E. Damage-Breaking Anti-Synergies & Traps
      const supText = (supObj?.stats ?? []).join(' ').toLowerCase();
      let trapFinding: {
        severity: AuditSeverity;
        badgeKind: GemBadgeKind;
        shortPt: string;
        shortEn: string;
        titlePt: string;
        titleEn: string;
        detailPt: string;
        detailEn: string;
        prefs: string[];
      } | null = null;

      if (isElemental && (fam === 'brutality' || fam === 'pure brutality' || supText.includes('deal no elemental damage') || supText.includes('less elemental damage'))) {
        trapFinding = {
          severity: 'critical',
          badgeKind: 'trap',
          shortPt: 'QUEBRA',
          shortEn: 'BREAKS',
          titlePt: `Quebra o dano de ${skillName}: ${rawName}`,
          titleEn: `Breaks ${skillName}'s damage: ${rawName}`,
          detailPt: `${rawName} reduz pela metade ou zera o dano Elemental — destrói o DPS principal de ${skillName} (${elem.toUpperCase()}).`,
          detailEn: `${rawName} halves or eliminates Elemental damage — destroying ${skillName}'s main (${elem.toUpperCase()}) DPS.`,
          prefs: ['Elemental Armament II', 'Elemental Penetration'],
        };
      } else if (needsAilment && (fam === 'elemental confluence' || fam === 'elemental focus' || supText.includes('cannot inflict elemental ailments'))) {
        trapFinding = {
          severity: 'critical',
          badgeKind: 'trap',
          shortPt: 'QUEBRA',
          shortEn: 'BREAKS',
          titlePt: `Bloqueia Ailments em ${skillName}: ${rawName}`,
          titleEn: `Blocks Ailments on ${skillName}: ${rawName}`,
          detailPt: `${rawName} impede ${skillName} de aplicar Freeze/Shock/Ignite — quebra Heralds, Ice Bite, Exposure e combos de chefe!`,
          detailEn: `${rawName} prevents ${skillName} from inflicting Freeze/Shock/Ignite — breaking Heralds, Ice Bite, Exposure and boss combos!`,
          prefs: ['Elemental Armament II', 'Elemental Penetration'],
        };
      } else if (elem === 'cold' && !isFreezeConsumer && fam === 'biting frost') {
        trapFinding = {
          severity: 'critical',
          badgeKind: 'trap',
          shortPt: 'QUEBRA',
          shortEn: 'BREAKS',
          titlePt: `Impede congelar com ${skillName}: ${rawName}`,
          titleEn: `Prevents Freeze buildup on ${skillName}: ${rawName}`,
          detailPt: `${rawName} remove o Freeze buildup da skill — nunca use na skill aplicadora de Gelo (apenas em skill secundária que consome Freeze).`,
          detailEn: `${rawName} prevents Freeze buildup — never socket it on your main Cold applicator.`,
          prefs: ['Ice Bite II', 'Longshot II'],
        };
      } else if (/\bice shot\b/i.test(skillName) && fam === 'multishot') {
        trapFinding = {
          severity: 'high',
          badgeKind: 'trap',
          shortPt: 'NERFA',
          shortEn: 'TRAP',
          titlePt: `Armadilha na Ice Shot: ${rawName}`,
          titleEn: `Ice Shot trap: ${rawName}`,
          detailPt: `Na 1.0, os 7 estilhaços da Ice Shot não ganham projéteis extras e ainda sofrem 25%–35% Less Damage e Less Attack Speed.`,
          detailEn: `In 1.0, Ice Shot's 7 shards cannot gain extra projectiles while still suffering 25%–35% Less Damage and Speed.`,
          prefs: ['Longshot II', 'Ice Bite II', 'Cold Exposure'],
        };
      } else if (isCrit && fam === 'controlled destruction') {
        trapFinding = {
          severity: 'critical',
          badgeKind: 'trap',
          shortPt: 'QUEBRA',
          shortEn: 'BREAKS',
          titlePt: `Anula Crítico em ${skillName}: ${rawName}`,
          titleEn: `Disables Critical Hits on ${skillName}: ${rawName}`,
          detailPt: `${rawName} impede a habilidade de dar acertos Críticos, destruindo todo o escalonamento de Crit Chance/Bonus.`,
          detailEn: `${rawName} prevents Critical Hits, nullifying all Critical Chance and Critical Damage scaling.`,
          prefs: ['Considered Casting', 'Supercritical', 'Rapid Casting II'],
        };
      } else if (isMain && fam === 'hourglass' && !skTags.has('Cooldown')) {
        trapFinding = {
          severity: 'high',
          badgeKind: 'trap',
          shortPt: 'TRAVA',
          shortEn: 'CD TRAP',
          titlePt: `Trava a skill principal (${skillName}): ${rawName}`,
          titleEn: `Locks main spam skill (${skillName}): ${rawName}`,
          detailPt: `${rawName} adiciona um Cooldown longo na sua skill principal de clear/spam — use Hourglass apenas em skills de burst/cooldown (ex.: Snipe, Hammer of the Gods).`,
          detailEn: `${rawName} adds a long cooldown to your main clear/spam skill — reserve Hourglass for burst/cooldown skills.`,
          prefs: ['Longshot II', 'Elemental Armament II', 'Rapid Attacks II'],
        };
      } else if (/\bice shot\b/i.test(skillName) && fam === 'pierce' && hasChain) {
        trapFinding = {
          severity: 'warn',
          badgeKind: 'trap',
          shortPt: 'CONFLITO',
          shortEn: 'CONFLICT',
          titlePt: `Conflito Pierce + Chain em ${skillName}`,
          titleEn: `Pierce + Chain conflict on ${skillName}`,
          detailPt: `No PoE 2, Pierce acontece antes de Chain — usar ${rawName} junto com Chain atrasa/anula os ricochetes nos packs.`,
          detailEn: `In PoE 2, Pierce resolves before Chain — pairing ${rawName} with Chain delays or cancels pack chaining.`,
          prefs: ['Ice Bite II', 'Cold Exposure', 'Elemental Penetration'],
        };
      } else if (isPhysical && hasBrutality && (fam === 'elemental armament' || fam === 'elemental penetration' || fam === 'elemental focus' || fam === 'cold attunement' || fam === 'fire attunement' || fam === 'lightning attunement')) {
        trapFinding = {
          severity: 'critical',
          badgeKind: 'zero',
          shortPt: '0% DPS',
          shortEn: '0% DPS',
          titlePt: `Benefício ZERO com Brutality em ${skillName}: ${rawName}`,
          titleEn: `ZERO benefit with Brutality on ${skillName}: ${rawName}`,
          detailPt: `${skillName} está rodando com Brutality (dano Físico puro), tornando o suporte elemental ${rawName} inútil.`,
          detailEn: `${skillName} uses Brutality (pure Physical), making the elemental support ${rawName} useless.`,
          prefs: ['Heft', 'Close Combat II', 'Aftershock II'],
        };
      } else if (
        (elem === 'cold' && fam === 'cold inhibitor') ||
        (elem === 'fire' && fam === 'fire inhibitor') ||
        (elem === 'lightning' && fam === 'lightning inhibitor')
      ) {
        trapFinding = {
          severity: 'critical',
          badgeKind: 'trap',
          shortPt: 'QUEBRA',
          shortEn: 'BREAKS',
          titlePt: `Inibidor do próprio elemento em ${skillName}: ${rawName}`,
          titleEn: `Self-element Inhibitor on ${skillName}: ${rawName}`,
          detailPt: `${rawName} reduz/bloqueia exatamente o elemento principal (${elem.toUpperCase()}) de ${skillName}.`,
          detailEn: `${rawName} suppresses ${skillName}'s own main element (${elem.toUpperCase()}).`,
          prefs: ['Elemental Armament II', 'Elemental Penetration'],
        };
      } else if (isUtility && fam === 'concentrated area') {
        trapFinding = {
          severity: 'warn',
          badgeKind: 'trap',
          shortPt: 'ÁREA',
          shortEn: 'AOE',
          titlePt: `Área reduzida em skill de utilidade (${skillName}): ${rawName}`,
          titleEn: `Shrunk AoE on utility skill (${skillName}): ${rawName}`,
          detailPt: `${rawName} encolhe a área de ${skillName}, dificultando aplicar Exposure/Curse/Blind nos packs.`,
          detailEn: `${rawName} shrinks ${skillName}'s radius, making it harder to apply Exposure/Curse/Blind.`,
          prefs: ['Magnified Area II', 'Prolonged Duration II'],
        };
      }

      if (trapFinding) {
        const repl = pickUniqueReplacement(ctx, dataset, reservedFams, globalReservedExact, isGemling, trapFinding.prefs);
        const fixPt = repl ? `Substitua ${rawName} por ${repl}.` : `Remova ${rawName} desta habilidade.`;
        const fixEn = repl ? `Replace ${rawName} with ${repl}.` : `Remove ${rawName} from this skill.`;
        const badge: GemAuditBadge = {
          severity: trapFinding.severity,
          kind: trapFinding.badgeKind,
          shortPt: trapFinding.shortPt,
          shortEn: trapFinding.shortEn,
          titlePt: trapFinding.titlePt,
          titleEn: trapFinding.titleEn,
          detailPt: trapFinding.detailPt,
          detailEn: trapFinding.detailEn,
          fixPt,
          fixEn,
        };
        setBadge(gemBadges, badgeKey, badge);
        push({
          category: 'support',
          severity: trapFinding.severity,
          badgeKind: trapFinding.badgeKind,
          groupIndex: entry.index,
          gemName: rawName,
          skillName,
          before: `${skillName}: ${rawName}`,
          after: repl ? `${skillName}: ${repl}` : `Remover ${rawName}`,
          titlePt: trapFinding.titlePt,
          titleEn: trapFinding.titleEn,
          detailPt: trapFinding.detailPt,
          detailEn: trapFinding.detailEn,
          fixPt,
          fixEn,
        });
        recordReplacement(repl, trapFinding.detailPt, trapFinding.detailEn);
        continue;
      }

      // Valid support kept in sanitized group!
      sanGems.push({
        name: rawName,
        support: true,
        level: sup.level,
        status: 'kept',
      });
    }

    // Under-socketed main skill in endgame (Lv 75+) -> fill missing slots in sanitized build!
    if (isMain && level >= 75 && entry.supports.length < 5) {
      const missingCount = 5 - entry.supports.length;
      const addedList: string[] = [];
      for (let m = 0; m < missingCount; m++) {
        const pick = pickUniqueReplacement(ctx, dataset, reservedFams, globalReservedExact, isGemling);
        if (pick) {
          addedList.push(pick);
          changedCount++;
          sanGems.push({
            name: pick,
            support: true,
            level: 20,
            status: 'added',
            notePt: 'Socket adicional recomendado para fechar 6-socket no Endgame.',
            noteEn: 'Additional support recommended to complete a 6-socket Endgame setup.',
          });
        }
      }
      const addLabel = addedList.length ? addedList.join(', ') : 'suportes More Damage';
      push({
        category: 'support',
        severity: entry.supports.length <= 3 ? 'high' : 'warn',
        groupIndex: entry.index,
        skillName,
        before: `${skillName}: ${entry.supports.length}/5 suportes`,
        after: addedList.length ? `${skillName}: +${addedList.join(' + ')}` : `${skillName}: 5 suportes (6-socket)`,
        titlePt: `${skillName} com apenas ${entry.supports.length}/5 suportes no Nv ${level}`,
        titleEn: `${skillName} has only ${entry.supports.length}/5 supports at Lv ${level}`,
        detailPt: `No endgame, cada socket vazio na habilidade principal custa ~20%–35% de DPS multiplicativo.`,
        detailEn: `In endgame, each empty support socket on your main skill costs ~20%–35% multiplicative DPS.`,
        fixPt: `Abra os sockets restantes com Greater/Perfect Jeweller's Orb e adicione: ${addLabel}.`,
        fixEn: `Open the remaining sockets with Greater/Perfect Jeweller's Orb and add: ${addLabel}.`,
      });
    }

    sanitizedGroups.push({
      groupIndex: entry.index,
      label: entry.group.label || skillName,
      activeNames,
      gems: sanGems,
      removedNames,
      changedCount,
    });
    sanitizedGroupsByIndex.set(entry.index, {
      ...entry.group,
      gems: sanGems.map((g) => ({
        name: g.name,
        support: g.support,
        level: g.level,
        gameId: '',
      })),
    });
  }

  // Cross-group duplicate supports (PoE 2 allows only 1 copy per character unless Gemling Legionnaire)
  for (const [exact, uses] of globalSupportUsage.entries()) {
    const distinctGroups = new Set(uses.map((u) => u.groupIndex));
    if (distinctGroups.size > 1 && !REMOVED_SUPPORTS_1_0[exact]) {
      const sampleName = uses[0].rawName;
      const where = [...new Set(uses.map((u) => u.skillName))].join(', ');
      const sev: AuditSeverity = isGemling ? 'info' : 'warn';
      if (!isGemling) {
        for (const u of uses) {
          setBadge(gemBadges, `${u.groupIndex}:${exact}`, {
            severity: 'warn',
            kind: 'dup',
            shortPt: 'DUP',
            shortEn: 'DUP',
            titlePt: `Suporte repetido em ${distinctGroups.size} skills: ${sampleName}`,
            titleEn: `Duplicate support across ${distinctGroups.size} skills: ${sampleName}`,
            detailPt: `Usado em: ${where}. No PoE 2, cada gema de suporte só pode ser equipada uma vez por personagem (exceto Gemling Legionnaire).`,
            detailEn: `Used on: ${where}. In PoE 2, each support gem can only be socketed once per character (except Gemling Legionnaire).`,
            fixPt: `Mantenha ${sampleName} na skill prioritária e use outro suporte nas demais.`,
            fixEn: `Keep ${sampleName} on your priority skill and slot an alternative on the others.`,
          });
        }
      }
      push({
        category: 'support',
        severity: sev,
        badgeKind: 'dup',
        gemName: sampleName,
        titlePt: isGemling
          ? `Suporte repetido (${distinctGroups.size}x): ${sampleName} — permitido no Gemling`
          : `Suporte repetido em ${distinctGroups.size} skills: ${sampleName}`,
        titleEn: isGemling
          ? `Duplicate support (${distinctGroups.size}x): ${sampleName} — allowed on Gemling`
          : `Duplicate support across ${distinctGroups.size} skills: ${sampleName}`,
        detailPt: `Usado em: ${where}. ${isGemling ? 'Verifique se o nó de ascendência do Gemling está alocado.' : 'No PoE 2, normalmente só é possível equipar 1 cópia por personagem.'}`,
        detailEn: `Used on: ${where}. ${isGemling ? 'Ensure your Gemling ascendancy node is allocated.' : 'In PoE 2, normally only 1 copy can be socketed per character.'}`,
        fixPt: isGemling ? 'Nenhuma ação necessária se o nó do Gemling estiver ativo.' : `Deixe ${sampleName} na skill principal e substitua nas secundárias.`,
        fixEn: isGemling ? 'No action needed if the Gemling node is allocated.' : `Keep ${sampleName} on your main skill and replace it on secondary skills.`,
      });
    }
  }

  // =========================================================================
  // 2. AUDIT EQUIPPED ITEMS (Trap Bases, Boots MS, Off-archetype Mods)
  // =========================================================================
  for (const it of stage.items as FollowItem[]) {
    const baseL = (it.base || '').toLowerCase();
    const modsL = (it.mods || []).join(' | ').toLowerCase();

    if ((mainElem === 'cold' || mainElem === 'lightning' || mainElem === 'fire') && (baseL.includes('fanatic bow') || baseL.includes('chieftain bow'))) {
      push({
        category: 'gear',
        severity: 'critical',
        before: `Weapon: ${it.base}`,
        after: 'Weapon: Gemini Bow / Warmonger Bow',
        titlePt: `Base de Arco armadilha: ${it.base}`,
        titleEn: `Trap Bow base: ${it.base}`,
        detailPt: `${it.base} tem implícito de Chaos/Poison oculto que não escala com dano Elemental nem gera Freeze/Shock.`,
        detailEn: `${it.base} has a Chaos/Poison implicit that does not scale with Elemental damage or Freeze/Shock.`,
        fixPt: 'Troque para Gemini Bow (Clear) ou Warmonger Bow (alto DPS Físico base).',
        fixEn: 'Swap to Gemini Bow (Clear) or Warmonger Bow (highest base Physical DPS).',
      });
    }
    if (mainElem === 'cold' && (baseL.includes('toxic quiver') || baseL.includes('fire quiver'))) {
      push({
        category: 'gear',
        severity: 'high',
        before: `Offhand: ${it.base}`,
        after: 'Offhand: Visceral Quiver / Primed Quiver',
        titlePt: `Aljava fora de sinergia: ${it.base}`,
        titleEn: `Mismatched Quiver base: ${it.base}`,
        detailPt: `${it.base} desperdiça o implícito de Quiver em Poison/Fire numa build de Gelo.`,
        detailEn: `${it.base} wastes the Quiver implicit on Poison/Fire in a Cold build.`,
        fixPt: 'Use Visceral Quiver (Crit) ou Primed Quiver (Attack Speed).',
        fixEn: 'Use Visceral Quiver (Crit) or Primed Quiver (Attack Speed).',
      });
    }
    if (it.slot === 'boots' && it.mods.length > 0 && !modsL.includes('movement speed')) {
      push({
        category: 'gear',
        severity: isEndgame ? 'high' : 'warn',
        before: `Boots (${it.base || 'Boots'}): 0% MS`,
        after: 'Boots: 25%–35% Movement Speed',
        titlePt: `Botas sem Movement Speed (${it.base || 'Boots'})`,
        titleEn: `Boots missing Movement Speed (${it.base || 'Boots'})`,
        detailPt: 'Botas sem velocidade de movimento prejudicam muito a esquiva em chefes e o clear speed.',
        detailEn: 'Boots without Movement Speed severely hurt boss dodging and map clear speed.',
        fixPt: 'Priorize 25%–35% increased Movement Speed nas botas.',
        fixEn: 'Prioritize 25%–35% increased Movement Speed on boots.',
      });
    }
    if (mainIsAttack && modsL.includes('increased spell damage') && (it.slot === 'weapon' || it.slot === 'offhand' || it.slot === 'amulet' || it.slot.startsWith('ring'))) {
      push({
        category: 'gear',
        severity: 'warn',
        titlePt: `Mod de Spell Damage em build de Ataque (${it.slot})`,
        titleEn: `Spell Damage mod on Attack build (${it.slot})`,
        detailPt: `${mainSkillName} é um Ataque — mods de Spell Damage entregam 0% de dano.`,
        detailEn: `${mainSkillName} is an Attack — Spell Damage mods grant 0% damage.`,
        fixPt: 'Troque por Flat Physical/Elemental Damage to Attacks ou +Level to Projectile/Attack Skills.',
        fixEn: 'Replace with Flat Physical/Elemental Damage to Attacks or +Level to Projectile/Attack Skills.',
      });
    }
    if (mainElem === 'cold' && modsL.includes('physical attack damage leeched')) {
      push({
        category: 'gear',
        severity: 'warn',
        titlePt: `Physical Leech em skill convertida para Cold (${it.slot})`,
        titleEn: `Physical Leech on Cold-converted skill (${it.slot})`,
        detailPt: 'Como 80%–100% do dano é convertido em Cold, quase não sobra físico para gerar Leech efetivo.',
        detailEn: 'Since 80%–100% of damage converts to Cold, Physical Leech barely recovers anything.',
        fixPt: 'Prefira Life/Mana on Kill ou Life Gain on Hit.',
        fixEn: 'Prefer Life/Mana on Kill or Life Gain on Hit.',
      });
    }
  }

  // =========================================================================
  // 3. AUDIT PASSIVE TREE KEYSTONE TRAPS & COMPUTE BFS ROUTE SUGGESTION
  // =========================================================================
  const refundIds = new Set<number>();
  const tree = stage.tree;
  if (tree) {
    if (tree.version && !String(tree.version).startsWith('1_0') && !String(tree.version).startsWith('1.0')) {
      push({
        category: 'patch10',
        severity: 'warn',
        titlePt: `Árvore de versão anterior à 1.0 (${tree.version})`,
        titleEn: `Pre-1.0 passive tree version (${tree.version})`,
        detailPt: `Esta etapa foi exportada na árvore ${tree.version}. Algumas conexões, nós e Keystones mudaram no Patch 1.0.`,
        detailEn: `This stage was exported on tree version ${tree.version}. Several nodes and Keystones changed in Patch 1.0.`,
        fixPt: 'Reimporte a build atualizada para 1.0 ou siga a rota sugerida na aba Rota de Passivas.',
        fixEn: 'Re-import a Patch 1.0 build or follow the route in the Passive Route tab.',
      });
    }

    const ksMap = dataset?.keystones ?? {};
    const hasSpiritSkill = enabledGroups.some((e) =>
      e.actives.some((a) => {
        const sk = lookupSkill(a.name, dataset);
        return sk?.gemType === 'spirit' || (sk?.tags ?? []).includes('HasReservation') || /\b(herald|wind dancer|ghost dance|archmage|blink|combat frenzy|cast on)\b/i.test(a.name);
      }),
    );

    for (const nid of tree.nodes || []) {
      const ks = ksMap[String(nid)];
      if (!ks) continue;
      const kn = ks.name.toLowerCase();

      if (kn === 'avatar of fire' && (mainElem === 'cold' || mainElem === 'lightning' || mainElem === 'chaos' || mainElem === 'physical')) {
        refundIds.add(nid);
        push({
          category: 'tree',
          severity: 'critical',
          before: 'Keystone: Avatar of Fire',
          after: 'Remover Avatar of Fire',
          titlePt: `Keystone armadilha alocada: Avatar of Fire`,
          titleEn: `Trap Keystone allocated: Avatar of Fire`,
          detailPt: `Avatar of Fire impede causar dano que não seja Fogo — anula Freeze/Shock e destrói o dano de ${mainSkillName || 'sua build'} (${mainElem.toUpperCase()}).`,
          detailEn: `Avatar of Fire prevents dealing non-Fire damage — breaking Freeze/Shock and ruining ${mainSkillName || 'your build'} (${mainElem.toUpperCase()}).`,
          fixPt: 'Remova Avatar of Fire imediatamente no The Hooded One.',
          fixEn: 'Unallocate Avatar of Fire immediately at The Hooded One.',
        });
      } else if (kn === 'resolute technique' && isCrit) {
        refundIds.add(nid);
        push({
          category: 'tree',
          severity: 'critical',
          before: 'Keystone: Resolute Technique',
          after: 'Remover Resolute Technique',
          titlePt: 'Keystone armadilha alocada: Resolute Technique',
          titleEn: 'Trap Keystone allocated: Resolute Technique',
          detailPt: 'Resolute Technique impede acertos Críticos — anula todo o escalonamento de Crit Chance e Crit Bonus.',
          detailEn: 'Resolute Technique prevents Critical Hits — nullifying all Crit Chance and Critical Damage investment.',
          fixPt: 'Remova Resolute Technique e resolva precisão com Accuracy no equipamento.',
          fixEn: 'Unallocate Resolute Technique and solve Hit Chance via Accuracy on gear.',
        });
      } else if (kn === 'embrace the night' && hasSpiritSkill) {
        refundIds.add(nid);
        push({
          category: 'tree',
          severity: 'critical',
          before: 'Keystone: Embrace the Night',
          after: 'Remover Embrace the Night',
          titlePt: 'Keystone armadilha alocada: Embrace the Night (0 Spirit)',
          titleEn: 'Trap Keystone allocated: Embrace the Night (0 Spirit)',
          detailPt: 'Embrace the Night zera o seu Spirit — desativa todos os Heralds, Wind Dancer, Ghost Dance e auras de Spirit da build!',
          detailEn: 'Embrace the Night sets your Spirit to 0 — disabling all Heralds, Wind Dancer, Ghost Dance, and Spirit buffs!',
          fixPt: 'Remova Embrace the Night imediatamente.',
          fixEn: 'Unallocate Embrace the Night immediately.',
        });
      } else if (kn === 'blood magic' && (mainIsSpell || enabledGroups.some((e) => e.actives.some((a) => /\barchmage\b/i.test(a.name))))) {
        refundIds.add(nid);
        push({
          category: 'tree',
          severity: 'critical',
          before: 'Keystone: Blood Magic',
          after: 'Remover Blood Magic',
          titlePt: 'Keystone armadilha alocada: Blood Magic (0 Mana)',
          titleEn: 'Trap Keystone allocated: Blood Magic (0 Mana)',
          detailPt: 'Blood Magic remove 100% da sua Mana — anula Archmage, Mind over Matter e escalonamento de Mana.',
          detailEn: 'Blood Magic removes all Mana — disabling Archmage, Mind over Matter, and Mana scaling.',
          fixPt: 'Remova Blood Magic da árvore.',
          fixEn: 'Unallocate Blood Magic from your tree.',
        });
      }
    }
  }

  const clsL = (build?.className || '').toLowerCase();
  const defPref: BuildArchetype['defPref'] =
    clsL === 'sorceress' || clsL === 'witch' ? 'es' : clsL === 'warrior' ? 'ar' : 'ev_es';

  const archetype: BuildArchetype = {
    elem: mainElem,
    isAttack: mainIsAttack,
    isSpell: mainIsSpell,
    isBow: mainTags.has('Bow') || /\b(shot|arrow|snipe|barrage|salvo)\b/i.test(mainSkillName),
    isProjectile: mainTags.has('Projectile') || mainTags.has('Bow'),
    isMelee: mainTags.has('Melee') || mainTags.has('Slam'),
    isMinion: mainTags.has('Minion') || mainTags.has('CreatesMinion'),
    isArea: mainTags.has('Area'),
    isCrit,
    defPref,
  };

  const treeRoute = buildTreeRouteSuggestion(stage, build, dataset, archetype, refundIds);

  const sanitizedStage: FollowStage = {
    ...stage,
    groups: stage.groups.map((g, i) => sanitizedGroupsByIndex.get(i) ?? g),
    tree: treeRoute.sanitizedTree ?? stage.tree,
  };

  // Sort findings by severity descending
  findings.sort((a, b) => SEV_RANK[b.severity] - SEV_RANK[a.severity]);

  const counts = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    warn: findings.filter((f) => f.severity === 'warn').length,
    info: findings.filter((f) => f.severity === 'info').length,
  };

  let penalty = 0;
  for (const f of findings) penalty += SEV_PENALTY[f.severity];
  const score = Math.max(5, Math.min(100, 100 - penalty));
  const grade: StageAuditReport['grade'] =
    score >= 92 && counts.critical === 0
      ? 'S'
      : score >= 78 && counts.critical === 0
        ? 'A'
        : score >= 62
          ? 'B'
          : score >= 42
            ? 'C'
            : 'D';

  return {
    score,
    grade,
    counts,
    findings,
    gemBadges,
    sanitizedGroups,
    sanitizedStage,
    treeRoute,
  };
}

/** Detects the primary damage/defense/scaling archetype of a FollowStage for equipment & passive evaluation. */
export function detectStageArchetype(
  stage: FollowStage | null,
  build: FollowBuild | null,
  dataset: AuditDataset | null,
): BuildArchetype {
  const clsL = (build?.className || '').toLowerCase();
  const defPref: BuildArchetype['defPref'] =
    clsL === 'sorceress' || clsL === 'witch' ? 'es' : clsL === 'warrior' ? 'ar' : 'ev_es';
  if (!stage) {
    return {
      elem: 'physical',
      isAttack: false,
      isSpell: false,
      isBow: false,
      isProjectile: false,
      isMelee: false,
      isMinion: false,
      isArea: false,
      isCrit: false,
      defPref,
    };
  }
  const enabled = (stage.groups || [])
    .filter((g) => g.enabled !== false && (g.gems || []).length > 0)
    .map((g) => ({
      actives: (g.gems || []).filter((x) => !x.support),
      supports: (g.gems || []).filter((x) => x.support),
    }))
    .filter((e) => e.actives.length > 0);
  const main = enabled.sort((a, b) => b.supports.length - a.supports.length)[0];
  const mainName = main?.actives[0]?.name || '';
  const mainSk = mainName ? lookupSkill(mainName, dataset) : null;
  const mainTags = new Set(mainSk?.tags ?? []);
  const elem = skillElement(mainSk, mainName);
  const isAttack = mainTags.has('Attack') || /\b(shot|arrow|snipe|strike|slam|sunder|grenade|bolt|burst|galvanic|tempest|whirling|spear|lacerate)\b/i.test(mainName);
  const isSpell = !isAttack && (mainTags.has('Spell') || /\b(spark|arc|comet|fireball|ball lightning|frostbolt|ice nova|essence drain|contagion|detonate)\b/i.test(mainName));
  const isCrit =
    /\bcrit/i.test(build?.name || '') ||
    enabled.some((e) => e.supports.some((s) => /supercritical|find weakness|critical|ambush|inevitable critical/i.test(s.name))) ||
    (stage.items || []).some((it) => (it.mods || []).some((m) => /critical hit chance|critical damage bonus/i.test(m)));

  return {
    elem,
    isAttack,
    isSpell,
    isBow: mainTags.has('Bow') || /\b(shot|arrow|snipe|barrage|salvo)\b/i.test(mainName),
    isProjectile: mainTags.has('Projectile') || mainTags.has('Bow'),
    isMelee: mainTags.has('Melee') || mainTags.has('Slam'),
    isMinion: mainTags.has('Minion') || mainTags.has('CreatesMinion'),
    isArea: mainTags.has('Area'),
    isCrit,
    defPref,
  };
}
