import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { DataService } from '../data.service';
import type { ParsedItem } from '../item-parser';
import { LogWatcherService } from '../log-watcher.service';
import {
  createEmptyBuildProfile,
  createSkillFromGemName,
  parseBuildFile,
  SAMPLE_GRENADES_BUILD,
  type AffixTarget,
  type DefenseType,
  type ParsedBuildGuide,
  type ParsedBuildSkill,
  type PoE2BuildFile,
} from './build-file';
import { matchItemToSlot, type GearMatchResult } from './gear-matcher';
import { validateSkillSetup, type BuildValidationReport } from './support-validator';

export type SlotStatus = 'missing' | 'searching' | 'equipped' | 'bis';

export interface CustomSlotModel {
  baseName: string;
  defenseType: DefenseType;
  affixTargets: AffixTarget[];
}

export interface SlotProgress {
  status: SlotStatus;
  equippedSummary?: string;
  lastScore?: number;
  equippedItem?: ParsedItem;
}

export interface TrackedBuild {
  id: string;
  raw: PoE2BuildFile;
  parsed: ParsedBuildGuide;
  slots: Record<string, SlotProgress>;
  customModels: Record<string, CustomSlotModel>;
  customSkills: ParsedBuildSkill[];
  allocatedSupports: Record<string, string[]>;
  equippedMatches: Record<string, GearMatchResult | undefined>;
  updatedAt: number;
}

interface StoredBuild {
  id: string;
  raw: PoE2BuildFile;
  slots: Record<string, SlotProgress>;
  customModels?: Record<string, CustomSlotModel>;
  customSkills?: ParsedBuildSkill[];
  allocatedSupports: Record<string, string[]>;
  updatedAt: number;
}

interface StoredState {
  activeId: string | null;
  manualLevel: number | null;
  builds: StoredBuild[];
}

const STORAGE_KEY = 'gde.buildTracker.v1';

@Injectable({ providedIn: 'root' })
export class BuildTrackerService {
  private readonly data = inject(DataService);
  private readonly log = inject(LogWatcherService);

  private readonly state = signal<StoredState>(this.loadStorage());

  readonly builds = computed<TrackedBuild[]>(() => {
    const gems = this.data.gems();
    return this.state()
      .builds.map((b) => {
        const parsed = parseBuildFile(b.raw, gems, b.id);
        if (!parsed) return null;
        const customModels = b.customModels ?? {};
        const customSkills = b.customSkills ?? [];

        // Aplica modelos customizados sobre os slots do .build
        const mergedSlots = parsed.slots.map((s) => {
          const cm = customModels[s.key];
          if (!cm) return s;
          return {
            ...s,
            baseName: cm.baseName,
            defenseType: cm.defenseType,
            affixTargets: cm.affixTargets,
            targetMods: cm.affixTargets.map((a) => a.text),
          };
        });

        const mergedParsed: ParsedBuildGuide = {
          ...parsed,
          slots: mergedSlots,
          skills: [...parsed.skills, ...customSkills],
        };

        const equippedMatches: Record<string, GearMatchResult | undefined> = {};
        for (const s of mergedSlots) {
          const eqItem = b.slots[s.key]?.equippedItem;
          if (eqItem) {
            equippedMatches[s.key] = matchItemToSlot(eqItem, s);
          }
        }

        return {
          ...b,
          customModels,
          customSkills,
          parsed: mergedParsed,
          equippedMatches,
        };
      })
      .filter((b): b is TrackedBuild => b !== null);
  });

  readonly activeId = computed(() => this.state().activeId);

  readonly activeBuild = computed<TrackedBuild | null>(() => {
    const list = this.builds();
    if (!list.length) return null;
    const id = this.state().activeId;
    return list.find((b) => b.id === id) ?? list[0];
  });

  readonly manualLevel = computed(() => this.state().manualLevel);

  readonly playerLevel = computed<number | null>(() => {
    return this.state().manualLevel ?? this.log.level() ?? null;
  });

  readonly validation = computed<BuildValidationReport | null>(() => {
    const b = this.activeBuild();
    if (!b) return null;
    const equippedItems: Record<string, ParsedItem | undefined> = {};
    for (const [k, v] of Object.entries(b.slots)) {
      if (v.equippedItem) equippedItems[k] = v.equippedItem;
    }
    return validateSkillSetup(b.parsed.skills, b.allocatedSupports, b.parsed.ascendancyId, this.playerLevel(), this.data.gems(), equippedItems);
  });

  readonly gearProgress = computed(() => {
    const b = this.activeBuild();
    if (!b || !b.parsed.slots.length) return { done: 0, total: 0, pct: 0 };
    const total = b.parsed.slots.length;
    const done = b.parsed.slots.filter((s) => {
      const st = b.slots[s.key]?.status ?? 'missing';
      return st === 'equipped' || st === 'bis';
    }).length;
    return { done, total, pct: Math.round((done / total) * 100) };
  });

  constructor() {
    void this.data.load();
    effect(() => {
      const s = this.state();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
      } catch {
        /* sem espaço */
      }
    });
  }

  importJson(raw: unknown): { ok: boolean; error?: string; build?: TrackedBuild } {
    const parsed = parseBuildFile(raw, this.data.gems());
    if (!parsed) {
      return { ok: false, error: 'invalid' };
    }
    const entry: StoredBuild = {
      id: parsed.id,
      raw: raw as PoE2BuildFile,
      slots: {},
      customModels: {},
      customSkills: [],
      allocatedSupports: {},
      updatedAt: Date.now(),
    };
    this.state.update((s) => ({
      ...s,
      activeId: entry.id,
      builds: [entry, ...s.builds.filter((x) => x.id !== entry.id)].slice(0, 15),
    }));
    return { ok: true, build: this.activeBuild() ?? undefined };
  }

  createBlankProfile(name: string): void {
    const raw = createEmptyBuildProfile(name);
    this.importJson(raw);
  }

  loadSample(): void {
    const existing = this.state().builds.find((b) => b.raw.name === SAMPLE_GRENADES_BUILD.name);
    if (existing) {
      this.selectBuild(existing.id);
      return;
    }
    this.importJson(SAMPLE_GRENADES_BUILD);
  }

  selectBuild(id: string): void {
    this.state.update((s) => ({ ...s, activeId: id }));
  }

  removeBuild(id: string): void {
    this.state.update((s) => {
      const builds = s.builds.filter((b) => b.id !== id);
      const activeId = s.activeId === id ? (builds[0]?.id ?? null) : s.activeId;
      return { ...s, builds, activeId };
    });
  }

  setManualLevel(lvl: number | null): void {
    const clean = lvl !== null && Number.isFinite(lvl) ? Math.max(1, Math.min(100, Math.floor(lvl))) : null;
    this.state.update((s) => ({ ...s, manualLevel: clean }));
  }

  updateSlotModel(slotKey: string, model: CustomSlotModel): void {
    const b = this.activeBuild();
    if (!b) return;
    this.updateBuild(b.id, (cur) => ({
      ...cur,
      customModels: { ...(cur.customModels ?? {}), [slotKey]: model },
      updatedAt: Date.now(),
    }));
  }

  setSlotStatus(slotKey: string, status: SlotStatus, equippedSummary?: string, lastScore?: number): void {
    const b = this.activeBuild();
    if (!b) return;
    this.updateBuild(b.id, (cur) => ({
      ...cur,
      slots: {
        ...cur.slots,
        [slotKey]: {
          ...cur.slots[slotKey],
          status,
          equippedSummary: equippedSummary ?? cur.slots[slotKey]?.equippedSummary,
          lastScore: lastScore ?? cur.slots[slotKey]?.lastScore,
        },
      },
      updatedAt: Date.now(),
    }));
  }

  equipParsedItem(slotKey: string, item: ParsedItem): void {
    const b = this.activeBuild();
    if (!b) return;
    const slot = b.parsed.slots.find((s) => s.key === slotKey);
    const match = slot ? matchItemToSlot(item, slot) : undefined;
    const summary = match
      ? `${match.itemName} (${match.matchedCount}/${match.totalTargets} mods · ${match.score}%)`
      : item.name || item.base;
    const status: SlotStatus = match && match.score >= 85 ? 'bis' : 'equipped';

    this.updateBuild(b.id, (cur) => ({
      ...cur,
      slots: {
        ...cur.slots,
        [slotKey]: {
          status,
          equippedSummary: summary,
          lastScore: match?.score,
          equippedItem: item,
        },
      },
      updatedAt: Date.now(),
    }));
  }

  clearEquippedItem(slotKey: string): void {
    const b = this.activeBuild();
    if (!b) return;
    this.updateBuild(b.id, (cur) => ({
      ...cur,
      slots: {
        ...cur.slots,
        [slotKey]: {
          status: 'missing',
        },
      },
      updatedAt: Date.now(),
    }));
  }

  addSkillGroup(gemName: string): void {
    const clean = gemName.trim();
    if (!clean) return;
    const b = this.activeBuild();
    if (!b) return;
    if (b.parsed.skills.some((s) => s.name.toLowerCase() === clean.toLowerCase())) return;
    const sk = createSkillFromGemName(clean, this.data.gems());
    this.updateBuild(b.id, (cur) => ({
      ...cur,
      customSkills: [...(cur.customSkills ?? []), sk],
      allocatedSupports: { ...cur.allocatedSupports, [sk.id]: [] },
      updatedAt: Date.now(),
    }));
  }

  toggleSupport(skillId: string, gemName: string): void {
    const b = this.activeBuild();
    if (!b) return;
    this.updateBuild(b.id, (cur) => {
      const list = cur.allocatedSupports[skillId] ?? [];
      const exists = list.some((x) => x.toLowerCase() === gemName.toLowerCase());
      const next = exists ? list.filter((x) => x.toLowerCase() !== gemName.toLowerCase()) : [...list, gemName];
      return {
        ...cur,
        allocatedSupports: { ...cur.allocatedSupports, [skillId]: next },
        updatedAt: Date.now(),
      };
    });
  }

  addCustomSupport(skillId: string, gemName: string): void {
    const clean = gemName.trim();
    if (!clean) return;
    const b = this.activeBuild();
    if (!b) return;
    this.updateBuild(b.id, (cur) => {
      const list = cur.allocatedSupports[skillId] ?? [];
      if (list.some((x) => x.toLowerCase() === clean.toLowerCase())) return cur;
      return {
        ...cur,
        allocatedSupports: { ...cur.allocatedSupports, [skillId]: [...list, clean] },
        updatedAt: Date.now(),
      };
    });
  }

  markAllRecommendedSupports(skillId: string): void {
    const b = this.activeBuild();
    if (!b) return;
    const sk = b.parsed.skills.find((x) => x.id === skillId);
    if (!sk) return;
    const names = sk.supports.map((s) => s.name);
    this.updateBuild(b.id, (cur) => ({
      ...cur,
      allocatedSupports: { ...cur.allocatedSupports, [skillId]: names },
      updatedAt: Date.now(),
    }));
  }

  clearSkillSupports(skillId: string): void {
    const b = this.activeBuild();
    if (!b) return;
    this.updateBuild(b.id, (cur) => ({
      ...cur,
      allocatedSupports: { ...cur.allocatedSupports, [skillId]: [] },
      updatedAt: Date.now(),
    }));
  }

  private updateBuild(id: string, fn: (b: StoredBuild) => StoredBuild): void {
    this.state.update((s) => ({
      ...s,
      builds: s.builds.map((b) => (b.id === id ? fn(b) : b)),
    }));
  }

  private loadStorage(): StoredState {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<StoredState> | null;
      if (raw && Array.isArray(raw.builds)) {
        return {
          activeId: typeof raw.activeId === 'string' ? raw.activeId : null,
          manualLevel: typeof raw.manualLevel === 'number' ? raw.manualLevel : null,
          builds: raw.builds,
        };
      }
    } catch {
      /* ignora storage inválido */
    }
    return { activeId: null, manualLevel: null, builds: [] };
  }
}
