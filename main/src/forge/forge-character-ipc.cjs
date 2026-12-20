'use strict';
// Isolated IPC handlers for Build Forge ("slot: forge") — zero collision with v0.12.0's official slot: character.
const fs = require('node:fs');
const path = require('node:path');
const { app, dialog, ipcMain } = require('electron');
const shared = require('../app/shared.cjs');
const { dlog } = require('../app/debug-log.cjs');
const { tr } = require('../app/lang.cjs');
const overlays = () => require('../windowing/overlays.cjs');
const { FollowError, toReply } = require('../follow/follow-errors.cjs');
const { isPobXml } = require('../pob/pob-build-data.cjs');
const store = require('./forge-character-store.cjs');
const importer = require('./forge-character-import.cjs');

const MAX_POB_BYTES = 16 * 1024 * 1024;
const REFRESH_GAP_MS = 30_000;

let busy = false;
let lastRefresh = 0;

function fromMain(e) {
  return Boolean(
    shared.mainWin &&
      !shared.mainWin.isDestroyed() &&
      e.sender === shared.mainWin.webContents &&
      e.senderFrame === shared.mainWin.webContents.mainFrame,
  );
}

function broadcast(char) {
  overlays().send(shared.mainWin, 'forge:char-changed', char);
}

async function reply(work) {
  try {
    return { ok: true, data: await work() };
  } catch (err) {
    const code = err instanceof FollowError ? err.code : 'error';
    dlog('forge char: falha', { code });
    return toReply(err);
  }
}

async function withBusy(work) {
  if (busy) throw new FollowError('busy', 'Character import already in progress');
  busy = true;
  try {
    return await work();
  } finally {
    busy = false;
  }
}

function registerForgeCharacterIpc() {
  const userData = app.getPath('userData');
  const pobBuildsDir = path.join(userData, 'pob-builds');
  store.initCharacterStore(path.join(userData, 'forge'), pobBuildsDir);

  ipcMain.handle('forge:char-get', () => store.loadCharacter());

  ipcMain.handle('forge:char-upstream-status', () => importer.getUpstreamCharacterStatus(pobBuildsDir));

  ipcMain.handle('forge:char-import-upstream', (e) =>
    fromMain(e)
      ? reply(() =>
          withBusy(async () => {
            const { character, xml } = await importer.importUpstreamCharacterXml(pobBuildsDir);
            const saved = store.saveCharacter(character, { xml });
            if (!saved) throw new FollowError('invalid', 'Could not save character');
            broadcast(saved);
            dlog('forge char: sincronizado do Meu Personagem v0.12', { itens: saved.items.length, nivel: saved.level });
            return saved;
          }),
        )
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-list-ggg', (e, accountName) =>
    fromMain(e)
      ? reply(() => importer.listGggCharacters(String(accountName || '')))
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-import-ggg', (e, opts) =>
    fromMain(e)
      ? reply(() =>
          withBusy(async () => {
            const o = opts && typeof opts === 'object' ? opts : {};
            const { character, xml } = await importer.importGggCharacter({
              character: o.character,
              accountName: o.accountName,
              league: o.league,
            });
            const saved = store.saveCharacter(character, { xml });
            if (!saved) throw new FollowError('invalid', 'Could not save character');
            broadcast(saved);
            dlog('forge char: importado via GGG', { itens: saved.items.length, nivel: saved.level });
            return saved;
          }),
        )
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-import-ninja', (e, opts) =>
    fromMain(e)
      ? reply(() =>
          withBusy(async () => {
            const o = opts && typeof opts === 'object' ? opts : {};
            const { character, xml } = await importer.importNinjaCharacter({
              account: o.account,
              league: o.league,
              character: o.character,
            });
            const saved = store.saveCharacter(character, { xml });
            if (!saved) throw new FollowError('invalid', 'Could not save character');
            lastRefresh = Date.now();
            broadcast(saved);
            dlog('forge char: importado via poe.ninja', { itens: saved.items.length, pob: Boolean(saved.pobXmlPath) });
            return saved;
          }),
        )
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-import-input', (e, input) =>
    fromMain(e)
      ? reply(() =>
          withBusy(async () => {
            const { character, xml } = await importer.importCharacterInput(String(input || ''));
            const saved = store.saveCharacter(character, { xml });
            if (!saved) throw new FollowError('invalid', 'Could not save character');
            if (saved.source.kind === 'ninja') lastRefresh = Date.now();
            broadcast(saved);
            dlog('forge char: importado', { fonte: saved.source.kind, itens: saved.items.length, pob: Boolean(saved.pobXmlPath) });
            return saved;
          }),
        )
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-import-xml-file', (e) =>
    fromMain(e)
      ? reply(async () => {
          const picked = await dialog.showOpenDialog(shared.mainWin, {
            title: tr('Selecione o arquivo .xml do seu personagem (PoB2)', 'Select your character .xml file (PoB2)'),
            filters: [{ name: tr('Build PoB2 (XML)', 'PoB2 Build (XML)'), extensions: ['xml'] }],
            properties: ['openFile'],
          });
          if (picked.canceled || !picked.filePaths[0]) return null;
          const filePath = picked.filePaths[0];
          const st = await fs.promises.stat(filePath);
          if (st.size > MAX_POB_BYTES) throw new FollowError('invalid', 'XML too large');
          const xml = await fs.promises.readFile(filePath, 'utf8');
          if (!isPobXml(xml)) throw new FollowError('invalid', 'Not a PoB2 XML file');
          return withBusy(async () => {
            const { character } = await importer.importCharacterInput(xml);
            const baseName = path.basename(filePath, path.extname(filePath));
            const saved = store.saveCharacter(
              { ...character, name: character.name && character.name !== 'Meu Char' ? character.name : baseName },
              { xml },
            );
            if (!saved) throw new FollowError('invalid', 'Could not save character');
            broadcast(saved);
            return saved;
          });
        })
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-refresh', (e) =>
    fromMain(e)
      ? reply(() =>
          withBusy(async () => {
            const current = store.loadCharacter();
            if (!current) throw new FollowError('not-found', 'No character imported');
            if (current.source.kind === 'upstream') {
              const { character, xml } = await importer.importUpstreamCharacterXml(pobBuildsDir);
              const merged = { ...character, resPenalty: current.resPenalty };
              const saved = store.saveCharacter(merged, { xml });
              if (!saved) throw new FollowError('invalid', 'Could not save character');
              broadcast(saved);
              return saved;
            }
            if (current.source.kind === 'ninja' && current.source.url) {
              if (Date.now() - lastRefresh < REFRESH_GAP_MS) throw new FollowError('wait', 'Wait 30s before refreshing again');
              const { character, xml } = await importer.importCharacterInput(current.source.url);
              const merged = { ...character, resPenalty: current.resPenalty };
              const saved = store.saveCharacter(merged, { xml });
              if (!saved) throw new FollowError('invalid', 'Could not save character');
              lastRefresh = Date.now();
              broadcast(saved);
              return saved;
            }
            if (current.source.kind === 'ggg') {
              const { character, xml } = await importer.importGggCharacter({
                character: current.name,
                accountName: current.accountName || '',
                league: current.league || '',
              });
              const merged = { ...character, resPenalty: current.resPenalty };
              const saved = store.saveCharacter(merged, { xml });
              if (!saved) throw new FollowError('invalid', 'Could not save character');
              broadcast(saved);
              return saved;
            }
            throw new FollowError('unsupported', 'This character source cannot be refreshed online');
          }),
        )
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-set-slot', (e, slot, item) =>
    fromMain(e)
      ? reply(async () => {
          const cur = store.loadCharacter() || {
            format: store.CHAR_FORMAT,
            name: 'Meu Char',
            className: '',
            ascendancy: '',
            level: 80,
            source: { kind: 'manual' },
            importedAt: Date.now(),
            resPenalty: -60,
            items: [],
            groups: [],
            tree: null,
            pobXmlPath: null,
          };
          const cleanSlot = String(slot || '').trim();
          const rest = cur.items.filter((it) => it.slot !== cleanSlot);
          let nextItems = rest;
          if (item && typeof item === 'object') {
            const cleaned = store.cleanCharacterItem({ ...item, slot: cleanSlot });
            if (!cleaned) throw new FollowError('invalid', 'Invalid item');
            nextItems = [...rest, cleaned];
          }
          const saved = store.saveCharacter({ ...cur, items: nextItems, importedAt: Date.now() }, { keepXml: true });
          if (!saved) throw new FollowError('invalid', 'Could not save slot');
          broadcast(saved);
          return saved;
        })
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-set-meta', (e, patch) =>
    fromMain(e)
      ? reply(async () => {
          const p = patch && typeof patch === 'object' ? patch : {};
          const cur = store.loadCharacter() || {
            format: store.CHAR_FORMAT,
            name: 'Meu Char',
            className: '',
            ascendancy: '',
            level: 80,
            source: { kind: 'manual' },
            importedAt: Date.now(),
            resPenalty: -60,
            items: [],
            groups: [],
            tree: null,
            pobXmlPath: null,
          };
          const next = {
            ...cur,
            ...(p.name !== undefined ? { name: String(p.name) } : {}),
            ...(p.level !== undefined ? { level: Number(p.level) } : {}),
            ...(p.resPenalty !== undefined ? { resPenalty: Number(p.resPenalty) } : {}),
            ...(p.className !== undefined ? { className: String(p.className) } : {}),
            ...(p.ascendancy !== undefined ? { ascendancy: String(p.ascendancy) } : {}),
            importedAt: Date.now(),
          };
          const saved = store.saveCharacter(next, { keepXml: true });
          if (!saved) throw new FollowError('invalid', 'Could not update character');
          broadcast(saved);
          return saved;
        })
      : { ok: false, code: 'unsupported', error: '' },
  );

  ipcMain.handle('forge:char-evaluate-pob', async (e, itemText) => {
    if (!fromMain(e)) return { ok: false, error: 'Blocked', code: 'BLOCKED' };
    const char = store.loadCharacter();
    if (!char?.pobXmlPath || !fs.existsSync(char.pobXmlPath)) {
      return { ok: false, error: tr('Seu personagem não possui arquivo PoB2 salvo.', 'Your character has no saved PoB2 file.'), code: 'NO_CHAR_POB' };
    }
    const pobPath = String(shared.config?.pob?.pobPath || '');
    if (!pobPath || !shared.pobWorker) {
      return { ok: false, error: tr('Path of Building 2 não está configurado.', 'Path of Building 2 is not configured.'), code: 'NO_POB' };
    }
    try {
      return await shared.pobWorker.evaluateItem({
        itemRaw: String(itemText || ''),
        buildPath: char.pobXmlPath,
        pobPath,
        context: 'MAP',
      });
    } catch (err) {
      return { ok: false, error: String(err?.message || err), code: 'POB_ERROR' };
    }
  });

  ipcMain.handle('forge:char-clear', (e) => {
    if (!fromMain(e)) return false;
    const ok = store.clearCharacter();
    broadcast(null);
    return ok;
  });
}

Object.assign(exports, { registerForgeCharacterIpc });
