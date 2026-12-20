import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FollowBuild, FollowSlot, FollowStage } from '../../../../ipc/models';
import type { ForgeCharacterProfile } from '../../../../ipc/forge-types';
import { bridge, type PobEvaluateData } from '../background/bridge';
import { PobService } from '../background/pob.service';
import { CompareResultComponent } from '../compare/compare-result.component';
import { ForgeI18n, FtPipe } from './forge-i18n';
import { ItemLangService } from '../item-check/item-lang.service';
import { IconComponent } from '../ui/icon.component';
import type { AuditDataset } from './forge-audit';
import {
  evaluateItemForCharacter,
  type CharacterEvalReport,
  type CharacterResChange,
} from './forge-char-eval';
import { ForgeCharacterService } from './forge-character.service';
import { evaluatePastedItem, type DeltaGroup, type ItemEvalReport, type StatDeltaRow } from './forge-item-eval';

const GROUP_ORDER: DeltaGroup[] = ['offense', 'defense', 'res_attr'];

@Component({
  selector: 'app-forge-item-eval',
  imports: [FtPipe, IconComponent, FormsModule, CompareResultComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './forge-item-eval.component.html',
  styleUrl: './forge-item-eval.component.scss',
  host: { '(paste)': 'onHostPaste($event)' },
})
export class ForgeItemEvalComponent {
  protected readonly pob = inject(PobService);
  private readonly charSvc = inject(ForgeCharacterService);
  private readonly lang = inject(ItemLangService);
  private readonly fi = inject(ForgeI18n);

  readonly stage = input<FollowStage | null>(null);
  readonly build = input<FollowBuild | null>(null);
  readonly character = input<ForgeCharacterProfile | null>(null);
  readonly dataset = input<AuditDataset | null>(null);
  readonly preferredSlot = input<string | null>(null);
  readonly preferBaseline = input<'char' | 'guide' | null>(null);
  readonly incoming = input<{ raw: string; at: number } | null>(null);

  protected readonly rawInput = signal('');
  protected readonly forcedSlot = signal<string>('');
  protected readonly baselineChoice = signal<'char' | 'guide' | null>(null);
  protected readonly clipError = signal('');
  protected readonly translating = signal(false);
  protected readonly pobLoading = signal(false);
  protected readonly pobData = signal<PobEvaluateData | null>(null);
  protected readonly pobSource = signal<'char' | 'guide' | null>(null);
  protected readonly showTextarea = signal(false);
  protected readonly equippedNotice = signal(false);
  private evalSeq = 0;

  protected readonly isEn = computed(() => this.fi.lang() === 'en');
  protected readonly groupOrder = GROUP_ORDER;

  protected readonly hasChar = computed(() => Boolean(this.character()));
  protected readonly hasGuide = computed(() => Boolean(this.stage()));

  protected readonly activeBaseline = computed<'char' | 'guide'>(() => {
    const manual = this.baselineChoice();
    if (manual === 'char' && this.hasChar()) return 'char';
    if (manual === 'guide' && this.hasGuide()) return 'guide';
    const pref = this.preferBaseline();
    if (pref === 'char' && this.hasChar()) return 'char';
    if (pref === 'guide' && this.hasGuide()) return 'guide';
    return this.hasChar() ? 'char' : 'guide';
  });

  protected readonly translatedRaw = computed(() => {
    const raw = this.rawInput().trim();
    if (!raw) return '';
    return this.lang.translate(raw);
  });

  protected readonly charReport = computed<CharacterEvalReport | null>(() => {
    if (this.activeBaseline() !== 'char') return null;
    const ch = this.character();
    const en = this.translatedRaw();
    if (!ch || !en) return null;
    const chosen = this.forcedSlot() || this.preferredSlot() || undefined;
    return evaluateItemForCharacter(en, ch, this.stage(), this.build(), this.dataset(), chosen);
  });

  protected readonly report = computed<ItemEvalReport | null>(() => {
    const cr = this.charReport();
    if (cr) return cr.slotReport;
    const en = this.translatedRaw();
    if (!en) return null;
    const chosen = this.forcedSlot() || this.preferredSlot() || undefined;
    return evaluatePastedItem(en, this.stage(), this.build(), this.dataset(), chosen);
  });

  protected readonly groupedDeltas = computed(() => {
    const rep = this.report();
    if (!rep?.valid) return [];
    return GROUP_ORDER.map((group) => ({
      group,
      rows: rep.deltas.filter((d) => d.group === group),
    })).filter((g) => g.rows.length > 0);
  });

  constructor() {
    effect(() => {
      const inc = this.incoming();
      if (!inc?.raw) return;
      untracked(() => {
        this.forcedSlot.set('');
        this.equippedNotice.set(false);
        void this.applyRawText(inc.raw);
      });
    });

    effect(() => {
      const pref = this.preferBaseline();
      if (pref) {
        untracked(() => this.baselineChoice.set(pref));
      }
    });
  }

  protected setBaseline(mode: 'char' | 'guide'): void {
    if (mode === this.activeBaseline()) return;
    this.baselineChoice.set(mode);
    this.equippedNotice.set(false);
    const raw = this.rawInput().trim();
    if (raw) void this.runPobEval(raw, this.translatedRaw(), ++this.evalSeq);
  }

  protected onHostPaste(ev: ClipboardEvent): void {
    const target = ev.target as HTMLElement | null;
    if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
    const text = ev.clipboardData?.getData('text') || '';
    if (text && /(Rarity|Raridade):/i.test(text)) {
      ev.preventDefault();
      void this.applyRawText(text);
    }
  }

  protected async pasteFromClipboard(): Promise<void> {
    this.clipError.set('');
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      this.clipError.set(this.fi.ft('follow.eval.clipDenied'));
      this.showTextarea.set(true);
      return;
    }
    if (!text.trim() || !/(Rarity|Raridade):/i.test(text)) {
      this.clipError.set(this.fi.ft('follow.eval.clipEmpty'));
      this.showTextarea.set(true);
      return;
    }
    await this.applyRawText(text);
  }

  protected onTextChange(val: string): void {
    this.clipError.set('');
    this.equippedNotice.set(false);
    void this.applyRawText(val);
  }

  protected clear(): void {
    this.evalSeq++;
    this.rawInput.set('');
    this.forcedSlot.set('');
    this.pobData.set(null);
    this.pobSource.set(null);
    this.pobLoading.set(false);
    this.clipError.set('');
    this.equippedNotice.set(false);
  }

  protected pickSlot(slot: string): void {
    this.forcedSlot.set(slot);
    this.equippedNotice.set(false);
  }

  protected async equipOnCharacter(): Promise<void> {
    const cr = this.charReport();
    if (!cr?.valid || !cr.candidateItem) return;
    const ok = await this.charSvc.setSlot(cr.candidateItem.slot as FollowSlot, cr.candidateItem);
    if (ok) this.equippedNotice.set(true);
  }

  protected formatDelta(d: StatDeltaRow): string {
    const sign = d.delta > 0 ? '+' : '';
    const base = `${sign}${d.delta}${d.unit}`;
    if (d.deltaPct !== null && Math.abs(d.deltaPct) >= 1) {
      return `${base} (${d.deltaPct > 0 ? '+' : ''}${d.deltaPct}%)`;
    }
    return base;
  }

  protected formatSigned(n: number, suffix = ''): string {
    if (n === 0) return `0${suffix}`;
    return `${n > 0 ? '+' : ''}${n}${suffix}`;
  }

  protected resStateClass(r: CharacterResChange): string {
    return `rs-${r.state}`;
  }

  private async applyRawText(raw: string): Promise<void> {
    const my = ++this.evalSeq;
    this.rawInput.set(raw);
    this.pobData.set(null);
    this.pobSource.set(null);
    this.equippedNotice.set(false);

    if (this.lang.isPt(raw)) {
      this.translating.set(true);
      try {
        await this.lang.load();
      } finally {
        if (my === this.evalSeq) this.translating.set(false);
      }
    }
    if (my !== this.evalSeq) return;

    const en = this.lang.translate(raw.trim());
    await this.runPobEval(raw, en, my);
  }

  private async runPobEval(raw: string, enText: string, my: number): Promise<void> {
    if (!/(Rarity|Raridade):/i.test(raw)) return;
    this.pobData.set(null);
    this.pobSource.set(null);

    if (this.activeBaseline() === 'char') {
      const ch = this.character();
      if (!ch?.pobXmlPath) return;
      this.pobLoading.set(true);
      try {
        const res = await bridge.forge.evaluateCharacterPob(enText || raw);
        if (my === this.evalSeq && res.ok) {
          this.pobData.set(res.data);
          this.pobSource.set('char');
        }
      } finally {
        if (my === this.evalSeq) this.pobLoading.set(false);
      }
      return;
    }

    if (this.pob.ready()) {
      this.pobLoading.set(true);
      try {
        const res = await this.pob.evaluateText(raw);
        if (my === this.evalSeq && res.ok) {
          this.pobData.set(res.data);
          this.pobSource.set('guide');
        }
      } finally {
        if (my === this.evalSeq) this.pobLoading.set(false);
      }
    }
  }
}
