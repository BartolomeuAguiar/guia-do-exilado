// Usage: npm run test:follow-audit
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (spec, ctx, next) =>
    spec.startsWith('./') && !path.extname(spec) && ctx.parentURL?.endsWith('.ts') ? next(spec + '.ts', ctx) : next(spec, ctx),
});

const auditMod = await import('../renderer/src/web/builds/follow/follow-audit.ts');
const { auditFollowStage, isSupportCompatible, normExact } = auditMod;

const root = path.resolve(import.meta.dirname, '..');
const dataset = JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data/poe2-audit-1-0.json'), 'utf8'));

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

test('dataset Patch 1.0 integrity (291 skills, 583 obtainable supports, 0 retired/DNT)', () => {
  assert.equal(Object.keys(dataset.skills).length, 291);
  assert.equal(Object.keys(dataset.supports).length, 583);
  assert.ok(Object.keys(dataset.keystones).length >= 30);
  for (const retired of ['volatility', 'catharsis', 'bleed iv', 'poison iii', 'pin ii', 'pinpoint critical', 'cold penetration', 'premeditation', 'overextend']) {
    assert.equal(dataset.supports[retired], undefined, `Retired support '${retired}' must not be in audit dataset`);
  }
  for (const [k, v] of Object.entries(dataset.supports)) {
    assert.ok(!/\[dnt|unused|coming soon/i.test(v.name), `Dev placeholder '${k}' must not be in audit dataset`);
  }
});

test('RePoE RPN tag compatibility detects zero-benefit supports accurately', () => {
  const iceShot = dataset.skills['ice shot'];
  const spark = dataset.skills['spark'];
  const heraldIce = dataset.skills['herald of ice'];
  const expGrenade = dataset.skills['explosive grenade'];
  const sunder = dataset.skills['sunder'];

  assert.equal(isSupportCompatible(iceShot, dataset.supports['longshot ii']), true);
  assert.equal(isSupportCompatible(iceShot, dataset.supports['elemental armament ii']), true);
  assert.equal(isSupportCompatible(iceShot, dataset.supports['considered casting']), false);
  assert.equal(isSupportCompatible(iceShot, dataset.supports['rapid casting ii']), false);
  assert.equal(isSupportCompatible(iceShot, dataset.supports['minion mastery']), false);
  assert.equal(isSupportCompatible(heraldIce, dataset.supports['rapid attacks ii']), false);
  assert.equal(isSupportCompatible(expGrenade, dataset.supports['hourglass']), false);
  assert.equal(isSupportCompatible(spark, dataset.supports['elemental armament ii']), false);
  assert.equal(isSupportCompatible(spark, dataset.supports['rapid casting ii']), true);
  assert.equal(isSupportCompatible(sunder, dataset.supports['brutality ii']), true);
});

test('faulty Ice Shot stage catches removed 1.0 gems, 0% benefit, traps, duplicates, gear & keystones', () => {
  const build = {
    format: 1,
    id: 'test-faulty',
    name: 'Faulty Crit Ice Shot Deadeye',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    source: { kind: 'pob', url: '' },
    importedAt: Date.now(),
    notes: '',
    stages: [],
  };
  const stage = {
    id: 'endgame',
    title: 'Endgame Lv 85',
    level: 85,
    levelFrom: 'source',
    act: null,
    userLevel: null,
    groups: [
      {
        label: 'Ice Shot',
        enabled: true,
        gems: [
          gem('Ice Shot', false, 20),
          gem('Volatility'),
          gem('Cold Penetration'),
          gem('Pinpoint Critical'),
          gem('Bleed IV'),
          gem('Considered Casting'),
          gem('Brutality II'),
          gem('Elemental Confluence'),
          gem('Multishot II'),
          gem('Longshot I'),
          gem('Longshot II'),
        ],
      },
      {
        label: 'Herald of Ice',
        enabled: true,
        gems: [gem('Herald of Ice', false, 20), gem('Rapid Attacks II'), gem('Cold Mastery')],
      },
    ],
    items: [
      { slot: 'weapon', name: 'Bad Bow', base: 'Fanatic Bow', rarity: 'rare', mods: ['Adds 28 to 64 Chaos Damage'], implicitCount: 1 },
      { slot: 'boots', name: 'Slow Boots', base: 'Daggerfoot Shoes', rarity: 'rare', mods: ['+80 to Maximum Life', '+35% to Cold Resistance'], implicitCount: 0 },
    ],
    tree: { version: '0_5', nodes: [18684, 14793] },
    notes: '',
  };

  const rep = auditFollowStage(stage, build, dataset);
  assert.equal(rep.grade, 'D');
  assert.ok(rep.counts.critical >= 6, `Expected >= 6 critical issues, got ${rep.counts.critical}`);
  assert.ok(rep.findings.some((f) => f.category === 'patch10' && f.gemName === 'Volatility'));
  assert.ok(rep.findings.some((f) => f.category === 'patch10' && f.gemName === 'Cold Penetration'));
  assert.ok(rep.findings.some((f) => f.category === 'patch10' && f.gemName === 'Pinpoint Critical'));
  assert.ok(rep.findings.some((f) => f.category === 'patch10' && f.gemName === 'Bleed IV'));
  assert.ok(rep.findings.some((f) => f.badgeKind === 'zero' && f.gemName === 'Considered Casting'));
  assert.ok(rep.findings.some((f) => f.badgeKind === 'zero' && f.gemName === 'Rapid Attacks II'));
  assert.ok(rep.findings.some((f) => f.badgeKind === 'trap' && f.gemName === 'Brutality II'));
  assert.ok(rep.findings.some((f) => f.badgeKind === 'trap' && f.gemName === 'Elemental Confluence'));
  assert.ok(rep.findings.some((f) => f.badgeKind === 'trap' && f.gemName === 'Multishot II'));
  assert.ok(rep.findings.some((f) => f.badgeKind === 'dup' && f.gemName === 'Longshot II'));
  assert.ok(rep.findings.some((f) => f.category === 'gear' && f.titleEn.includes('Fanatic Bow')));
  assert.ok(rep.findings.some((f) => f.category === 'gear' && f.titleEn.includes('Movement Speed')));
  assert.ok(rep.findings.some((f) => f.category === 'tree' && f.titleEn.includes('Avatar of Fire')));
  assert.ok(rep.findings.some((f) => f.category === 'tree' && f.titleEn.includes('Embrace the Night')));
  assert.ok(rep.findings.some((f) => f.category === 'patch10' && f.titleEn.includes('0_5')));

  // Inline gem badges exist on the exact group:gem keys
  assert.equal(rep.gemBadges[`0:${normExact('Volatility')}`]?.kind, 'removed');
  assert.equal(rep.gemBadges[`0:${normExact('Considered Casting')}`]?.kind, 'zero');
  assert.equal(rep.gemBadges[`0:${normExact('Brutality II')}`]?.kind, 'trap');
  assert.equal(rep.gemBadges[`1:${normExact('Rapid Attacks II')}`]?.kind, 'zero');
});

test('healthy endgame Ice Shot build scores 100/100 (Rank S) with 0 false positives', () => {
  const build = {
    format: 1,
    id: 'test-healthy',
    name: 'Healthy Crit Ice Shot Deadeye',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    source: { kind: 'pob', url: '' },
    importedAt: Date.now(),
    notes: '',
    stages: [],
  };
  const stage = {
    id: 'endgame',
    title: 'Endgame Lv 90',
    level: 90,
    levelFrom: 'source',
    act: null,
    userLevel: null,
    groups: [
      {
        label: 'Ice Shot',
        enabled: true,
        gems: [
          gem('Ice Shot', false, 20),
          gem('Longshot II'),
          gem('Elemental Armament II'),
          gem('Ice Bite II'),
          gem('Cold Exposure'),
          gem('Chain III'),
        ],
      },
      {
        label: 'Herald of Ice',
        enabled: true,
        gems: [gem('Herald of Ice', false, 20), gem('Cold Mastery'), gem('Magnified Area II')],
      },
    ],
    items: [
      { slot: 'weapon', name: 'Frost Wind', base: 'Gemini Bow', rarity: 'rare', mods: ['+3 to Level of all Projectile Skills', '165% increased Physical Damage'], implicitCount: 0 },
      { slot: 'offhand', name: 'Eagle Talon', base: 'Visceral Quiver', rarity: 'rare', mods: ['25% increased Critical Hit Chance', '+2 to Level of all Projectile Skills'], implicitCount: 1 },
      { slot: 'boots', name: 'Shadow Tread', base: 'Daggerfoot Shoes', rarity: 'rare', mods: ['35% increased Movement Speed', '+98 to Maximum Life'], implicitCount: 0 },
    ],
    tree: { version: '1_0', nodes: [50459, 28992] },
    notes: '',
  };

  const rep = auditFollowStage(stage, build, dataset);
  assert.equal(rep.score, 100, `Expected score 100, got ${rep.score}: ${JSON.stringify(rep.findings)}`);
  assert.equal(rep.grade, 'S');
  assert.equal(rep.findings.length, 0);
  assert.equal(Object.keys(rep.gemBadges).length, 0);
});

test('Gemling Legionnaire allows duplicate supports across skills without penalty', () => {
  const build = {
    format: 1,
    id: 'test-gemling',
    name: 'Gemling Grenadier',
    className: 'Mercenary',
    ascendancy: 'Gemling Legionnaire',
    source: { kind: 'pob', url: '' },
    importedAt: Date.now(),
    notes: '',
    stages: [],
  };
  const stage = {
    id: 'act3',
    title: 'Act 3 Lv 40',
    level: 40,
    levelFrom: 'source',
    act: 3,
    userLevel: null,
    groups: [
      { label: 'Explosive Grenade', enabled: true, gems: [gem('Explosive Grenade', false, 12), gem('Multishot II'), gem('Elemental Armament II')] },
      { label: 'Gas Grenade', enabled: true, gems: [gem('Gas Grenade', false, 12), gem('Multishot II')] },
    ],
    items: [],
    tree: { version: '1_0', nodes: [] },
    notes: '',
  };
  const rep = auditFollowStage(stage, build, dataset);
  assert.equal(rep.score, 100);
  assert.equal(rep.counts.critical + rep.counts.high + rep.counts.warn, 0);
  assert.equal(rep.counts.info, 1);
});

test('multi-skill Ice-Tipped Arrows accepts Cold Attunement, Magnified Area II, Elemental Armament II, Short Fuse I, Longshot II with 0 alerts', () => {
  const ita = dataset.skills['ice-tipped arrows'];
  assert.ok(ita, 'Ice-Tipped Arrows must exist in dataset');
  assert.ok(Array.isArray(ita.tagSets) && ita.tagSets.length >= 2, 'Ice-Tipped Arrows must have multiple tagSets');

  for (const supName of ['cold attunement', 'magnified area i', 'magnified area ii', 'elemental armament ii', 'short fuse i', 'longshot ii']) {
    assert.equal(
      isSupportCompatible(ita, dataset.supports[supName]),
      true,
      `Expected ${supName} to be compatible with Ice-Tipped Arrows`,
    );
  }
  assert.equal(
    isSupportCompatible(ita, dataset.supports['frozen spite']),
    false,
    'Frozen Spite must remain incompatible with Ice-Tipped Arrows',
  );
  assert.ok(
    !ita.rec.some((r) => normExact(r) === 'frozen spite'),
    'Stale GGG rec Frozen Spite must be pruned from Ice-Tipped Arrows rec list',
  );

  const build = {
    format: 1,
    id: 'test-ita',
    name: 'Ice-Tipped Arrows Deadeye',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    source: { kind: 'pob', url: '' },
    importedAt: Date.now(),
    notes: '',
    stages: [],
  };
  const stage = {
    id: 'endgame',
    title: 'Endgame Lv 88',
    level: 88,
    levelFrom: 'source',
    act: null,
    userLevel: null,
    groups: [
      {
        label: 'Ice-Tipped Arrows',
        enabled: true,
        gems: [
          gem('Ice-Tipped Arrows', false, 20),
          gem('Cold Attunement'),
          gem('Magnified Area II'),
          gem('Elemental Armament II'),
          gem('Short Fuse I'),
          gem('Longshot II'),
        ],
      },
    ],
    items: [],
    tree: { version: '1_0', nodes: [50459] },
    notes: '',
  };
  const rep = auditFollowStage(stage, build, dataset);
  assert.equal(rep.score, 100, `Expected score 100, got ${rep.score}: ${JSON.stringify(rep.findings)}`);
  assert.equal(rep.findings.length, 0);
});

test('Ice-Tipped Arrows with Frozen Spite flags 0% DPS and recommends a compatible non-Frozen Spite replacement', () => {
  const build = {
    format: 1,
    id: 'test-ita-fs',
    name: 'Ice-Tipped Arrows Test',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    source: { kind: 'pob', url: '' },
    importedAt: Date.now(),
    notes: '',
    stages: [],
  };
  const stage = {
    id: 'maps',
    title: 'Maps Lv 75',
    level: 75,
    levelFrom: 'source',
    act: null,
    userLevel: null,
    groups: [
      {
        label: 'Ice-Tipped Arrows',
        enabled: true,
        gems: [gem('Ice-Tipped Arrows', false, 18), gem('Frozen Spite'), gem('Cold Attunement')],
      },
    ],
    items: [],
    tree: { version: '1_0', nodes: [50459] },
    notes: '',
  };
  const rep = auditFollowStage(stage, build, dataset);
  const f = rep.findings.find((x) => x.badgeKind === 'zero' && x.gemName === 'Frozen Spite');
  assert.ok(f, 'Frozen Spite must be flagged as 0% DPS');
  const replName = String(f.after || '').split(': ').pop() || '';
  assert.ok(replName && normExact(replName) !== 'frozen spite', `Replacement must not be Frozen Spite (got ${f.after})`);
  assert.ok(normExact(replName) !== 'cold attunement', `Replacement must not duplicate Cold Attunement (got ${f.after})`);
  assert.equal(isSupportCompatible(dataset.skills['ice-tipped arrows'], dataset.supports[normExact(replName)]), true);
});

test('4 broken supports on Ice Shot get 4 distinct, compatible replacements and sanitizedStage passes re-audit cleanly', () => {
  const build = {
    format: 1,
    id: 'test-unique-rep',
    name: 'Broken Ice Shot Deadeye',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    source: { kind: 'pob', url: '' },
    importedAt: Date.now(),
    notes: '',
    stages: [],
  };
  const stage = {
    id: 'maps',
    title: 'Maps Lv 80',
    level: 80,
    levelFrom: 'source',
    act: null,
    userLevel: null,
    groups: [
      {
        label: 'Ice Shot',
        enabled: true,
        gems: [
          gem('Ice Shot', false, 20),
          gem('Considered Casting'),
          gem('Rapid Casting II'),
          gem('Minion Mastery'),
          gem('Volatility'),
          gem('Longshot II'),
        ],
      },
    ],
    items: [],
    tree: { version: '1_0', nodes: [50459] },
    notes: '',
  };
  const rep = auditFollowStage(stage, build, dataset);
  const afters = rep.findings.filter((f) => f.after).map((f) => String(f.after).split(': ').pop() || '');
  assert.equal(afters.length, 4, `Expected 4 replacement suggestions, got ${afters.length}: ${JSON.stringify(afters)}`);
  const families = new Set(afters.map((n) => normExact(n).replace(/\s+(i|ii|iii|iv|v)$/i, '')));
  assert.equal(families.size, 4, `All 4 replacements must have distinct families, got ${JSON.stringify(afters)}`);
  for (const name of afters) {
    assert.ok(normExact(name) !== 'longshot ii', 'Must not duplicate existing Longshot II');
    const sup = dataset.supports[normExact(name)];
    assert.ok(sup, `Recommended support '${name}' must exist in Patch 1.0 dataset`);
    assert.equal(isSupportCompatible(dataset.skills['ice shot'], sup), true, `Recommended '${name}' must be compatible with Ice Shot`);
  }

  // Verify sanitizedStage produces zero duplicates and zero critical/high support errors on re-audit
  assert.ok(rep.sanitizedStage, 'sanitizedStage must be generated');
  assert.equal(rep.sanitizedGroups.length, 1);
  assert.equal(rep.sanitizedGroups[0].changedCount, 4);
  const sanitizedSupports = rep.sanitizedStage.groups[0].gems.filter((g) => g.support).map((g) => normExact(g.name));
  assert.equal(new Set(sanitizedSupports).size, sanitizedSupports.length, 'Sanitized group must have 0 duplicate supports');

  const reAudit = auditFollowStage(rep.sanitizedStage, build, dataset);
  const badSupports = reAudit.findings.filter(
    (f) => (f.category === 'support' || f.category === 'patch10') && (f.severity === 'critical' || f.severity === 'high'),
  );
  assert.equal(badSupports.length, 0, `Sanitized stage must have 0 critical/high support issues, got: ${JSON.stringify(badSupports)}`);
});

test('minion skill (Raging Spirits + Fire Attunement) and Meta group (Cast on Critical + Comet) produce 0 false positives', () => {
  const rs = dataset.skills['raging spirits'];
  assert.ok(rs, 'Raging Spirits must exist');
  assert.equal(isSupportCompatible(rs, dataset.supports['fire attunement']), true, 'Fire Attunement must work on Raging Spirits via minion_types');

  const build = {
    format: 1,
    id: 'test-meta',
    name: 'CoC Comet Stormweaver',
    className: 'Sorceress',
    ascendancy: 'Stormweaver',
    source: { kind: 'pob', url: '' },
    importedAt: Date.now(),
    notes: '',
    stages: [],
  };
  const stage = {
    id: 'endgame',
    title: 'Endgame Lv 88',
    level: 88,
    levelFrom: 'source',
    act: null,
    userLevel: null,
    groups: [
      {
        label: 'Cast on Critical',
        enabled: true,
        gems: [
          gem('Cast on Critical', false, 20),
          gem('Comet', false, 20),
          gem('Elemental Penetration'),
          gem('Boundless Energy II'),
        ],
      },
      {
        label: 'Raging Spirits',
        enabled: true,
        gems: [gem('Raging Spirits', false, 20), gem('Fire Attunement')],
      },
    ],
    items: [],
    tree: { version: '1_0', nodes: [] },
    notes: '',
  };
  const rep = auditFollowStage(stage, build, dataset);
  assert.equal(rep.findings.filter((f) => f.badgeKind === 'zero').length, 0, `Unexpected zero-benefit false positives: ${JSON.stringify(rep.findings)}`);
});

test('treeRoute builds shortest-path BFS Notables, removes trap Keystones into refundNodes, and produces valid sanitizedTree', () => {
  const build = {
    format: 1,
    id: 'test-route',
    name: 'Crit Ice Shot Deadeye',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    source: { kind: 'pob', url: '' },
    importedAt: Date.now(),
    notes: '',
    stages: [],
  };
  const stage = {
    id: 'maps',
    title: 'Maps Lv 80',
    level: 80,
    levelFrom: 'source',
    act: null,
    userLevel: null,
    groups: [
      {
        label: 'Ice Shot',
        enabled: true,
        gems: [gem('Ice Shot', false, 20), gem('Longshot II'), gem('Elemental Armament II')],
      },
      {
        label: 'Herald of Ice',
        enabled: true,
        gems: [gem('Herald of Ice', false, 20), gem('Cold Mastery')],
      },
    ],
    items: [],
    // Include Ranger start + 2 trap Keystones (Avatar of Fire 18684, Embrace the Night 14793)
    tree: { version: '1_0', nodes: [50459, 18684, 14793] },
    notes: '',
  };

  const rep = auditFollowStage(stage, build, dataset);
  const tr = rep.treeRoute;
  assert.equal(tr.mode, 'upgrade');
  assert.equal(tr.refundNodes.length, 2, `Expected 2 refunded trap keystones, got ${tr.refundNodes.length}`);
  assert.ok(tr.steps.length >= 3, `Expected >= 3 BFS Notable route steps, got ${tr.steps.length}`);
  assert.ok(tr.totalAddedPoints > 0, 'Route must report positive added points');
  for (const st of tr.steps) {
    assert.ok(st.pathIds.length === st.pointCost, `Step ${st.name}: pathIds length must match pointCost`);
    assert.ok(st.pathIds[st.pathIds.length - 1] === st.nodeId, `Step ${st.name}: path must end at target Notable`);
    assert.ok(st.stats.length > 0, `Step ${st.name}: must include official 1.0 stats`);
  }
  assert.ok(tr.sanitizedTree, 'sanitizedTree must be built');
  assert.ok(!tr.sanitizedTree.nodes.includes(18684), 'Avatar of Fire must be removed from sanitizedTree');
  assert.ok(!tr.sanitizedTree.nodes.includes(14793), 'Embrace the Night must be removed from sanitizedTree');
  for (const id of tr.addedNodeIds) {
    assert.ok(tr.sanitizedTree.nodes.includes(id), `Added node ${id} must be present in sanitizedTree`);
  }
});

console.log(`${checked} follow-audit tests checked, ${errors} errors.`);
if (errors) process.exit(1);
