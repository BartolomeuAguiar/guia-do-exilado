// Usage: npm run test:character-eval
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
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

const charStore = require(path.join(root, 'main/src/follow/character-store.cjs'));
const charImport = require(path.join(root, 'main/src/follow/character-import.cjs'));
const { computeCharacterTotals, evaluateItemForCharacter, parseRequirementsFromRaw, rawItemToCharacterItem } = await import(
  '../renderer/src/web/builds/follow/follow-char-eval.ts'
);

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ok - ${name}`);
}

function makeBaselineChar() {
  return {
    format: 1,
    name: 'IceRangerBR',
    accountName: 'Exile#1234',
    league: 'Standard',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    level: 85,
    source: { kind: 'manual' },
    importedAt: Date.now(),
    resPenalty: -60,
    groups: [
      {
        label: 'Main',
        enabled: true,
        gems: [
          { name: 'Ice Shot', support: false, level: 19, gameId: '' },
          { name: 'Martial Tempo', support: true, level: 19, gameId: '' },
        ],
      },
    ],
    tree: null,
    pobXmlPath: null,
    items: [
      {
        slot: 'weapon',
        name: 'Frost String',
        base: 'Dualstring Bow',
        rarity: 'rare',
        implicitCount: 1,
        mods: ['Bow Attacks fire an additional Arrow', '110% increased Physical Damage', '10% increased Attack Speed'],
        raw: `Item Class: Bows
Rarity: Rare
Frost String
Dualstring Bow
--------
Physical Damage: 90-150
Elemental Damage: 20-40
Critical Hit Chance: 5.50%
Attacks per Second: 1.40
--------
Requirements:
Level: 72
Dex: 140
--------
Item Level: 78
--------
Bow Attacks fire an additional Arrow (implicit)
--------
110% increased Physical Damage
10% increased Attack Speed`,
        requirements: { level: 72, dex: 140 },
      },
      {
        slot: 'helmet',
        name: 'Crown',
        base: 'Swathed Hood',
        rarity: 'rare',
        implicitCount: 0,
        mods: ['+70 to Maximum Life', '+35% to Fire Resistance', '+35% to Cold Resistance', '+35% to Lightning Resistance'],
      },
      {
        slot: 'body',
        name: 'Garb',
        base: 'Falconer Jacket',
        rarity: 'rare',
        implicitCount: 0,
        mods: [
          '+90 to Maximum Life',
          '+40 to Spirit',
          '+35% to Fire Resistance',
          '+40% to Cold Resistance',
          '+35% to Lightning Resistance',
          '+20 to Dexterity',
        ],
        requirements: { level: 70, dex: 120 },
      },
      {
        slot: 'gloves',
        name: 'Grips',
        base: 'Suede Bracers',
        rarity: 'rare',
        implicitCount: 0,
        mods: ['+50 to Maximum Life', '+35% to Fire Resistance', '+25% to Cold Resistance', '+35% to Lightning Resistance', '+25 to Dexterity'],
      },
      {
        slot: 'boots',
        name: 'Treads',
        base: 'Lizardscale Boots',
        rarity: 'rare',
        implicitCount: 0,
        mods: ['25% increased Movement Speed', '+60 to Maximum Life', '+33% to Fire Resistance', '+20% to Cold Resistance', '+35% to Lightning Resistance'],
      },
      {
        slot: 'ring1',
        name: 'Band',
        base: 'Sapphire Ring',
        rarity: 'rare',
        implicitCount: 1,
        mods: ['+25% to Cold Resistance', '+40 to Maximum Life', '+20% to Chaos Resistance'],
      },
    ],
  };
}

console.log('test:character-eval');

test('1. buildNinjaCharacterUrl normalizes Account#1234 -> Account-1234', () => {
  const url = charImport.buildNinjaCharacterUrl('Exile#1234', 'Dawn of the Hunt', 'FrostQueen');
  assert.equal(url, 'https://poe.ninja/poe2/profile/Exile-1234/Dawn%20of%20the%20Hunt/character/FrostQueen');
});

test('2. parseGggItemsToCharacter parses GGG JSON items, mods, requirements, and gems', () => {
  const payload = {
    character: { name: 'MyDeadeye', class: 'Ranger', ascendancyClass: 'Deadeye', league: 'Standard', level: 88 },
    items: [
      {
        inventoryId: 'Weapon',
        frameType: 2,
        name: '<<set:MS>>Wind Ripper',
        baseType: 'Dualstring Bow',
        ilvl: 81,
        properties: [
          { name: 'Physical Damage', values: [['120-210', 1]] },
          { name: 'Attacks per Second', values: [['1.50', 1]] },
        ],
        requirements: [
          { name: 'Level', values: [['78', 0]] },
          { name: 'Dex', values: [['163', 0]] },
        ],
        implicitMods: ['Bow Attacks fire an additional Arrow'],
        explicitMods: ['140% increased Physical Damage', '+3 to Level of all Projectile Skills'],
        runeMods: ['20% increased Physical Damage'],
        socketedItems: [
          { baseType: 'Ice Shot', support: false, properties: [{ name: 'Level', values: [['20', 0]] }] },
          { baseType: 'Martial Tempo', support: true, properties: [{ name: 'Level', values: [['20', 0]] }] },
        ],
      },
      {
        inventoryId: 'Boots',
        frameType: 2,
        name: 'Swift Stride',
        baseType: 'Lizardscale Boots',
        ilvl: 79,
        explicitMods: ['30% increased Movement Speed', '+80 to Maximum Life', '+35% to Fire Resistance'],
      },
    ],
  };
  const profile = charImport.parseGggItemsToCharacter(payload, { accountName: 'Exile#1234' }, { hashes: [101, 202] });
  assert.equal(profile.name, 'MyDeadeye');
  assert.equal(profile.level, 88);
  assert.equal(profile.resPenalty, -60);
  assert.equal(profile.items.length, 2);
  assert.equal(profile.items[0].slot, 'weapon');
  assert.equal(profile.items[0].requirements.dex, 163);
  assert.ok(profile.items[0].raw.includes('Physical Damage: 120-210'));
  assert.equal(profile.groups.length, 1);
  assert.equal(profile.groups[0].gems.length, 2);
  assert.deepEqual(profile.tree.nodes, [101, 202]);
});

test('3. character-store saves, loads, computes level penalty, and clears atomically', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gde-char-test-'));
  try {
    charStore.initCharacterStore(path.join(tmp, 'follow'), path.join(tmp, 'pob-builds'));
    assert.equal(charStore.defaultResPenaltyForLevel(12), 0);
    assert.equal(charStore.defaultResPenaltyForLevel(40), -20);
    assert.equal(charStore.defaultResPenaltyForLevel(85), -60);

    const ch = makeBaselineChar();
    const xml = '<PathOfBuilding><Build level="85" className="Ranger" ascendClassName="Deadeye"/></PathOfBuilding>';
    const saved = charStore.saveCharacter(ch, { xml });
    assert.ok(saved);
    assert.ok(saved.pobXmlPath && fs.existsSync(saved.pobXmlPath));
    const loaded = charStore.loadCharacter();
    assert.equal(loaded.name, 'IceRangerBR');
    assert.equal(loaded.items.length, ch.items.length);
    assert.ok(charStore.clearCharacter());
    assert.equal(charStore.loadCharacter(), null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('4. computeCharacterTotals sums all slots with -60% Endgame penalty accurately', () => {
  const char = makeBaselineChar();
  const tot = computeCharacterTotals(char);
  // Fire: 35+35+35+33 = 138 - 60 = 78 (capped 75)
  assert.equal(tot.fireResNet, 78);
  assert.equal(tot.fireResCapped, 75);
  // Cold: 35+40+25+20+25 = 145 - 60 = 85 (capped 75)
  assert.equal(tot.coldResNet, 85);
  // Lightning: 35+35+35+35 = 140 - 60 = 80 (capped 75)
  assert.equal(tot.lightResNet, 80);
  // Chaos: 20 (no elemental penalty)
  assert.equal(tot.chaosResNet, 20);
  assert.equal(tot.spirit, 40);
  assert.equal(tot.movementSpeed, 25);
  assert.ok(tot.weaponDps > 200);
});

test('5. Breaking a resistance cap flags breaks-char and critical warning', () => {
  const char = makeBaselineChar();
  const badBoots = `Item Class: Boots
Rarity: Rare
Heavy Stomp
Lizardscale Boots
--------
Item Level: 80
--------
30% increased Movement Speed
+75 to Maximum Life`;
  const rep = evaluateItemForCharacter(badBoots, char, null, null, dataset);
  assert.equal(rep.valid, true);
  assert.equal(rep.charVerdict, 'breaks-char');
  const fire = rep.resChanges.find((r) => r.key === 'fire');
  assert.equal(fire.state, 'cap-broken');
  assert.equal(fire.beforeNet, 78);
  assert.equal(fire.afterNet, 45);
  assert.ok(rep.warnings.some((w) => w.severity === 'critical'));
});

test('6. Closing an uncapped resistance gives cap-reached and upgrade verdict', () => {
  const char = makeBaselineChar();
  // Remove Fire Res from ring/boots to leave Fire at 60%
  char.items = char.items.map((it) =>
    it.slot === 'boots'
      ? { ...it, mods: ['25% increased Movement Speed', '+50 to Maximum Life', '+15% to Fire Resistance', '+20% to Cold Resistance', '+35% to Lightning Resistance'] }
      : it,
  );
  const capBoots = `Item Class: Boots
Rarity: Rare
Blaze Striders
Lizardscale Boots
--------
Item Level: 81
--------
30% increased Movement Speed
+80 to Maximum Life
+38% to Fire Resistance
+22% to Cold Resistance
+36% to Lightning Resistance`;
  const rep = evaluateItemForCharacter(capBoots, char, null, null, dataset);
  assert.equal(rep.valid, true);
  const fire = rep.resChanges.find((r) => r.key === 'fire');
  assert.equal(fire.state, 'cap-reached');
  assert.ok(rep.charVerdict === 'big-upgrade' || rep.charVerdict === 'upgrade');
  assert.equal(rep.makesDifference, true);
});

test('7. Overcap-only resistance gain does NOT inflate a fake upgrade', () => {
  const char = makeBaselineChar();
  // Cold is already 85% (10% overcap). Ring with +42% Cold Res instead of +25% + 20% Chaos + 40 Life
  const overcapRing = `Item Class: Rings
Rarity: Rare
Cold Loop
Sapphire Ring
--------
Item Level: 80
--------
+25% to Cold Resistance (implicit)
--------
+40 to Maximum Life
+20% to Cold Resistance
+20% to Chaos Resistance`;
  const rep = evaluateItemForCharacter(overcapRing, char, null, null, dataset, 'ring1');
  assert.equal(rep.valid, true);
  const cold = rep.resChanges.find((r) => r.key === 'cold');
  assert.equal(cold.state, 'overcap-only');
  assert.equal(rep.charVerdict, 'sidegrade');
  assert.equal(rep.makesDifference, false);
});

test('8. Strong weapon upgrade (+35% DPS + +3 Projectile Skills) reports big-upgrade and high % DPS', () => {
  const char = makeBaselineChar();
  const megaBow = `Item Class: Bows
Rarity: Rare
Tempest Volley
Dualstring Bow
--------
Physical Damage: 145-230
Elemental Damage: 35-70
Critical Hit Chance: 6.20%
Attacks per Second: 1.55
--------
Requirements:
Level: 78
Dex: 150
--------
Item Level: 82
--------
Bow Attacks fire an additional Arrow (implicit)
--------
155% increased Physical Damage
18% increased Attack Speed
+3 to Level of all Projectile Skills`;
  const rep = evaluateItemForCharacter(megaBow, char, null, null, dataset);
  assert.equal(rep.valid, true);
  assert.equal(rep.charVerdict, 'big-upgrade');
  assert.equal(rep.makesDifference, true);
  assert.ok(rep.estimatedDpsDeltaPct > 50, `Expected >50% DPS gain, got ${rep.estimatedDpsDeltaPct}`);
});

test('9. Losing Spirit on Body Armour and exceeding level requirement emit warnings', () => {
  const char = makeBaselineChar();
  char.level = 72;
  const highReqBody = `Item Class: Body Armours
Rarity: Rare
Iron Shell
Falconer Jacket
--------
Requirements:
Level: 80
Dex: 130
--------
Item Level: 82
--------
+100 to Maximum Life
+35% to Fire Resistance
+40% to Cold Resistance
+35% to Lightning Resistance`;
  const rep = evaluateItemForCharacter(highReqBody, char, null, null, dataset);
  assert.equal(rep.valid, true);
  assert.equal(rep.charVerdict, 'breaks-char');
  assert.ok(rep.warnings.some((w) => /level 80/i.test(w.textEn)));
  assert.ok(rep.warnings.some((w) => /spirit/i.test(w.textEn)));
});

test('10. rawItemToCharacterItem + equip flow updates totals cleanly', () => {
  const raw = `Item Class: Belts
Rarity: Rare
Gale Buckle
Heavy Belt
--------
Requirements:
Level: 68
--------
Item Level: 79
--------
+25 to Strength (implicit)
--------
+95 to Maximum Life
+30% to Chaos Resistance`;
  const item = rawItemToCharacterItem(raw);
  assert.ok(item);
  assert.equal(item.slot, 'belt');
  assert.equal(item.requirements.level, 68);
  const char = makeBaselineChar();
  const before = computeCharacterTotals(char);
  const after = computeCharacterTotals({ ...char, items: [...char.items, item] });
  assert.equal(after.chaosResNet, before.chaosResNet + 30);
  assert.ok(after.estimatedLife > before.estimatedLife + 90);
});

console.log(`\nPASS: ${passed}/${passed} character-eval checks.`);
