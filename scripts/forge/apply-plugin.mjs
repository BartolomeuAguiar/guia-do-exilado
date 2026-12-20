// Idempotent Build Forge plugin anchor manager for Guia do Exilado (v0.12+).
// Usage:
//   node scripts/forge/apply-plugin.mjs          # apply all minimal host hooks + dev hotkey fixes
//   node scripts/forge/apply-plugin.mjs --check  # verify all hooks are present (CI / pre-commit)
//   node scripts/forge/apply-plugin.mjs --remove # cleanly strip all Forge hooks before upstream sync
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const mode = process.argv.includes('--check') ? 'check' : process.argv.includes('--remove') ? 'remove' : 'apply';

const START = '// --- slot: forge ---';
const END = '// --- end slot: forge ---';
const HTML_START = '<!-- slot: forge -->';
const HTML_END = '<!-- end slot: forge -->';

function detectEol(text) {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

function normEol(text, eol) {
  return text.replace(/\r?\n/g, eol);
}

/** Inserts or updates a tagged delimited block immediately after an anchor substring. */
function patchBlock(relPath, anchor, blockLines, { tag = 'forge', html = false, indent = '' } = {}) {
  const start = html ? `<!-- slot: ${tag} -->` : `// --- slot: ${tag} ---`;
  const end = html ? `<!-- end slot: ${tag} -->` : `// --- end slot: ${tag} ---`;
  const full = path.join(root, relPath);
  const raw = fs.readFileSync(full, 'utf8');
  const eol = detectEol(raw);
  const block = [indent + start, ...blockLines.map((l) => (l ? indent + l : '')), indent + end].join(eol);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:\\r?\\n)[ \\t]*${esc(start)}[\\s\\S]*?${esc(end)}`, 'm');

  if (mode === 'check') {
    if (!re.test(raw)) return { ok: false, msg: `${relPath}: missing block (${start})` };
    return { ok: true, changed: false };
  }
  if (mode === 'remove') {
    if (!re.test(raw)) return { ok: true, changed: false };
    const next = raw.replace(re, '');
    fs.writeFileSync(full, next, 'utf8');
    return { ok: true, changed: true };
  }
  if (re.test(raw)) {
    const next = raw.replace(re, `${eol}${block}`);
    if (next !== raw) {
      fs.writeFileSync(full, next, 'utf8');
      return { ok: true, changed: true };
    }
    return { ok: true, changed: false };
  }
  const anchorNorm = normEol(anchor, eol);
  const idx = raw.indexOf(anchorNorm);
  if (idx < 0) return { ok: false, msg: `${relPath}: anchor not found (${anchor.slice(0, 60)})` };
  const pos = idx + anchorNorm.length;
  const next = raw.slice(0, pos) + eol + block + raw.slice(pos);
  fs.writeFileSync(full, next, 'utf8');
  return { ok: true, changed: true };
}

/** Exact single-expression replacement with reversible support. */
function patchReplace(relPath, before, after, label) {
  const full = path.join(root, relPath);
  const raw = fs.readFileSync(full, 'utf8');
  const eol = detectEol(raw);
  const b = normEol(before, eol);
  const a = normEol(after, eol);

  if (mode === 'check') {
    if (!raw.includes(a)) return { ok: false, msg: `${relPath}: missing patch (${label})` };
    return { ok: true, changed: false };
  }
  if (mode === 'remove') {
    if (!raw.includes(a)) return { ok: true, changed: false };
    fs.writeFileSync(full, raw.replace(a, b), 'utf8');
    return { ok: true, changed: true };
  }
  if (raw.includes(a)) return { ok: true, changed: false };
  if (!raw.includes(b)) return { ok: false, msg: `${relPath}: target not found (${label})` };
  fs.writeFileSync(full, raw.replace(b, a), 'utf8');
  return { ok: true, changed: true };
}

function patchPackageJson() {
  const relPath = 'package.json';
  const full = path.join(root, relPath);
  const raw = fs.readFileSync(full, 'utf8');
  const eol = detectEol(raw);
  const pkg = JSON.parse(raw);

  const devOrig = 'npm run content && concurrently -k -n ng,electron "ng serve --port 4300" "wait-on http-get://localhost:4300 && node scripts/dev-electron.mjs"';
  const devFixed = 'npm run content && concurrently -k -n ng,electron "ng serve --host 127.0.0.1 --port 4300" "wait-on http-get://127.0.0.1:4300 && node scripts/dev-electron.mjs"';
  const forgeScripts = {
    'forge:apply': 'node scripts/forge/apply-plugin.mjs',
    'forge:check': 'node scripts/forge/check-forge.mjs',
    'forge:test': 'node --no-warnings scripts/forge/test-forge.mjs',
  };

  if (mode === 'check') {
    if (pkg.scripts.dev !== devFixed) return { ok: false, msg: 'package.json: dev script not patched for 127.0.0.1' };
    for (const [k, v] of Object.entries(forgeScripts)) {
      if (pkg.scripts[k] !== v) return { ok: false, msg: `package.json: missing script ${k}` };
    }
    return { ok: true, changed: false };
  }

  let changed = false;
  if (mode === 'remove') {
    if (pkg.scripts.dev === devFixed) {
      pkg.scripts.dev = devOrig;
      changed = true;
    }
    for (const k of Object.keys(forgeScripts)) {
      if (k in pkg.scripts) {
        delete pkg.scripts[k];
        changed = true;
      }
    }
  } else {
    if (pkg.scripts.dev === devOrig) {
      pkg.scripts.dev = devFixed;
      changed = true;
    }
    for (const [k, v] of Object.entries(forgeScripts)) {
      if (pkg.scripts[k] !== v) {
        pkg.scripts[k] = v;
        changed = true;
      }
    }
  }

  if (changed) {
    fs.writeFileSync(full, JSON.stringify(pkg, null, 2).replace(/\n/g, eol) + eol, 'utf8');
  }
  return { ok: true, changed };
}

const results = [
  // 1. main/src/main.cjs
  patchBlock(
    'main/src/main.cjs',
    "const patrimonyIpc = require('./patrimony/patrimony-ipc.cjs');",
    ["const forgePlugin = require('./forge/forge-plugin.cjs');"],
    { tag: 'forge:import' },
  ),
  patchBlock(
    'main/src/main.cjs',
    '  patrimonyIpc.registerPatrimonyIpc();',
    ['forgePlugin.registerForgeIpc();'],
    { tag: 'forge:register', indent: '  ' },
  ),

  // 2. main/src/preload.cjs
  patchBlock(
    'main/src/preload.cjs',
    "    onProgress: on('patrimony:progress'),\n  },",
    ["forge: require('./forge/forge-preload.cjs')(ipcRenderer, on),"],
    { tag: 'forge', indent: '  ' },
  ),

  // 3. ipc/types.ts
  patchBlock(
    'ipc/types.ts',
    "} from './models';",
    [
      "import type { ForgeCharacterItem, ForgeCharacterProfile, ForgeGggCharacterEntry, ForgeReply, ForgeUpstreamCharStatus } from './forge-types';",
      "export type * from './forge-types';",
    ],
    { tag: 'forge:import' },
  ),
  patchBlock(
    'ipc/types.ts',
    '  patrimony: ExiladoPatrimonyApi;',
    ['forge: ExiladoForgeApi;'],
    { tag: 'forge:prop', indent: '  ' },
  ),
  patchBlock(
    'ipc/types.ts',
    '  onProgress(cb: (p: PatrimonyProgress) => void): Unsub;\n}',
    [
      'export interface ExiladoForgeApi {',
      '  getCharacter(): Promise<ForgeCharacterProfile | null>;',
      '  upstreamStatus(): Promise<ForgeUpstreamCharStatus>;',
      '  importUpstream(): Promise<ForgeReply<ForgeCharacterProfile>>;',
      '  listGggCharacters(accountName?: string): Promise<ForgeReply<ForgeGggCharacterEntry[]>>;',
      '  importGggCharacter(opts: { character: string; accountName?: string; league?: string }): Promise<ForgeReply<ForgeCharacterProfile>>;',
      '  importNinjaCharacter(opts: { account: string; league: string; character: string }): Promise<ForgeReply<ForgeCharacterProfile>>;',
      '  importCharacterInput(input: string): Promise<ForgeReply<ForgeCharacterProfile>>;',
      '  importCharacterXmlFile(): Promise<ForgeReply<ForgeCharacterProfile | null>>;',
      '  refreshCharacter(): Promise<ForgeReply<ForgeCharacterProfile>>;',
      '  setCharacterSlot(slot: string, item: ForgeCharacterItem | null): Promise<ForgeReply<ForgeCharacterProfile>>;',
      '  setCharacterMeta(patch: { name?: string; level?: number; resPenalty?: number; className?: string; ascendancy?: string }): Promise<ForgeReply<ForgeCharacterProfile>>;',
      '  evaluateCharacterPob(itemText: string): Promise<PobReply<PobEvaluateData>>;',
      '  clearCharacter(): Promise<boolean>;',
      '  onCharacterChanged(cb: (char: ForgeCharacterProfile | null) => void): Unsub;',
      '}',
    ],
    { tag: 'forge:api' },
  ),

  // 4. renderer/src/web/background/bridge.ts
  patchBlock(
    'renderer/src/web/background/bridge.ts',
    "import { demoPatrimonyProgress, demoPatrimonyState } from '../patrimony/patrimony-demo';",
    ["import { createForgeFallback } from '../forge/forge-bridge-fallback';"],
    { tag: 'forge:import' },
  ),
  patchBlock(
    'renderer/src/web/background/bridge.ts',
    '        onProgress: (cb) => {\n          listeners.add(cb);\n          return () => listeners.delete(cb);\n        },\n      };\n    })(),',
    ['forge: createForgeFallback(appOnly),'],
    { tag: 'forge:fallback', indent: '    ' },
  ),

  // 5. renderer/src/web/app.routes.ts
  patchBlock(
    'renderer/src/web/app.routes.ts',
    "      { path: 'meu-personagem', loadComponent: () => import('./my-character/my-character.component').then((m) => m.MyCharacterComponent) },",
    ["{ path: 'forge', loadComponent: () => import('./forge/forge-page.component').then((m) => m.ForgePageComponent) },"],
    { tag: 'forge', indent: '      ' },
  ),

  // 6. renderer/src/web/shell/nav-groups.ts
  patchBlock(
    'renderer/src/web/shell/nav-groups.ts',
    "      { path: '/meu-personagem', icon: 'hood', label: 'nav.myCharacter' },",
    ["{ path: '/forge', icon: 'spark', label: 'Build Forge' },"],
    { tag: 'forge', indent: '      ' },
  ),

  // 7. renderer/src/web/builds/follow/follow-page.component.ts & .html
  patchBlock(
    'renderer/src/web/builds/follow/follow-page.component.ts',
    "import { FollowService } from './follow.service';",
    ["import { ForgeFollowBannerComponent } from '../../forge/forge-follow-banner.component';"],
    { tag: 'forge' },
  ),
  patchReplace(
    'renderer/src/web/builds/follow/follow-page.component.ts',
    'FollowSwapDialogComponent],',
    'FollowSwapDialogComponent, ForgeFollowBannerComponent],',
    'FollowPageComponent imports ForgeFollowBannerComponent',
  ),
  patchBlock(
    'renderer/src/web/builds/follow/follow-page.component.html',
    '      @if (stage(); as s) {',
    ['<app-forge-follow-banner [stage]="s" [build]="b" [title]="stageTitle()" />'],
    { tag: 'forge', html: true, indent: '        ' },
  ),
];

// 8. Dev-mode hotkeys fix (127.0.0.1 + gde:// proxy in dev + DEFAULT_HOTKEYS + dev-diag log)
results.push(
  patchPackageJson(),
  patchReplace(
    'scripts/dev-electron.mjs',
    "ELECTRON_DEV_URL: 'http://localhost:4300'",
    "ELECTRON_DEV_URL: 'http://127.0.0.1:4300'",
    'dev-electron 127.0.0.1',
  ),
  patchReplace(
    'main/src/windowing/overlays.cjs',
    `  protocol.handle('gde', (req) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\\/+/, '') || 'index.html';
    } catch {
      return new Response('', { status: 400 });
    }
    const file = path.normalize(path.join(RENDERER_DIR, rel));`,
    `  protocol.handle('gde', (req) => {
    let parsed;
    try {
      parsed = new URL(req.url);
    } catch {
      return new Response('', { status: 400 });
    }
    const rel = decodeURIComponent(parsed.pathname).replace(/^\\/+/, '') || 'index.html';
    // --- slot: forge --- (proxy gde:// to Angular dev server on 127.0.0.1 so overlays & hotkeys work in dev)
    if (DEV_URL) {
      const target = \`\${DEV_URL.replace(/\\/+$/, '')}/\${rel}\${parsed.search || ''}\`;
      return net.fetch(target, { headers: req.headers, method: req.method });
    }
    // --- end slot: forge ---
    const file = path.normalize(path.join(RENDERER_DIR, rel));`,
    'overlays gde:// dev proxy',
  ),
  patchReplace(
    'main/src/windowing/overlays.cjs',
    `function overlayUrl(hash, host = 'overlay') {
  if (DEV_URL) return \`\${DEV_URL.replace('localhost', host === 'item' ? '[::1]' : '127.0.0.1')}/#/\${hash}\`;
  return \`gde://\${host}/index.html#/\${hash}\`;
}`,
    `function overlayUrl(hash, host = 'overlay') {
  return \`gde://\${host}/index.html#/\${hash}\`;
}`,
    'overlays overlayUrl unified gde://',
  ),
  patchReplace(
    'main/src/shortcuts/hotkeys.cjs',
    '  const hk = shared.config?.hotkeys || {};',
    `  // --- slot: forge --- (fallback defaults so hotkeys work on fresh dev userData)
  const hk = {
    toggleHud: 'Alt+H', guideHold: 'Escape', omnikey: 'Capslock', hideout: 'F5',
    macroMenu: 'F3', regexMenu: 'F6', priceCheck: 'Ctrl+D', priceLocked: 'Ctrl+Alt+D',
    pobCompare: 'Ctrl+Shift+C', zoneLayouts: 'Alt+L', passiveTree: 'Alt+T',
    stashPrices: 'F7', runeshape: 'Alt+R', followBuild: 'Alt+B', liveSearch: 'F8',
    ...(shared.config?.hotkeys || {}),
  };
  // --- end slot: forge ---`,
    'hotkeys DEFAULT_HOTKEYS fallback',
  ),
  patchReplace(
    'main/src/app/debug-log.cjs',
    "    fs.appendFileSync(debugFile, new Date().toISOString() + ' ' + scrubPersonal(line) + '\\n');",
    `    const safe = scrubPersonal(line);
    fs.appendFileSync(debugFile, new Date().toISOString() + ' ' + safe + '\\n');
    // --- slot: forge --- (dev console diagnostics for hotkeys & overlays)
    if (process.env.ELECTRON_DEV_URL && /^(inicio|foco|atalho|jogo como administrador|jogo não encontrado|ipc recusado|overlay:|.+: janela não|.+: erro)/i.test(String(args[0] || ''))) {
      console.log('[dev-diag]', safe);
    }
    // --- end slot: forge ---`,
    'debug-log dev-diag output',
  ),
);

const failed = results.filter((r) => !r.ok);
const changed = results.filter((r) => r.changed).length;

if (failed.length) {
  for (const f of failed) console.error('ERRO:', f.msg);
  process.exit(1);
}

console.log(`forge plugin (${mode}): ${results.length} ganchos OK (${changed} alterado(s)).`);
