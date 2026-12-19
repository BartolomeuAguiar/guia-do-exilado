import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FollowItem } from '../../../../../ipc/models';
import { bridge } from '../../background/bridge';
import { ConfigService } from '../../background/config.service';
import { tradeSiteUrl } from '../../background/trade-site';
import { I18n, TPipe } from '../../i18n/i18n';
import { IconComponent } from '../../ui/icon.component';
import { toListingRows } from '../../price-check/trade/listing-rows';
import { searchSiteUrl } from '../../price-check/trade/pathofexile-trade';
import { PriceDataService } from '../../price-check/trade/price-data.service';
import type { FetchedItem, ListingRow } from '../../price-check/trade/price.models';
import { PriceService } from '../../price-check/trade/price.service';
import { buildRecommendedTradePlan, fetchedItemToRawText } from './follow-item-trade';
import { FollowItemTips, followRarity } from './follow-item-tip.service';

export interface MarketOfferRow {
  listing: ListingRow;
  rawText: string;
  title: string;
  base: string;
  mods: string[];
}

const TOLERANCES = [0, 10, 15, 25] as const;

@Component({
  selector: 'app-follow-item-market',
  imports: [TPipe, IconComponent, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './follow-item-market.component.html',
  styleUrl: './follow-item-market.component.scss',
})
export class FollowItemMarketComponent {
  private readonly priceData = inject(PriceDataService);
  protected readonly price = inject(PriceService);
  private readonly cfg = inject(ConfigService);
  private readonly i18n = inject(I18n);
  private readonly tips = inject(FollowItemTips);

  readonly item = input.required<FollowItem>();
  readonly evaluateOffer = output<string>();

  protected readonly tolerances = TOLERANCES;
  protected readonly preparing = signal(false);
  protected readonly prepError = signal('');
  protected readonly matchBase = signal(false);
  protected readonly rangePct = signal(15);
  protected readonly maxPrice = signal<number | null>(null);
  protected readonly currency = signal<string>('');
  protected readonly enabledKeys = signal<Set<string> | null>(null);
  protected readonly minOverrides = signal<Record<string, number | null>>({});

  protected readonly searching = signal(false);
  protected readonly searchError = signal('');
  protected readonly errorCode = signal('');
  protected readonly total = signal(0);
  protected readonly queryId = signal('');
  protected readonly offers = signal<MarketOfferRow[]>([]);
  protected readonly copiedId = signal('');
  private searchSeq = 0;

  protected readonly itemTitle = computed(() => this.tips.name(this.item()));
  protected readonly itemRarity = computed(() => followRarity(this.item()));
  protected readonly isUnique = computed(() => this.itemRarity() === 'unique');

  protected readonly activeLeague = computed(() => this.price.league() || this.cfg.config().price.league || 'Standard');

  protected readonly tradePlan = computed(() => {
    // React to PriceDataService loading completion
    const ready = this.priceData.loaded();
    return buildRecommendedTradePlan(this.item(), ready ? this.priceData : null, {
      league: this.activeLeague(),
      listing: this.cfg.config().price.listing ?? 'securable',
      matchBase: this.matchBase(),
      rangePct: this.rangePct(),
      maxPrice: this.maxPrice(),
      currency: this.currency() || undefined,
      enabledKeys: this.enabledKeys(),
      minOverrides: this.minOverrides(),
    });
  });

  protected readonly openSiteUrl = computed(() => {
    const plan = this.tradePlan();
    const raw = searchSiteUrl(this.activeLeague(), this.queryId(), plan.queryBody);
    return tradeSiteUrl(raw, this.cfg.config().ui?.gameNames === 'pt' ? 'pt' : 'en');
  });

  protected readonly enabledCount = computed(() => this.tradePlan().stats.filter((s) => s.enabled).length);

  constructor() {
    // Reset local filter overrides whenever the user clicks a different equipment slot
    effect(() => {
      this.item();
      untracked(() => {
        this.matchBase.set(false);
        this.enabledKeys.set(null);
        this.minOverrides.set({});
        this.offers.set([]);
        this.total.set(0);
        this.queryId.set('');
        this.searchError.set('');
        this.errorCode.set('');
        void this.ensurePrepared();
      });
    });
  }

  private async ensurePrepared(): Promise<void> {
    if (this.priceData.loaded() && this.price.league()) return;
    this.preparing.set(true);
    this.prepError.set('');
    try {
      const err = await this.price.prepare();
      if (err) this.prepError.set(err);
    } finally {
      this.preparing.set(false);
    }
  }

  protected toggleStat(key: string): void {
    const current = this.enabledKeys() ?? new Set(this.tradePlan().stats.filter((s) => s.enabled).map((s) => s.key));
    const next = new Set(current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.enabledKeys.set(next);
    this.queryId.set('');
  }

  protected setMin(key: string, val: string): void {
    const n = val.trim() === '' ? null : Number(val);
    this.minOverrides.update((prev) => ({ ...prev, [key]: n !== null && Number.isFinite(n) ? n : null }));
    this.queryId.set('');
  }

  protected setRange(pct: number): void {
    this.rangePct.set(pct);
    this.minOverrides.set({});
    this.queryId.set('');
  }

  protected setMatchBase(on: boolean): void {
    this.matchBase.set(on);
    this.queryId.set('');
  }

  protected setLeague(id: string): void {
    this.price.pickLeague(id);
    this.queryId.set('');
    this.offers.set([]);
  }

  protected setCurrency(cur: string): void {
    this.currency.set(cur);
    this.queryId.set('');
  }

  protected setMaxPrice(val: string): void {
    const n = val.trim() === '' ? null : Number(val);
    this.maxPrice.set(n !== null && Number.isFinite(n) && n > 0 ? n : null);
    this.queryId.set('');
  }

  protected async runSearch(): Promise<void> {
    if (this.searching()) return;
    await this.ensurePrepared();
    const my = ++this.searchSeq;
    this.searching.set(true);
    this.searchError.set('');
    this.errorCode.set('');
    this.offers.set([]);
    this.total.set(0);
    this.queryId.set('');
    try {
      const league = this.activeLeague();
      const plan = this.tradePlan();
      const s = await bridge.price.search(league, plan.queryBody);
      if (my !== this.searchSeq) return;
      if (!s.ok) {
        this.searchError.set(s.error);
        this.errorCode.set(s.code ?? '');
        return;
      }
      this.queryId.set(s.data.id);
      this.total.set(s.data.total);
      const ids = s.data.result.slice(0, 10);
      if (!ids.length) return;

      const f = await bridge.price.fetch(ids, s.data.id);
      if (my !== this.searchSeq) return;
      if (!f.ok) {
        this.searchError.set(f.error);
        this.errorCode.set(f.code ?? '');
        return;
      }
      const fetched = f.data as FetchedItem[];
      const rows = toListingRows(fetched, {
        accountName: this.cfg.config().price.accountName ?? '',
        league,
        lang: this.i18n.lang(),
        currency: (id) => this.priceData.currency(id),
        toDiv: (id, amount) => this.price.toDiv(id, amount),
      });
      const out: MarketOfferRow[] = rows.map((listing, idx) => {
        const rawItem = fetched[idx]?.item;
        const mods: string[] = [];
        if (rawItem) {
          for (const src of [rawItem.implicitMods, rawItem.fracturedMods, rawItem.explicitMods, rawItem.craftedMods]) {
            for (const m of src || []) {
              const txt = typeof m === 'string' ? m : (m.description || m.text || '');
              if (txt) mods.push(txt.replace(/\[[^|\]]+\|([^\]]+)\]/g, '$1').replace(/\[([^\]]+)\]/g, '$1'));
            }
          }
        }
        return {
          listing,
          rawText: rawItem ? fetchedItemToRawText(rawItem) : '',
          title: rawItem?.name || rawItem?.typeLine || rawItem?.baseType || this.itemTitle(),
          base: rawItem?.name && rawItem?.typeLine ? rawItem.typeLine : (rawItem?.baseType || ''),
          mods: mods.slice(0, 6),
        };
      });
      this.offers.set(out);
    } catch {
      if (my === this.searchSeq) this.searchError.set(this.i18n.t('price.unexpected'));
    } finally {
      if (my === this.searchSeq) this.searching.set(false);
    }
  }

  protected openTradeSite(): void {
    void bridge.files.openExternal(this.openSiteUrl());
  }

  protected openSiteCheck(): void {
    bridge.price.openCheck();
  }

  protected whisper(row: MarketOfferRow): void {
    if (row.listing.whisper) bridge.price.whisper(row.listing.whisper);
  }

  protected async travel(row: MarketOfferRow): Promise<void> {
    if (row.listing.hideoutToken) await this.price.travel(row.listing);
  }

  protected async copyOffer(row: MarketOfferRow): Promise<void> {
    if (!row.rawText) return;
    try {
      await navigator.clipboard.writeText(row.rawText);
      this.copiedId.set(row.listing.id);
      setTimeout(() => {
        if (this.copiedId() === row.listing.id) this.copiedId.set('');
      }, 1800);
    } catch {
      /* clipboard unavailable */
    }
  }

  protected evalOffer(row: MarketOfferRow): void {
    if (row.rawText) this.evaluateOffer.emit(row.rawText);
  }
}
