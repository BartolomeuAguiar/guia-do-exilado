// Checks Build Forge plugin integrity: host hooks + PT-BR/EN parity in forge-i18n.ts + zero host i18n leaks.
// Usage: npm run forge:check
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
let errors = 0;
const fail = (msg) => {
  errors++;
  console.error('ERRO:', msg);
};

// 1. Verify all host plugin anchors are applied
try {
  execFileSync(process.execPath, [path.join(root, 'scripts/forge/apply-plugin.mjs'), '--check'], { stdio: 'inherit' });
} catch {
  fail('apply-plugin.mjs --check falhou');
}

// 2. Parse FORGE_PT and FORGE_EN dictionaries from forge-i18n.ts
const i18nSrc = fs.readFileSync(path.join(root, 'renderer/src/web/forge/forge-i18n.ts'), 'utf8');
const extractDict = (constName) => {
  const m = new RegExp(`export const ${constName}: Record<string, string> = \\{([\\s\\S]*?)\\n\\};`).exec(i18nSrc);
  if (!m) return new Map();
  const out = new Map();
  for (const line of m[1].matchAll(/^\s*'([^']+)':\s*'((?:\\'|[^'])*)',?\s*$/gm)) {
    out.set(line[1], line[2]);
  }
  return out;
};

const pt = extractDict('FORGE_PT');
const en = extractDict('FORGE_EN');
if (pt.size === 0 || en.size === 0) fail('Não foi possível ler FORGE_PT / FORGE_EN em forge-i18n.ts');

for (const k of pt.keys()) if (!en.has(k)) fail(`chave só em FORGE_PT: ${k}`);
for (const k of en.keys()) if (!pt.has(k)) fail(`chave só em FORGE_EN: ${k}`);

const params = (v) => [...v.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
for (const [k, v] of pt) {
  if (en.has(k) && params(v) !== params(en.get(k))) {
    fail(`parâmetros diferentes em ${k}: ${params(v)} x ${params(en.get(k))}`);
  }
}

const accent = /[ãõçáéíóúâêôà]/i;
for (const [k, v] of en) {
  if (accent.test(v)) fail(`texto com acento PT em FORGE_EN: ${k} = ${v.slice(0, 60)}`);
}

// 3. Verify all | ft and .ft('...') keys in renderer/src/web/forge/ exist in FORGE_PT
const forgeDir = path.join(root, 'renderer/src/web/forge');
let used = 0;
for (const name of fs.readdirSync(forgeDir)) {
  if (!/\.(ts|html)$/.test(name) || name === 'forge-i18n.ts') continue;
  const src = fs.readFileSync(path.join(forgeDir, name), 'utf8');
  const keys = [
    ...[...src.matchAll(/'([a-zA-Z][\w-]*(?:\.[\w-]+)+)'\s*\|\s*ft\b/g)].map((m) => m[1]),
    ...[...src.matchAll(/\.ft\(\s*'([a-zA-Z][\w-]*(?:\.[\w-]+)+)'\s*[,)]/g)].map((m) => m[1]),
  ];
  for (const k of keys) {
    used++;
    if (!pt.has(k)) fail(`chave ft sem texto em forge-i18n.ts: ${k} (${name})`);
  }
  // Ensure Forge templates never accidentally leak `| t` (which would fail check:i18n)
  if (name.endsWith('.html') && /'\s*\|\s*t\b/.test(src)) {
    fail(`template Forge usando pipe | t em vez de | ft: ${name}`);
  }
}

console.log(`forge i18n: ${pt.size} chaves PT-BR, ${en.size} chaves EN, ${used} usos conferidos.`);
if (errors) {
  console.error(`\n${errors} problema(s) no plugin Build Forge.`);
  process.exit(1);
}
console.log('Plugin Build Forge OK.');
