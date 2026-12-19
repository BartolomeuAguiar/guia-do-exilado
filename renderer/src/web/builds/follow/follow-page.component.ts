import { ChangeDetectionStrategy, Component, computed, effect, inject, output, signal, viewChild } from '@angular/core';
import type { FollowItem } from '../../../../../ipc/models';
import { DataService } from '../../background/data.service';
import { I18n, TPipe } from '../../i18n/i18n';
import { IconComponent } from '../../ui/icon.component';
import { BuildsService } from '../builds.service';
import { FollowAuditComponent } from './follow-audit.component';
import { FollowAuditData } from './follow-audit.service';
import { auditFollowStage } from './follow-audit';
import { FollowDollComponent } from './follow-doll.component';
import { FollowGemsComponent } from './follow-gems.component';
import { FollowHowtoComponent } from './follow-howto.component';
import { FollowImportComponent } from './follow-import.component';
import { FollowImportStore } from './follow-import.store';
import { FollowItemEvalComponent } from './follow-item-eval.component';
import { FollowItemMarketComponent } from './follow-item-market.component';
import { FollowNotesComponent } from './follow-notes.component';
import { FollowStagesComponent } from './follow-stages.component';
import { previousStage } from './follow-stage';
import { FollowTreeComponent } from './follow-tree.component';
import { FollowService } from './follow.service';

const NINJA_CHARACTER = /^https:\/\/poe\.ninja\/poe2\/profile\/[^/]+\/[^/]+\/character\/[^/]+$/;

@Component({
  selector: 'app-follow-page',
  imports: [TPipe, IconComponent, FollowStagesComponent, FollowAuditComponent, FollowGemsComponent, FollowDollComponent, FollowItemMarketComponent, FollowItemEvalComponent, FollowTreeComponent, FollowNotesComponent, FollowImportComponent, FollowHowtoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './follow-page.component.html',
  styleUrl: './follow-page.component.scss',
})
export class FollowPageComponent {
  protected readonly follow = inject(FollowService);
  protected readonly store = inject(FollowImportStore);
  private readonly auditData = inject(FollowAuditData);
  private readonly library = inject(BuildsService);
  private readonly data = inject(DataService);
  private readonly i18n = inject(I18n);
  readonly openLibrary = output<void>();

  private readonly importBox = viewChild<FollowImportComponent>('side');
  protected readonly confirmStop = signal(false);
  protected readonly previewSanitized = signal(false);
  protected readonly toolTab = signal<'market' | 'eval' | null>(null);
  protected readonly pickedItem = signal<FollowItem | null>(null);
  protected readonly incomingEval = signal<{ raw: string; at: number } | null>(null);
  protected readonly auditDataset = this.auditData.dataset;

  // Shared with Alt+B and Alt+T: the level's stage, or the one picked here or with Q/E on the card.
  protected readonly selected = computed(() => Math.max(0, this.follow.viewed()));
  protected readonly build = this.follow.build;
  protected readonly stage = computed(() => this.build()?.stages[this.selected()] ?? null);
  protected readonly prev = computed(() => previousStage(this.build()?.stages ?? [], this.selected()));
  protected readonly stageTitle = computed(() => this.stage()?.title.trim() || this.i18n.t('follow.stage.n', { n: this.selected() + 1 }));
  protected readonly audit = computed(() => auditFollowStage(this.stage(), this.build(), this.auditData.dataset()));
  protected readonly displayStage = computed(() => (this.previewSanitized() && this.audit().sanitizedStage ? this.audit().sanitizedStage! : this.stage()));
  protected readonly displayTree = computed(() => {
    const s = this.stage();
    if (!s) return null;
    return this.previewSanitized() ? (this.audit().treeRoute.sanitizedTree ?? s.tree) : s.tree;
  });
  protected readonly displayPrevTree = computed(() => {
    const s = this.stage();
    if (!s) return null;
    return this.previewSanitized() ? (s.tree ?? null) : (this.prev()?.tree ?? null);
  });
  protected readonly hasDisplayTree = computed(() => !!this.displayTree()?.nodes?.length);
  protected readonly hasGems = computed(() => !!this.stage()?.groups.some((g) => g.gems.length));
  protected readonly isEmptyStage = computed(() => {
    const s = this.stage();
    return !!s && !this.hasGems() && !s.items.length && !s.tree?.nodes.length && !s.notes.trim();
  });

  constructor() {
    this.auditData.load();
    effect(() => {
      this.stage();
      this.previewSanitized.set(false);
      this.pickedItem.set(null);
      this.toolTab.set(null);
    });
  }

  protected onPickItem(item: FollowItem): void {
    if (this.pickedItem()?.slot === item.slot && this.toolTab() === 'market') {
      this.closeItemTools();
      return;
    }
    this.pickedItem.set(item);
    this.toolTab.set('market');
  }

  protected onOpenEval(): void {
    this.toolTab.set('eval');
  }

  protected onEvaluateOffer(raw: string): void {
    this.incomingEval.set({ raw, at: Date.now() });
    this.toolTab.set('eval');
  }

  protected closeItemTools(): void {
    this.toolTab.set(null);
    this.pickedItem.set(null);
  }

  protected readonly art = computed(() => {
    const b = this.build();
    if (!b) return '';
    const list = this.library.builds();
    return (list.find((x) => b.ascendancy && x.ascendancy === b.ascendancy) ?? list.find((x) => x.class === b.className && !b.ascendancy))?.image ?? '';
  });

  protected readonly classLine = computed(() => {
    const b = this.build();
    if (!b) return '';
    return [b.className, b.ascendancy]
      .filter(Boolean)
      .map((c) => this.data.gameName(c, 'classes'))
      .join(' · ');
  });

  protected readonly currentTitle = computed(() => {
    const b = this.build();
    const i = this.follow.current();
    if (!b || i < 0 || this.follow.level() == null) return '';
    return b.stages[i]?.title.trim() || this.i18n.t('follow.stage.n', { n: i + 1 });
  });

  // Same rule as canRefresh in main/src/follow/import-input.cjs: only a poe.ninja character link changes over time.
  protected readonly canRefresh = computed(() => {
    const src = this.build()?.source;
    return src?.kind === 'ninja' && NINJA_CHARACTER.test(src.url);
  });

  protected readonly imported = computed(() => {
    const b = this.build();
    if (!b) return '';
    const date = new Date(b.importedAt).toLocaleDateString(this.i18n.locale(), { day: '2-digit', month: '2-digit' });
    return this.i18n.t('follow.head.imported', { src: this.i18n.t('follow.src.' + b.source.kind), date });
  });

  protected pick(i: number): void {
    this.follow.viewed.set(i);
  }

  protected setSkip(e: { id: string; skipped: boolean }): void {
    void this.follow.setStageSkip(e.id, e.skipped);
  }

  protected setLevel(e: { id: string; level: number | null }): void {
    void this.follow.setStageLevel(e.id, e.level);
  }

  protected change(): void {
    this.importBox()?.focus();
  }

  protected async stop(): Promise<void> {
    if (!this.confirmStop()) {
      this.confirmStop.set(true);
      return;
    }
    this.confirmStop.set(false);
    await this.follow.stop();
  }
}
