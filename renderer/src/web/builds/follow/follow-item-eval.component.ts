import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FollowBuild, FollowStage } from '../../../../../ipc/models';
import type { PobEvaluateData } from '../../background/bridge';
import { PobService } from '../../background/pob.service';
import { CompareResultComponent } from '../../compare/compare-result.component';
import { I18n, TPipe } from '../../i18n/i18n';
import { ItemLangService } from '../../item-check/item-lang.service';
import { IconComponent } from '../../ui/icon.component';
import type { AuditDataset } from './follow-audit';
import { evaluatePastedItem, type DeltaGroup, type ItemEvalReport, type StatDeltaRow } from './follow-item-eval';

const GROUP_ORDER: DeltaGroup[] = ['offense', 'defense', 'res_attr'];

@Component({
  selector: 'app-follow-item-eval',
  imports: [TPipe, IconComponent, FormsModule, CompareResultComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './follow-item-eval.component.html',
  styleUrl: './follow-item-eval.component.scss',
  host: { '(paste)': 'onHostPaste($event)' },
})
export class FollowItemEvalComponent {
  protected readonly pob = inject(PobService);
  private readonly lang = inject(ItemLangService);
  private readonly i18n = inject(I18n);

  readonly stage = input.required<FollowStage>();
  readonly build = input<FollowBuild | null>(null);
  readonly dataset = input<AuditDataset | null>(null);
  readonly preferredSlot = input<string | null>(null);
  readonly incoming = input<{ raw: string; at: number } | null>(null);

  protected readonly rawInput = signal('');
  protected readonly forcedSlot = signal<string>('');
  protected readonly clipError = signal('');
  protected readonly translating = signal(false);
  protected readonly pobLoading = signal(false);
  protected readonly pobData = signal<PobEvaluateData | null>(null);
  protected readonly showTextarea = signal(false);
  private evalSeq = 0;

  protected readonly isEn = computed(() => this.i18n.lang() === 'en');
  protected readonly groupOrder = GROUP_ORDER;

  protected readonly translatedRaw = computed(() => {
    const raw = this.rawInput().trim();
    if (!raw) return '';
    return this.lang.translate(raw);
  });

  protected readonly report = computed<ItemEvalReport | null>(() => {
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
        void this.applyRawText(inc.raw);
      });
    });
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
      this.clipError.set(this.i18n.t('follow.eval.clipDenied'));
      this.showTextarea.set(true);
      return;
    }
    if (!text.trim() || !/(Rarity|Raridade):/i.test(text)) {
      this.clipError.set(this.i18n.t('follow.eval.clipEmpty'));
      this.showTextarea.set(true);
      return;
    }
    await this.applyRawText(text);
  }

  protected onTextChange(val: string): void {
    this.clipError.set('');
    void this.applyRawText(val);
  }

  protected clear(): void {
    this.evalSeq++;
    this.rawInput.set('');
    this.forcedSlot.set('');
    this.pobData.set(null);
    this.pobLoading.set(false);
    this.clipError.set('');
  }

  protected pickSlot(slot: string): void {
    this.forcedSlot.set(slot);
  }

  protected formatDelta(d: StatDeltaRow): string {
    const sign = d.delta > 0 ? '+' : '';
    const base = `${sign}${d.delta}${d.unit}`;
    if (d.deltaPct !== null && Math.abs(d.deltaPct) >= 1) {
      return `${base} (${d.deltaPct > 0 ? '+' : ''}${d.deltaPct}%)`;
    }
    return base;
  }

  private async applyRawText(raw: string): Promise<void> {
    const my = ++this.evalSeq;
    this.rawInput.set(raw);
    this.pobData.set(null);

    if (this.lang.isPt(raw)) {
      this.translating.set(true);
      try {
        await this.lang.load();
      } finally {
        if (my === this.evalSeq) this.translating.set(false);
      }
    }
    if (my !== this.evalSeq) return;

    // Bonus: if Path of Building 2 is active for this build, run real % Full DPS / % EHP in parallel!
    if (this.pob.ready() && /(Rarity|Raridade):/i.test(raw)) {
      this.pobLoading.set(true);
      try {
        const res = await this.pob.evaluateText(raw);
        if (my === this.evalSeq && res.ok) this.pobData.set(res.data);
      } finally {
        if (my === this.evalSeq) this.pobLoading.set(false);
      }
    }
  }
}
