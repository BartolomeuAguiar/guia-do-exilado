import { computed, Injectable, OnDestroy, signal } from '@angular/core';
import type { CharacterItem, FollowSlot, GggCharacterEntry, MyCharacterProfile } from '../../../../../ipc/models';
import { bridge } from '../../background/bridge';
import { computeCharacterTotals } from './follow-char-eval';

const REFRESH_COOLDOWN_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class FollowCharacterService implements OnDestroy {
  readonly character = signal<MyCharacterProfile | null>(null);
  readonly loaded = signal(false);
  readonly busy = signal(false);
  readonly refreshing = signal(false);
  readonly errorCode = signal('');
  readonly errorText = signal('');
  readonly gggLoading = signal(false);
  readonly gggList = signal<GggCharacterEntry[]>([]);
  readonly cooling = signal(false);

  readonly totals = computed(() => {
    const ch = this.character();
    return ch ? computeCharacterTotals(ch) : null;
  });

  readonly hasPob = computed(() => Boolean(this.character()?.pobXmlPath));

  private readonly unsub: () => void;
  private coolTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.unsub = bridge.character.onChanged((ch) => {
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
      const ch = await bridge.character.get();
      this.character.set(ch);
    } finally {
      this.loaded.set(true);
    }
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

  async importInput(input: string): Promise<boolean> {
    this.clearError();
    this.busy.set(true);
    try {
      const res = await bridge.character.importInput(input);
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
      const res = await bridge.character.importNinja({ account, league, character });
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
      const res = await bridge.character.importXmlFile();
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
      const res = await bridge.character.listGgg(accountName);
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

  async importGgg(entry: GggCharacterEntry, accountName = ''): Promise<boolean> {
    this.clearError();
    this.busy.set(true);
    try {
      const res = await bridge.character.importGgg({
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
      const res = await bridge.character.refresh();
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

  async setSlot(slot: FollowSlot, item: CharacterItem | null): Promise<boolean> {
    this.clearError();
    const res = await bridge.character.setSlot(slot, item);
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
    const res = await bridge.character.setMeta(patch);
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
    await bridge.character.clear();
    this.character.set(null);
  }
}
