import { computed, Injectable, OnDestroy, signal } from '@angular/core';
import type { FollowSlot } from '../../../../ipc/models';
import type { ForgeCharacterItem, ForgeCharacterProfile, ForgeGggCharacterEntry } from '../../../../ipc/forge-types';
import { bridge } from '../background/bridge';
import { computeCharacterTotals } from './forge-char-eval';

const REFRESH_COOLDOWN_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class ForgeCharacterService implements OnDestroy {
  readonly character = signal<ForgeCharacterProfile | null>(null);
  readonly loaded = signal(false);
  readonly busy = signal(false);
  readonly refreshing = signal(false);
  readonly errorCode = signal('');
  readonly errorText = signal('');
  readonly gggLoading = signal(false);
  readonly gggList = signal<ForgeGggCharacterEntry[]>([]);
  readonly cooling = signal(false);
  readonly upstreamExists = signal(false);
  readonly upstreamUpdatedAt = signal<number | null>(null);

  readonly totals = computed(() => {
    const ch = this.character();
    return ch ? computeCharacterTotals(ch) : null;
  });

  readonly hasPob = computed(() => Boolean(this.character()?.pobXmlPath));

  private readonly unsub: () => void;
  private coolTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.unsub = bridge.forge.onCharacterChanged((ch) => {
      this.character.set(ch);
      this.loaded.set(true);
    });
    void this.load();
  }

  ngOnDestroy(): void {
    this.unsub();
    if (this.coolTimer) clearTimeout(this.coolTimer);
  }

  async load(): Promise<void> {
    try {
      const [ch, up] = await Promise.all([
        bridge.forge.getCharacter(),
        bridge.forge.upstreamStatus().catch(() => ({ exists: false, updatedAt: null })),
      ]);
      this.character.set(ch);
      this.upstreamExists.set(Boolean(up?.exists));
      this.upstreamUpdatedAt.set(up?.updatedAt ?? null);
    } finally {
      this.loaded.set(true);
    }
  }

  async refreshUpstreamStatus(): Promise<void> {
    const up = await bridge.forge.upstreamStatus().catch(() => ({ exists: false, updatedAt: null }));
    this.upstreamExists.set(Boolean(up?.exists));
    this.upstreamUpdatedAt.set(up?.updatedAt ?? null);
  }

  clearError(): void {
    this.errorCode.set('');
    this.errorText.set('');
  }

  private startCooldown(): void {
    if (this.coolTimer) clearTimeout(this.coolTimer);
    this.cooling.set(true);
    this.coolTimer = setTimeout(() => {
      this.cooling.set(false);
      this.coolTimer = null;
    }, REFRESH_COOLDOWN_MS);
  }

  async importUpstream(): Promise<boolean> {
    this.clearError();
    this.busy.set(true);
    try {
      const res = await bridge.forge.importUpstream();
      if (!res.ok) {
        this.errorCode.set(res.code);
        this.errorText.set(res.error || '');
        return false;
      }
      this.character.set(res.data);
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async importInput(input: string): Promise<boolean> {
    this.clearError();
    this.busy.set(true);
    try {
      const res = await bridge.forge.importCharacterInput(input);
      if (!res.ok) {
        this.errorCode.set(res.code);
        this.errorText.set(res.error || '');
        return false;
      }
      this.character.set(res.data);
      if (res.data.source.kind === 'ninja') this.startCooldown();
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async importNinja(account: string, league: string, character: string): Promise<boolean> {
    this.clearError();
    this.busy.set(true);
    try {
      const res = await bridge.forge.importNinjaCharacter({ account, league, character });
      if (!res.ok) {
        this.errorCode.set(res.code);
        this.errorText.set(res.error || '');
        return false;
      }
      this.character.set(res.data);
      this.startCooldown();
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async importXmlFile(): Promise<boolean> {
    this.clearError();
    this.busy.set(true);
    try {
      const res = await bridge.forge.importCharacterXmlFile();
      if (!res.ok) {
        this.errorCode.set(res.code);
        this.errorText.set(res.error || '');
        return false;
      }
      if (res.data) {
        this.character.set(res.data);
        return true;
      }
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async listGgg(accountName = ''): Promise<boolean> {
    this.clearError();
    this.gggLoading.set(true);
    try {
      const res = await bridge.forge.listGggCharacters(accountName);
      if (!res.ok) {
        this.errorCode.set(res.code);
        this.errorText.set(res.error || '');
        this.gggList.set([]);
        return false;
      }
      this.gggList.set(res.data);
      return true;
    } finally {
      this.gggLoading.set(false);
    }
  }

  async importGgg(entry: ForgeGggCharacterEntry, accountName = ''): Promise<boolean> {
    this.clearError();
    this.busy.set(true);
    try {
      const res = await bridge.forge.importGggCharacter({
        character: entry.name,
        accountName,
        league: entry.league,
      });
      if (!res.ok) {
        this.errorCode.set(res.code);
        this.errorText.set(res.error || '');
        return false;
      }
      this.character.set(res.data);
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async refresh(): Promise<boolean> {
    this.clearError();
    this.busy.set(true);
    this.refreshing.set(true);
    try {
      const res = await bridge.forge.refreshCharacter();
      if (!res.ok) {
        this.errorCode.set(res.code);
        this.errorText.set(res.error || '');
        return false;
      }
      this.character.set(res.data);
      if (res.data.source.kind === 'ninja') this.startCooldown();
      return true;
    } finally {
      this.busy.set(false);
      this.refreshing.set(false);
    }
  }

  async setSlot(slot: FollowSlot, item: ForgeCharacterItem | null): Promise<boolean> {
    this.clearError();
    const res = await bridge.forge.setCharacterSlot(slot, item);
    if (!res.ok) {
      this.errorCode.set(res.code);
      this.errorText.set(res.error || '');
      return false;
    }
    this.character.set(res.data);
    return true;
  }

  async setMeta(patch: {
    name?: string;
    level?: number;
    resPenalty?: number;
    className?: string;
    ascendancy?: string;
  }): Promise<boolean> {
    this.clearError();
    const res = await bridge.forge.setCharacterMeta(patch);
    if (!res.ok) {
      this.errorCode.set(res.code);
      this.errorText.set(res.error || '');
      return false;
    }
    this.character.set(res.data);
    return true;
  }

  async clear(): Promise<void> {
    this.clearError();
    await bridge.forge.clearCharacter();
    this.character.set(null);
  }
}
