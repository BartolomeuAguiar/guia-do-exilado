import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { FollowBuild, FollowStage } from '../../../../ipc/models';
import { IconComponent } from '../ui/icon.component';
import { auditFollowStage, type StageAuditReport } from './forge-audit';
import { ForgeAuditData } from './forge-audit.service';
import { FtPipe } from './forge-i18n';

// Compact 1-line Patch 1.0 audit banner embedded in follow-page.component.html via // --- slot: forge ---.
@Component({
  selector: 'app-forge-follow-banner',
  imports: [RouterLink, IconComponent, FtPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (report(); as rep) {
      <div class="forge-banner" [class.has-issues]="totalIssues() > 0">
        <div class="fb-left">
          <span [class]="'fb-grade g-' + rep.grade.toLowerCase()">{{ rep.grade }}</span>
          <span class="fb-text">
            @if (totalIssues() === 0) {
              {{ 'forge.banner.clean' | ft }}
            } @else {
              {{ 'forge.banner.issues' | ft: { score: rep.score, total: totalIssues() } }}
            }
          </span>
          @if (rep.counts.critical) {
            <span class="fb-pill p-crit">{{ 'follow.audit.critCount' | ft: { n: rep.counts.critical } }}</span>
          }
          @if (rep.counts.high) {
            <span class="fb-pill p-high">{{ 'follow.audit.highCount' | ft: { n: rep.counts.high } }}</span>
          }
          @if (rep.counts.warn) {
            <span class="fb-pill p-warn">{{ 'follow.audit.warnCount' | ft: { n: rep.counts.warn } }}</span>
          }
        </div>
        <a class="btn small primary fb-cta" routerLink="/forge">
          <app-icon name="spark" [size]="14" />
          <span>{{ 'forge.banner.openBtn' | ft }}</span>
        </a>
      </div>
    }
  `,
  styles: [
    `
      .forge-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding: 8px 12px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        background: rgba(24, 22, 19, 0.72);
      }
      .forge-banner.has-issues {
        border-color: rgba(224, 158, 54, 0.35);
        background: linear-gradient(90deg, rgba(224, 158, 54, 0.08), rgba(24, 22, 19, 0.78));
      }
      .fb-left {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 12.5px;
        color: var(--text, #e8e1d5);
      }
      .fb-grade {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 24px;
        height: 22px;
        padding: 0 6px;
        border-radius: 5px;
        font-weight: 700;
        font-size: 12px;
        background: rgba(255, 255, 255, 0.08);
      }
      .fb-grade.g-s,
      .fb-grade.g-a {
        color: #7ee29a;
        background: rgba(126, 226, 154, 0.14);
      }
      .fb-grade.g-b {
        color: #f0c674;
        background: rgba(240, 198, 116, 0.14);
      }
      .fb-grade.g-c,
      .fb-grade.g-d,
      .fb-grade.g-f {
        color: #f28b82;
        background: rgba(242, 139, 130, 0.16);
      }
      .fb-pill {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 999px;
      }
      .fb-pill.p-crit {
        background: rgba(235, 87, 87, 0.2);
        color: #ff9494;
      }
      .fb-pill.p-high {
        background: rgba(242, 153, 74, 0.2);
        color: #ffbe7b;
      }
      .fb-pill.p-warn {
        background: rgba(242, 201, 76, 0.16);
        color: #f6dc84;
      }
      .fb-cta {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        text-decoration: none;
        white-space: nowrap;
      }
    `,
  ],
})
export class ForgeFollowBannerComponent {
  private readonly auditData = inject(ForgeAuditData);

  readonly stage = input<FollowStage | null>(null);
  readonly build = input<FollowBuild | null>(null);
  readonly title = input<string>('');

  constructor() {
    this.auditData.load();
  }

  protected readonly report = computed<StageAuditReport | null>(() => {
    const s = this.stage();
    const ds = this.auditData.dataset();
    if (!s || !ds) return null;
    return auditFollowStage(s, this.build(), ds);
  });

  protected readonly totalIssues = computed(() => {
    const r = this.report();
    if (!r) return 0;
    return r.counts.critical + r.counts.high + r.counts.warn;
  });
}
