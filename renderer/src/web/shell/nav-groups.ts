// Top bar: five groups on the first row, the screens of the chosen group on the second.
export type NavGroupId = 'progress' | 'items' | 'market' | 'utilities' | 'services';

export interface NavLink {
  readonly path: string;
  // Screens that live inside /ferramentas or /servicos are picked by ?tab=.
  readonly tab?: string;
  readonly icon: string;
  readonly label: string;
}

export interface NavGroup {
  readonly id: NavGroupId;
  readonly label: string;
  readonly links: readonly NavLink[];
}

const TOOLS = '/ferramentas';
const SERVICES = '/servicos';
// The screen each tabbed page opens with no (or an unknown) ?tab=.
const DEFAULT_TAB: Readonly<Record<string, string>> = { [TOOLS]: 'macros', [SERVICES]: 'services' };

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: 'progress',
    label: 'nav.group.progress',
    links: [
      { path: '/campanha', icon: 'map', label: 'nav.campaign' },
      { path: '/minha-build', icon: 'route', label: 'nav.myBuild' },
      { path: '/builds', icon: 'swords', label: 'nav.builds' },
      { path: '/guias', icon: 'book', label: 'nav.guides' },
    ],
  },
  {
    id: 'items',
    label: 'nav.group.items',
    links: [
      { path: '/regex', icon: 'search', label: 'nav.regex' },
      { path: '/filtro', icon: 'layers', label: 'nav.lootfilter' },
      { path: '/upgrader', icon: 'gem', label: 'nav.upgrader' },
      { path: TOOLS, tab: 'craft', icon: 'hammer', label: 'nav.craft' },
      { path: TOOLS, tab: 'anoints', icon: 'drop', label: 'anoints.title' },
    ],
  },
  {
    id: 'market',
    label: 'nav.group.market',
    links: [
      { path: '/economia', icon: 'coins', label: 'nav.economy' },
      { path: TOOLS, tab: 'live', icon: 'bell', label: 'live.title' },
    ],
  },
  {
    id: 'utilities',
    label: 'nav.group.utilities',
    links: [
      { path: TOOLS, tab: 'macros', icon: 'chat', label: 'tools.tab.macros' },
      { path: TOOLS, tab: 'alarm', icon: 'timer', label: 'tools.tab.alarm' },
      { path: TOOLS, tab: 'notes', icon: 'scroll', label: 'tools.tab.notes' },
    ],
  },
  {
    id: 'services',
    label: 'nav.group.services',
    links: [
      { path: SERVICES, tab: 'services', icon: 'users', label: 'svc.tab.services' },
      { path: SERVICES, tab: 'market', icon: 'coins', label: 'svc.tab.market' },
      { path: SERVICES, tab: 'mine', icon: 'scroll', label: 'svc.tab.mine' },
    ],
  },
];

export interface NavMatch {
  readonly group: NavGroup;
  readonly link: NavLink;
}

// Finds the screen for a path like '/ferramentas' plus its ?tab=; null for screens outside the groups (Help, Settings, Castles).
export function findNav(path: string, tab: string | null): NavMatch | null {
  // An unknown ?tab= opens the page's first screen, so the bar must point there too.
  const fallback = DEFAULT_TAB[path];
  const known = tab && NAV_GROUPS.some((g) => g.links.some((l) => l.path === path && l.tab === tab));
  const wanted = fallback ? (known ? tab : fallback) : null;
  for (const group of NAV_GROUPS) {
    const link = group.links.find((l) => l.path === path && (l.tab ?? null) === wanted);
    if (link) return { group, link };
  }
  return null;
}

export const linkKey = (l: NavLink): string => (l.tab ? `${l.path}?tab=${l.tab}` : l.path);
