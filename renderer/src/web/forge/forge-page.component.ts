import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { FollowItem, FollowSlot } from '../../../../ipc/models';
import { FollowItemTips, followRarity } from '../builds/follow/follow-item-tip.service';
import { FollowService } from '../builds/follow/follow.service';
import { IconComponent } from '../ui/icon.component';
import { auditFollowStage, type StageAuditReport } from './forge-audit';
import { ForgeAuditComponent } from './forge-audit.component';
import { ForgeAuditData } from './forge-audit.service';
import { ForgeCharacterComponent } from './forge-character.component';
import { ForgeCharacterService } from './forge-character.service';
import { FtPipe } from './forge-i18n';
import { ForgeItemEvalComponent } from './forge-item-eval.component';
import { ForgeItemMarketComponent } from './forge-item-market.component';

type ToolTab = 'market' | 'eval';

const SLOT_ICONS: Record<string, string> = {
  weapon: 'bow',
  offhand: 'quiver',
  helmet: 'helmet',
  body: 'armour',
  gloves: 'glove',
  boots: 'boot',
  amulet: 'amuletIc',
  ring1: 'ringIc',
  ring2: 'ringIc',
  ring3: 'ringIc',
  belt: 'belt',
};

@Component({
  selector: 'app-forge-page',
  imports: [
    RouterLink,
    IconComponent,
    FtPipe,
    ForgeCharacterComponent,
    ForgeAuditComponent,
    ForgeItemMarketComponent,
    ForgeItemEvalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './forge-page.component.html',
  styleUrl: './forge-page.component.scss',
})
export class ForgePageComponent {
  protected readonly follow = inject(FollowService);
  protected readonly auditData = inject(ForgeAuditData);
  protected readonly charSvc = inject(ForgeCharacterService);
  private readonly tips = inject(FollowItemTips);

  protected readonly build = this.follow.build;
  protected readonly selectedStageIdx = computed(() => Math.max(0, this.follow.viewed()));
  protected readonly stage = computed(() => this.build()?.stages[this.selectedStageIdx()] ?? null);
  protected readonly stageTitle = computed(() => this.stage()?.title.trim() || `#${this.selectedStageIdx() + 1}`);

  protected readonly previewSanitized = signal(false);
  protected readonly selectedItemIdx = signal(0);
  protected readonly toolTab = signal<ToolTab>('eval');
  protected readonly evalPreferredSlot = signal<string | null>(null);
  protected readonly evalPreferBaseline = signal<'char' | 'guide' | null>(null);
  protected readonly incomingEval = signal<{ raw: string; at: number } | null>(null);

  protected readonly stageItems = computed(() => this.stage()?.items ?? []);

  protected readonly selectedItem = computed<FollowItem | null>(() => {
    const items = this.stageItems();
    if (!items.length) return null;
    const idx = Math.min(this.selectedItemIdx(), items.length - 1);
    return items[idx] ?? items[0] ?? null;
  });

  protected readonly auditReport = computed<StageAuditReport | null>(() => {
    const s = this.stage();
    const ds = this.auditData.dataset();
    if (!s || !ds) return null;
    return auditFollowStage(s, this.build(), ds);
  });

  constructor() {
    this.auditData.load();

    // Keep item selection valid when the user switches build or stage
    effect(() => {
      const items = this.stageItems();
      untracked(() => {
        if (this.selectedItemIdx() >= items.length) this.selectedItemIdx.set(0);
        if (items.length && !this.charSvc.character() && this.toolTab() === 'eval' && !this.incomingEval()) {
          this.toolTab.set('market');
        }
      });
    });
  }

  protected pickStage(index: number): void {
    this.follow.viewed.set(index);
    this.previewSanitized.set(false);
  }

  protected pickStageItem(index: number, openTab: ToolTab = 'market'): void {
    this.selectedItemIdx.set(index);
    const it = this.stageItems()[index];
    if (it) this.evalPreferredSlot.set(it.slot);
    this.toolTab.set(openTab);
  }

  protected openEvalFromChar(slot: FollowSlot | null): void {
    this.evalPreferredSlot.set(slot);
    this.evalPreferBaseline.set('char');
    this.toolTab.set('eval');
  }

  protected onEvaluateOffer(raw: string): void {
    this.evalPreferBaseline.set(this.charSvc.character() ? 'char' : 'guide');
    this.incomingEval.set({ raw, at: Date.now() });
    this.toolTab.set('eval');
  }

  protected itemName(it: FollowItem): string {
    return this.tips.name(it);
  }

  protected itemRarity(it: FollowItem): string {
    return followRarity(it);
  }

  protected slotIcon(slot: string): string {
    return SLOT_ICONS[slot] || 'gem';
  }
}
