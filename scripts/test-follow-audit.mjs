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

console.log(`${checked} follow-audit tests checked, ${errors} errors.`);
if (errors) process.exit(1);
