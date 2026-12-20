import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ForgeI18n, FtPipe } from './forge-i18n';
import { IconComponent } from '../ui/icon.component';
import type { AuditCategory, AuditFinding, StageAuditReport, TreeRouteStep } from './forge-audit';

type AuditFilter = 'all' | 'critical' | AuditCategory;
type AuditTab = 'alerts' | 'sanitized' | 'route';

@Component({
  selector: 'app-forge-audit',
  imports: [FtPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="hd"
      [class.clickable]="canExpand()"
      (click)="toggle()"
      role="button"
      tabindex="0"
      (keydown.enter)="toggle()"
      (keydown.space)="toggle(); $event.preventDefault()"
    >
      <div class="hd-left">
        <span [class]="'grade g-' + report().grade.toLowerCase()">{{ report().grade }}</span>
        <div class="hd-txt">
          <h3>{{ 'follow.audit.title' | ft: { stage: title() } }}</h3>
          <p class="sub">
            @if (totalIssues() === 0) {
              {{ 'follow.audit.clean' | ft }}
            } @else {
              {{ 'follow.audit.summary' | ft: { score: report().score, total: totalIssues() } }}
            }
          </p>
        </div>
      </div>

      <div class="hd-right">
        <span class="score">{{ report().score }}/100</span>
        @if (preview()) {
          <span class="pill p-prev">{{ 'follow.audit.previewBadge' | ft }}</span>
        }
        @if (report().counts.critical) {
          <span class="pill p-crit">{{ 'follow.audit.critCount' | ft: { n: report().counts.critical } }}</span>
        }
        @if (report().counts.high) {
          <span class="pill p-high">{{ 'follow.audit.highCount' | ft: { n: report().counts.high } }}</span>
        }
        @if (report().counts.warn) {
          <span class="pill p-warn">{{ 'follow.audit.warnCount' | ft: { n: report().counts.warn } }}</span>
        }
        @if (totalIssues() === 0) {
          <span class="pill p-ok">{{ 'follow.audit.okBadge' | ft }}</span>
        }
        @if (hasTreeRoute() && !expanded()) {
          <span class="pill p-route">{{ 'follow.audit.routeBadge' | ft: { n: report().treeRoute.steps.length } }}</span>
        }
        @if (canExpand()) {
          <span class="chev" [class.open]="expanded()" aria-hidden="true">▾</span>
        }
      </div>
    </div>

    @if (expanded() && canExpand()) {
      <div class="body">
        <div class="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            class="tab"
            [class.on]="activeTab() === 'alerts'"
            [attr.aria-selected]="activeTab() === 'alerts'"
            (click)="setTab('alerts')"
          >
            <app-icon name="info" [size]="14" />
            <span>{{ 'follow.audit.tab.alerts' | ft }}</span>
            <span class="t-cnt" [class.has-err]="totalIssues() > 0">{{ totalIssues() }}</span>
          </button>

          @if (hasSanitized()) {
            <button
              type="button"
              role="tab"
              class="tab"
              [class.on]="activeTab() === 'sanitized'"
              [attr.aria-selected]="activeTab() === 'sanitized'"
              (click)="setTab('sanitized')"
            >
              <app-icon name="spark" [size]="14" />
              <span>{{ 'follow.audit.tab.sanitized' | ft }}</span>
              @if (totalGemChanges() > 0) {
                <span class="t-cnt is-ok">{{ totalGemChanges() }}</span>
              }
            </button>
          }

          @if (hasTreeRoute()) {
            <button
              type="button"
              role="tab"
              class="tab"
              [class.on]="activeTab() === 'route'"
              [attr.aria-selected]="activeTab() === 'route'"
              (click)="setTab('route')"
            >
              <app-icon name="route" [size]="14" />
              <span>{{ 'follow.audit.tab.route' | ft }}</span>
              <span class="t-cnt is-ok">{{ report().treeRoute.steps.length }}</span>
            </button>
          }

          @if (canPreview()) {
            <button
              type="button"
              class="tab-act"
              [class.active]="preview()"
              (click)="togglePreview()"
            >
              <app-icon [name]="preview() ? 'undo' : 'circleCheck'" [size]="14" />
              <span>{{ (preview() ? 'follow.audit.previewStop' : 'follow.audit.previewStart') | ft }}</span>
            </button>
          }
        </div>

        @if (activeTab() === 'alerts') {
          @if (totalIssues() === 0) {
            <div class="clean-box">
              <app-icon name="circleCheck" [size]="18" />
              <div class="clean-txt">
                <strong>{{ 'follow.audit.okBadge' | ft }}</strong>
                <p>{{ 'follow.audit.clean' | ft }}</p>
              </div>
              @if (hasTreeRoute()) {
                <button type="button" class="mini-btn" (click)="setTab('route')">
                  <app-icon name="route" [size]="14" /> {{ 'follow.audit.tab.route' | ft }}
                </button>
              }
            </div>
          } @else {
            @if (totalIssues() > 2) {
              <div class="filters">
                <button type="button" class="flt" [class.on]="filter() === 'all'" (click)="filter.set('all')">
                  {{ 'follow.audit.filter.all' | ft }} ({{ totalIssues() }})
                </button>
                @if (report().counts.critical + report().counts.high > 0) {
                  <button type="button" class="flt" [class.on]="filter() === 'critical'" (click)="filter.set('critical')">
                    {{ 'follow.audit.filter.urgent' | ft }} ({{ report().counts.critical + report().counts.high }})
                  </button>
                }
                @if (catCount('patch10') > 0) {
                  <button type="button" class="flt" [class.on]="filter() === 'patch10'" (click)="filter.set('patch10')">
                    {{ 'follow.audit.filter.patch10' | ft }} ({{ catCount('patch10') }})
                  </button>
                }
                @if (catCount('support') > 0) {
                  <button type="button" class="flt" [class.on]="filter() === 'support'" (click)="filter.set('support')">
                    {{ 'follow.audit.filter.support' | ft }} ({{ catCount('support') }})
                  </button>
                }
                @if (catCount('gear') + catCount('tree') > 0) {
                  <button type="button" class="flt" [class.on]="filter() === 'gear'" (click)="filter.set('gear')">
                    {{ 'follow.audit.filter.gearTree' | ft }} ({{ catCount('gear') + catCount('tree') }})
                  </button>
                }
              </div>
            }

            <ul class="list">
              @for (f of visible(); track f.id) {
                <li [class]="'item s-' + f.severity">
                  <div class="it-top">
                    <span [class]="'sev s-' + f.severity">{{ 'follow.audit.sev.' + f.severity | ft }}</span>
                    <span class="cat">{{ 'follow.audit.cat.' + f.category | ft }}</span>
                    <strong class="it-title">{{ isEn() ? f.titleEn : f.titlePt }}</strong>
                  </div>
                  <p class="it-det">{{ isEn() ? f.detailEn : f.detailPt }}</p>
                  @if (f.before && f.after) {
                    <div class="diff">
                      <span class="bef">{{ f.before }}</span>
                      <span class="arr" aria-hidden="true">→</span>
                      <span class="aft">{{ f.after }}</span>
                    </div>
                  }
                  <p class="it-fix">
                    <app-icon name="circleCheck" [size]="14" />
                    <span>{{ isEn() ? f.fixEn : f.fixPt }}</span>
                  </p>
                </li>
              }
            </ul>
          }
        } @else if (activeTab() === 'sanitized') {
          <div class="bar">
            <p class="bar-desc">
              @if (totalGemChanges() > 0) {
                {{ 'follow.audit.san.summary' | ft: { n: totalGemChanges() } }}
              } @else {
                {{ 'follow.audit.san.noChanges' | ft }}
              }
            </p>
            <div class="bar-acts">
              <button type="button" class="mini-btn" (click)="copySummary()">
                <app-icon [name]="copied() ? 'check' : 'copy'" [size]="14" />
                <span>{{ (copied() ? 'follow.audit.san.copied' : 'follow.audit.san.copy') | ft }}</span>
              </button>
            </div>
          </div>

          <div class="san-groups">
            @for (g of report().sanitizedGroups; track g.groupIndex) {
              <section class="san-group" [class.changed]="g.changedCount > 0">
                <div class="san-hd">
                  <strong>{{ g.label }}</strong>
                  @if (g.changedCount > 0) {
                    <span class="san-badge is-chg">{{ 'follow.audit.san.changed' | ft: { n: g.changedCount } }}</span>
                  } @else {
                    <span class="san-badge is-ok">{{ 'follow.audit.okBadge' | ft }}</span>
                  }
                </div>
                <div class="san-chips">
                  @for (gem of g.gems; track $index) {
                    <span
                      [class]="'chip ' + (gem.support ? 'is-sup st-' + gem.status : 'is-act')"
                      [attr.title]="gemTip(gem.notePt, gem.noteEn)"
                    >
                      @if (gem.status === 'replaced' && gem.replacedFrom) {
                        <span class="ch-old">{{ gem.replacedFrom }}</span>
                        <span class="ch-arr" aria-hidden="true">→</span>
                      }
                      <span class="ch-nm">{{ gem.name }}</span>
                      @if (gem.status === 'replaced') {
                        <span class="ch-tag">{{ 'follow.audit.san.replaced' | ft }}</span>
                      } @else if (gem.status === 'added') {
                        <span class="ch-tag">{{ 'follow.audit.san.added' | ft }}</span>
                      }
                    </span>
                  }
                </div>
                @if (g.removedNames.length) {
                  <p class="san-rem">
                    <b>{{ 'follow.audit.san.removed' | ft }}</b> {{ g.removedNames.join(', ') }}
                  </p>
                }
              </section>
            }
          </div>
        } @else if (activeTab() === 'route') {
          @let tr = report().treeRoute;
          <div class="bar">
            <p class="bar-desc">
              @if (tr.mode === 'upgrade') {
                {{ 'follow.audit.route.upgrade' | ft: { steps: tr.steps.length, pts: tr.totalAddedPoints } }}
              } @else {
                {{ 'follow.audit.route.starter' | ft: { steps: tr.steps.length, pts: tr.totalAddedPoints } }}
              }
            </p>
            @if (tr.sanitizedTree) {
              <div class="bar-acts">
                <button type="button" class="mini-btn" [class.on]="preview()" (click)="togglePreview()">
                  <app-icon [name]="preview() ? 'undo' : 'route'" [size]="14" />
                  <span>{{ (preview() ? 'follow.audit.route.hideTree' : 'follow.audit.route.showTree') | ft }}</span>
                </button>
              </div>
            }
          </div>

          @if (tr.refundNodes.length) {
            <div class="refund-box">
              <div class="rf-hd">
                <app-icon name="undo" [size]="14" />
                <strong>{{ 'follow.audit.route.refundTitle' | ft: { n: tr.refundNodes.length } }}</strong>
              </div>
              <ul class="rf-list">
                @for (rf of tr.refundNodes; track rf.nodeId) {
                  <li>
                    <span class="rf-nm">{{ rf.name }}</span>
                    @if (rf.stats.length) {
                      <span class="rf-st">{{ rf.stats[0] }}</span>
                    }
                  </li>
                }
              </ul>
            </div>
          }

          @if (tr.steps.length) {
            <ol class="route-list">
              @for (st of tr.steps; track st.nodeId; let idx = $index) {
                <li [class]="'rt-step r-' + st.role">
                  <div class="rt-top">
                    <span class="rt-num">{{ idx + 1 }}</span>
                    <strong class="rt-nm">{{ st.name }}</strong>
                    <span [class]="'rt-role r-' + st.role">{{ 'follow.audit.route.role.' + st.role | ft }}</span>
                    <span class="rt-cost">
                      +{{ st.pointCost }} {{ (st.pointCost === 1 ? 'follow.audit.route.pt' : 'follow.audit.route.pts') | ft }}
                      <span class="rt-cum">({{ 'follow.audit.route.cum' | ft: { n: st.cumulativeCost } }})</span>
                    </span>
                  </div>
                  @if (st.stats.length) {
                    <ul class="rt-stats">
                      @for (line of st.stats; track $index) {
                        <li>{{ line }}</li>
                      }
                    </ul>
                  }
                  @if (st.pathNames.length) {
                    <p class="rt-path">
                      <b>{{ 'follow.audit.route.path' | ft }}</b>
                      <span>{{ formatPath(st) }}</span>
                    </p>
                  }
                </li>
              }
            </ol>
          } @else {
            <p class="muted-msg">{{ 'follow.audit.route.empty' | ft }}</p>
          }
        }
      </div>
    }
  `,
  styleUrls: ['../builds/follow/follow-box.scss', './forge-audit.component.scss'],
})
export class ForgeAuditComponent {
  private readonly fi = inject(ForgeI18n);
  readonly report = input.required<StageAuditReport>();
  readonly title = input('');
  readonly preview = input(false);
  readonly previewChange = output<boolean>();

  protected readonly filter = signal<AuditFilter>('all');
  protected readonly userToggled = signal<boolean | null>(null);
  protected readonly userTab = signal<AuditTab | null>(null);
  protected readonly copied = signal(false);

  protected readonly isEn = computed(() => this.fi.lang() === 'en');
  protected readonly totalIssues = computed(() => this.report().findings.length);
  protected readonly hasSanitized = computed(() => this.report().sanitizedGroups.length > 0);
  protected readonly hasTreeRoute = computed(() => {
    const tr = this.report().treeRoute;
    return tr.steps.length > 0 || tr.refundNodes.length > 0;
  });
  protected readonly totalGemChanges = computed(() =>
    this.report().sanitizedGroups.reduce((acc, g) => acc + g.changedCount, 0),
  );
  protected readonly canPreview = computed(
    () => this.totalGemChanges() > 0 || Boolean(this.report().treeRoute.sanitizedTree),
  );
  protected readonly canExpand = computed(
    () => this.totalIssues() > 0 || this.hasSanitized() || this.hasTreeRoute(),
  );

  protected readonly activeTab = computed<AuditTab>(() => {
    const chosen = this.userTab();
    if (chosen === 'sanitized' && this.hasSanitized()) return 'sanitized';
    if (chosen === 'route' && this.hasTreeRoute()) return 'route';
    if (chosen === 'alerts') return 'alerts';
    if (this.totalIssues() > 0) return 'alerts';
    if (this.hasTreeRoute()) return 'route';
    return 'sanitized';
  });

  // Auto-expand when there are critical or high issues, compact when clean or info-only
  protected readonly expanded = computed(() => {
    const manual = this.userToggled();
    if (manual !== null) return manual;
    const c = this.report().counts;
    return c.critical > 0 || c.high > 0;
  });

  protected readonly visible = computed<AuditFinding[]>(() => {
    const list = this.report().findings;
    const flt = this.filter();
    if (flt === 'all') return list;
    if (flt === 'critical') return list.filter((f) => f.severity === 'critical' || f.severity === 'high');
    if (flt === 'gear') return list.filter((f) => f.category === 'gear' || f.category === 'tree');
    return list.filter((f) => f.category === flt);
  });

  protected catCount(cat: AuditCategory): number {
    return this.report().findings.filter((f) => f.category === cat).length;
  }

  protected toggle(): void {
    if (!this.canExpand()) return;
    this.userToggled.set(!this.expanded());
  }

  protected setTab(tab: AuditTab): void {
    this.userTab.set(tab);
  }

  protected togglePreview(): void {
    this.previewChange.emit(!this.preview());
  }

  protected gemTip(pt?: string, en?: string): string | null {
    const txt = this.isEn() ? en : pt;
    return txt || null;
  }

  protected formatPath(st: TreeRouteStep): string {
    return st.pathNames.join(' → ');
  }

  protected async copySummary(): Promise<void> {
    const rep = this.report();
    const en = this.isEn();
    const lines: string[] = [];
    lines.push(en ? `=== Sanitized Build (Patch 1.0) · ${this.title()} ===` : `=== Build Saneada (Patch 1.0) · ${this.title()} ===`);
    for (const g of rep.sanitizedGroups) {
      const actives = g.gems.filter((x) => !x.support).map((x) => x.name);
      const supports = g.gems
        .filter((x) => x.support)
        .map((x) => (x.status === 'replaced' && x.replacedFrom ? `${x.name} (${en ? 'was' : 'era'} ${x.replacedFrom})` : x.name));
      lines.push(`- ${actives.join(' + ') || g.label}: ${supports.join(', ') || '-'}`);
    }
    if (rep.treeRoute.refundNodes.length) {
      lines.push('');
      lines.push(en ? 'Refund Keystones:' : 'Keystones para reembolsar:');
      for (const rf of rep.treeRoute.refundNodes) lines.push(`- ${rf.name}`);
    }
    if (rep.treeRoute.steps.length) {
      lines.push('');
      lines.push(en ? 'Recommended Passive Route (Patch 1.0):' : 'Rota de Passivas Recomendada (Patch 1.0):');
      rep.treeRoute.steps.forEach((st, idx) => {
        lines.push(`${idx + 1}. ${st.name} (+${st.pointCost} pts, ${en ? 'total' : 'acum.'} ${st.cumulativeCost}) — ${st.pathNames.join(' -> ')}`);
      });
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // Clipboard unavailable in non-secure contexts; fail silently
    }
  }
}
