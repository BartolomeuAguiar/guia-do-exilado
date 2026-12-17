import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { I18n, TPipe } from '../../i18n/i18n';
import { IconComponent } from '../../ui/icon.component';
import type { AuditCategory, AuditFinding, StageAuditReport } from './follow-audit';

type AuditFilter = 'all' | 'critical' | AuditCategory;

@Component({
  selector: 'app-follow-audit',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hd" (click)="toggle()" role="button" tabindex="0" (keydown.enter)="toggle()" (keydown.space)="toggle(); $event.preventDefault()">
      <div class="hd-left">
        <span [class]="'grade g-' + report().grade.toLowerCase()">{{ report().grade }}</span>
        <div class="hd-txt">
          <h3>{{ 'follow.audit.title' | t: { stage: title() } }}</h3>
          <p class="sub">
            @if (totalIssues() === 0) {
              {{ 'follow.audit.clean' | t }}
            } @else {
              {{ 'follow.audit.summary' | t: { score: report().score, total: totalIssues() } }}
            }
          </p>
        </div>
      </div>

      <div class="hd-right">
        <span class="score">{{ report().score }}/100</span>
        @if (report().counts.critical) {
          <span class="pill p-crit">{{ 'follow.audit.critCount' | t: { n: report().counts.critical } }}</span>
        }
        @if (report().counts.high) {
          <span class="pill p-high">{{ 'follow.audit.highCount' | t: { n: report().counts.high } }}</span>
        }
        @if (report().counts.warn) {
          <span class="pill p-warn">{{ 'follow.audit.warnCount' | t: { n: report().counts.warn } }}</span>
        }
        @if (totalIssues() === 0) {
          <span class="pill p-ok">{{ 'follow.audit.okBadge' | t }}</span>
        }
        @if (totalIssues() > 0) {
          <span class="chev" [class.open]="expanded()" aria-hidden="true">▾</span>
        }
      </div>
    </div>

    @if (expanded() && totalIssues() > 0) {
      <div class="body">
        @if (totalIssues() > 2) {
          <div class="filters">
            <button type="button" class="flt" [class.on]="filter() === 'all'" (click)="filter.set('all')">
              {{ 'follow.audit.filter.all' | t }} ({{ totalIssues() }})
            </button>
            @if (report().counts.critical + report().counts.high > 0) {
              <button type="button" class="flt" [class.on]="filter() === 'critical'" (click)="filter.set('critical')">
                {{ 'follow.audit.filter.urgent' | t }} ({{ report().counts.critical + report().counts.high }})
              </button>
            }
            @if (catCount('patch10') > 0) {
              <button type="button" class="flt" [class.on]="filter() === 'patch10'" (click)="filter.set('patch10')">
                {{ 'follow.audit.filter.patch10' | t }} ({{ catCount('patch10') }})
              </button>
            }
            @if (catCount('support') > 0) {
              <button type="button" class="flt" [class.on]="filter() === 'support'" (click)="filter.set('support')">
                {{ 'follow.audit.filter.support' | t }} ({{ catCount('support') }})
              </button>
            }
            @if (catCount('gear') + catCount('tree') > 0) {
              <button type="button" class="flt" [class.on]="filter() === 'gear'" (click)="filter.set('gear')">
                {{ 'follow.audit.filter.gearTree' | t }} ({{ catCount('gear') + catCount('tree') }})
              </button>
            }
          </div>
        }

        <ul class="list">
          @for (f of visible(); track f.id) {
            <li [class]="'item s-' + f.severity">
              <div class="it-top">
                <span [class]="'sev s-' + f.severity">{{ 'follow.audit.sev.' + f.severity | t }}</span>
                <span class="cat">{{ 'follow.audit.cat.' + f.category | t }}</span>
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
      </div>
    }
  `,
  styleUrls: ['./follow-box.scss', './follow-audit.component.scss'],
})
export class FollowAuditComponent {
  private readonly i18n = inject(I18n);
  readonly report = input.required<StageAuditReport>();
  readonly title = input('');

  protected readonly filter = signal<AuditFilter>('all');
  protected readonly userToggled = signal<boolean | null>(null);

  protected readonly isEn = computed(() => this.i18n.lang() === 'en');
  protected readonly totalIssues = computed(() => this.report().findings.length);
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
    if (this.totalIssues() === 0) return;
    this.userToggled.set(!this.expanded());
  }
}
