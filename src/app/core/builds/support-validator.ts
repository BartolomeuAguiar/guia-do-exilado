import type { ParsedItem } from '../item-parser';
import type { GemInfo } from '../models';
import type { ParsedBuildSkill } from './build-file';

export type IssueSeverity = 'critical' | 'warn' | 'info';

export interface GearDamageProfile {
  elementalSources: string[];
  chaosSources: string[];
  ailmentSources: string[];
  rangedWeapon?: string;
  casterWeapon?: string;
}

export interface SupportIssue {
  severity: IssueSeverity;
  skillId: string;
  skillName: string;
  gemName?: string;
  titlePt: string;
  titleEn: string;
  detailPt: string;
  detailEn: string;
}

export interface SkillGroupStatus {
  skill: ParsedBuildSkill;
  allocatedSupports: string[];
  missingSupports: string[];
  extraSupports: string[];
  levelBlocked: boolean;
  issues: SupportIssue[];
}

export interface BuildValidationReport {
  groups: SkillGroupStatus[];
  issues: SupportIssue[];
  criticalCount: number;
  warnCount: number;
  infoCount: number;
  totalExpectedSupports: number;
  totalAllocatedExpected: number;
  attrTotals: { str: number; dex: number; int: number };
}

const norm = (s: string): string => s.toLowerCase().replace(/\s+support$/i, '').replace(/\s+(i|ii|iii|iv)$/, '').trim();
const normExact = (s: string): string => s.toLowerCase().replace(/\s+support$/i, '').replace(/['’`]/g, "'").replace(/\s+/g, ' ').trim();

const ELEMENTAL_SKILL_HINTS = ['explosive grenade', 'oil grenade', 'flash grenade', 'gas grenade', 'herald of ash', 'herald of ice', 'herald of thunder', 'frost bomb', 'ice shot', 'lightning arrow', 'fire', 'ice', 'cold', 'lightning', 'flame', 'spark', 'arc', 'ember'];
const IGNITE_OR_AILMENT_HINTS = ['explosive grenade', 'oil grenade', 'herald of ash', 'herald of ice', 'herald of thunder', 'ice shot', 'lightning arrow', 'flame', 'ignite', 'incinerate', 'solar', 'ember', 'spark'];
const ATTACK_PROJECTILE_HINTS = ['grenade', 'shot', 'arrow', 'bolt', 'mirage archer', 'ballista', 'spear', 'barrage'];
const UTILITY_NO_DMG_HINTS = ['oil grenade', 'flash grenade', 'frost bomb', 'mark', 'curse', 'blink', 'pounce'];

const SPELL_ONLY_SUPPORTS = new Set(['arcane tempo', 'rapid casting', 'unleash', 'spell echo', 'considered casting', 'wildshards', 'arcane surge']);
const MELEE_ONLY_SUPPORTS = new Set(['melee physical damage', 'ancestral call', 'rageforged', 'impact shockwave', 'close combat', 'heavy swing']);
const MINION_ONLY_SUPPORTS = new Set(['minion instability', 'feeding frenzy', 'meat shield', 'elemental army', 'minion mastery', 'last gasp']);
const HIT_ONLY_OR_NON_DOT_SKILLS = ['explosive grenade', 'cluster grenade', 'flash grenade'];

interface Patch10RemovedEntry {
  severity: IssueSeverity;
  replace: string;
  notePt: string;
  noteEn: string;
}

/** Suportes aposentados/removidos no Patch 1.0 (e pré-1.0) — não podem mais ser obtidos em Uncut Support Gems. */
const REMOVED_SUPPORTS_1_0: Record<string, Patch10RemovedEntry> = {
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
    severity: 'warn',
    replace: 'Elemental Penetration',
    notePt: 'Cold Penetration foi fundida na nova gema Elemental Penetration no Patch 1.0.',
    noteEn: 'Cold Penetration was merged into the new Elemental Penetration support in Patch 1.0.',
  },
  'fire penetration': {
    severity: 'warn',
    replace: 'Elemental Penetration',
    notePt: 'Fire Penetration foi fundida na nova gema Elemental Penetration no Patch 1.0.',
    noteEn: 'Fire Penetration was merged into the new Elemental Penetration support in Patch 1.0.',
  },
  'fire penetration i': {
    severity: 'warn',
    replace: 'Elemental Penetration',
    notePt: 'Fire Penetration foi fundida na nova gema Elemental Penetration no Patch 1.0.',
    noteEn: 'Fire Penetration was merged into the new Elemental Penetration support in Patch 1.0.',
  },
  'fire penetration ii': {
    severity: 'warn',
    replace: 'Elemental Penetration',
    notePt: 'Fire Penetration II não pode mais ser obtida na 1.0 — use Elemental Penetration.',
    noteEn: 'Fire Penetration II can no longer be obtained in 1.0 — use Elemental Penetration.',
  },
  'lightning penetration': {
    severity: 'warn',
    replace: 'Elemental Penetration',
    notePt: 'Lightning Penetration foi fundida na nova gema Elemental Penetration no Patch 1.0.',
    noteEn: 'Lightning Penetration was merged into the new Elemental Penetration support in Patch 1.0.',
  },
  'bleed i': { severity: 'warn', replace: 'Open Wound II', notePt: 'Bleed I–IV não podem mais ser obtidas no Patch 1.0.', noteEn: 'Bleed I–IV can no longer be obtained in Patch 1.0.' },
  'bleed ii': { severity: 'warn', replace: 'Open Wound II', notePt: 'Bleed I–IV não podem mais ser obtidas no Patch 1.0.', noteEn: 'Bleed I–IV can no longer be obtained in Patch 1.0.' },
  'bleed iii': { severity: 'warn', replace: 'Open Wound II', notePt: 'Bleed I–IV não podem mais ser obtidas no Patch 1.0.', noteEn: 'Bleed I–IV can no longer be obtained in Patch 1.0.' },
  'bleed iv': { severity: 'warn', replace: 'Open Wound II', notePt: 'Bleed I–IV não podem mais ser obtidas no Patch 1.0.', noteEn: 'Bleed I–IV can no longer be obtained in Patch 1.0.' },
  'poison i': { severity: 'warn', replace: 'Deadly Poison II', notePt: 'Poison I–III não podem mais ser obtidas na 1.0 (use Deadly Poison I/II ou Escalating Poison).', noteEn: 'Poison I–III can no longer be obtained in 1.0 (use Deadly Poison I/II or Escalating Poison).' },
  'poison ii': { severity: 'warn', replace: 'Deadly Poison II', notePt: 'Poison I–III não podem mais ser obtidas na 1.0.', noteEn: 'Poison I–III can no longer be obtained in 1.0.' },
  'poison iii': { severity: 'warn', replace: 'Deadly Poison II', notePt: 'Poison I–III não podem mais ser obtidas na 1.0.', noteEn: 'Poison I–III can no longer be obtained in 1.0.' },
  'pin ii': { severity: 'warn', replace: 'Pin', notePt: 'Pin II e Pin III foram removidas na 1.0 — use Pin (Tier I) ou Pinned.', noteEn: 'Pin II and Pin III were removed in 1.0 — use Pin (Tier I) or Pinned.' },
  'pin iii': { severity: 'warn', replace: 'Pin', notePt: 'Pin II e Pin III foram removidas na 1.0 — use Pin (Tier I) ou Pinned.', noteEn: 'Pin II and Pin III were removed in 1.0 — use Pin (Tier I) or Pinned.' },
  'pinpoint critical': { severity: 'warn', replace: 'Find Weakness', notePt: 'Pinpoint Critical não pode mais ser obtida na 1.0 — troque por Find Weakness ou Supercritical.', noteEn: 'Pinpoint Critical can no longer be obtained in 1.0 — use Find Weakness or Supercritical.' },
  'inexorable critical': { severity: 'warn', replace: 'Supercritical', notePt: 'Inexorable Critical não pode mais ser obtida na 1.0.', noteEn: 'Inexorable Critical can no longer be obtained in 1.0.' },
  'inexorable critical i': { severity: 'warn', replace: 'Supercritical', notePt: 'Inexorable Critical I/II não podem mais ser obtidas na 1.0.', noteEn: 'Inexorable Critical I/II can no longer be obtained in 1.0.' },
  'inexorable critical ii': { severity: 'warn', replace: 'Supercritical', notePt: 'Inexorable Critical I/II não podem mais ser obtidas na 1.0.', noteEn: 'Inexorable Critical I/II can no longer be obtained in 1.0.' },
  'avowed inexorable critical': { severity: 'warn', replace: 'Supercritical', notePt: 'Avowed Inexorable Critical não pode mais ser obtida na 1.0.', noteEn: 'Avowed Inexorable Critical can no longer be obtained in 1.0.' },
  'armour break': { severity: 'warn', replace: 'Break Endurance', notePt: 'Armour Break I–III não podem mais ser obtidas na 1.0 (cópias antigas viraram Break Endurance).', noteEn: 'Armour Break I–III can no longer be obtained in 1.0 (existing copies behave like Break Endurance).' },
  'armour break i': { severity: 'warn', replace: 'Break Endurance', notePt: 'Armour Break I–III não podem mais ser obtidas na 1.0.', noteEn: 'Armour Break I–III can no longer be obtained in 1.0.' },
  'armour break ii': { severity: 'warn', replace: 'Break Endurance', notePt: 'Armour Break I–III não podem mais ser obtidas na 1.0.', noteEn: 'Armour Break I–III can no longer be obtained in 1.0.' },
  'armour break iii': { severity: 'warn', replace: 'Break Endurance', notePt: 'Armour Break I–III não podem mais ser obtidas na 1.0.', noteEn: 'Armour Break I–III can no longer be obtained in 1.0.' },
  'rapid attacks iii': { severity: 'warn', replace: 'Rapid Attacks II', notePt: 'Rapid Attacks III (Frantic Rapid Attacks) não pode mais ser obtida na 1.0 — use Rapid Attacks II.', noteEn: 'Rapid Attacks III (Frantic Rapid Attacks) can no longer be obtained in 1.0 — use Rapid Attacks II.' },
  'frantic rapid attacks': { severity: 'warn', replace: 'Rapid Attacks II', notePt: 'Frantic Rapid Attacks (ex-Rapid Attacks III) não pode mais ser obtida na 1.0.', noteEn: 'Frantic Rapid Attacks (formerly Rapid Attacks III) can no longer be obtained in 1.0.' },
  'projectile acceleration iii': { severity: 'warn', replace: 'Projectile Acceleration', notePt: 'Projectile Acceleration III (Ballistics) não pode mais ser obtida na 1.0.', noteEn: 'Projectile Acceleration III (Ballistics) can no longer be obtained in 1.0.' },
  ballistics: { severity: 'warn', replace: 'Projectile Acceleration', notePt: 'Ballistics não pode mais ser obtida na 1.0.', noteEn: 'Ballistics can no longer be obtained in 1.0.' },
  'alignment i': { severity: 'warn', replace: 'Longshot II', notePt: 'Alignment I–III não podem mais ser obtidas na 1.0.', noteEn: 'Alignment I–III can no longer be obtained in 1.0.' },
  'alignment ii': { severity: 'warn', replace: 'Longshot II', notePt: 'Alignment I–III não podem mais ser obtidas na 1.0.', noteEn: 'Alignment I–III can no longer be obtained in 1.0.' },
  'alignment iii': { severity: 'warn', replace: 'Longshot II', notePt: 'Alignment I–III não podem mais ser obtidas na 1.0.', noteEn: 'Alignment I–III can no longer be obtained in 1.0.' },
  admixture: { severity: 'warn', replace: 'Elemental Armament II', notePt: 'Admixture não pode mais ser obtida na 1.0.', noteEn: 'Admixture can no longer be obtained in 1.0.' },
  'barbs iii': { severity: 'warn', replace: 'Barbs II', notePt: 'Barbs III não pode mais ser obtida na 1.0.', noteEn: 'Barbs III can no longer be obtained in 1.0.' },
  blindside: { severity: 'warn', replace: 'Surprise Attack', notePt: 'Blindside não pode mais ser obtida na 1.0.', noteEn: 'Blindside can no longer be obtained in 1.0.' },
  'bounty ii': { severity: 'warn', replace: 'Efficiency II', notePt: 'Bounty II não pode mais ser obtida na 1.0.', noteEn: 'Bounty II can no longer be obtained in 1.0.' },
  'branching fissures': { severity: 'warn', replace: 'Aftershock II', notePt: 'Branching Fissures I/II não podem mais ser obtidas na 1.0.', noteEn: 'Branching Fissures I/II can no longer be obtained in 1.0.' },
  'branching fissures i': { severity: 'warn', replace: 'Aftershock II', notePt: 'Branching Fissures I/II não podem mais ser obtidas na 1.0.', noteEn: 'Branching Fissures I/II can no longer be obtained in 1.0.' },
  'branching fissures ii': { severity: 'warn', replace: 'Aftershock II', notePt: 'Branching Fissures I/II não podem mais ser obtidas na 1.0.', noteEn: 'Branching Fissures I/II can no longer be obtained in 1.0.' },
  "brutus' brain": { severity: 'warn', replace: 'Minion Mastery', notePt: "Brutus' Brain não pode mais ser obtida na 1.0.", noteEn: "Brutus' Brain can no longer be obtained in 1.0." },
  "catha's brilliance": { severity: 'warn', replace: 'Arcane Surge', notePt: "Catha's Brilliance não pode mais ser obtida na 1.0.", noteEn: "Catha's Brilliance can no longer be obtained in 1.0." },
  commiserate: { severity: 'warn', replace: 'Swift Affliction II', notePt: 'Commiserate não pode mais ser obtida na 1.0.', noteEn: 'Commiserate can no longer be obtained in 1.0.' },
  'crackling barrier': { severity: 'warn', replace: 'Lightning Attunement', notePt: 'Crackling Barrier não pode mais ser obtida na 1.0.', noteEn: 'Crackling Barrier can no longer be obtained in 1.0.' },
  excise: { severity: 'warn', replace: 'Cooldown Recovery II', notePt: 'Excise não pode mais ser obtida na 1.0.', noteEn: 'Excise can no longer be obtained in 1.0.' },
  execrate: { severity: 'warn', replace: 'Heightened Curse', notePt: 'Execrate não pode mais ser obtida na 1.0.', noteEn: 'Execrate can no longer be obtained in 1.0.' },
  incision: { severity: 'warn', replace: 'Open Wound II', notePt: 'Incision não pode mais ser obtida na 1.0.', noteEn: 'Incision can no longer be obtained in 1.0.' },
  overreach: { severity: 'warn', replace: 'Magnified Area II', notePt: 'Overreach não pode mais ser obtida na 1.0.', noteEn: 'Overreach can no longer be obtained in 1.0.' },
  overextend: { severity: 'warn', replace: 'Supercritical', notePt: 'Overextend não pode mais ser obtida (removida antes da 1.0).', noteEn: 'Overextend can no longer be obtained.' },
  'persistent ground iii': { severity: 'warn', replace: 'Prolonged Duration II', notePt: 'Persistent Ground III não pode mais ser obtida na 1.0.', noteEn: 'Persistent Ground III can no longer be obtained in 1.0.' },
  'practical magic ii': { severity: 'warn', replace: 'Efficiency II', notePt: 'Practical Magic II não pode mais ser obtida na 1.0.', noteEn: 'Practical Magic II can no longer be obtained in 1.0.' },
  premeditation: { severity: 'warn', replace: 'Cooldown Recovery II', notePt: 'Premeditation não é mais craftável via Uncut Support Gem na 1.0.', noteEn: 'Premeditation can no longer be crafted from Uncut Support Gems in 1.0.' },
  'reinforced totems i': { severity: 'warn', replace: 'Overabundance II', notePt: 'Reinforced Totems I/II não podem mais ser obtidas na 1.0.', noteEn: 'Reinforced Totems I/II can no longer be obtained in 1.0.' },
  'reinforced totems ii': { severity: 'warn', replace: 'Overabundance II', notePt: 'Reinforced Totems I/II não podem mais ser obtidas na 1.0.', noteEn: 'Reinforced Totems I/II can no longer be obtained in 1.0.' },
  'remnant potency iii': { severity: 'warn', replace: 'Remnant Potency II', notePt: 'Remnant Potency III não pode mais ser obtida na 1.0.', noteEn: 'Remnant Potency III can no longer be obtained in 1.0.' },
  'rending apex': { severity: 'warn', replace: 'Brutality II', notePt: 'Rending Apex não pode mais ser obtida na 1.0.', noteEn: 'Rending Apex can no longer be obtained in 1.0.' },
  'ricochet iii': { severity: 'warn', replace: 'Ricochet II', notePt: 'Ricochet III não pode mais ser obtida na 1.0 — use Ricochet II.', noteEn: 'Ricochet III can no longer be obtained in 1.0 — use Ricochet II.' },
  'shock conduction ii': { severity: 'warn', replace: 'Shock Conduction I', notePt: 'Shock Conduction II não pode mais ser obtida — use Shock Conduction I.', noteEn: 'Shock Conduction II can no longer be obtained — use Shock Conduction I.' },
  syzygy: { severity: 'warn', replace: 'Aftershock II', notePt: 'Syzygy não pode mais ser obtida na 1.0.', noteEn: 'Syzygy can no longer be obtained in 1.0.' },
  'upwelling i': { severity: 'warn', replace: 'Clarity II', notePt: 'Upwelling I/II não podem mais ser obtidas na 1.0.', noteEn: 'Upwelling I/II can no longer be obtained in 1.0.' },
  'upwelling ii': { severity: 'warn', replace: 'Clarity II', notePt: 'Upwelling I/II não podem mais ser obtidas na 1.0.', noteEn: 'Upwelling I/II can no longer be obtained in 1.0.' },
  'urgent totems iii': { severity: 'warn', replace: 'Urgent Totems II', notePt: 'Urgent Totems III não pode mais ser obtida na 1.0.', noteEn: 'Urgent Totems III can no longer be obtained in 1.0.' },
  'infernal legion iii': { severity: 'warn', replace: 'Infernal Legion II', notePt: 'Infernal Legion III não pode mais ser obtida — use Infernal Legion II.', noteEn: 'Infernal Legion III can no longer be obtained — use Infernal Legion II.' },
  'overabundance iii': { severity: 'warn', replace: 'Overabundance II', notePt: 'Overabundance III não pode mais ser obtida — use Overabundance II.', noteEn: 'Overabundance III can no longer be obtained — use Overabundance II.' },
  'prolonged duration iii': { severity: 'warn', replace: 'Prolonged Duration II', notePt: 'Prolonged Duration III não pode mais ser obtida — use Prolonged Duration II.', noteEn: 'Prolonged Duration III can no longer be obtained — use Prolonged Duration II.' },
};

const RENAMED_SUPPORTS_1_0: Record<string, { now: string; notePt: string; noteEn: string }> = {
  'elemental armament iii': {
    now: 'Elemental Confluence',
    notePt: 'Na 1.0, Elemental Armament III virou Elemental Confluence e bloqueia Ailments (quebra Ignite/Freeze/Shock). Use Elemental Armament II na skill aplicadora.',
    noteEn: 'In 1.0, Elemental Armament III became Elemental Confluence and blocks Ailments (breaks Ignite/Freeze/Shock). Use Elemental Armament II instead.',
  },
  'martial tempo': { now: 'Rapid Attacks II', notePt: 'Renomeada na 1.0 para Rapid Attacks I/II (Tier III removida).', noteEn: 'Renamed in 1.0 to Rapid Attacks I/II (Tier III removed).' },
  'arcane tempo': { now: 'Rapid Casting II', notePt: 'Renomeada na 1.0 para Rapid Casting I/II.', noteEn: 'Renamed in 1.0 to Rapid Casting I/II.' },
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

function checkPatch10SupportStatus(gemName: string): Omit<SupportIssue, 'skillId' | 'skillName' | 'gemName'> | null {
  const exact = normExact(gemName);
  const removed = REMOVED_SUPPORTS_1_0[exact];
  if (removed) {
    return {
      severity: removed.severity,
      titlePt: `Suporte removido na 1.0: ${gemName} → troque por ${removed.replace}`,
      titleEn: `Removed in Patch 1.0: ${gemName} → replace with ${removed.replace}`,
      detailPt: `${removed.notePt} Sugestão 1.0: ${removed.replace}.`,
      detailEn: `${removed.noteEn} Patch 1.0 replacement: ${removed.replace}.`,
    };
  }
  const renamed = RENAMED_SUPPORTS_1_0[exact];
  if (renamed) {
    return {
      severity: 'info',
      titlePt: `Suporte renomeado na 1.0: ${gemName} → ${renamed.now}`,
      titleEn: `Renamed in Patch 1.0: ${gemName} → ${renamed.now}`,
      detailPt: renamed.notePt,
      detailEn: renamed.noteEn,
    };
  }
  return null;
}

function checkGemAntiSynergy(skillName: string, gemName: string): Omit<SupportIssue, 'skillId' | 'skillName' | 'gemName'> | null {
  const sk = skillName.toLowerCase();
  const gm = norm(gemName);

  // 1. Brutality em skills elementais/caos (zera dano elemental!)
  if ((gm === 'brutality' || gm === 'pure brutality') && ELEMENTAL_SKILL_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'critical',
      titlePt: 'Quebra de dano: Brutality em habilidade Elemental',
      titleEn: 'Damage breaker: Brutality on Elemental skill',
      detailPt: `${gemName} reduz ou impede a habilidade de causar dano Elemental/Caos, anulando o dano principal de ${skillName}.`,
      detailEn: `${gemName} halves or prevents Elemental/Chaos damage, breaking ${skillName}'s main damage.`,
    };
  }

  // 2. Elemental Focus / Elemental Confluence (ex-Elemental Armament III) em builds de Ailment / Herald
  if ((gm === 'elemental focus' || gm === 'elemental confluence') && IGNITE_OR_AILMENT_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'critical',
      titlePt: `Quebra de sinergia: ${gemName} bloqueia Ailments`,
      titleEn: `Synergy breaker: ${gemName} blocks Ailments`,
      detailPt: `${gemName} impede causar Ignite/Shock/Freeze. Isso quebra explosões de Herald of Ash/Ice e interações de ailments em ${skillName}.`,
      detailEn: `${gemName} prevents inflicting Ignite/Shock/Freeze, breaking Herald of Ash/Ice explosions and ailment synergies on ${skillName}.`,
    };
  }

  // 3. Suportes exclusivos de Spell em Attack/Grenade
  if (SPELL_ONLY_SUPPORTS.has(gm) && ATTACK_PROJECTILE_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'critical',
      titlePt: 'Incompatível: suporte de Spell em habilidade de Attack',
      titleEn: 'Incompatible: Spell support on Attack skill',
      detailPt: `${gemName} só funciona em Spells. ${skillName} é uma habilidade de Attack e não recebe esse bônus.`,
      detailEn: `${gemName} only supports Spells. ${skillName} is an Attack skill and gains no damage from it.`,
    };
  }

  // 4. Suportes exclusivos de Melee em Projétil / Granada
  if (MELEE_ONLY_SUPPORTS.has(gm) && ATTACK_PROJECTILE_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'critical',
      titlePt: 'Incompatível: suporte Melee em ataque à distância',
      titleEn: 'Incompatible: Melee support on Ranged/Projectile skill',
      detailPt: `${gemName} exige ataques Melee e não se aplica a ${skillName}.`,
      detailEn: `${gemName} requires Melee attacks and does not apply to ${skillName}.`,
    };
  }

  // 5. Suportes de Minion em skill que não invoca lacaios
  if (MINION_ONLY_SUPPORTS.has(gm) && !sk.includes('minion') && !sk.includes('skeleton') && !sk.includes('zombie') && !sk.includes('spectre') && !sk.includes('raging')) {
    return {
      severity: 'critical',
      titlePt: 'Incompatível: suporte de Minion',
      titleEn: 'Incompatible: Minion support',
      detailPt: `${gemName} afeta apenas Minions e não aumenta o dano de ${skillName}.`,
      detailEn: `${gemName} only affects Minions and provides no benefit to ${skillName}.`,
    };
  }

  // 6. Controlled Destruction em builds ou skills que escalam crítico
  if (gm === 'controlled destruction' && ATTACK_PROJECTILE_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'warn',
      titlePt: 'Atenção: penalidade severa de Crítico',
      titleEn: 'Warning: severe Critical Strike penalty',
      detailPt: `${gemName} reduz drasticamente a chance de Crítico e é voltado para Spells, podendo reduzir seu DPS.`,
      detailEn: `${gemName} severely reduces Critical Strike chance and is meant for Spells.`,
    };
  }

  // 7. Swift Affliction em granadas de Hit direto (fora de Gas Grenade / Herald of Ash)
  if (gm === 'swift affliction' && HIT_ONLY_OR_NON_DOT_SKILLS.some((h) => sk.includes(h))) {
    return {
      severity: 'warn',
      titlePt: 'Possível perda de dano: Swift Affliction em skill de Hit',
      titleEn: 'Potential DPS loss: Swift Affliction on Hit skill',
      detailPt: `${gemName} escala dano por tempo (DoT) e reduz duração. Em ${skillName}, prefira suportes de dano de Hit/Área/Projétil.`,
      detailEn: `${gemName} scales Damage over Time and reduces duration. On ${skillName}, prefer Hit/Area/Projectile supports.`,
    };
  }

  // 8. Concentrated Area em skills de utilidade/exposição
  if (gm === 'concentrated area' && UTILITY_NO_DMG_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'warn',
      titlePt: 'Área reduzida em habilidade de utilidade',
      titleEn: 'Reduced area on utility skill',
      detailPt: `${gemName} diminui a área de ${skillName}, dificultando aplicar Exposure/Blind nos inimigos.`,
      detailEn: `${gemName} shrinks the area of ${skillName}, making it harder to apply Exposure/Blind.`,
    };
  }

  // 9. Suportes de Caos/Veneno em skill puramente Elemental/Fogo
  if ((gm.includes('void manipulation') || gm.includes('deadly poison') || gm.includes('envenom')) && (sk.includes('explosive') || sk.includes('flash') || sk.includes('oil'))) {
    return {
      severity: 'warn',
      titlePt: 'Baixa sinergia: suporte de Caos/Poison',
      titleEn: 'Low synergy: Chaos/Poison support',
      detailPt: `${gemName} não escala o dano principal de Fogo/Físico de ${skillName} (a menos que você converta todo o dano para Caos).`,
      detailEn: `${gemName} does not scale ${skillName}'s Fire/Physical hit damage unless fully converted to Chaos.`,
    };
  }

  return null;
}

export function extractGearProfile(equippedItems: Record<string, ParsedItem | undefined>): GearDamageProfile {
  const elementalSources: string[] = [];
  const chaosSources: string[] = [];
  const ailmentSources: string[] = [];
  let rangedWeapon: string | undefined;
  let casterWeapon: string | undefined;

  for (const [slotKey, item] of Object.entries(equippedItems)) {
    if (!item) continue;
    const label = item.name || item.base || slotKey;
    const cls = item.itemClass.toLowerCase();
    if (slotKey.startsWith('Weapon1')) {
      if (cls.includes('crossbow') || cls.includes('bow')) rangedWeapon = `${label} (${item.itemClass})`;
      if (cls.includes('wand') || cls.includes('staff') || cls.includes('sceptre')) casterWeapon = `${label} (${item.itemClass})`;
    }
    for (const p of item.properties) {
      const pl = p.label.toLowerCase();
      if (pl.includes('elemental damage') || pl.includes('fire damage') || pl.includes('cold damage') || pl.includes('lightning damage')) {
        elementalSources.push(`${label}: ${p.label} ${p.value}`);
      } else if (pl.includes('chaos damage')) {
        chaosSources.push(`${label}: ${p.label} ${p.value}`);
      }
    }
    for (const m of item.mods) {
      for (const line of m.lines) {
        const txt = line.map((p) => p.text ?? p.shown ?? (p.value !== undefined ? String(p.value) : '')).join('').trim();
        const low = txt.toLowerCase();
        if (/fire damage|cold damage|lightning damage|elemental damage/.test(low) && !/resistance/.test(low)) {
          elementalSources.push(`${label}: ${txt}`);
        }
        if (/chaos damage/.test(low) && !/resistance/.test(low)) {
          chaosSources.push(`${label}: ${txt}`);
        }
        if (/ignite|shock|chill|freeze|elemental ailment/.test(low) && !/avoid|reduced.*on you/.test(low)) {
          ailmentSources.push(`${label}: ${txt}`);
        }
      }
    }
  }
  return { elementalSources, chaosSources, ailmentSources, rangedWeapon, casterWeapon };
}

function checkGearAntiSynergy(skillName: string, gemName: string, gear: GearDamageProfile): Omit<SupportIssue, 'skillId' | 'skillName' | 'gemName'> | null {
  const gm = norm(gemName);

  if ((gm === 'brutality' || gm === 'pure brutality') && (gear.elementalSources.length || gear.chaosSources.length)) {
    const sample = [...gear.elementalSources, ...gear.chaosSources].slice(0, 2).join(' | ');
    return {
      severity: 'critical',
      titlePt: `PERIGO: ${gemName} reduz/remove o dano elemental/caos do seu equipamento!`,
      titleEn: `DANGER: ${gemName} halves/removes elemental/chaos damage from your equipped gear!`,
      detailPt: `Seu equipamento atual possui dano Elemental/Caos (${sample}). A gema ${gemName} reduz severamente ou zera esse dano em ${skillName}.`,
      detailEn: `Your equipped gear deals Elemental/Chaos damage (${sample}). ${gemName} severely reduces or removes it on ${skillName}.`,
    };
  }

  if ((gm === 'elemental focus' || gm === 'elemental confluence') && gear.ailmentSources.length) {
    const sample = gear.ailmentSources.slice(0, 2).join(' | ');
    return {
      severity: 'critical',
      titlePt: `PERIGO: ${gemName} anula bônus de Ailment do equipamento`,
      titleEn: `DANGER: ${gemName} negates Ailment scaling on your gear`,
      detailPt: `Seu equipamento possui sinergia de Ailments (${sample}), mas ${gemName} impede causar Ignite/Shock/Freeze em ${skillName}.`,
      detailEn: `Your equipped gear scales Ailments (${sample}), but ${gemName} prevents inflicting Ignite/Shock/Freeze on ${skillName}.`,
    };
  }

  if (MELEE_ONLY_SUPPORTS.has(gm) && gear.rangedWeapon) {
    return {
      severity: 'critical',
      titlePt: `Incompatível com arma equipada: ${gear.rangedWeapon}`,
      titleEn: `Incompatible with equipped weapon: ${gear.rangedWeapon}`,
      detailPt: `${gemName} exige ataque Melee e não funciona com sua arma à distância (${gear.rangedWeapon}).`,
      detailEn: `${gemName} requires Melee attacks and does not work with your ranged weapon (${gear.rangedWeapon}).`,
    };
  }

  return null;
}

/**
 * Analisa a alocação atual de habilidades e gemas de suporte contra o guia `.build` e o equipamento real,
 * detectando gemas removidas/renomeadas na 1.0, faltantes, nível insuficiente, duplicatas e gemas que quebram o dano.
 */
export function validateSkillSetup(
  skills: ParsedBuildSkill[],
  allocatedBySkill: Record<string, string[]>,
  ascendancyId: string,
  playerLevel: number | null,
  gemsList: GemInfo[] = [],
  equippedItems: Record<string, ParsedItem | undefined> = {},
): BuildValidationReport {
  const issues: SupportIssue[] = [];
  const groups: SkillGroupStatus[] = [];
  const supportUsage = new Map<string, string[]>();
  const gearProfile = extractGearProfile(equippedItems);

  let totalExpectedSupports = 0;
  let totalAllocatedExpected = 0;
  let str = 0;
  let dex = 0;
  let int = 0;

  const isGemling = ascendancyId === 'Mercenary3' || ascendancyId.toLowerCase().includes('gemling');

  for (const sk of skills) {
    const expectedNames = sk.supports.map((s) => s.name);
    const allocated = allocatedBySkill[sk.id] ?? expectedNames;
    const allocatedLower = new Set(allocated.map((a) => a.toLowerCase()));
    const expectedLower = new Set(expectedNames.map((e) => e.toLowerCase()));

    const missingSupports = expectedNames.filter((e) => !allocatedLower.has(e.toLowerCase()));
    const extraSupports = allocated.filter((a) => !expectedLower.has(a.toLowerCase()));

    totalExpectedSupports += expectedNames.length;
    totalAllocatedExpected += expectedNames.length - missingSupports.length;

    const levelBlocked = playerLevel !== null && sk.levelInterval !== undefined && playerLevel < sk.levelInterval[0];
    const groupIssues: SupportIssue[] = [];

    if (levelBlocked && sk.levelInterval) {
      groupIssues.push({
        severity: 'info',
        skillId: sk.id,
        skillName: sk.name,
        titlePt: `Disponível no nível ${sk.levelInterval[0]}`,
        titleEn: `Unlocks at level ${sk.levelInterval[0]}`,
        detailPt: `Seu personagem está no nível ${playerLevel}; ${sk.name} entra na build a partir do nível ${sk.levelInterval[0]}.`,
        detailEn: `Your character is level ${playerLevel}; ${sk.name} enters the build at level ${sk.levelInterval[0]}.`,
      });
    }

    if (sk.attr === 'str') str++;
    else if (sk.attr === 'dex') dex++;
    else if (sk.attr === 'int') int++;

    for (const supName of allocated) {
      const key = supName.toLowerCase();
      const list = supportUsage.get(key) ?? [];
      list.push(sk.name);
      supportUsage.set(key, list);

      const gInfo = gemsList.find((g) => g.name.toLowerCase() === key);
      if (gInfo) {
        if (gInfo.attr === 'str') str++;
        else if (gInfo.attr === 'dex') dex++;
        else if (gInfo.attr === 'int') int++;
      }

      const patch10Status = checkPatch10SupportStatus(supName);
      if (patch10Status) {
        groupIssues.push({
          ...patch10Status,
          skillId: sk.id,
          skillName: sk.name,
          gemName: supName,
        });
      }

      const gearAnti = checkGearAntiSynergy(sk.name, supName, gearProfile);
      const anti = gearAnti ?? checkGemAntiSynergy(sk.name, supName);
      if (anti) {
        groupIssues.push({
          ...anti,
          skillId: sk.id,
          skillName: sk.name,
          gemName: supName,
        });
      }
    }

    if (missingSupports.length > 0 && !levelBlocked) {
      groupIssues.push({
        severity: 'warn',
        skillId: sk.id,
        skillName: sk.name,
        titlePt: `${missingSupports.length} suporte(s) faltando em ${sk.name}`,
        titleEn: `${missingSupports.length} missing support(s) on ${sk.name}`,
        detailPt: `Faltam: ${missingSupports.join(', ')}.`,
        detailEn: `Missing: ${missingSupports.join(', ')}.`,
      });
    }

    issues.push(...groupIssues);
    groups.push({
      skill: sk,
      allocatedSupports: allocated,
      missingSupports,
      extraSupports,
      levelBlocked,
      issues: groupIssues,
    });
  }

  // Verifica suportes repetidos entre grupos diferentes
  for (const [supKey, usedIn] of supportUsage.entries()) {
    if (usedIn.length > 1) {
      const displayName = supKey.replace(/\b\w/g, (c) => c.toUpperCase());
      issues.push({
        severity: isGemling ? 'info' : 'warn',
        skillId: 'global',
        skillName: usedIn.join(' · '),
        gemName: displayName,
        titlePt: isGemling
          ? `Suporte repetido (${usedIn.length}x): ${displayName} — válido no Gemling`
          : `Suporte repetido (${usedIn.length}x): ${displayName}`,
        titleEn: isGemling
          ? `Duplicate support (${usedIn.length}x): ${displayName} — allowed on Gemling`
          : `Duplicate support (${usedIn.length}x): ${displayName}`,
        detailPt: isGemling
          ? `Usado em: ${usedIn.join(', ')}. Certifique-se de ter alocado o nó de ascendência do Gemling que permite suportes repetidos.`
          : `Usado em: ${usedIn.join(', ')}. No PoE 2, cada gema de suporte normalmente só pode ser equipada uma vez por personagem.`,
        detailEn: isGemling
          ? `Used in: ${usedIn.join(', ')}. Make sure your Gemling ascendancy node allowing duplicate supports is allocated.`
          : `Used in: ${usedIn.join(', ')}. In PoE 2, each support gem can normally only be equipped once per character.`,
      });
    }
  }

  return {
    groups,
    issues,
    criticalCount: issues.filter((i) => i.severity === 'critical').length,
    warnCount: issues.filter((i) => i.severity === 'warn').length,
    infoCount: issues.filter((i) => i.severity === 'info').length,
    totalExpectedSupports,
    totalAllocatedExpected,
    attrTotals: { str, dex, int },
  };
}
