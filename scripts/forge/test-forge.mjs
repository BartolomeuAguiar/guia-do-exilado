// Unified Build Forge plugin test suite (Audit 1.0 + Trade2 pathofexile2.com + Item Eval + My Char + v0.12 Meu Personagem XML sync).
// Usage: npm run forge:test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire, registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) =>
    (spec.startsWith('./') || spec.startsWith('../')) && !path.extname(spec) && ctx.parentURL?.endsWith('.ts')
      ? next(spec + '.ts', ctx)
      : next(spec, ctx),
});

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../..');
const dataset = JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data/poe2-audit-1-0.json'), 'utf8'));

const { auditFollowStage, isSupportCompatible } = await import('../../renderer/src/web/forge/forge-audit.ts');
const { buildRecommendedTradePlan, fetchedItemToRawText, inferFollowItemClass } = await import(
  '../../renderer/src/web/forge/forge-item-trade.ts'
);
const { evaluatePastedItem } = await import('../../renderer/src/web/forge/forge-item-eval.ts');
const { computeCharacterTotals, evaluateItemForCharacter, parseRequirementsFromRaw, rawItemToCharacterItem } = await import(
  '../../renderer/src/web/forge/forge-char-eval.ts'
);
const { isAllowedNavigation, isTrustedSender } = require(path.join(root, 'main/src/app/security.cjs'));
const forgeStore = require(path.join(root, 'main/src/forge/forge-character-store.cjs'));
const forgeImport = require(path.join(root, 'main/src/forge/forge-character-import.cjs'));

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok - ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ERRO - ${name}\n    ${String(err?.stack || err).split('\n').slice(0, 4).join('\n    ')}`);
  }
}

const gem = (name, support = true, level = 20) => ({ name, support, level, gameId: '' });

// 1. Audit 1.0 tests
await test('dataset Patch 1.0 integrity (291 skills, 583 supports, 0 retired)', () => {
  assert.equal(Object.keys(dataset.skills).length, 291);
  assert.equal(Object.keys(dataset.supports).length, 583);
  assert.ok(Object.keys(dataset.keystones).length >= 30);
  for (const retired of ['volatility', 'catharsis', 'cold penetration', 'overextend']) {
    assert.equal(dataset.supports[retired], undefined);
  }
});

await test('RePoE tagSets allows Cold Attunement on Ice Shot and rejects Spell Echo', () => {
  const iceShot = dataset.skills['ice shot'];
  assert.ok(iceShot);
  assert.equal(isSupportCompatible(iceShot, dataset.supports['cold attunement']), true);
  assert.equal(isSupportCompatible(iceShot, dataset.supports['spell echo']), false);
});

await test('sanitized build produces 0 duplicate supports even with multiple broken sockets', () => {
  const stage = {
    id: 'st-1',
    title: 'Endgame',
    level: 85,
    groups: [
      {
        label: 'Main',
        enabled: true,
        gems: [
          gem('Ice Shot', false, 20),
          gem('Cold Penetration', true, 20),
          gem('Volatility', true, 20),
          gem('Spell Echo', true, 20),
          gem('Overextend', true, 20),
        ],
      },
    ],
    items: [],
    tree: { version: '0_4', nodes: [], classId: 2, ascendClassId: 1 },
    notes: '',
  };
  const report = auditFollowStage(stage, { className: 'Ranger', ascendancy: 'Deadeye', stages: [stage] }, dataset);
  assert.ok(report.counts.critical >= 2);
  const sanGroup = report.sanitizedGroups[0];
  assert.ok(sanGroup);
  const names = sanGroup.gems.filter((g) => g.support).map((g) => g.name.toLowerCase());
  assert.equal(new Set(names).size, names.length, `Duplicate sanitized supports: ${names.join(', ')}`);
  assert.ok(report.treeRoute.steps.length > 0, 'Expected Patch 1.0 passive route suggestions');
});

// 2. Trade2 v0.12.0 pathofexile2.com tests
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
      if (m) return { hit: { id: row.id, text: row.text, type: 'explicit', negate: false }, key: row.text.toLowerCase(), values: [parseFloat(m[1])] };
    }
    return null;
  },
  optionStat() {
    return null;
  },
  statId() {
    return null;
  },
  localOf() {
    return undefined;
  },
};

await test('Trade2 query plan targets new pathofexile2.com domain (v0.12.0)', () => {
  const bow = {
    slot: 'weapon',
    name: 'Storm Wing',
    base: 'Dualstring Bow',
    rarity: 'rare',
    implicitCount: 0,
    mods: ['150% increased Physical Damage', '+4 to Level of all Projectile Skills'],
  };
  assert.equal(inferFollowItemClass(bow), 'Bows');
  const plan = buildRecommendedTradePlan(bow, mockMatcher, { league: 'Standard', rangePct: 15, listing: 'securable' });
  assert.ok(plan.siteUrl.startsWith('https://pathofexile2.com/trade/search/poe2/Standard'), `Unexpected trade URL: ${plan.siteUrl}`);
  assert.equal(plan.stats.filter((s) => s.enabled).length, 2);
});

await test('fetchedItemToRawText converts Trade2 fetched item cleanly', () => {
  const raw = fetchedItemToRawText({
    rarity: 'Rare',
    name: 'Gale Stride',
    typeLine: 'Lizardscale Boots',
    ilvl: 82,
    explicitMods: ['30% increased Movement Speed', '+85 to Maximum Life', '+38% to Cold Resistance'],
  });
  assert.ok(raw.includes('Rarity: Rare'));
  assert.ok(raw.includes('30% increased Movement Speed'));
});

// 3. Item Eval & Full-Character Eval tests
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
    items: [
      {
        slot: 'helmet',
        name: 'Old Hood',
        base: 'Hunter Hood',
        rarity: 'rare',
        implicitCount: 0,
        mods: ['+70 to Maximum Life', '+40% to Fire Resistance', '+38% to Cold Resistance'],
      },
      {
        slot: 'body',
        name: 'Wind Garb',
        base: 'Falconer Jacket',
        rarity: 'rare',
        implicitCount: 0,
        mods: ['+110 to Maximum Life', '+45% to Fire Resistance', '+42% to Cold Resistance', '+45% to Lightning Resistance', '+40 to Spirit'],
      },
      {
        slot: 'gloves',
        name: 'Grip',
        base: 'Spined Bracers',
        rarity: 'rare',
        implicitCount: 0,
        mods: ['+50 to Maximum Life', '+40% to Fire Resistance', '+40% to Cold Resistance', '+45% to Lightning Resistance'],
      },
      {
        slot: 'boots',
        name: 'Swift',
        base: 'Lizardscale Boots',
        rarity: 'rare',
        implicitCount: 0,
        mods: ['25% increased Movement Speed', '+60 to Maximum Life', '+35% to Fire Resistance', '+40% to Cold Resistance', '+45% to Lightning Resistance'],
      },
    ],
    groups: [{ label: 'Main', enabled: true, gems: [gem('Ice Shot', false, 20)] }],
    tree: null,
    pobXmlPath: null,
  };
}

await test('evaluatePastedItem detects strong upgrade on guide build', () => {
  const stage = {
    id: 's1',
    title: 'Maps',
    level: 80,
    groups: [{ label: 'Main', enabled: true, gems: [gem('Ice Shot', false, 20)] }],
    items: [
      {
        slot: 'boots',
        name: 'Starter Boots',
        base: 'Lizardscale Boots',
        rarity: 'rare',
        implicitCount: 0,
        mods: ['15% increased Movement Speed', '+40 to Maximum Life'],
      },
    ],
    tree: null,
    notes: '',
  };
  const pasted = `Item Class: Boots
Rarity: Rare
Storm Tread
Lizardscale Boots
--------
Item Level: 82
--------
35% increased Movement Speed
+95 to Maximum Life
+42% to Cold Resistance
+38% to Lightning Resistance`;
  const rep = evaluatePastedItem(pasted, stage, { className: 'Ranger', ascendancy: 'Deadeye', stages: [stage] }, dataset, 'boots');
  assert.equal(rep.valid, true);
  assert.ok(rep.verdict === 'strong-upgrade' || rep.verdict === 'upgrade', `Expected upgrade, got ${rep.verdict}`);
});

await test('evaluateItemForCharacter detects broken resistance cap', () => {
  const char = makeBaselineChar();
  const totals = computeCharacterTotals(char);
  assert.equal(totals.fireResCapped, 75);
  const newHelm = `Item Class: Helmets
Rarity: Rare
Glass Crown
Hunter Hood
--------
Requirements:
Level: 82
Dex: 120
--------
Item Level: 82
--------
+95 to Maximum Life
+15% increased Critical Hit Chance`;
  const reqs = parseRequirementsFromRaw(newHelm);
  assert.equal(reqs?.level, 82);
  const rep = evaluateItemForCharacter(newHelm, char, null, null, dataset, 'helmet');
  assert.equal(rep.valid, true);
  const fire = rep.resChanges.find((r) => r.key === 'fire');
  assert.equal(fire?.state, 'cap-broken');
  assert.equal(rep.charVerdict, 'breaks-char');
});

await test('rawItemToCharacterItem parses clipboard item cleanly', () => {
  const item = rawItemToCharacterItem(
    `Item Class: Rings\nRarity: Rare\nFrost Loop\nSapphire Ring\n--------\nItem Level: 80\n--------\n+25% to Cold Resistance (implicit)\n--------\n+65 to Maximum Life\n+32% to Fire Resistance`,
    'ring1',
  );
  assert.ok(item);
  assert.equal(item.slot, 'ring1');
  assert.equal(item.name, 'Frost Loop');
});

// 4. Backend Forge Store & Upstream v0.12.0 character.xml sync
await test('forge-character-store saves isolated forge/character.json & forge-character.xml + syncs v0.12.0 character.xml', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gde-forge-test-'));
  try {
    const forgeDir = path.join(tmp, 'forge');
    const pobDir = path.join(tmp, 'pob-builds');
    fs.mkdirSync(pobDir, { recursive: true });
    forgeStore.initCharacterStore(forgeDir, pobDir);

    assert.equal(forgeImport.getUpstreamCharacterStatus(pobDir).exists, false);

    // Create a minimal valid PoB2 XML as v0.12.0 /meu-personagem saves in pob-builds/character.xml
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="88" targetVersion="0_4" className="Ranger" ascendClassName="Deadeye" />
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true" label="Ice Shot">
        <Gem nameSpec="Ice Shot" level="20" enabled="true" />
      </Skill>
    </SkillSet>
  </Skills>
  <Items activeItemSet="1">
    <Item id="1">Rarity: RARE
Tempest Step
Lizardscale Boots
Item Level: 82
30% increased Movement Speed
+90 to Maximum Life
+42% to Fire Resistance</Item>
    <ItemSet id="1">
      <Slot name="Boots" itemId="1" />
    </ItemSet>
  </Items>
  <Tree activeSpec="1">
    <Spec treeVersion="0_4" classId="2" ascendClassId="1" nodes="100,200,300" />
  </Tree>
</PathOfBuilding2>`;
    fs.writeFileSync(path.join(pobDir, 'character.xml'), sampleXml, 'utf8');

    const up = forgeImport.getUpstreamCharacterStatus(pobDir);
    assert.equal(up.exists, true);
    assert.ok(typeof up.updatedAt === 'number');

    const { character, xml } = await forgeImport.importUpstreamCharacterXml(pobDir);
    assert.equal(character.source.kind, 'upstream');
    assert.equal(character.level, 88);
    assert.equal(character.className, 'Ranger');
    assert.equal(character.items.length, 1);
    assert.equal(character.items[0].slot, 'boots');

    const saved = forgeStore.saveCharacter(character, { xml });
    assert.ok(saved);
    assert.ok(saved.pobXmlPath && saved.pobXmlPath.endsWith('forge-character.xml'));
    assert.ok(fs.existsSync(path.join(forgeDir, 'character.json')));
    assert.ok(fs.existsSync(path.join(pobDir, 'forge-character.xml')));
    assert.equal(forgeStore.loadCharacter()?.level, 88);

    assert.equal(forgeStore.clearCharacter(), true);
    assert.equal(forgeStore.loadCharacter(), null);
    // Official v0.12.0 character.xml must NEVER be deleted by Forge clear!
    assert.ok(fs.existsSync(path.join(pobDir, 'character.xml')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// 5. Security & dev-mode overlay URL check
await test('security allows gde:// overlays and 127.0.0.1 dev server while blocking external origins', () => {
  const devRules = { packaged: false, rendererDir: '/app/dist' };
  assert.equal(isAllowedNavigation('gde://price/index.html#/price', devRules), true);
  assert.equal(isAllowedNavigation('http://127.0.0.1:4300/#/forge', devRules), true);
  assert.equal(isAllowedNavigation('https://evil.example/phish', devRules), false);
  assert.equal(
    isTrustedSender({ channel: 'forge:char-get', frameUrl: 'http://127.0.0.1:4300/#/forge', isTopFrame: true, isMainWindow: true }, devRules),
    true,
  );
});

console.log(`\nforge tests: ${passed} passou, ${failed} falhou.`);
if (failed > 0) process.exit(1);
