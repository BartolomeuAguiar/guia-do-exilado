import type { FollowItem } from '../../../../../ipc/models';
import { parseItem } from '../../../parser/item-parser';
import { createStatFilters } from '../../price-check/filters/create-stat-filters';
import type { Listing, PricePlan, StatFilter } from '../../price-check/filters/interfaces';
import { CLASS_TO_CATEGORY } from '../../price-check/filters/item-classes';
import { createBasePlan, createItemPlan } from '../../price-check/filters/create-item-filters';
import { buildSearchQuery, searchSiteUrl } from '../../price-check/trade/pathofexile-trade';
import type { PriceDataService } from '../../price-check/trade/price-data.service';
import { cleanMarkup, type TradeItem } from '../../price-check/trade/price-tip';

export type StatMatcher = Pick<PriceDataService, 'matchStat' | 'optionStat' | 'statId' | 'localOf' | 'uniquesOf' | 'hasType'>;

export interface RecommendedTradeOpts {
  league?: string;
  listing?: Listing;
  matchBase?: boolean;
  rangePct?: number;
  maxPrice?: number | null;
  currency?: string;
  enabledKeys?: ReadonlySet<string> | null;
  minOverrides?: Readonly<Record<string, number | null>>;
}

export interface RecommendedTradePlan {
  itemClass: string;
  category: string | null;
  plan: PricePlan;
  stats: StatFilter[];
  unmatchedMods: string[];
  queryBody: unknown;
  siteUrl: string;
}

const WEAPON_BASE_CLASS: readonly [RegExp, string][] = [
  [/crossbow/i, 'Crossbows'],
  [/\bbow\b/i, 'Bows'],
  [/quarterstaff/i, 'Quarterstaves'],
  [/\bstaff\b|\bstaves\b/i, 'Staves'],
  [/\bwand\b/i, 'Wands'],
  [/\bsceptre\b/i, 'Sceptres'],
  [/\bspear\b/i, 'Spears'],
  [/\bflail\b/i, 'Flails'],
  [/\bdagger\b|\bknife\b/i, 'Daggers'],
  [/\bclaw\b/i, 'Claws'],
  [/\btalisman\b/i, 'Talismans'],
  [/\btrap\b/i, 'Traps'],
  [/greataxe|two hand axe|poleaxe|broadaxe|halberd|executioner/i, 'Two Hand Axes'],
  [/\baxe\b|\bcleaver\b|\bhatchet\b/i, 'One Hand Axes'],
  [/greatsword|two hand sword|claymore|bastard/i, 'Two Hand Swords'],
  [/\bsword\b|\bblade\b|\brapier\b|\bsabre\b/i, 'One Hand Swords'],
  [/greatmaul|maul|greathammer|two hand mace|warhammer|cultist greathammer|sledgehammer|crumbling maul|temple maul/i, 'Two Hand Maces'],
  [/\bmace\b|\bhammer\b|\bclub\b|\bmorningstar\b|\bmallet\b/i, 'One Hand Maces'],
];

const OFFHAND_BASE_CLASS: readonly [RegExp, string][] = [
  [/quiver/i, 'Quivers'],
  [/focus/i, 'Foci'],
  [/buckler/i, 'Bucklers'],
  [/targe/i, 'Targes'],
  [/crest shield/i, 'Crest Shields'],
  [/tower shield/i, 'Tower Shields'],
  [/shield/i, 'Shields'],
];

const SLOT_DEFAULT_CLASS: Record<string, string> = {
  helmet: 'Helmets',
  body: 'Body Armours',
  gloves: 'Gloves',
  boots: 'Boots',
  amulet: 'Amulets',
  ring: 'Rings',
  ring1: 'Rings',
  ring2: 'Rings',
  ring3: 'Rings',
  belt: 'Belts',
  charm: 'Charms',
};

/** Infers the canonical PoE 2 Item Class from a FollowItem's slot and base/name. */
export function inferFollowItemClass(item: { slot: string; base: string; name: string }): string {
  const slot = String(item.slot || '').toLowerCase();
  const baseText = `${item.base || ''} ${item.name || ''}`;
  if (slot.startsWith('ring')) return 'Rings';
  if (slot.startsWith('flask')) return /mana/i.test(baseText) ? 'Mana Flasks' : 'Life Flasks';
  if (slot.startsWith('charm')) return 'Charms';
  if (SLOT_DEFAULT_CLASS[slot]) return SLOT_DEFAULT_CLASS[slot];

  if (slot === 'offhand') {
    for (const [re, cls] of OFFHAND_BASE_CLASS) if (re.test(baseText)) return cls;
    for (const [re, cls] of WEAPON_BASE_CLASS) if (re.test(baseText)) return cls;
    return 'Shields';
  }
  if (slot === 'weapon') {
    for (const [re, cls] of WEAPON_BASE_CLASS) if (re.test(baseText)) return cls;
    return 'Bows';
  }
  for (const [re, cls] of OFFHAND_BASE_CLASS) if (re.test(baseText)) return cls;
  for (const [re, cls] of WEAPON_BASE_CLASS) if (re.test(baseText)) return cls;
  return 'Rings';
}

function capRarity(r: string): string {
  const low = String(r || 'rare').toLowerCase();
  if (low === 'unique') return 'Unique';
  if (low === 'magic') return 'Magic';
  if (low === 'normal') return 'Normal';
  return 'Rare';
}

/** Synthesizes canonical English PoE 2 item clipboard text from a FollowItem so parseItem() and createStatFilters() handle it identically to copied in-game items. */
export function followItemToRawText(item: FollowItem): string {
  const itemClass = inferFollowItemClass(item);
  const rarity = capRarity(item.rarity);
  const lines: string[] = [`Item Class: ${itemClass}`, `Rarity: ${rarity}`];
  if (item.name && item.base && item.name.toLowerCase() !== item.base.toLowerCase()) {
    lines.push(item.name, item.base);
  } else {
    lines.push(item.base || item.name || itemClass);
  }
  const cut = Math.max(0, Math.min(item.implicitCount || 0, (item.mods || []).length));
  const implicits = (item.mods || []).slice(0, cut).filter(Boolean);
  const explicits = (item.mods || []).slice(cut).filter(Boolean);
  // parseItem() starts reading plain mod blocks after the Item Level section.
  lines.push('--------', 'Item Level: 80');
  if (implicits.length) {
    lines.push('--------');
    for (const m of implicits) lines.push(`${m} (implicit)`);
  }
  if (explicits.length) {
    lines.push('--------');
    for (const m of explicits) lines.push(m);
  }
  return lines.join('\n');
}

const FRAME_RARITY: Record<number, string> = { 0: 'Normal', 1: 'Magic', 2: 'Rare', 3: 'Unique' };

function tradeModText(m: string | { description?: string; text?: string }): string {
  const raw = typeof m === 'string' ? m : (m.description || m.text || '');
  return cleanMarkup(raw).trim();
}

/** Converts a fetched official Trade2 API item into canonical PoE 2 item clipboard text so it can be evaluated directly in FollowItemEval / PoB2. */
export function fetchedItemToRawText(it: TradeItem): string {
  const rarity = it.rarity ? capRarity(it.rarity) : (FRAME_RARITY[it.frameType ?? 2] ?? 'Rare');
  const base = it.baseType || it.typeLine || '';
  const name = it.name || '';
  const guessedClass = inferFollowItemClass({ slot: '', base, name });
  const lines: string[] = [`Item Class: ${guessedClass}`, `Rarity: ${rarity}`];
  if (name && base && name.toLowerCase() !== base.toLowerCase()) lines.push(name, base);
  else lines.push(base || name || 'Item');

  const props = (it.properties || [])
    .map((p) => {
      const lbl = cleanMarkup(p.name || '').trim();
      const val = (p.values || []).map((v) => cleanMarkup(String(v?.[0] ?? ''))).filter(Boolean).join(', ');
      return lbl && val ? `${lbl}: ${val}` : '';
    })
    .filter(Boolean);
  if (props.length) {
    lines.push('--------');
    lines.push(...props);
  }
  lines.push('--------', `Item Level: ${it.ilvl || 80}`);
  const addModSection = (arr: TradeItem['explicitMods'], suffix = '') => {
    const clean = (arr || []).map(tradeModText).filter(Boolean);
    if (!clean.length) return;
    lines.push('--------');
    for (const m of clean) lines.push(suffix ? `${m} (${suffix})` : m);
  };
  addModSection(it.enchantMods, 'enchant');
  addModSection(it.runeMods, 'rune');
  addModSection(it.implicitMods, 'implicit');
  const exp: string[] = [
    ...(it.fracturedMods || []).map((m) => `${tradeModText(m)} (fractured)`),
    ...(it.desecratedMods || []).map((m) => `${tradeModText(m)} (desecrated)`),
    ...(it.explicitMods || []).map(tradeModText),
    ...(it.craftedMods || []).map((m) => `${tradeModText(m)} (crafted)`),
  ].filter((x) => x && !x.startsWith(' ('));
  if (exp.length) {
    lines.push('--------');
    lines.push(...exp);
  }
  if (it.corrupted) {
    lines.push('--------');
    lines.push('Corrupted');
  }
  return lines.join('\n');
}

/** Scores how important a stat filter is for pre-selection in a build trade search. */
function statPriority(s: StatFilter): number {
  const t = s.text.toLowerCase();
  if (/level of all .*skills/.test(t)) return 100;
  if (/movement speed/.test(t)) return 95;
  if (/additional arrow|additional projectile/.test(t)) return 92;
  if (/\bspirit\b/.test(t)) return 88;
  if (/physical damage|elemental damage with attack|spell damage|adds \d+ to \d+/.test(t)) return 82;
  if (/critical hit chance|critical damage bonus/.test(t)) return 78;
  if (/attack speed|cast speed/.test(t)) return 74;
  if (/maximum life|maximum energy shield/.test(t)) return 70;
  if (/all elemental resistances/.test(t)) return 66;
  if (/resistance/.test(t)) return 58;
  if (/increased armour|increased evasion|increased energy shield/.test(t)) return 54;
  return 40;
}

/** Builds a Trade2 PricePlan + search query + official site URL for a recommended FollowItem. */
export function buildRecommendedTradePlan(
  item: FollowItem,
  data: StatMatcher | null,
  opts: RecommendedTradeOpts = {},
): RecommendedTradePlan {
  const itemClass = inferFollowItemClass(item);
  const raw = followItemToRawText(item);
  const parsed = parseItem(raw) ?? {
    itemClass,
    rarity: capRarity(item.rarity),
    name: item.name || item.base || '',
    base: item.base || item.name || '',
    attrs: [],
    properties: [],
    mods: [],
    corrupted: false,
    unmodifiable: false,
    twiceCorrupted: false,
    sanctified: false,
    unidentified: false,
    unidTier: null,
    mirrored: false,
    foil: false,
    advanced: false,
    prefixes: 0,
    suffixes: 0,
    maxAffixes: 0,
  };
  parsed.itemClass = itemClass;
  const basePlan = createBasePlan(parsed);
  const plan = data ? createItemPlan(parsed, data as PriceDataService, basePlan) : basePlan;
  plan.category = plan.unique ? null : (CLASS_TO_CATEGORY[itemClass] ?? plan.category);
  plan.baseType = item.base || null;

  const isUnique = plan.unique !== null;
  const rangePct = Math.max(0, Math.min(50, opts.rangePct ?? 15));
  plan.filters.byBase = isUnique ? false : (opts.matchBase ?? false);
  if (!isUnique) {
    plan.filters.rarity = { enabled: true, value: 'nonunique' };
  }

  let stats: StatFilter[] = [];
  let unmatchedMods: string[] = [];
  if (data) {
    const res = createStatFilters(parsed, data as PriceDataService, rangePct, false);
    stats = res.stats.map((s) => {
      // Apply tolerance to min value for buyable searches
      let min = s.min;
      if (s.value !== null && s.value > 0) {
        const scaled = Math.floor(s.value * (1 - rangePct / 100));
        min = s.value >= 1 ? Math.max(1, scaled) : Math.max(0.1, Math.round(s.value * (1 - rangePct / 100) * 10) / 10);
      }
      return { ...s, min, max: null, enabled: false };
    });
    unmatchedMods = res.unmatched;
  }

  // Decide which stats are enabled
  if (opts.enabledKeys) {
    stats = stats.map((s) => ({ ...s, enabled: opts.enabledKeys!.has(s.key) }));
  } else if (!isUnique && stats.length > 0) {
    // Auto-select top 3 most impactful mods so searches return real buyable items instead of 0 hits
    const ranked = stats
      .map((s, idx) => ({ idx, score: statPriority(s) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    const top = new Set(ranked.map((r) => r.idx));
    stats = stats.map((s, idx) => ({ ...s, enabled: top.has(idx) }));
  }

  if (opts.minOverrides) {
    stats = stats.map((s) => (s.key in opts.minOverrides! ? { ...s, min: opts.minOverrides![s.key] } : s));
  }

  plan.stats = stats;

  const listing: Listing = opts.listing ?? 'securable';
  const queryBody = buildSearchQuery(plan, listing, opts.currency || undefined) as {
    query: { filters?: Record<string, { filters: Record<string, unknown> }> };
    sort: Record<string, string>;
  };

  // Optional max price cap
  if (opts.maxPrice && opts.maxPrice > 0) {
    queryBody.query.filters ??= {};
    queryBody.query.filters['trade_filters'] ??= { filters: {} };
    const prevPrice = (queryBody.query.filters['trade_filters'].filters['price'] as Record<string, unknown>) ?? {};
    queryBody.query.filters['trade_filters'].filters['price'] = {
      ...prevPrice,
      ...(opts.currency ? { option: opts.currency } : {}),
      max: opts.maxPrice,
    };
  }

  const league = opts.league || 'Standard';
  const siteUrl = searchSiteUrl(league, '', queryBody);

  return {
    itemClass,
    category: plan.category,
    plan,
    stats,
    unmatchedMods,
    queryBody,
    siteUrl,
  };
}
