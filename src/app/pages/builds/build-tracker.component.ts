import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { bridge } from '../../core/bridge';
import type { AffixKind, AffixTarget, DefenseType, ParsedBuildSlot } from '../../core/builds/build-file';
import { BuildTrackerService, type SlotStatus } from '../../core/builds/build-tracker.service';
import {
  buildSlotRegex,
  compareCandidateWithEquipped,
  matchItemToSlot,
  type CandidateComparison,
  type GearMatchResult,
} from '../../core/builds/gear-matcher';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { parseItem, type ParsedItem } from '../../core/item-parser';
import { IconComponent } from '../../shared/icon.component';

export type TrackerSection = 'gear' | 'skills' | 'passives';

const SLOT_LABELS_PT: Record<string, string> = {
  Weapon1: 'Arma Principal',
  Weapon2: 'Arma Secundária',
  Offhand1: 'Mão Secundária',
  Helm1: 'Elmo',
  BodyArmour1: 'Armadura',
  Gloves1: 'Luvas',
  Boots1: 'Botas',
  Amulet1: 'Amuleto',
  Belt1: 'Cinto',
  Ring1: 'Anel 1',
  Ring2: 'Anel 2',
  Flask1: 'Frasco',
  Charm1: 'Talismã (Charm)',
};

const SLOT_LABELS_EN: Record<string, string> = {
  Weapon1: 'Main Weapon',
  Weapon2: 'Weapon Swap',
  Offhand1: 'Offhand',
  Helm1: 'Helmet',
  BodyArmour1: 'Body Armour',
  Gloves1: 'Gloves',
  Boots1: 'Boots',
  Amulet1: 'Amulet',
  Belt1: 'Belt',
  Ring1: 'Ring 1',
  Ring2: 'Ring 2',
  Flask1: 'Flask',
  Charm1: 'Charm',
};

const AFFIX_PRESETS: AffixTarget[] = [
  { text: '+100 to maximum Energy Shield', kind: 'prefix' },
  { text: '+100 to maximum Life', kind: 'prefix' },
  { text: '+2 to Level of all Minion Skills', kind: 'prefix' },
  { text: '+2 to Level of all Projectile Skills', kind: 'prefix' },
  { text: '30% increased Movement Speed', kind: 'prefix' },
  { text: '+30 to Intelligence', kind: 'suffix' },
  { text: '+30% to Fire Resistance', kind: 'suffix' },
  { text: '+30% to Cold Resistance', kind: 'suffix' },
  { text: '+30% to Lightning Resistance', kind: 'suffix' },
];

@Component({
  selector: 'app-build-tracker',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './build-tracker.component.html',
  styleUrl: './build-tracker.component.scss',
})
export class BuildTrackerComponent {
  protected readonly tracker = inject(BuildTrackerService);
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);

  protected readonly section = signal<TrackerSection>('gear');
  protected readonly showPasteModal = signal(false);
  protected readonly pasteJsonText = signal('');
  protected readonly importError = signal('');

  protected readonly editingSlotKey = signal<string | null>(null);
  protected readonly editBaseName = signal('');
  protected readonly editDefenseType = signal<DefenseType>('any');
  protected readonly editAffixes = signal<AffixTarget[]>([]);
  protected readonly newAffixText = signal('');
  protected readonly newAffixKind = signal<AffixKind>('prefix');
  protected readonly affixPresets = AFFIX_PRESETS;

  protected readonly compareSlotKey = signal<string | null>(null);
  protected readonly compareMode = signal<'candidate' | 'equipped'>('candidate');
  protected readonly compareText = signal('');
  protected readonly compareItem = signal<ParsedItem | null>(null);
  protected readonly compareResult = signal<GearMatchResult | null>(null);
  protected readonly compareError = signal('');
  protected readonly copiedSlotKey = signal<string | null>(null);

  protected readonly customGemInput = signal<Record<string, string>>({});
  protected readonly newSkillInput = signal('');

  protected readonly supportGemNames = computed(() =>
    this.data
      .gems()
      .filter((g) => g.type === 'support')
      .map((g) => g.name.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\b(Ii|Iii|Iv)\b/g, (r) => r.toUpperCase())),
  );

  protected readonly activeGemNames = computed(() =>
    this.data
      .gems()
      .filter((g) => g.type === 'skill' || g.type === 'spirit')
      .map((g) => g.name.replace(/\b\w/g, (c) => c.toUpperCase())),
  );

  protected slotLabel(slot: ParsedBuildSlot): string {
    const map = this.i18n.lang() === 'en' ? SLOT_LABELS_EN : SLOT_LABELS_PT;
    const base = map[slot.inventoryId] ?? slot.inventoryId;
    if ((slot.inventoryId === 'Flask1' || slot.inventoryId === 'Charm1') && slot.slotX > 0) {
      return `${base} ${slot.slotX + 1}`;
    }
    return base;
  }

  protected onFileSelected(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.tryImportText(String(reader.result ?? ''));
      input.value = '';
    };
    reader.readAsText(file);
  }

  protected importPastedJson(): void {
    this.tryImportText(this.pasteJsonText());
  }

  private tryImportText(text: string): void {
    this.importError.set('');
    try {
      const parsed = JSON.parse(text);
      const res = this.tracker.importJson(parsed);
      if (!res.ok) {
        this.importError.set(this.i18n.t('tracker.errInvalid'));
        return;
      }
      this.showPasteModal.set(false);
      this.pasteJsonText.set('');
    } catch {
      this.importError.set(this.i18n.t('tracker.errJson'));
    }
  }

  protected createBlank(): void {
    const n = this.tracker.builds().length + 1;
    this.tracker.createBlankProfile(this.i18n.lang() === 'en' ? `Custom Build #${n}` : `Minha Build #${n}`);
  }

  protected openExternal(url: string): void {
    if (url) void bridge.files.openExternal(url);
  }

  protected setStatus(slotKey: string, status: SlotStatus): void {
    this.tracker.setSlotStatus(slotKey, status);
  }

  /* ---- Editor de Modelo do Slot ---- */
  protected openModelEditor(slot: ParsedBuildSlot): void {
    if (this.editingSlotKey() === slot.key) {
      this.editingSlotKey.set(null);
      return;
    }
    this.compareSlotKey.set(null);
    this.editingSlotKey.set(slot.key);
    this.editBaseName.set(slot.baseName);
    this.editDefenseType.set(slot.defenseType ?? 'any');
    this.editAffixes.set(
      slot.affixTargets?.length
        ? [...slot.affixTargets]
        : slot.targetMods.map((text) => ({ text, kind: 'any' as AffixKind })),
    );
    this.newAffixText.set('');
  }

  protected addModelAffix(text?: string, kind?: AffixKind): void {
    const clean = (text ?? this.newAffixText()).trim();
    if (!clean) return;
    const k = kind ?? this.newAffixKind();
    this.editAffixes.update((list) => [...list, { text: clean, kind: k }]);
    if (!text) this.newAffixText.set('');
  }

  protected removeModelAffix(idx: number): void {
    this.editAffixes.update((list) => list.filter((_, i) => i !== idx));
  }

  protected saveModel(slot: ParsedBuildSlot): void {
    this.tracker.updateSlotModel(slot.key, {
      baseName: this.editBaseName().trim(),
      defenseType: this.editDefenseType(),
      affixTargets: this.editAffixes(),
    });
    this.editingSlotKey.set(null);
  }

  /* ---- Comparação de Item (Candidato ou Equipado) ---- */
  protected openCompare(slot: ParsedBuildSlot, mode: 'candidate' | 'equipped'): void {
    if (this.compareSlotKey() === slot.key && this.compareMode() === mode) {
      this.compareSlotKey.set(null);
      return;
    }
    this.editingSlotKey.set(null);
    this.compareSlotKey.set(slot.key);
    this.compareMode.set(mode);
    this.compareText.set('');
    this.compareItem.set(null);
    this.compareResult.set(null);
    this.compareError.set('');
  }

  protected runCompare(slot: ParsedBuildSlot, rawText?: string): void {
    const text = rawText ?? this.compareText();
    this.compareText.set(text);
    this.compareError.set('');
    if (!text.trim()) {
      this.compareItem.set(null);
      this.compareResult.set(null);
      return;
    }
    const item = parseItem(text);
    if (!item) {
      this.compareItem.set(null);
      this.compareResult.set(null);
      this.compareError.set(this.i18n.t('tracker.errItem'));
      return;
    }
    this.compareItem.set(item);
    this.compareResult.set(matchItemToSlot(item, slot));
  }

  protected async pasteFromClipboard(slot: ParsedBuildSlot): Promise<void> {
    try {
      const text = await navigator.clipboard.readText();
      if (text) this.runCompare(slot, text);
    } catch {
      this.compareError.set(this.i18n.t('tracker.errClip'));
    }
  }

  protected equipCompared(slot: ParsedBuildSlot): void {
    const item = this.compareItem();
    if (!item) return;
    this.tracker.equipParsedItem(slot.key, item);
    this.compareSlotKey.set(null);
  }

  protected candidateDiff(slotKey: string, candidate: GearMatchResult): CandidateComparison | null {
    const eq = this.tracker.activeBuild()?.equippedMatches[slotKey];
    return compareCandidateWithEquipped(candidate, eq);
  }

  protected async copyRegex(slot: ParsedBuildSlot): Promise<void> {
    const rx = buildSlotRegex(slot);
    try {
      await navigator.clipboard.writeText(rx);
      this.copiedSlotKey.set(slot.key);
      setTimeout(() => {
        if (this.copiedSlotKey() === slot.key) this.copiedSlotKey.set(null);
      }, 1800);
    } catch {
      /* ignora falha de clipboard */
    }
  }

  protected isSupportAllocated(allocated: string[], name: string): boolean {
    return allocated.some((a) => a.toLowerCase() === name.toLowerCase());
  }

  protected setCustomInput(skillId: string, val: string): void {
    this.customGemInput.update((m) => ({ ...m, [skillId]: val }));
  }

  protected addCustomSupport(skillId: string): void {
    const val = (this.customGemInput()[skillId] ?? '').trim();
    if (!val) return;
    this.tracker.addCustomSupport(skillId, val);
    this.setCustomInput(skillId, '');
  }

  protected addActiveSkill(): void {
    const val = this.newSkillInput().trim();
    if (!val) return;
    this.tracker.addSkillGroup(val);
    this.newSkillInput.set('');
  }

  protected onLevelInput(ev: Event): void {
    const raw = (ev.target as HTMLInputElement).value.trim();
    if (!raw) {
      this.tracker.setManualLevel(null);
      return;
    }
    const n = parseInt(raw, 10);
    if (!Number.isNaN(n)) this.tracker.setManualLevel(n);
  }
}
