import type { GemInfo } from '../models';

/** Formato nativo de build exportado/importado pelo Path of Exile 2 (.build). */
export interface PoE2BuildSlot {
  additional_text?: string;
  inventory_id: string;
  level_interval?: [number, number];
  slot_x?: number;
  slot_y?: number;
}

export interface PoE2BuildSupportSkill {
  id: string;
  level_interval?: [number, number];
}

export interface PoE2BuildSkill {
  id: string;
  level_interval?: [number, number];
  support_skills?: PoE2BuildSupportSkill[];
}

export interface PoE2BuildPassive {
  id: string;
}

export interface PoE2BuildFile {
  name: string;
  author?: string;
  link?: string;
  ascendancy?: string;
  inventory_slots?: PoE2BuildSlot[];
  passives?: PoE2BuildPassive[];
  skills?: PoE2BuildSkill[];
}

export type DefenseType = 'any' | 'armour' | 'evasion' | 'es';
export type AffixKind = 'prefix' | 'suffix' | 'any';

export interface AffixTarget {
  text: string;
  kind: AffixKind;
}

export interface ParsedBuildSlot {
  key: string;
  inventoryId: string;
  slotX: number;
  slotY: number;
  baseName: string;
  targetMods: string[];
  defenseType?: DefenseType;
  affixTargets?: AffixTarget[];
  levelInterval: [number, number];
  rawText: string;
}

export interface ParsedBuildGem {
  id: string;
  name: string;
  kind: 'skill' | 'support' | 'spirit';
  attr: 'str' | 'dex' | 'int' | 'none';
  tier?: number;
  levelInterval?: [number, number];
}

export interface ParsedBuildSkill {
  id: string;
  name: string;
  kind: 'skill' | 'spirit';
  attr: 'str' | 'dex' | 'int' | 'none';
  levelInterval?: [number, number];
  supports: ParsedBuildGem[];
}

export interface ParsedBuildGuide {
  id: string;
  name: string;
  author: string;
  link: string;
  ascendancyId: string;
  className: string;
  ascendancyName: string;
  slots: ParsedBuildSlot[];
  skills: ParsedBuildSkill[];
  passives: string[];
  ascendancyNodes: string[];
  keystones: string[];
  jewelSlots: number;
}

const ASCENDANCY_MAP: Record<string, { cls: string; asc: string }> = {
  Mercenary1: { cls: 'Mercenary', asc: 'Tactician' },
  Mercenary2: { cls: 'Mercenary', asc: 'Witchhunter' },
  Mercenary3: { cls: 'Mercenary', asc: 'Gemling Legionnaire' },
  Ranger1: { cls: 'Ranger', asc: 'Deadeye' },
  Ranger2: { cls: 'Ranger', asc: 'Pathfinder' },
  Ranger3: { cls: 'Ranger', asc: 'Pathfinder' },
  Witch1: { cls: 'Witch', asc: 'Infernalist' },
  Witch2: { cls: 'Witch', asc: 'Blood Mage' },
  Witch3: { cls: 'Witch', asc: 'Lich' },
  Witch3b: { cls: 'Witch', asc: 'Abyssal Lich' },
  Witch4: { cls: 'Witch', asc: 'Abyssal Lich' },
  Sorceress1: { cls: 'Sorceress', asc: 'Stormweaver' },
  Sorceress2: { cls: 'Sorceress', asc: 'Chronomancer' },
  Sorceress3: { cls: 'Sorceress', asc: 'Disciple of Varashta' },
  Warrior1: { cls: 'Warrior', asc: 'Titan' },
  Warrior2: { cls: 'Warrior', asc: 'Warbringer' },
  Warrior3: { cls: 'Warrior', asc: 'Smith of Kitava' },
  Monk1: { cls: 'Monk', asc: 'Martial Artist' },
  Monk2: { cls: 'Monk', asc: 'Invoker' },
  Monk3: { cls: 'Monk', asc: 'Acolyte of Chayula' },
  Huntress1: { cls: 'Huntress', asc: 'Amazon' },
  Huntress2: { cls: 'Huntress', asc: 'Spirit Walker' },
  Huntress3: { cls: 'Huntress', asc: 'Ritualist' },
  Duelist1: { cls: 'Duelist', asc: 'Master at Arms' },
  Duelist2: { cls: 'Duelist', asc: 'Knight' },
  Shadow1: { cls: 'Shadow', asc: 'Assassin' },
  Shadow2: { cls: 'Shadow', asc: 'Infiltrator' },
  Druid1: { cls: 'Druid', asc: 'Oracle' },
  Druid2: { cls: 'Druid', asc: 'Shaman' },
};

/** Mapeamentos exatos de Metadata leaf -> nome oficial da 1.0 (para gemas que mudaram de nome no Tier específico). */
const EXACT_GEM_ID_ALIASES: Record<string, string> = {
  PrimalArmamentThree: 'Elemental Confluence',
  BrutalityThree: 'Pure Brutality',
  EternalFlameThree: 'Inferno',
  AcceleratedGrowthTwo: 'Malignant Growth',
  MartialTempoThree: 'Frantic Rapid Attacks',
  AccelerationThree: 'Ballistics',
  InevitableCriticalTwo: 'Avowed Inexorable Critical',
  ColdPenetration: 'Cold Penetration',
  FirePenetration: 'Fire Penetration',
  LightningPenetration: 'Lightning Penetration',
};

/** Renomeações conhecidas entre Metadata IDs internos do PoE2 e os nomes atuais das gemas (Patch 1.0). */
const GEM_ID_ALIASES: Record<string, string> = {
  Scattershot: 'Multishot',
  PrimalArmament: 'Elemental Armament',
  ConcentratedEffect: 'Concentrated Area',
  MagnifiedEffect: 'Magnified Area',
  Expedite: 'Short Fuse',
  Suffuse: 'Encroaching Ground',
  Overpower: 'Stun',
  MirageArcher: 'Projected Mirage',
  Persistence: 'Prolonged Duration',
  Ingenuity: 'Cooldown Recovery',
  StripAway: 'Potent Exposure',
  MartialTempo: 'Rapid Attacks',
  ArcaneTempo: 'Rapid Casting',
  Ambush: 'Find Weakness',
  Blind: 'Surprise Attack',
  Rupture: 'Compound Fracture',
  Overcharge: 'Overamplification',
  Deceleration: 'Heavy Projectiles',
  Acceleration: 'Projectile Acceleration',
  CoursingCurrent: 'Shock Conduction',
  Domain: 'Persistent Ground',
  Envenom: 'Poison',
  Lacerate: 'Bleed',
  Splinter: 'Armour Break',
  InevitableCritical: 'Inexorable Critical',
  AscendancyVirtuousBarrier: 'Virtuous Barrier',
};

const ROMAN_SUFFIX: Record<string, string> = {
  One: ' I',
  Two: ' II',
  Three: ' III',
  Four: ' IV',
};

function splitCamel(s: string): string {
  return s
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\bOf\b/g, 'of')
    .replace(/\bThe\b/g, 'the')
    .replace(/\bAnd\b/g, 'and')
    .trim();
}

export function gemNameFromId(id: string): { name: string; isSupport: boolean } {
  const leaf = id.split('/').pop() ?? id;
  const isSupport = leaf.startsWith('SupportGem');
  let core = leaf.replace(/^(SkillGem|SupportGem)/, '');

  if (EXACT_GEM_ID_ALIASES[core]) {
    return { name: EXACT_GEM_ID_ALIASES[core], isSupport };
  }

  let tierSuffix = '';
  for (const [word, roman] of Object.entries(ROMAN_SUFFIX)) {
    if (core.endsWith(word) && core.length > word.length) {
      core = core.slice(0, -word.length);
      tierSuffix = roman;
      break;
    }
  }

  const aliased = GEM_ID_ALIASES[core];
  const baseName = aliased ?? splitCamel(core);
  return { name: `${baseName}${tierSuffix}`.trim(), isSupport };
}

function lookupGem(name: string, isSupport: boolean, gemsList: GemInfo[]): GemInfo | undefined {
  const target = name.toLowerCase();
  const exact = gemsList.find((g) => g.name.toLowerCase() === target);
  if (exact) return exact;
  // Tenta sem o sufixo romano caso gems.json tenha apenas a gema base.
  const withoutRoman = target.replace(/\s+(i|ii|iii|iv)$/, '');
  return gemsList.find((g) => g.name.toLowerCase() === withoutRoman && (isSupport ? g.type === 'support' : g.type !== 'support'));
}

export function parseSlotText(raw: string): { baseName: string; targetMods: string[] } {
  const lines = raw
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { baseName: '', targetMods: [] };
  const baseName = lines[0];
  const targetMods = lines.slice(1).map((l) => l.replace(/^\d+\.\s*/, '').trim()).filter(Boolean);
  return { baseName, targetMods };
}

export function parseBuildFile(raw: unknown, gemsList: GemInfo[] = [], customId?: string): ParsedBuildGuide | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<PoE2BuildFile>;
  if (typeof data.name !== 'string' || !data.name.trim()) return null;
  if (!Array.isArray(data.inventory_slots) && !Array.isArray(data.skills)) return null;

  const ascInfo = data.ascendancy ? ASCENDANCY_MAP[data.ascendancy] : undefined;
  const slots: ParsedBuildSlot[] = (Array.isArray(data.inventory_slots) ? data.inventory_slots : []).map((s, idx) => {
    const rawText = typeof s.additional_text === 'string' ? s.additional_text : '';
    const { baseName, targetMods } = parseSlotText(rawText);
    const sx = typeof s.slot_x === 'number' ? s.slot_x : 0;
    const sy = typeof s.slot_y === 'number' ? s.slot_y : 0;
    const inv = typeof s.inventory_id === 'string' ? s.inventory_id : `Slot${idx}`;
    const interval: [number, number] =
      Array.isArray(s.level_interval) && s.level_interval.length === 2
        ? [Number(s.level_interval[0]) || 1, Number(s.level_interval[1]) || 100]
        : [1, 100];
    return {
      key: `${inv}:${sx}:${sy}`,
      inventoryId: inv,
      slotX: sx,
      slotY: sy,
      baseName,
      targetMods,
      levelInterval: interval,
      rawText,
    };
  });

  const skills: ParsedBuildSkill[] = (Array.isArray(data.skills) ? data.skills : []).map((sk) => {
    const { name } = gemNameFromId(sk.id);
    const info = lookupGem(name, false, gemsList);
    const supports: ParsedBuildGem[] = (Array.isArray(sk.support_skills) ? sk.support_skills : []).map((sup) => {
      const supParsed = gemNameFromId(sup.id);
      const supInfo = lookupGem(supParsed.name, supParsed.isSupport, gemsList);
      return {
        id: sup.id,
        name: supParsed.name,
        kind: supParsed.isSupport ? 'support' : supInfo?.type === 'spirit' ? 'spirit' : 'skill',
        attr: supInfo?.attr ?? 'none',
        tier: supInfo?.tier,
        levelInterval: sup.level_interval,
      };
    });
    return {
      id: sk.id,
      name,
      kind: info?.type === 'spirit' ? 'spirit' : 'skill',
      attr: info?.attr ?? 'none',
      levelInterval: sk.level_interval,
      supports,
    };
  });

  const passives = (Array.isArray(data.passives) ? data.passives : []).map((p) => p.id).filter(Boolean);
  const uniquePassives = [...new Set(passives)];
  const ascendancyNodes = uniquePassives.filter((p) => p.startsWith('Ascendancy'));
  const keystones = uniquePassives
    .filter((p) => p.startsWith('passive_keystone_'))
    .map((p) => splitCamel(p.replace(/^passive_keystone_/, '').replace(/_+$/, '').replace(/_/g, ' ')));
  const jewelSlots = uniquePassives.filter((p) => p.startsWith('jewel_slot')).length;

  const slug = data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  return {
    id: customId ?? `${slug || 'build'}-${Date.now().toString(36)}`,
    name: data.name.trim(),
    author: typeof data.author === 'string' ? data.author.trim() : '',
    link: typeof data.link === 'string' && /^https:\/\//.test(data.link) ? data.link : '',
    ascendancyId: data.ascendancy ?? '',
    className: ascInfo?.cls ?? '',
    ascendancyName: ascInfo?.asc ?? (data.ascendancy ?? ''),
    slots,
    skills,
    passives: uniquePassives,
    ascendancyNodes,
    keystones,
    jewelSlots,
  };
}

/** Build de exemplo incluída para teste rápido (formato nativo .build do PoE 2). */
export const SAMPLE_GRENADES_BUILD: PoE2BuildFile = {
  author: 'DEADRABB1T',
  link: 'https://mobalytics.gg/poe-2/builds/deadrabbit-grenades-gemling-league-starter',
  ascendancy: 'Mercenary3',
  name: 'Early Endgame - [0.5.5] Grenades Gemling',
  inventory_slots: [
    {
      additional_text: 'Trarthan Cannon\n1. 110% increased Physical Damage\n2. Adds 13 to 23 Physical Damage\n3. +3 to Level of all Projectile Skills',
      inventory_id: 'Weapon1',
      level_interval: [65, 100],
      slot_x: 0,
      slot_y: 0,
    },
    {
      additional_text: 'Gladiatorial Helm\n1. +85 to maximum Life\n2. +31% to Fire Resistance\n3. +26% to Cold Resistance\n4. +23% of Armour also applies to Chaos Damage',
      inventory_id: 'Helm1',
      level_interval: [80, 100],
      slot_x: 0,
      slot_y: 0,
    },
    {
      additional_text: 'Ornate Plate\n1. +150 to maximum Life\n2. +31% to Fire Resistance\n3. +36% to Cold Resistance\n4. +14% of Armour also applies to Elemental Damage\n5. +222 to Armour',
      inventory_id: 'BodyArmour1',
      level_interval: [70, 100],
      slot_x: 0,
      slot_y: 0,
    },
    {
      additional_text: 'Ancient Mitts\n1. +120 to maximum Life\n2. Adds 1 to 157 Lightning Damage\n3. 7% increased Attack Speed\n4. +14% of Armour also applies to Elemental Damage',
      inventory_id: 'Gloves1',
      level_interval: [54, 100],
      slot_x: 0,
      slot_y: 0,
    },
    {
      additional_text: 'Bulwark Greaves\n1. +120 to maximum Life\n2. 35% increased Movement Speed\n3. +38% of Armour also applies to Elemental Damage',
      inventory_id: 'Boots1',
      level_interval: [65, 100],
      slot_x: 0,
      slot_y: 0,
    },
    {
      additional_text: 'Solar Amulet\n1. +60 to maximum Life\n2. +2 to Level of all Projectile Skills',
      inventory_id: 'Amulet1',
      level_interval: [30, 100],
      slot_x: 0,
      slot_y: 0,
    },
    {
      additional_text: 'Plate Belt\n1. +150 to maximum Life\n2. +21% to Fire Resistance\n3. +6% to Cold Resistance\n4. +26% to Lightning Resistance\n5. +268 to Armour',
      inventory_id: 'Belt1',
      level_interval: [24, 100],
      slot_x: 0,
      slot_y: 0,
    },
    {
      additional_text: 'Ruby Ring\n1. +9% to all Elemental Resistances\n2. +150 to maximum Life\n3. Adds 1 to 48 Lightning damage to Attacks',
      inventory_id: 'Ring1',
      level_interval: [8, 100],
      slot_x: 0,
      slot_y: 0,
    },
    {
      additional_text: 'Amethyst Ring\n1. +12% to all Elemental Resistances\n2. +175 to maximum Life\n3. Adds 20 to 33 Fire damage to Attacks',
      inventory_id: 'Ring2',
      level_interval: [20, 100],
      slot_x: 0,
      slot_y: 0,
    },
    { additional_text: 'Ultimate Life Flask', inventory_id: 'Flask1', level_interval: [60, 100], slot_x: 0, slot_y: 0 },
    { additional_text: 'Ultimate Mana Flask', inventory_id: 'Flask1', level_interval: [60, 100], slot_x: 1, slot_y: 0 },
    { additional_text: 'Stone Charm', inventory_id: 'Charm1', level_interval: [8, 100], slot_x: 0, slot_y: 0 },
    { additional_text: 'Silver Charm', inventory_id: 'Charm1', level_interval: [10, 100], slot_x: 1, slot_y: 0 },
    { additional_text: 'Thawing Charm', inventory_id: 'Charm1', level_interval: [12, 100], slot_x: 2, slot_y: 0 },
  ],
  passives: [
    { id: 'projectiles18' }, { id: 'projectiles19' }, { id: 'projectiles20' }, { id: 'projectiles21_' },
    { id: 'duelist_mercenary_notable2' }, { id: 'grenades8' }, { id: 'grenades2' }, { id: 'grenades6' },
    { id: 'grenades7' }, { id: 'grenades10' }, { id: 'grenades3' }, { id: 'grenades11' },
    { id: 'jewel_slot1975' }, { id: 'crossbow1' }, { id: 'crossbow9' }, { id: 'crossbow10' },
    { id: 'grenades19' }, { id: 'grenades20' }, { id: 'grenades21' }, { id: 'grenades28' },
    { id: 'duelist_mercenary_notable1' }, { id: 'grenades16' }, { id: 'grenades17' }, { id: 'grenades18' },
    { id: 'jewel_slot1974' }, { id: 'passive_keystone_iron_reflexes_' },
    { id: 'AscendancyMercenary3Start' }, { id: 'AscendancyMercenary3Small1' }, { id: 'AscendancyMercenary3Notable1_' },
    { id: 'AscendancyMercenary3Small4' }, { id: 'AscendancyMercenary3Notable4' }, { id: 'AscendancyMercenary3Small2' },
    { id: 'AscendancyMercenary3Notable2' }, { id: 'AscendancyMercenary3Notable2_2_' },
    { id: 'AscendancyMercenary3Small7_' }, { id: 'AscendancyMercenary3Notable3' },
  ],
  skills: [
    {
      id: 'Metadata/Items/Gem/SkillGemExplosiveGrenade',
      support_skills: [
        { id: 'Metadata/Items/Gems/SupportGemScattershotTwo' },
        { id: 'Metadata/Items/Gems/SupportGemPrimalArmamentTwo' },
        { id: 'Metadata/Items/Gem/SupportGemDeliberation' },
        { id: 'Metadata/Items/Gem/SupportGemExpedite' },
        { id: 'Metadata/Items/Gem/SupportGemPayload' },
      ],
    },
    {
      id: 'Metadata/Items/Gem/SkillGemClusterGrenade',
      level_interval: [52, 100],
      support_skills: [
        { id: 'Metadata/Items/Gems/SupportGemScattershotTwo' },
        { id: 'Metadata/Items/Gems/SupportGemDeliberation' },
        { id: 'Metadata/Items/Gems/SupportGemConcentratedEffect' },
        { id: 'Metadata/Items/Gem/SupportGemPayload' },
      ],
    },
    {
      id: 'Metadata/Items/Gem/SkillGemOilGrenade',
      level_interval: [31, 100],
      support_skills: [
        { id: 'Metadata/Items/Gem/SupportGemStripAway' },
        { id: 'Metadata/Items/Gem/SupportGemDomain' },
        { id: 'Metadata/Items/Gem/SupportGemSuffuse' },
        { id: 'Metadata/Items/Gems/SupportGemPersistenceTwo' },
      ],
    },
    {
      id: 'Metadata/Items/Gem/SkillGemFlashGrenade',
      level_interval: [6, 100],
      support_skills: [
        { id: 'Metadata/Items/Gems/SupportGemScattershotTwo' },
        { id: 'Metadata/Items/Gems/SupportGemOverpowerTwo' },
        { id: 'Metadata/Items/Gems/SupportGemMagnifiedEffectTwo' },
      ],
    },
    {
      id: 'Metadata/Items/Gem/SkillGemGasGrenade',
      level_interval: [14, 100],
      support_skills: [
        { id: 'Metadata/Items/Gems/SupportGemScattershotTwo' },
        { id: 'Metadata/Items/Gems/SupportGemPrimalArmamentTwo' },
        { id: 'Metadata/Items/Gems/SupportGemDeliberation' },
      ],
    },
    {
      id: 'Metadata/Items/Gem/SkillGemHeraldOfAsh',
      level_interval: [10, 100],
      support_skills: [
        { id: 'Metadata/Items/Gems/SupportGemMagnifiedEffectTwo' },
        { id: 'Metadata/Items/Gems/SupportGemSwiftAfflictionTwo' },
      ],
    },
    {
      id: 'Metadata/Items/Gem/SkillGemMirageArcher',
      level_interval: [26, 100],
      support_skills: [
        { id: 'Metadata/Items/Gem/SkillGemClusterGrenade', level_interval: [52, 100] },
        { id: 'Metadata/Items/Gems/SupportGemScattershotTwo' },
        { id: 'Metadata/Items/Gems/SupportGemIngenuityTwo' },
        { id: 'Metadata/Items/Gem/SupportGemExpedite' },
      ],
    },
    { id: 'Metadata/Items/Gem/SkillGemAscendancyVirtuousBarrier' },
  ],
};

const DEFAULT_EMPTY_SLOTS = ['Weapon1', 'Offhand1', 'Helm1', 'BodyArmour1', 'Gloves1', 'Boots1', 'Amulet1', 'Belt1', 'Ring1', 'Ring2'];

export function createEmptyBuildProfile(name: string): PoE2BuildFile {
  return {
    name: name.trim() || 'Minha Build',
    author: '',
    ascendancy: '',
    inventory_slots: DEFAULT_EMPTY_SLOTS.map((inventory_id) => ({
      inventory_id,
      additional_text: '',
      level_interval: [1, 100],
      slot_x: 0,
      slot_y: 0,
    })),
    skills: [],
    passives: [],
  };
}

export function createSkillFromGemName(name: string, gemsList: GemInfo[] = []): ParsedBuildSkill {
  const clean = name.trim();
  const info = lookupGem(clean, false, gemsList);
  const slug = clean.replace(/[^a-zA-Z0-9]+/g, '');
  return {
    id: `Custom/Skill/${slug || Date.now()}`,
    name: clean,
    kind: info?.type === 'spirit' ? 'spirit' : 'skill',
    attr: info?.attr ?? 'none',
    supports: [],
  };
}

