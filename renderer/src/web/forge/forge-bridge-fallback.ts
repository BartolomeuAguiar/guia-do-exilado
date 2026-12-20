import type { FollowSlot } from '../../../../ipc/models';
import type { ExiladoBridge } from '../../../../ipc/types';
import type { ForgeCharacterProfile } from '../../../../ipc/forge-types';

const STORAGE_KEY = 'gde-forge-char-demo';

function readChar(): ForgeCharacterProfile | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as ForgeCharacterProfile | null;
  } catch {
    return null;
  }
}

function writeChar(v: ForgeCharacterProfile | null): void {
  try {
    if (v) localStorage.setItem(STORAGE_KEY, JSON.stringify(v));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore storage quota errors */
  }
}

/** Browser-mode fallback for window.exilado.forge (kept outside bridge.ts so host diff stays 2 lines). */
export function createForgeFallback(appOnly: () => string): ExiladoBridge['forge'] {
  const listeners = new Set<(c: ForgeCharacterProfile | null) => void>();
  let char: ForgeCharacterProfile | null = readChar();
  const emit = (c: ForgeCharacterProfile | null) => {
    char = c;
    writeChar(c);
    for (const cb of listeners) cb(c);
  };
  const ensure = (): ForgeCharacterProfile =>
    char ?? {
      format: 1,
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
  return {
    getCharacter: async () => char,
    upstreamStatus: async () => ({ exists: false, updatedAt: null }),
    importUpstream: async () => ({ ok: false, code: 'unsupported', error: appOnly() }),
    listGggCharacters: async () => ({ ok: false, code: 'unsupported', error: appOnly() }),
    importGggCharacter: async () => ({ ok: false, code: 'unsupported', error: appOnly() }),
    importNinjaCharacter: async () => ({ ok: false, code: 'unsupported', error: appOnly() }),
    importCharacterInput: async () => ({ ok: false, code: 'unsupported', error: appOnly() }),
    importCharacterXmlFile: async () => ({ ok: false, code: 'unsupported', error: appOnly() }),
    refreshCharacter: async () => ({ ok: false, code: 'unsupported', error: appOnly() }),
    setCharacterSlot: async (slot, item) => {
      const cur = ensure();
      const rest = cur.items.filter((it) => it.slot !== slot);
      const next: ForgeCharacterProfile = {
        ...cur,
        items: item ? [...rest, { ...item, slot: slot as FollowSlot }] : rest,
        importedAt: Date.now(),
      };
      emit(next);
      return { ok: true, data: next };
    },
    setCharacterMeta: async (patch) => {
      const cur = ensure();
      const next: ForgeCharacterProfile = {
        ...cur,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.level !== undefined ? { level: patch.level } : {}),
        ...(patch.resPenalty !== undefined ? { resPenalty: patch.resPenalty } : {}),
        ...(patch.className !== undefined ? { className: patch.className } : {}),
        ...(patch.ascendancy !== undefined ? { ascendancy: patch.ascendancy } : {}),
        importedAt: Date.now(),
      };
      emit(next);
      return { ok: true, data: next };
    },
    evaluateCharacterPob: async () => ({ ok: false, error: appOnly(), code: 'APP_ONLY' }),
    clearCharacter: async () => {
      emit(null);
      return true;
    },
    onCharacterChanged: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}
