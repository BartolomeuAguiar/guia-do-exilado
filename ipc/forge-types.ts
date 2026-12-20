// Isolated TypeScript models for the Build Forge modular plugin (slot: forge).
// Keeps ipc/models.ts 100% untouched for clean upstream v0.12+ syncs.
import type { FollowGroup, FollowItem, FollowTree } from './models';

export type ForgeCharacterSourceKind = 'ninja' | 'ggg' | 'pob' | 'upstream' | 'manual';

export interface ForgeCharacterItemRequirements {
  level?: number;
  str?: number;
  dex?: number;
  int?: number;
}

export interface ForgeCharacterItem extends FollowItem {
  /** Raw clipboard or PoB text of the equipped item, when available (for exact weapon DPS / armour / requirements). */
  raw?: string;
  itemLevel?: number;
  corrupted?: boolean;
  requirements?: ForgeCharacterItemRequirements;
}

export interface ForgeCharacterProfile {
  format: 1;
  name: string;
  accountName?: string;
  league?: string;
  className: string;
  ascendancy: string;
  level: number;
  source: { kind: ForgeCharacterSourceKind; url?: string };
  importedAt: number;
  /** Elemental resistance penalty applied to the character (e.g. -60 in endgame maps, -40 Act 3 Cruel, 0 early campaign). */
  resPenalty: number;
  items: ForgeCharacterItem[];
  groups: FollowGroup[];
  tree: FollowTree | null;
  /** Optional saved PoB2 XML file path (userData/pob-builds/forge-character.xml) for exact PoB2 Lua evaluation. */
  pobXmlPath: string | null;
}

export interface ForgeGggCharacterEntry {
  name: string;
  class: string;
  ascendancy?: string;
  league: string;
  level: number;
}

export interface ForgeUpstreamCharStatus {
  exists: boolean;
  updatedAt: number | null;
}

export type ForgeErrorCode =
  | 'empty'
  | 'unsupported'
  | 'network'
  | 'blocked'
  | 'not-found'
  | 'invalid'
  | 'cancelled'
  | 'wait'
  | 'no-pob'
  | 'auth-required'
  | 'profile-private'
  | 'rate-limited'
  | 'busy'
  | 'error';

export type ForgeReply<T> = { ok: true; data: T } | { ok: false; code: ForgeErrorCode; error: string };
