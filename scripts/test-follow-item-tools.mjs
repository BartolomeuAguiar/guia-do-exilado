// Usage: npm run test:follow-item-tools
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) =>
    spec.startsWith('./') && !path.extname(spec) && ctx.parentURL?.endsWith('.ts')
      ? next(spec + '.ts', ctx)
      : spec.startsWith('../') && !path.extname(spec) && ctx.parentURL?.endsWith('.ts')
        ? next(spec + '.ts', ctx)
        : next(spec, ctx),
});

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const dataset = JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data/poe2-audit-1-0.json'), 'utf8'));

const { buildRecommendedTradePlan, fetchedItemToRawText, followItemToRawText, inferFollowItemClass } = await import(
  '../renderer/src/web/builds/follow/follow-item-trade.ts'
);
const { detectTargetSlots, evaluatePastedItem } = await import('../renderer/src/web/builds/follow/follow-item-eval.ts');
const { parseItem } = await import('../renderer/src/parser/item-parser.ts');
const { isAllowedNavigation, isTrustedSender } = require(path.join(root, 'main/src/app/security.cjs'));

// Minimal StatMatcher stub mimicking PriceDataService for Trade2 unit tests
const STAT_TABLE = [
  { re: /^\+(\d+) to level of all projectile skills$/i, id: 'explicit.stat_proj_lvl', text: '+# to Level of all Projectile Skills' },
  { re: /^(\d+)% increased physical damage$/i, id: 'explicit.stat_inc_phys', text: '#% increased Physical Damage' },
  { re: /^(\d+)% increased movement speed$/i, id: 'explicit.stat_ms', text: '#% increased Movement Speed' },
  { re: /^\+(\d+) to maximum life$/i, id: 'explicit.stat_life', text: '+# to Maximum Life' },
  { re: /^\+(\d+)% to cold resistance$/i, id: 'explicit.stat_cold_res', text: '+#% to Cold Resistance' },
];

const mockMatcher = {
  matchStat(text) {
    for (const row of STAT_TABLE) {
      const m = row.re.exec(text.trim());
      if (m) {
        return {
          hit: { id: row.id, text: row.text, type: 'explicit', negate: false },
          key: row.text.toLowerCase(),
          values: [parseFloat(m[1])],
        };
      }
    }
    return null;
  },
  optionStat: () => null,
  statId: () => null,
  localOf: () => undefined,
  uniquesOf: () => [],
  hasType: () => true,
};

let checked = 0;
let errors = 0;
const test = (name, fn) => {
  checked++;
  try {
    fn();
  } catch (err) {
    errors++;
    console.log(`ERRO: ${name}\n  ${String(err.message).split('\n').join('\n  ')}`);
  }
};

const gem = (name, support = true, level = 20) => ({ name, support, level, gameId: '' });

const sampleBuild = {
  format: 1,
  id: 'eval-build',
  name: 'Crit Ice Shot Deadeye',
  className: 'Ranger',
  ascendancy: 'Deadeye',
  source: { kind: 'pob', url: '' },
  importedAt: Date.now(),
  notes: '',
  stages: [],
};

const sampleStage = {
  id: 'endgame',
  title: 'Endgame Lv 88',
  level: 88,
  levelFrom: 'source',
  act: null,
  userLevel: null,
  groups: [
    {
      label: 'Ice Shot',
      enabled: true,
      gems: [gem('Ice Shot', false, 20), gem('Longshot II'), gem('Elemental Armament II'), gem('Ice Bite II'), gem('Cold Exposure'), gem('Chain III')],
    },
  ],
  items: [
    {
      slot: 'weapon',
      name: 'Frost Wind',
      base: 'Gemini Bow',
      rarity: 'rare',
      mods: ['+2 to Level of all Projectile Skills', '120% increased Physical Damage'],
      implicitCount: 0,
    },
    {
      slot: 'boots',
      name: 'Swift Step',
      base: 'Daggerfoot Shoes',
      rarity: 'rare',
      mods: ['35% increased Movement Speed', '+75 to Maximum Life', '+35% to Cold Resistance'],
      implicitCount: 0,
    },
  ],
  tree: { version: '1_0', nodes: [50459] },
  notes: '',
};

test('inferFollowItemClass maps weapon, offhand, armour, and jewellery slots accurately', () => {
  assert.equal(inferFollowItemClass({ slot: 'weapon', base: 'Gemini Bow', name: 'Frost Wind' }), 'Bows');
  assert.equal(inferFollowItemClass({ slot: 'weapon', base: 'Dyad Crossbow', name: '' }), 'Crossbows');
  assert.equal(inferFollowItemClass({ slot: 'offhand', base: 'Visceral Quiver', name: '' }), 'Quivers');
  assert.equal(inferFollowItemClass({ slot: 'offhand', base: 'Tonal Focus', name: '' }), 'Foci');
  assert.equal(inferFollowItemClass({ slot: 'boots', base: 'Daggerfoot Shoes', name: '' }), 'Boots');
  assert.equal(inferFollowItemClass({ slot: 'ring2', base: 'Sapphire Ring', name: '' }), 'Rings');
});

test('buildRecommendedTradePlan builds valid Trade2 query with tolerance, base toggle, and max price', () => {
  const bow = sampleStage.items[0];
  const resCat = buildRecommendedTradePlan(bow, mockMatcher, { league: 'Standard', matchBase: false, rangePct: 15, maxPrice: 10, currency: 'divine' });
  assert.equal(resCat.itemClass, 'Bows');
  assert.equal(resCat.category, 'weapon.bow');
  assert.ok(resCat.siteUrl.startsWith('https://www.pathofexile.com/trade2/search/poe2/Standard?q='));
  assert.equal(resCat.stats.length, 2);
  assert.ok(resCat.stats.every((s) => s.enabled), 'Top 2 stats should be auto-enabled');
  const incPhys = resCat.stats.find((s) => s.tradeId === 'explicit.stat_inc_phys');
  assert.equal(incPhys?.min, 102, '120% with -15% tolerance should become min 102');

  const qCat = resCat.queryBody.query;
  assert.equal(qCat.filters.type_filters.filters.category.option, 'weapon.bow');
  assert.equal(qCat.filters.trade_filters.filters.price.max, 10);
  assert.equal(qCat.filters.trade_filters.filters.price.option, 'divine');

  const resBase = buildRecommendedTradePlan(bow, mockMatcher, { league: 'Standard', matchBase: true, rangePct: 0 });
  assert.equal(resBase.queryBody.query.type, 'Gemini Bow');
});

test('buildRecommendedTradePlan searches Uniques by exact name and type without forcing explicit rolls', () => {
  const uniq = {
    slot: 'weapon',
    name: 'Widowhail',
    base: 'Crude Bow',
    rarity: 'unique',
    mods: ['240% increased bonuses gained from Equipped Quiver'],
    implicitCount: 0,
  };
  const res = buildRecommendedTradePlan(uniq, mockMatcher, { league: 'Standard' });
  assert.equal(res.queryBody.query.name, 'Widowhail');
  assert.equal(res.queryBody.query.type, 'Crude Bow');
  assert.equal(res.stats.filter((s) => s.enabled).length, 0, 'Uniques should not lock rolls by default');
});

test('fetchedItemToRawText converts Trade2 API item into parseable PoE 2 clipboard text', () => {
  const raw = fetchedItemToRawText({
    name: 'Gale Song',
    typeLine: 'Gemini Bow',
    baseType: 'Gemini Bow',
    frameType: 2,
    ilvl: 82,
    properties: [
      { name: 'Physical Damage', values: [['140-260', 1]] },
      { name: 'Attacks per Second', values: [['1.35', 1]] },
    ],
    explicitMods: ['+3 to Level of all Projectile Skills', '155% increased Physical Damage'],
  });
  const parsed = parseItem(raw);
  assert.equal(parsed.rarity, 'Rare');
  assert.equal(parsed.base, 'Gemini Bow');
  assert.equal(parsed.mods.length >= 2, true);
});

test('evaluatePastedItem detects strong weapon upgrade (+Level, higher % Phys & DPS)', () => {
  const pastedBow = `Item Class: Bows
Rarity: Rare
Storm Song
Gemini Bow
--------
Physical Damage: 185-330 (augmented)
Critical Hit Chance: 8.50% (augmented)
Attacks per Second: 1.42 (augmented)
--------
Item Level: 82
--------
+4 to Level of all Projectile Skills
175% increased Physical Damage
Adds 38 to 72 Cold Damage to Attacks
28% increased Critical Damage Bonus`;

  const rep = evaluatePastedItem(pastedBow, sampleStage, sampleBuild, dataset);
  assert.equal(rep.valid, true);
  assert.equal(rep.slot, 'weapon');
  assert.equal(rep.verdict, 'strong-upgrade', `Expected strong-upgrade, got ${rep.verdict} (overall=${rep.overallDelta})`);
  assert.ok(rep.pastedStats.totalDps > 350, `Expected weapon DPS > 350, got ${rep.pastedStats.totalDps}`);
  const lvlDelta = rep.deltas.find((d) => d.key === 'gemLevels');
  assert.equal(lvlDelta?.before, 2);
  assert.equal(lvlDelta?.after, 4);
  assert.equal(lvlDelta?.delta, 2);
});

test('evaluatePastedItem flags downgrade and new Audit 1.0 issue when boots lose Movement Speed', () => {
  const slowBoots = `Item Class: Boots
Rarity: Rare
Heavy Treads
Daggerfoot Shoes
--------
Evasion Rating: 180
--------
+60 to Maximum Life
+25% to Cold Resistance`;

  const rep = evaluatePastedItem(slowBoots, sampleStage, sampleBuild, dataset);
  assert.equal(rep.valid, true);
  assert.equal(rep.slot, 'boots');
  assert.equal(rep.verdict, 'downgrade', `Expected downgrade, got ${rep.verdict}`);
  assert.ok(rep.newIssues.some((f) => f.titleEn.includes('Movement Speed')), 'Must flag new Movement Speed audit alert');
  const msDelta = rep.deltas.find((d) => d.key === 'movementSpeed');
  assert.equal(msDelta?.delta, -35);
});

test('evaluatePastedItem flags trap verdict when pasting Fanatic Bow onto Cold Ice Shot build', () => {
  const trapBow = `Item Class: Bows
Rarity: Rare
Venom Bite
Fanatic Bow
--------
Physical Damage: 120-210
Attacks per Second: 1.25
--------
Adds 40 to 80 Chaos Damage to Attacks
45% increased Spell Damage`;

  const rep = evaluatePastedItem(trapBow, sampleStage, sampleBuild, dataset);
  assert.equal(rep.valid, true);
  assert.equal(rep.verdict, 'trap', `Expected trap verdict for Fanatic Bow, got ${rep.verdict}`);
  assert.ok(rep.newIssues.some((f) => f.titleEn.includes('Fanatic Bow')), 'Must flag Fanatic Bow critical trap');
  assert.ok(rep.mods.some((m) => m.kind === 'dead' && /Spell Damage/i.test(m.text)), 'Must flag Spell Damage as dead mod on Attack build');
});

test('evaluatePastedItem detects Ring candidate slots and allows forcing ring1 vs ring2', () => {
  const ringText = `Item Class: Rings
Rarity: Rare
Brimstone Loop
Sapphire Ring
--------
+24% to Cold Resistance (implicit)
--------
+82 to Maximum Life
+35% to Fire Resistance
+14% to all Elemental Resistances`;

  const parsed = parseItem(ringText);
  assert.deepEqual(detectTargetSlots(parsed), ['ring1', 'ring2']);
  const rep = evaluatePastedItem(ringText, sampleStage, sampleBuild, dataset, 'ring2');
  assert.equal(rep.valid, true);
  assert.equal(rep.slot, 'ring2');
  assert.equal(rep.pastedStats.fireRes, 49);
  assert.equal(rep.pastedStats.coldRes, 38);
  assert.equal(rep.pastedStats.lightRes, 14);
});

test('security rules allow dev gde:// overlay proxy and 127.0.0.1:4300 renderer URLs', () => {
  const devRules = { packaged: false, rendererDir: path.join(root, 'dist/guia-do-exilado/browser') };
  assert.equal(isAllowedNavigation('http://127.0.0.1:4300/#/campanha', devRules), true);
  assert.equal(isAllowedNavigation('gde://price/index.html#/price', devRules), true);
  assert.equal(isAllowedNavigation('gde://follow/index.html#/follow', devRules), true);
  assert.equal(isAllowedNavigation('gde://item/index.html#/item', devRules), true);
  assert.equal(
    isTrustedSender({ channel: 'price:search', frameUrl: 'gde://price/index.html#/price', isTopFrame: true, isMainWindow: false }, devRules),
    true,
  );
  assert.equal(
    isTrustedSender({ channel: 'config:get', frameUrl: 'http://127.0.0.1:4300/#/campanha', isTopFrame: true, isMainWindow: true }, devRules),
    true,
  );
});

console.log(`${checked} follow-item-tools tests checked, ${errors} errors.`);
if (errors) process.exit(1);
