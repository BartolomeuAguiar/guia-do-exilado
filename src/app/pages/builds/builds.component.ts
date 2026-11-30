import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { bridge } from '../../core/bridge';
import { TWITCH_PATH, YOUTUBE_PATH } from '../../core/brand-paths';
import { BuildsService, type BuildEntry, type BuildPurpose, type ContentLang } from '../../core/builds/builds.service';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';
import { BuildTrackerComponent } from './build-tracker.component';

/** Minúsculas e sem acentos, para a busca. */
const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Ícone de cada classe (aproximado, só para ajudar a bater o olho). */
const CLASS_ICON: Record<string, string> = {
  Ranger: 'target',
  Warrior: 'swords',
  Witch: 'spark',
  Sorceress: 'bolt',
  Mercenary: 'shield',
  Monk: 'dumbbell',
  Huntress: 'hood',
  Druid: 'drop',
};

/**
 * Aba Builds: biblioteca de builds de criadores de conteúdo e Build Tracker (acompanhamento de arquivos .build do PoE 2).
 */
@Component({
  selector: 'app-builds',
  imports: [TPipe, IconComponent, BuildTrackerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './builds.component.html',
  styleUrl: './builds.component.scss',
})
export class BuildsComponent {
  protected readonly svc = inject(BuildsService);
  protected readonly twitchPath = TWITCH_PATH;
  protected readonly youtubePath = YOUTUBE_PATH;

  protected readonly mode = signal<'library' | 'tracker'>('library');
  protected readonly query = signal('');
  protected readonly cls = signal('');
  protected readonly asc = signal('');
  protected readonly purpose = signal<BuildPurpose | ''>('');
  protected readonly lang = signal<ContentLang | ''>('');
  /** Abre já nas favoritas se o jogador tiver alguma. */
  protected readonly onlyFavs = signal(this.svc.favs().length > 0);
  protected readonly openId = signal<string | null>(null);

  protected readonly purposes: BuildPurpose[] = ['league-start', 'endgame'];
  protected readonly langs: ContentLang[] = ['pt-BR', 'en'];

  /** Classes que existem no catálogo (sem chips vazios). */
  protected readonly classes = computed(() => [...new Set(this.svc.builds().map((b) => b.class))].sort());
  /** Ascendências da classe escolhida; só aparecem quando há mais de uma. */
  protected readonly ascendancies = computed(() => {
    const c = this.cls();
    if (!c) return [];
    const list = [...new Set(this.svc.builds().filter((b) => b.class === c).map((b) => b.ascendancy).filter(Boolean))].sort();
    return list.length > 1 ? list : [];
  });

  protected readonly filtered = computed<BuildEntry[]>(() => {
    const words = norm(this.query().trim()).split(/\s+/).filter(Boolean);
    const favs = this.svc.favs();
    return this.svc.builds().filter((b) => {
      if (this.onlyFavs() && !favs.includes(b.id)) return false;
      if (this.cls() && b.class !== this.cls()) return false;
      if (this.asc() && b.ascendancy !== this.asc()) return false;
      if (this.purpose() && !b.purposes.includes(this.purpose() as BuildPurpose)) return false;
      if (this.lang() && !b.languages.includes(this.lang() as ContentLang)) return false;
      const text = norm([b.name, b.class, b.ascendancy, b.skill, b.summary, this.svc.creator(b.creator)?.name ?? ''].join(' '));
      return words.every((w) => text.includes(w));
    });
  });

  protected readonly hasFilter = computed(() => !!(this.query().trim() || this.cls() || this.asc() || this.purpose() || this.lang() || this.onlyFavs()));
  protected readonly build = computed(() => this.svc.builds().find((b) => b.id === this.openId()) ?? null);

  protected classIcon(c: string): string {
    return CLASS_ICON[c] ?? 'swords';
  }

  /** Favoritas, Todas e cada classe formam uma escolha só: clicar em um troca o outro. */
  protected showFavs(): void {
    this.onlyFavs.set(!this.onlyFavs());
    this.cls.set('');
    this.asc.set('');
  }

  protected setClass(c: string): void {
    this.onlyFavs.set(false);
    this.cls.set(c && this.cls() === c ? '' : c);
    this.asc.set('');
  }

  protected clear(): void {
    this.query.set('');
    this.cls.set('');
    this.asc.set('');
    this.purpose.set('');
    this.lang.set('');
    this.onlyFavs.set(false);
  }

  protected open(b: BuildEntry): void {
    this.openId.set(b.id);
    document.querySelector('.builds-body')?.closest('.content')?.scrollTo({ top: 0 });
  }

  protected back(): void {
    this.openId.set(null);
  }

  protected link(u: string, ev?: Event): void {
    ev?.stopPropagation();
    if (u) void bridge.files.openExternal(u);
  }

  protected fav(id: string, ev?: Event): void {
    ev?.stopPropagation();
    this.svc.toggleFav(id);
  }
}
