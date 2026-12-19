import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { CharacterItem, FollowSlot, GggCharacterEntry } from '../../../../../ipc/models';
import { bridge } from '../../background/bridge';
import { ConfigService } from '../../background/config.service';
import { I18n, TPipe } from '../../i18n/i18n';
import { ItemLangService } from '../../item-check/item-lang.service';
import { IconComponent } from '../../ui/icon.component';
import { rawItemToCharacterItem } from './follow-char-eval';
import { FollowCharacterService } from './follow-character.service';

type ImportTab = 'ninja' | 'ggg' | 'manual';

interface SlotDef {
  slot: FollowSlot;
  labelKey: string;
  icon: string;
}

const EQUIP_SLOTS: SlotDef[] = [
  { slot: 'weapon', labelKey: 'char.slot.weapon', icon: 'bow' },
  { slot: 'offhand', labelKey: 'char.slot.offhand', icon: 'quiver' },
  { slot: 'helmet', labelKey: 'char.slot.helmet', icon: 'helmet' },
  { slot: 'body', labelKey: 'char.slot.body', icon: 'armour' },
  { slot: 'gloves', labelKey: 'char.slot.gloves', icon: 'glove' },
  { slot: 'boots', labelKey: 'char.slot.boots', icon: 'boot' },
  { slot: 'amulet', labelKey: 'char.slot.amulet', icon: 'amuletIc' },
  { slot: 'ring1', labelKey: 'char.slot.ring1', icon: 'ringIc' },
  { slot: 'ring2', labelKey: 'char.slot.ring2', icon: 'ringIc' },
  { slot: 'belt', labelKey: 'char.slot.belt', icon: 'belt' },
];

const PENALTY_OPTIONS = [0, -10, -20, -30, -40, -50, -60];

@Component({
  selector: 'app-follow-character',
  imports: [TPipe, IconComponent, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './follow-character.component.html',
  styleUrl: './follow-character.component.scss',
})
export class FollowCharacterComponent {
  protected readonly svc = inject(FollowCharacterService);
  private readonly cfg = inject(ConfigService);
  private readonly lang = inject(ItemLangService);
  private readonly i18n = inject(I18n);

  readonly testItem = output<{ slot: FollowSlot | null }>();

  protected readonly slots = EQUIP_SLOTS;
  protected readonly penaltyOptions = PENALTY_OPTIONS;

  protected readonly showImporter = signal(false);
  protected readonly showGear = signal(false);
  protected readonly importTab = signal<ImportTab>('ninja');
  protected readonly confirmClear = signal(false);

  // Import form fields
  protected readonly linkInput = signal('');
  protected readonly showNinjaFields = signal(false);
  protected readonly ninjaAccount = signal('');
  protected readonly ninjaLeague = signal('');
  protected readonly ninjaChar = signal('');
  protected readonly gggAccount = signal('');
  protected readonly manualName = signal('');
  protected readonly manualLevel = signal(80);
  protected readonly manualPenalty = signal(-60);

  // Selected slot in gear grid
  protected readonly activeSlot = signal<FollowSlot | null>(null);
  protected readonly slotPasteOpen = signal(false);
  protected readonly slotPasteText = signal('');
  protected readonly slotNotice = signal('');

  protected readonly char = this.svc.character;
  protected readonly totals = this.svc.totals;

  protected readonly canRefresh = computed(() => {
    const src = this.char()?.source;
    return src?.kind === 'ggg' || (src?.kind === 'ninja' && Boolean(src.url));
  });

  protected readonly itemBySlot = computed(() => {
    const map = new Map<string, CharacterItem>();
    for (const it of this.char()?.items || []) map.set(it.slot, it);
    return map;
  });

  protected readonly activeItem = computed(() => {
    const sl = this.activeSlot();
    return sl ? (this.itemBySlot().get(sl) ?? null) : null;
  });

  protected readonly errorMessage = computed(() => {
    const code = this.svc.errorCode();
    if (!code) return '';
    const key = `char.err.${code}`;
    const translated = this.i18n.t(key);
    if (translated !== key) return translated;
    return this.svc.errorText() || this.i18n.t('char.err.error');
  });

  protected openImporter(tab: ImportTab = 'ninja'): void {
    this.svc.clearError();
    this.importTab.set(tab);
    if (!this.ninjaLeague()) {
      this.ninjaLeague.set(this.cfg.config()?.price?.league || 'Standard');
    }
    if (!this.ninjaAccount()) {
      const saved = this.cfg.config()?.price?.accountName || this.cfg.config()?.castles?.account || '';
      if (saved) this.ninjaAccount.set(saved);
    }
    this.showImporter.set(true);
  }

  protected async submitLink(): Promise<void> {
    const raw = this.linkInput().trim();
    if (!raw) return;
    const ok = await this.svc.importInput(raw);
    if (ok) {
      this.linkInput.set('');
      this.showImporter.set(false);
    }
  }

  protected async submitNinjaFields(): Promise<void> {
    const ok = await this.svc.importNinja(this.ninjaAccount(), this.ninjaLeague(), this.ninjaChar());
    if (ok) {
      this.showImporter.set(false);
    }
  }

  protected async pickXml(): Promise<void> {
    const ok = await this.svc.importXmlFile();
    if (ok) this.showImporter.set(false);
  }

  protected async fetchGggList(): Promise<void> {
    await this.svc.listGgg(this.gggAccount().trim());
  }

  protected async pickGggChar(entry: GggCharacterEntry): Promise<void> {
    const ok = await this.svc.importGgg(entry, this.gggAccount().trim());
    if (ok) this.showImporter.set(false);
  }

  protected async openTradeLogin(): Promise<void> {
    await bridge.price.login();
    await this.fetchGggList();
  }

  protected async createManual(): Promise<void> {
    const ok = await this.svc.setMeta({
      name: this.manualName().trim() || 'Meu Char',
      level: Math.max(1, Math.min(100, Number(this.manualLevel()) || 80)),
      resPenalty: Number(this.manualPenalty()),
    });
    if (ok) {
      this.showImporter.set(false);
      this.showGear.set(true);
    }
  }

  protected async changePenalty(val: number | string): Promise<void> {
    const n = Number(val);
    if (!Number.isFinite(n)) return;
    await this.svc.setMeta({ resPenalty: n });
  }

  protected async refreshChar(): Promise<void> {
    await this.svc.refresh();
  }

  protected async clearChar(): Promise<void> {
    if (!this.confirmClear()) {
      this.confirmClear.set(true);
      return;
    }
    this.confirmClear.set(false);
    this.activeSlot.set(null);
    await this.svc.clear();
  }

  protected selectSlot(slot: FollowSlot): void {
    if (this.activeSlot() === slot) {
      this.activeSlot.set(null);
      this.slotPasteOpen.set(false);
      return;
    }
    this.activeSlot.set(slot);
    this.slotPasteOpen.set(false);
    this.slotPasteText.set('');
    this.slotNotice.set('');
  }

  protected async pasteIntoActiveSlot(): Promise<void> {
    const slot = this.activeSlot();
    if (!slot) return;
    this.slotNotice.set('');
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      this.slotPasteOpen.set(true);
      this.slotNotice.set(this.i18n.t('follow.eval.clipDenied'));
      return;
    }
    if (!text.trim() || !/(Rarity|Raridade):/i.test(text)) {
      this.slotPasteOpen.set(true);
      this.slotNotice.set(this.i18n.t('follow.eval.clipEmpty'));
      return;
    }
    await this.saveRawToSlot(slot, text);
  }

  protected async saveTypedSlot(): Promise<void> {
    const slot = this.activeSlot();
    if (!slot) return;
    await this.saveRawToSlot(slot, this.slotPasteText());
  }

  protected async removeActiveSlot(): Promise<void> {
    const slot = this.activeSlot();
    if (!slot) return;
    await this.svc.setSlot(slot, null);
    this.slotNotice.set('');
  }

  protected resTone(net: number): string {
    if (net >= 75) return 'ok';
    if (net >= 50) return 'mid';
    return 'low';
  }

  private async saveRawToSlot(slot: FollowSlot, raw: string): Promise<void> {
    this.slotNotice.set('');
    let en = raw.trim();
    if (this.lang.isPt(en)) {
      await this.lang.load();
      en = this.lang.translate(en);
    }
    const item = rawItemToCharacterItem(en, slot);
    if (!item) {
      this.slotNotice.set(this.i18n.t('char.slot.parseErr'));
      return;
    }
    const ok = await this.svc.setSlot(slot, item);
    if (ok) {
      this.slotPasteOpen.set(false);
      this.slotPasteText.set('');
      this.slotNotice.set(this.i18n.t('char.slot.saved'));
    }
  }
}
