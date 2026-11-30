import type { ParsedItem } from '../item-parser';
import type { GemInfo } from '../models';
import type { ParsedBuildSkill } from './build-file';

export type IssueSeverity = 'critical' | 'warn' | 'info';

export interface GearDamageProfile {
  elementalSources: string[];
  chaosSources: string[];
  ailmentSources: string[];
  rangedWeapon?: string;
  casterWeapon?: string;
}

export interface SupportIssue {
  severity: IssueSeverity;
  skillId: string;
  skillName: string;
  gemName?: string;
  titlePt: string;
  titleEn: string;
  detailPt: string;
  detailEn: string;
}

export interface SkillGroupStatus {
  skill: ParsedBuildSkill;
  allocatedSupports: string[];
  missingSupports: string[];
  extraSupports: string[];
  levelBlocked: boolean;
  issues: SupportIssue[];
}

export interface BuildValidationReport {
  groups: SkillGroupStatus[];
  issues: SupportIssue[];
  criticalCount: number;
  warnCount: number;
  infoCount: number;
  totalExpectedSupports: number;
  totalAllocatedExpected: number;
  attrTotals: { str: number; dex: number; int: number };
}

const norm = (s: string): string => s.toLowerCase().replace(/\s+(i|ii|iii|iv)$/, '').trim();

const ELEMENTAL_SKILL_HINTS = ['explosive grenade', 'oil grenade', 'flash grenade', 'gas grenade', 'herald of ash', 'herald of ice', 'herald of thunder', 'frost bomb', 'fire', 'ice', 'cold', 'lightning', 'flame', 'spark', 'arc', 'ember'];
const IGNITE_OR_AILMENT_HINTS = ['explosive grenade', 'oil grenade', 'herald of ash', 'flame', 'ignite', 'incinerate', 'solar', 'ember'];
const ATTACK_PROJECTILE_HINTS = ['grenade', 'shot', 'arrow', 'bolt', 'mirage archer', 'ballista', 'spear', 'barrage'];
const UTILITY_NO_DMG_HINTS = ['oil grenade', 'flash grenade', 'frost bomb', 'mark', 'curse', 'blink', 'pounce'];

const SPELL_ONLY_SUPPORTS = new Set(['arcane tempo', 'unleash', 'spell echo', 'considered casting', 'wildshards', 'arcane surge']);
const MELEE_ONLY_SUPPORTS = new Set(['melee physical damage', 'ancestral call', 'rageforged', 'impact shockwave', 'close combat', 'heavy swing']);
const MINION_ONLY_SUPPORTS = new Set(['minion instability', 'feeding frenzy', 'meat shield', 'elemental army', 'minion mastery', 'last gasp']);
const HIT_ONLY_OR_NON_DOT_SKILLS = ['explosive grenade', 'cluster grenade', 'flash grenade'];

function checkGemAntiSynergy(skillName: string, gemName: string): Omit<SupportIssue, 'skillId' | 'skillName' | 'gemName'> | null {
  const sk = skillName.toLowerCase();
  const gm = norm(gemName);

  // 1. Brutality em skills elementais/caos (zera dano elemental!)
  if (gm === 'brutality' && ELEMENTAL_SKILL_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'critical',
      titlePt: 'Quebra de dano: Brutality em habilidade Elemental',
      titleEn: 'Damage breaker: Brutality on Elemental skill',
      detailPt: `${gemName} impede a habilidade de causar dano Elemental ou de Caos, anulando o dano principal de ${skillName}.`,
      detailEn: `${gemName} prevents the skill from dealing Elemental or Chaos damage, breaking ${skillName}'s main damage.`,
    };
  }

  // 2. Elemental Focus em builds de Ignite / Herald of Ash / Exposure
  if (gm === 'elemental focus' && IGNITE_OR_AILMENT_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'critical',
      titlePt: 'Quebra de sinergia: Elemental Focus bloqueia Ailments',
      titleEn: 'Synergy breaker: Elemental Focus blocks Ailments',
      detailPt: `${gemName} impede causar Ignite/Shock/Chill. Isso quebra a explosão do Herald of Ash e interações de queimadura.`,
      detailEn: `${gemName} prevents inflicting Ignite/Shock/Chill, breaking Herald of Ash explosions and ailment synergies.`,
    };
  }

  // 3. Suportes exclusivos de Spell em Attack/Grenade
  if (SPELL_ONLY_SUPPORTS.has(gm) && ATTACK_PROJECTILE_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'critical',
      titlePt: 'Incompatível: suporte de Spell em habilidade de Attack',
      titleEn: 'Incompatible: Spell support on Attack skill',
      detailPt: `${gemName} só funciona em Spells. ${skillName} é uma habilidade de Attack e não recebe esse bônus.`,
      detailEn: `${gemName} only supports Spells. ${skillName} is an Attack skill and gains no damage from it.`,
    };
  }

  // 4. Suportes exclusivos de Melee em Projétil / Granada
  if (MELEE_ONLY_SUPPORTS.has(gm) && ATTACK_PROJECTILE_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'critical',
      titlePt: 'Incompatível: suporte Melee em ataque à distância',
      titleEn: 'Incompatible: Melee support on Ranged/Projectile skill',
      detailPt: `${gemName} exige ataques Melee e não se aplica a ${skillName}.`,
      detailEn: `${gemName} requires Melee attacks and does not apply to ${skillName}.`,
    };
  }

  // 5. Suportes de Minion em skill que não invoca lacaios
  if (MINION_ONLY_SUPPORTS.has(gm) && !sk.includes('minion') && !sk.includes('skeleton') && !sk.includes('zombie') && !sk.includes('spectre') && !sk.includes('raging')) {
    return {
      severity: 'critical',
      titlePt: 'Incompatível: suporte de Minion',
      titleEn: 'Incompatible: Minion support',
      detailPt: `${gemName} afeta apenas Minions e não aumenta o dano de ${skillName}.`,
      detailEn: `${gemName} only affects Minions and provides no benefit to ${skillName}.`,
    };
  }

  // 6. Controlled Destruction em builds ou skills que escalam crítico
  if (gm === 'controlled destruction' && ATTACK_PROJECTILE_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'warn',
      titlePt: 'Atenção: penalidade severa de Crítico',
      titleEn: 'Warning: severe Critical Strike penalty',
      detailPt: `${gemName} reduz drasticamente a chance de Crítico e é voltado para Spells, podendo reduzir seu DPS.`,
      detailEn: `${gemName} severely reduces Critical Strike chance and is meant for Spells.`,
    };
  }

  // 7. Swift Affliction em granadas de Hit direto (fora de Gas Grenade / Herald of Ash)
  if (gm === 'swift affliction' && HIT_ONLY_OR_NON_DOT_SKILLS.some((h) => sk.includes(h))) {
    return {
      severity: 'warn',
      titlePt: 'Possível perda de dano: Swift Affliction em skill de Hit',
      titleEn: 'Potential DPS loss: Swift Affliction on Hit skill',
      detailPt: `${gemName} escala dano por tempo (DoT) e reduz duração. Em ${skillName}, prefira suportes de dano de Hit/Área/Projétil.`,
      detailEn: `${gemName} scales Damage over Time and reduces duration. On ${skillName}, prefer Hit/Area/Projectile supports.`,
    };
  }

  // 8. Concentrated Area em skills de utilidade/exposição
  if (gm === 'concentrated area' && UTILITY_NO_DMG_HINTS.some((h) => sk.includes(h))) {
    return {
      severity: 'warn',
      titlePt: 'Área reduzida em habilidade de utilidade',
      titleEn: 'Reduced area on utility skill',
      detailPt: `${gemName} diminui a área de ${skillName}, dificultando aplicar Exposure/Blind nos inimigos.`,
      detailEn: `${gemName} shrinks the area of ${skillName}, making it harder to apply Exposure/Blind.`,
    };
  }

  // 9. Suportes de Caos/Veneno em skill puramente Elemental/Fogo
  if ((gm.includes('void manipulation') || gm.includes('deadly poison') || gm.includes('envenom')) && (sk.includes('explosive') || sk.includes('flash') || sk.includes('oil'))) {
    return {
      severity: 'warn',
      titlePt: 'Baixa sinergia: suporte de Caos/Poison',
      titleEn: 'Low synergy: Chaos/Poison support',
      detailPt: `${gemName} não escala o dano principal de Fogo/Físico de ${skillName} (a menos que você converta todo o dano para Caos).`,
      detailEn: `${gemName} does not scale ${skillName}'s Fire/Physical hit damage unless fully converted to Chaos.`,
    };
  }

  return null;
}

export function extractGearProfile(equippedItems: Record<string, ParsedItem | undefined>): GearDamageProfile {
  const elementalSources: string[] = [];
  const chaosSources: string[] = [];
  const ailmentSources: string[] = [];
  let rangedWeapon: string | undefined;
  let casterWeapon: string | undefined;

  for (const [slotKey, item] of Object.entries(equippedItems)) {
    if (!item) continue;
    const label = item.name || item.base || slotKey;
    const cls = item.itemClass.toLowerCase();
    if (slotKey.startsWith('Weapon1')) {
      if (cls.includes('crossbow') || cls.includes('bow')) rangedWeapon = `${label} (${item.itemClass})`;
      if (cls.includes('wand') || cls.includes('staff') || cls.includes('sceptre')) casterWeapon = `${label} (${item.itemClass})`;
    }
    for (const p of item.properties) {
      const pl = p.label.toLowerCase();
      if (pl.includes('elemental damage') || pl.includes('fire damage') || pl.includes('cold damage') || pl.includes('lightning damage')) {
        elementalSources.push(`${label}: ${p.label} ${p.value}`);
      } else if (pl.includes('chaos damage')) {
        chaosSources.push(`${label}: ${p.label} ${p.value}`);
      }
    }
    for (const m of item.mods) {
      for (const line of m.lines) {
        const txt = line.map((p) => p.text ?? p.shown ?? (p.value !== undefined ? String(p.value) : '')).join('').trim();
        const low = txt.toLowerCase();
        if (/fire damage|cold damage|lightning damage|elemental damage/.test(low) && !/resistance/.test(low)) {
          elementalSources.push(`${label}: ${txt}`);
        }
        if (/chaos damage/.test(low) && !/resistance/.test(low)) {
          chaosSources.push(`${label}: ${txt}`);
        }
        if (/ignite|shock|chill|freeze|elemental ailment/.test(low) && !/avoid|reduced.*on you/.test(low)) {
          ailmentSources.push(`${label}: ${txt}`);
        }
      }
    }
  }
  return { elementalSources, chaosSources, ailmentSources, rangedWeapon, casterWeapon };
}

function checkGearAntiSynergy(skillName: string, gemName: string, gear: GearDamageProfile): Omit<SupportIssue, 'skillId' | 'skillName' | 'gemName'> | null {
  const gm = norm(gemName);

  if (gm === 'brutality' && (gear.elementalSources.length || gear.chaosSources.length)) {
    const sample = [...gear.elementalSources, ...gear.chaosSources].slice(0, 2).join(' | ');
    return {
      severity: 'critical',
      titlePt: `PERIGO: ${gemName} remove o dano elemental/caos do seu equipamento!`,
      titleEn: `DANGER: ${gemName} removes elemental/chaos damage from your equipped gear!`,
      detailPt: `Seu equipamento atual possui dano Elemental/Caos (${sample}). A gema ${gemName} remove 100% desse dano em ${skillName}.`,
      detailEn: `Your equipped gear deals Elemental/Chaos damage (${sample}). ${gemName} removes 100% of it on ${skillName}.`,
    };
  }

  if (gm === 'elemental focus' && gear.ailmentSources.length) {
    const sample = gear.ailmentSources.slice(0, 2).join(' | ');
    return {
      severity: 'critical',
      titlePt: `PERIGO: ${gemName} anula bônus de Ailment do equipamento`,
      titleEn: `DANGER: ${gemName} negates Ailment scaling on your gear`,
      detailPt: `Seu equipamento possui sinergia de Ailments (${sample}), mas ${gemName} impede causar Ignite/Shock/Chill em ${skillName}.`,
      detailEn: `Your equipped gear scales Ailments (${sample}), but ${gemName} prevents inflicting Ignite/Shock/Chill on ${skillName}.`,
    };
  }

  if (MELEE_ONLY_SUPPORTS.has(gm) && gear.rangedWeapon) {
    return {
      severity: 'critical',
      titlePt: `Incompatível com arma equipada: ${gear.rangedWeapon}`,
      titleEn: `Incompatible with equipped weapon: ${gear.rangedWeapon}`,
      detailPt: `${gemName} exige ataque Melee e não funciona com sua arma à distância (${gear.rangedWeapon}).`,
      detailEn: `${gemName} requires Melee attacks and does not work with your ranged weapon (${gear.rangedWeapon}).`,
    };
  }

  return null;
}

/**
 * Analisa a alocação atual de habilidades e gemas de suporte contra o guia `.build` e o equipamento real,
 * detectando gemas faltantes, nível insuficiente, duplicatas e gemas que quebram o dano.
 */
export function validateSkillSetup(
  skills: ParsedBuildSkill[],
  allocatedBySkill: Record<string, string[]>,
  ascendancyId: string,
  playerLevel: number | null,
  gemsList: GemInfo[] = [],
  equippedItems: Record<string, ParsedItem | undefined> = {},
): BuildValidationReport {
  const issues: SupportIssue[] = [];
  const groups: SkillGroupStatus[] = [];
  const supportUsage = new Map<string, string[]>();
  const gearProfile = extractGearProfile(equippedItems);

  let totalExpectedSupports = 0;
  let totalAllocatedExpected = 0;
  let str = 0;
  let dex = 0;
  let int = 0;

  const isGemling = ascendancyId === 'Mercenary3' || ascendancyId.toLowerCase().includes('gemling');

  for (const sk of skills) {
    const expectedNames = sk.supports.map((s) => s.name);
    const allocated = allocatedBySkill[sk.id] ?? expectedNames;
    const allocatedLower = new Set(allocated.map((a) => a.toLowerCase()));
    const expectedLower = new Set(expectedNames.map((e) => e.toLowerCase()));

    const missingSupports = expectedNames.filter((e) => !allocatedLower.has(e.toLowerCase()));
    const extraSupports = allocated.filter((a) => !expectedLower.has(a.toLowerCase()));

    totalExpectedSupports += expectedNames.length;
    totalAllocatedExpected += expectedNames.length - missingSupports.length;

    const levelBlocked = playerLevel !== null && sk.levelInterval !== undefined && playerLevel < sk.levelInterval[0];
    const groupIssues: SupportIssue[] = [];

    if (levelBlocked && sk.levelInterval) {
      groupIssues.push({
        severity: 'info',
        skillId: sk.id,
        skillName: sk.name,
        titlePt: `Disponível no nível ${sk.levelInterval[0]}`,
        titleEn: `Unlocks at level ${sk.levelInterval[0]}`,
        detailPt: `Seu personagem está no nível ${playerLevel}; ${sk.name} entra na build a partir do nível ${sk.levelInterval[0]}.`,
        detailEn: `Your character is level ${playerLevel}; ${sk.name} enters the build at level ${sk.levelInterval[0]}.`,
      });
    }

    if (sk.attr === 'str') str++;
    else if (sk.attr === 'dex') dex++;
    else if (sk.attr === 'int') int++;

    for (const supName of allocated) {
      const key = supName.toLowerCase();
      const list = supportUsage.get(key) ?? [];
      list.push(sk.name);
      supportUsage.set(key, list);

      const gInfo = gemsList.find((g) => g.name.toLowerCase() === key);
      if (gInfo) {
        if (gInfo.attr === 'str') str++;
        else if (gInfo.attr === 'dex') dex++;
        else if (gInfo.attr === 'int') int++;
      }

      const gearAnti = checkGearAntiSynergy(sk.name, supName, gearProfile);
      const anti = gearAnti ?? checkGemAntiSynergy(sk.name, supName);
      if (anti) {
        groupIssues.push({
          ...anti,
          skillId: sk.id,
          skillName: sk.name,
          gemName: supName,
        });
      }
    }

    if (missingSupports.length > 0 && !levelBlocked) {
      groupIssues.push({
        severity: 'warn',
        skillId: sk.id,
        skillName: sk.name,
        titlePt: `${missingSupports.length} suporte(s) faltando em ${sk.name}`,
        titleEn: `${missingSupports.length} missing support(s) on ${sk.name}`,
        detailPt: `Faltam: ${missingSupports.join(', ')}.`,
        detailEn: `Missing: ${missingSupports.join(', ')}.`,
      });
    }

    issues.push(...groupIssues);
    groups.push({
      skill: sk,
      allocatedSupports: allocated,
      missingSupports,
      extraSupports,
      levelBlocked,
      issues: groupIssues,
    });
  }

  // Verifica suportes repetidos entre grupos diferentes
  for (const [supKey, usedIn] of supportUsage.entries()) {
    if (usedIn.length > 1) {
      const displayName = supKey.replace(/\b\w/g, (c) => c.toUpperCase());
      issues.push({
        severity: isGemling ? 'info' : 'warn',
        skillId: 'global',
        skillName: usedIn.join(' · '),
        gemName: displayName,
        titlePt: isGemling
          ? `Suporte repetido (${usedIn.length}x): ${displayName} — válido no Gemling`
          : `Suporte repetido (${usedIn.length}x): ${displayName}`,
        titleEn: isGemling
          ? `Duplicate support (${usedIn.length}x): ${displayName} — allowed on Gemling`
          : `Duplicate support (${usedIn.length}x): ${displayName}`,
        detailPt: isGemling
          ? `Usado em: ${usedIn.join(', ')}. Certifique-se de ter alocado o nó de ascendência do Gemling que permite suportes repetidos.`
          : `Usado em: ${usedIn.join(', ')}. No PoE 2, cada gema de suporte normalmente só pode ser equipada uma vez por personagem.`,
        detailEn: isGemling
          ? `Used in: ${usedIn.join(', ')}. Make sure your Gemling ascendancy node allowing duplicate supports is allocated.`
          : `Used in: ${usedIn.join(', ')}. In PoE 2, each support gem can normally only be equipped once per character.`,
      });
    }
  }

  return {
    groups,
    issues,
    criticalCount: issues.filter((i) => i.severity === 'critical').length,
    warnCount: issues.filter((i) => i.severity === 'warn').length,
    infoCount: issues.filter((i) => i.severity === 'info').length,
    totalExpectedSupports,
    totalAllocatedExpected,
    attrTotals: { str, dex, int },
  };
}
