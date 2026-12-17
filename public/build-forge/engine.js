/**
 * PoE 2 (1.0) Build Forge — Recommendation, Anti-Synergy & Passive Tree Graph Engine.
 * Works directly on official GGG 1.0 passive tree (4,916 nodes) + RePoE PoE2 datasets.
 */

(function (globalScope) {
  "use strict";

  const WEAPON_TAG_TO_CLASS = {
    Bow: "Bow",
    Crossbow: "Crossbow",
    Quarterstaff: "Warstaff",
    Warstaff: "Warstaff",
    Spear: "Spear",
    Sword: "One Hand Sword",
    "One Hand Sword": "One Hand Sword",
    "Two Hand Sword": "Two Hand Sword",
    Mace: "Two Hand Mace",
    "One Hand Mace": "One Hand Mace",
    "Two Hand Mace": "Two Hand Mace",
    Axe: "Two Hand Axe",
    "One Hand Axe": "One Hand Axe",
    "Two Hand Axe": "Two Hand Axe",
    Dagger: "Dagger",
    Claw: "Claw",
    Flail: "Flail",
    Wand: "Wand",
    Staff: "Staff",
    Sceptre: "Sceptre",
    Talisman: "Talisman",
    Primal: "Talisman",
  };

  const WEAPON_OFFHAND_MAP = {
    Bow: "Quiver",
    Wand: "Focus",
    Sceptre: "Focus",
    "One Hand Sword": "Buckler",
    "One Hand Mace": "TowerShield",
    "One Hand Axe": "Targe",
    Spear: "Buckler",
    Dagger: "Buckler",
    Claw: "Buckler",
    Flail: "CrestShield",
  };

  function getNodeStatsText(tree, node) {
    const idxs = node[5];
    if (!idxs || !idxs.length) return "";
    let out = "";
    for (let i = 0; i < idxs.length; i++) {
      if (i > 0) out += " | ";
      out += tree.statPool[idxs[i]] || "";
    }
    return out;
  }

  /**
   * Analyzes an active skill + user configuration into a normalized build profile.
   */
  function analyzeBuildProfile(dataset, config) {
    const cls = dataset.classes.find((c) => c.id === config.classId) || dataset.classes[0];
    const asc =
      cls.ascendancies.find((a) => a.id === config.ascendancyId) || cls.ascendancies[0];
    const skill =
      dataset.skills.find((s) => s.id === config.mainSkillId) ||
      dataset.skills.find((s) => s.name === "Ice Shot") ||
      dataset.skills[0];

    const secondarySkill = config.secondarySkillId
      ? dataset.skills.find((s) => s.id === config.secondarySkillId) || null
      : null;
    const spiritSkill = config.spiritSkillId
      ? dataset.skills.find((s) => s.id === config.spiritSkillId) || null
      : null;

    const tags = new Set(skill.tags || []);
    const joinedStats = (skill.stats || []).join(" ").toLowerCase();
    const descLower = (skill.desc || "").toLowerCase();
    const fullText = `${joinedStats} ${descLower}`;

    const isAttack = tags.has("Attack");
    const isSpell = tags.has("Spell");
    const isMinion = tags.has("Minion") || tags.has("CreatesMinion");
    const isProjectile = tags.has("Projectile") || fullText.includes("projectile");
    const isArea = tags.has("Area") || fullText.includes("area") || fullText.includes("cone");
    const isMelee = tags.has("Melee") || tags.has("Slam") || tags.has("Strike");
    const isDoT = tags.has("DamageOverTime") || tags.has("Chaos") && fullText.includes("damage over time");

    // Detect primary & converted elements
    const elements = [];
    let convertsPhysTo = null;
    const convMatch = joinedStats.match(/converts?\s+(\d+)%\s+of\s+physical\s+damage\s+to\s+(cold|fire|lightning|chaos)/i);
    if (convMatch) {
      convertsPhysTo = { pct: parseInt(convMatch[1], 10), element: convMatch[2].toLowerCase() };
    }
    if (tags.has("Cold") || (convertsPhysTo && convertsPhysTo.element === "cold") || fullText.includes("freeze")) elements.push("cold");
    if (tags.has("Fire") || (convertsPhysTo && convertsPhysTo.element === "fire")) elements.push("fire");
    if (tags.has("Lightning") || (convertsPhysTo && convertsPhysTo.element === "lightning")) elements.push("lightning");
    if (tags.has("Chaos") || (convertsPhysTo && convertsPhysTo.element === "chaos")) elements.push("chaos");
    if (elements.length === 0 || tags.has("Physical")) {
      if (!convertsPhysTo || convertsPhysTo.pct < 80) elements.push("physical");
    }

    const primaryElement = convertsPhysTo ? convertsPhysTo.element : elements[0] || "physical";
    const isElemental = ["cold", "fire", "lightning"].includes(primaryElement);
    const reliesOnFreeze = primaryElement === "cold" || fullText.includes("freeze") || fullText.includes("chill");
    const reliesOnIgnite = primaryElement === "fire" || fullText.includes("ignite");
    const reliesOnShock = primaryElement === "lightning" || fullText.includes("shock") || fullText.includes("electrocute");
    const reliesOnAilment = reliesOnFreeze || reliesOnIgnite || reliesOnShock || fullText.includes("poison") || fullText.includes("bleed");
    const cannotModShardsProj = fullText.includes("number of projectiles cannot be modified");

    // Determine weapon class
    let weaponClass = null;
    for (const w of skill.weapons || []) {
      if (WEAPON_TAG_TO_CLASS[w]) {
        weaponClass = WEAPON_TAG_TO_CLASS[w];
        break;
      }
    }
    if (!weaponClass) {
      for (const t of tags) {
        if (WEAPON_TAG_TO_CLASS[t]) {
          weaponClass = WEAPON_TAG_TO_CLASS[t];
          break;
        }
      }
    }
    if (!weaponClass) {
      weaponClass = isSpell ? "Wand" : isMinion ? "Sceptre" : "Bow";
    }
    const offhandClass = WEAPON_OFFHAND_MAP[weaponClass] || null;

    return {
      cls,
      asc,
      skill,
      secondarySkill,
      spiritSkill,
      tags,
      isAttack,
      isSpell,
      isMinion,
      isProjectile,
      isArea,
      isMelee,
      isDoT,
      elements,
      primaryElement,
      convertsPhysTo,
      isElemental,
      reliesOnFreeze,
      reliesOnIgnite,
      reliesOnShock,
      reliesOnAilment,
      cannotModShardsProj,
      weaponClass,
      offhandClass,
      defenseLayer: config.defenseLayer || "EV/ES",
      scalingStyle: config.scalingStyle || "crit",
      offenseRatio: typeof config.offenseRatio === "number" ? config.offenseRatio : 0.62,
      pointBudget: typeof config.pointBudget === "number" ? config.pointBudget : 95,
    };
  }

  /**
   * Checks RePoE compatibility between a skill and a support gem.
   */
  function isSupportCompatible(skill, sup) {
    const skillTags = new Set(skill.tags || []);
    const excluded = sup.excluded || [];
    for (const ex of excluded) {
      if (skillTags.has(ex)) return false;
    }
    const allowed = sup.allowed || [];
    if (allowed.length === 0) return true;
    // In PoE2, allowed_types is a boolean expression list; simple check: at least one core type present
    const nonOps = allowed.filter((t) => t !== "AND" && t !== "OR" && t !== "NOT");
    if (nonOps.length === 0) return true;
    return nonOps.some((t) => skillTags.has(t));
  }

  /**
   * Scores recommended support gems AND identifies dangerous/trap supports to avoid.
   */
  function evaluateSupports(dataset, profile, targetSkill = profile.skill) {
    const isMain = targetSkill.id === profile.skill.id;
    const localProfile = isMain
      ? profile
      : analyzeBuildProfile(dataset, {
          classId: profile.cls.id,
          ascendancyId: profile.asc.id,
          mainSkillId: targetSkill.id,
          defenseLayer: profile.defenseLayer,
          scalingStyle: profile.scalingStyle,
        });

    const stripTier = (nm) => nm.replace(/\s+(I|II|III)$/i, "").trim().toLowerCase();
    const recFamSet = new Set((targetSkill.recSupports || []).map(stripTier));
    const isFreezeConsumer = targetSkill.name === "Snipe" || (targetSkill.stats || []).join(" ").toLowerCase().includes("consume freeze");
    const recommended = [];
    const avoid = [];

    for (const sup of dataset.supports) {
      if (!isSupportCompatible(targetSkill, sup)) continue;
      const text = (sup.stats || []).join(" ").toLowerCase();
      const nameL = sup.name.toLowerCase();

      // Skip supports that only apply to Minions/Spells/Melee when targetSkill isn't one
      if (!localProfile.isMinion && (text.includes("supported minions") || text.includes("minions deal"))) continue;
      if (!localProfile.isSpell && text.includes("supported spells") && !text.includes("supported skills")) continue;
      if (!localProfile.isMelee && text.includes("more melee damage") && !text.includes("attack damage")) continue;

      // --- 1. Detect Anti-Synergies / Traps ---
      let trap = null;

      // Brutality / Less Elemental on Elemental or Converted-to-Elemental skill
      if (
        localProfile.isElemental &&
        (text.includes("less elemental damage") ||
          text.includes("cannot deal elemental damage") ||
          text.includes("deal no elemental damage") ||
          nameL.includes("brutality"))
      ) {
        trap = {
          severity: "CRÍTICO",
          reason: localProfile.convertsPhysTo
            ? `Aplica '50% less Elemental Damage' ou bloqueia elemental — como ${targetSkill.name} converte ${localProfile.convertsPhysTo.pct}%–100% do dano Físico para ${localProfile.primaryElement.toUpperCase()}, destrói seu DPS real.`
            : `Reduz ou anula dano Elemental em uma habilidade puramente elemental (${localProfile.primaryElement.toUpperCase()}).`,
        };
      }
      // Elemental Focus / Elemental Confluence / Biting Frost / Elemental Discharge blocking Freeze on Freeze-appliers
      else if (
        localProfile.reliesOnFreeze &&
        !isFreezeConsumer &&
        (text.includes("cannot inflict elemental ailments") ||
          text.includes("cannot inflict freeze") ||
          text.includes("cannot cause freeze buildup") ||
          text.includes("cannot freeze") ||
          nameL.includes("elemental focus") ||
          nameL.includes("elemental confluence") ||
          nameL.includes("biting frost") ||
          nameL.includes("elemental discharge"))
      ) {
        trap = {
          severity: "CRÍTICO",
          reason: nameL.includes("biting frost")
            ? `Impede a habilidade de gerar Freeze buildup! ${sup.name} é excelente no Snipe (consumidor de Freeze), mas na ${targetSkill.name} quebra o congelamento dos alvos.`
            : nameL.includes("elemental confluence")
            ? `Na 1.0, Elemental Confluence (antiga Elemental Armament III) impede aplicar Ailments Elementais — use Elemental Armament II na ${targetSkill.name} para manter Chill/Freeze ativos.`
            : `Bloqueia Chill e Freeze! Isso quebra toda a sinergia de ${targetSkill.name} com Ice Bite, Herald of Ice, Cold Exposure e o combo de Snipe em chefes congelados.`,
        };
      }
      // General ailment block on non-freeze ailment builds
      else if (
        localProfile.reliesOnAilment &&
        !localProfile.reliesOnFreeze &&
        (text.includes("cannot inflict elemental ailments") || nameL.includes("elemental focus"))
      ) {
        trap = {
          severity: "CRÍTICO",
          reason: `Bloqueia Ailments elementais essenciais para o escalonamento e controle de grupo da build.`,
        };
      }
      // Cold Inhibitor on Cold skill (or wrong element inhibitor)
      else if (
        (localProfile.primaryElement === "cold" && nameL.includes("cold inhibitor")) ||
        (localProfile.primaryElement === "fire" && nameL.includes("fire inhibitor")) ||
        (localProfile.primaryElement === "lightning" && nameL.includes("lightning inhibitor"))
      ) {
        trap = {
          severity: "CRÍTICO",
          reason: `Inibe justamente o elemento principal (${localProfile.primaryElement.toUpperCase()}) da sua skill, sabotando o multiplicador de dano.`,
        };
      }
      // Ice Shot 1.0 specific trap: Multishot on unmodifiable shards + less damage/speed
      else if (
        localProfile.cannotModShardsProj &&
        (nameL.includes("multishot") || nameL.includes("scattershot"))
      ) {
        trap = {
          severity: "ALTO",
          reason: `Na 1.0, os 7 estilhaços (Shards) de ${targetSkill.name} não podem ter o número de projéteis modificado ("Number of Projectiles cannot be modified"). ${sup.name} ainda aplica 25%–35% Less Damage e 20% Less Skill Speed, reduzindo o Freeze buildup e DPS. Prefira +Arrow no Gemini Bow ou Endless Munitions.`,
        };
      }
      // Wrong element penetration / attunement / infusion
      else if (
        localProfile.primaryElement === "cold" &&
        (nameL.includes("fire penetration") ||
          nameL.includes("lightning penetration") ||
          nameL.includes("fire attunement") ||
          nameL.includes("lightning attunement") ||
          nameL.includes("fire infusion") ||
          nameL.includes("lightning infusion"))
      ) {
        trap = {
          severity: "ALTO",
          reason: `Foca em Fogo/Raio fora do elemento principal (Cold) — desperdiça um socket que deveria multiplicar Cold/Elemental Damage.`,
        };
      }
      // Hard Anti-crit support on a Crit build (not Supercritical which gives +75% crit dmg bonus!)
      else if (
        localProfile.scalingStyle === "crit" &&
        !nameL.includes("supercritical") &&
        (text.includes("cannot deal critical") ||
          text.includes("never deal critical") ||
          (text.includes("less critical hit chance") && !text.includes("critical damage bonus")) ||
          nameL.includes("controlled destruction"))
      ) {
        trap = {
          severity: "CRÍTICO",
          reason: `Corta ou anula a chance de Crítico em uma build escalada para Crítico.`,
        };
      }
      // Poison / Bleed / Chaos supports on elemental hit skills
      else if (
        localProfile.isElemental &&
        !localProfile.elements.includes("chaos") &&
        (nameL.includes("deadly poison") ||
          nameL.includes("lacerate") ||
          nameL.includes("bleeding") ||
          nameL.includes("chaos infusion") ||
          nameL.includes("envenom"))
      ) {
        trap = {
          severity: "ALTO",
          reason: `Escala Sangramento/Veneno/Caos enquanto ${targetSkill.name} converte o dano para ${localProfile.primaryElement.toUpperCase()} — quase nenhum dano físico residual sobra para aplicar Bleed/Poison relevante.`,
        };
      }
      // Pierce anti-synergy note for Ice Shot / Chain setups
      else if (
        isMain &&
        targetSkill.name === "Ice Shot" &&
        (nameL === "pierce i" || nameL === "pierce ii" || nameL === "pierce iii")
      ) {
        trap = {
          severity: "MÉDIO",
          reason: `No PoE 2, Pierce ocorre antes de Fork e Chain. Usar Pierce junto com Chain/Fork anula o ricochete até acabar os pierces e reduz a densidade dos estilhaços em packs fechados.`,
        };
      }
      // Heavy cooldown/speed penalty on main clear spam skill
      else if (
        isMain &&
        targetSkill.name === "Ice Shot" &&
        (nameL.includes("hourglass") || nameL.includes("heft"))
      ) {
        trap = {
          severity: "MÉDIO",
          reason: nameL.includes("hourglass")
            ? `Adiciona Cooldown longo em uma skill de spam/clear principal (Hourglass é excelente no Snipe, mas trava a Ice Shot!).`
            : `Heft aumenta apenas o dano máximo físico antes da conversão, perdendo para multiplicadores diretos de Elemental/Cold/Freeze na Ice Shot.`,
        };
      }

      if (trap) {
        avoid.push({
          ...sup,
          severity: trap.severity,
          reason: trap.reason,
        });
        continue;
      }

      // --- 2. Score Positive Synergy ---
      let score = 0;
      const reasons = [];

      if (recFamSet.has(stripTier(sup.name))) {
        score += 22;
        reasons.push("Sinergia nativa validada no dataset oficial da skill");
      }

      // Elemental & Cold matching
      if (localProfile.primaryElement === "cold") {
        if (text.includes("cold damage") || nameL.includes("cold") || nameL.includes("ice") || nameL.includes("frost")) {
          score += 28;
          reasons.push("Escala diretamente o dano de Gelo (Cold)");
        }
        if (text.includes("freeze") || text.includes("frozen") || text.includes("chilled")) {
          score += 22;
          reasons.push("Potencializa Freeze/Chill e ativa bônus em inimigos congelados");
        }
      } else if (localProfile.primaryElement === "fire") {
        if (text.includes("fire damage") || text.includes("ignite")) {
          score += 28;
          reasons.push("Escala diretamente Dano de Fogo / Ignite");
        }
      } else if (localProfile.primaryElement === "lightning") {
        if (text.includes("lightning damage") || text.includes("shock") || text.includes("electrocute")) {
          score += 28;
          reasons.push("Escala diretamente Dano de Raio / Shock");
        }
      } else if (localProfile.primaryElement === "physical") {
        if (text.includes("physical damage") || text.includes("armour break") || text.includes("bleed")) {
          score += 26;
          reasons.push("Multiplica dano Físico / quebra de armadura");
        }
      }

      if (localProfile.isElemental) {
        if (text.includes("more elemental") || nameL.includes("elemental armament")) {
          score += 34;
          reasons.push("Multiplicador 'More Elemental Damage' sem bloquear Ailments");
        }
        if (text.includes("penetrates") || nameL.includes("penetration") || nameL.includes("exposure")) {
          score += 24;
          reasons.push("Reduz/penetra resistência elemental de chefes e raros");
        }
      }

      if (localProfile.isProjectile) {
        if (nameL.includes("chain") || nameL.includes("fork") || nameL.includes("longshot")) {
          score += 20;
          reasons.push("Amplia cobertura de clear ou multiplicador de projétil à distância");
        }
      }

      if (localProfile.isAttack) {
        if (text.includes("more attack speed") || text.includes("more attack damage") || nameL.includes("martial tempo") || nameL.includes("rapid attacks")) {
          score += 22;
          reasons.push("Aumenta velocidade ou multiplicador direto de ataques");
        }
      }

      if (localProfile.isSpell) {
        if (text.includes("more spell damage") || text.includes("more cast speed") || nameL.includes("arcane tempo") || nameL.includes("considered casting")) {
          score += 26;
          reasons.push("Aumenta velocidade de conjuração ou multiplicador de Spell");
        }
      }

      if (localProfile.scalingStyle === "crit") {
        if (text.includes("critical hit chance") || text.includes("critical damage bonus") || nameL.includes("ambush") || nameL.includes("supercritical") || nameL.includes("overextend")) {
          score += 18;
          reasons.push("Amplifica Chance ou Multiplicador de Crítico");
        }
      }

      // Snipe-specific boost (boss Freeze consumer)
      if (targetSkill.name === "Snipe") {
        if (nameL.includes("window of opportunity") || nameL.includes("biting frost") || nameL.includes("hourglass") || nameL.includes("supercritical") || nameL.includes("deliberation")) {
          score += 42;
          reasons.push("Sinergia máxima com Perfect Timing do Snipe consumindo Freeze no chefe");
        }
      }

      // Prefer Tier III / II upgrades cleanly over Tier I of the same family
      if (/\biii$/i.test(sup.name)) score += 10;
      else if (/\bii$/i.test(sup.name)) score += 7;
      if (sup.lineage) score -= 6;

      // Generic "more damage" bonus
      if (text.includes("more ") && text.includes("damage") && !text.includes("less ")) {
        score += 14;
      }
      if (text.includes("less damage") || text.includes("less attack speed") || text.includes("less skill speed")) {
        score -= 10;
      }

      if (score > 18) {
        recommended.push({
          ...sup,
          score,
          why: reasons[0] || "Multiplicador compatível com as tags da habilidade",
        });
      }
    }

    // Deduplicate support families (keep highest-tier version, e.g. Ice Bite II over Ice Bite I)
    const famBest = new Map();
    for (const r of recommended) {
      const fam = r.name.replace(/\s+(I|II|III)$/i, "").trim().toLowerCase();
      const prev = famBest.get(fam);
      if (!prev || r.score > prev.score) {
        famBest.set(fam, r);
      }
    }

    const sortedRec = Array.from(famBest.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, isMain ? 6 : 4);

    // Deduplicate avoid families (prefer highest tier name & highest severity, include Multishot/Pierce)
    const sevOrder = { CRÍTICO: 3, ALTO: 2, MÉDIO: 1 };
    const avoidFam = new Map();
    for (const a of avoid) {
      const fam = a.name.replace(/\s+(I|II|III)$/i, "").trim().toLowerCase();
      const prev = avoidFam.get(fam);
      if (!prev || sevOrder[a.severity] > sevOrder[prev.severity] || (sevOrder[a.severity] === sevOrder[prev.severity] && a.name.length > prev.name.length)) {
        avoidFam.set(fam, a);
      }
    }
    // Pin key iconic traps first so players see diverse categories (Elemental, Ailment, Projectile, Crit)
    const iconicBonus = (a) => {
      const n = a.name.toLowerCase();
      if (n.includes("brutality") || n.includes("elemental focus") || n.includes("elemental confluence") || n.includes("biting frost") || n.includes("multishot") || n.includes("pierce") || n.includes("controlled destruction") || n.includes("cold inhibitor")) return 10;
      return 0;
    };
    const sortedAvoid = Array.from(avoidFam.values())
      .sort((a, b) => (sevOrder[b.severity] * 20 + iconicBonus(b)) - (sevOrder[a.severity] * 20 + iconicBonus(a)))
      .slice(0, isMain ? 10 : 4);

    return { recommended: sortedRec, avoid: sortedAvoid };
  }

  /**
   * Recommends equipment bases + desired mods AND bases/mods to avoid.
   */
  function evaluateEquipment(dataset, profile) {
    const bases = dataset.bases;
    const slots = [];
    const avoidBases = [];
    const avoidMods = [];

    // Helper: pick armour bases matching defenseLayer
    function pickArmourBases(slotName) {
      const list = bases[slotName] || [];
      const exact = list.filter((b) => b.defType === profile.defenseLayer);
      const pool = exact.length ? exact : list;
      return pool.slice(0, 3);
    }

    // 1. Main Weapon
    const wList = bases[profile.weaponClass] || bases["Bow"] || [];
    const scoredWeapons = wList.map((w) => {
      let s = w.lvl * 0.6 + w.dps * 1.1;
      const impL = (w.imp || []).join(" ").toLowerCase();
      let note = `Alto DPS base (${w.dps}) para escalar dano da skill`;
      let bad = null;

      if (profile.weaponClass === "Bow") {
        if (impL.includes("chaos damage") && profile.isElemental) {
          bad = "Implícito de dano Caos oculto não escala com Elemental Penetration nem gera Freeze — armadilha apesar do nível 79.";
          s -= 120;
        } else if (impL.includes("poison") && profile.isElemental) {
          bad = "Implícito de Poison Stacks inútil em builds elementais puras de Gelo.";
          s -= 100;
        } else if (impL.includes("additional arrow")) {
          s += 45;
          note = "Melhor base de Clear (chance de flecha adicional nativa)";
        } else if (impL.includes("chain")) {
          s += 30;
          note = "Excelente base híbrida (DPS alto + Chain nativo em packs)";
        } else if (w.name === "Warmonger Bow") {
          s += 35;
          note = "Maior DPS físico base do jogo — excelente para conversão 80–100% Cold e Weapon Swap de Snipe";
        }
      }
      if (profile.scalingStyle === "crit" && w.crit >= 6 && !bad) {
        s += 20;
        note += ` · Crítico base alto (${w.crit}%)`;
      }
      return { ...w, score: s, note, bad };
    });

    const goodWeapons = scoredWeapons.filter((x) => !x.bad).sort((a, b) => b.score - a.score).slice(0, 3);
    scoredWeapons
      .filter((x) => x.bad)
      .forEach((x) => avoidBases.push({ slot: profile.weaponClass, name: x.name, lvl: x.lvl, icon: x.icon || "", reason: x.bad }));

    const elemLabel = profile.primaryElement.toUpperCase();
    const weaponPrefixes = profile.isSpell
      ? [
          `+Level to all ${elemLabel} / Spell Skills (Prioridade #1)`,
          `% increased ${elemLabel} / Spell Damage`,
          `Gain % of Damage as Extra ${elemLabel} Damage`,
        ]
      : [
          profile.convertsPhysTo
            ? `% increased Physical Damage + Adds Flat Physical ou ${elemLabel} Damage (converte para ${elemLabel})`
            : `% increased Physical Damage + Adds Flat ${elemLabel} Damage`,
          `Adds Flat ${elemLabel} Damage to Attacks`,
          profile.weaponClass === "Bow" ? `Attacks fire +1/+2 Additional Arrows (Clear)` : `High Flat Weapon Damage`,
        ];

    const weaponSuffixes = profile.isSpell
      ? [`% increased Cast Speed`, `Critical Hit Chance for Spells`, `Critical Damage Bonus / Mana Regen`]
      : [
          `+Level to all ${profile.isProjectile ? "Projectile" : "Attack"} Skills`,
          profile.scalingStyle === "crit" ? `+% to Local Critical Hit Chance (obrigatório em build Crit)` : `% increased Attack Speed`,
          `% increased Attack Speed / Onslaught / Accuracy`,
        ];

    slots.push({
      slot: `Arma Principal (${profile.weaponClass})`,
      bases: goodWeapons,
      prefixes: weaponPrefixes,
      suffixes: weaponSuffixes,
      tip:
        profile.skill.name === "Ice Shot"
          ? "Dica 1.0 (Weapon Swap): Use Gemini/Guardian Bow no Set I para Ice Shot (Clear) e um Warmonger Bow com alto dano flat + Crit no Set II para Snipe em chefes!"
          : null,
    });

    // 2. Off-hand (Quiver / Focus / Shield)
    if (profile.offhandClass && bases[profile.offhandClass]) {
      const ohList = bases[profile.offhandClass];
      const scoredOH = ohList.map((o) => {
        const impL = (o.imp || []).join(" ").toLowerCase();
        let s = o.lvl;
        let note = (o.imp || [])[0] || "Base defensiva/ofensiva";
        let bad = null;

        if (profile.offhandClass === "Quiver") {
          if (impL.includes("poison") && profile.isElemental) {
            bad = "Implícito de Poison Magnitude não ajuda dano de Gelo/Hit.";
            s -= 100;
          } else if (impL.includes("fire") && profile.primaryElement === "cold") {
            bad = "Implícito de dano Fogo fora do elemento principal (Cold) — perde sinergia com Elemental Penetration/Cold Exposure e Freeze.";
            s -= 90;
          } else if (impL.includes("stun") && profile.reliesOnFreeze) {
            bad = "Stun Buildup compete com Freeze; muito inferior a Crit, Attack Speed ou Projectile Speed.";
            s -= 70;
          } else if (impL.includes("critical") && profile.scalingStyle === "crit") {
            s += 95;
            note = "Melhor base para Ice Shot Crítico (Crit Chance implícito)";
          } else if (impL.includes("attack speed")) {
            s += 85;
            note = "Ótima base para fluidez e Freeze buildup rápido";
          } else if (impL.includes("projectile speed") || impL.includes("arrow speed")) {
            s += 80;
            note = "Excelente com nós de Projectile Speed (ex.: Feathered Fletching)";
          } else if (impL.includes("physical damage") && profile.convertsPhysTo) {
            s += 75;
            note = "Dano físico flat converte 80–100% para Cold";
          } else if (impL.includes("pierce") && profile.skill.name === "Ice Shot") {
            bad = "Pierce implícito interfere com Chain/Fork na Ice Shot se você não planejar a rota do cone.";
            s -= 60;
          }
        }
        return { ...o, score: s, note, bad };
      });

      const goodOH = scoredOH.filter((x) => !x.bad).sort((a, b) => b.score - a.score).slice(0, 3);
      scoredOH
        .filter((x) => x.bad)
        .slice(0, 3)
        .forEach((x) => avoidBases.push({ slot: profile.offhandClass, name: x.name, lvl: x.lvl, icon: x.icon || "", reason: x.bad }));

      slots.push({
        slot: `Mão Secundária (${profile.offhandClass})`,
        bases: goodOH,
        prefixes:
          profile.offhandClass === "Quiver"
            ? [`Damage with Bow Skills (30%+)`, `Adds Flat ${elemLabel} / Physical Damage to Attacks`, `Maximum Life`]
            : [`Maximum Energy Shield / Block`, `% increased ${elemLabel} / Spell Damage`, `Maximum Life`],
        suffixes:
          profile.offhandClass === "Quiver"
            ? [`+2 to Level of all Projectile Skills`, `Attack Speed & Projectile Speed`, `Critical Hit Chance / Critical Damage Bonus`]
            : [`+Level to Spell Skills`, `Resistances / Attributes`, `Critical Hit Chance`],
      });
    }

    // 3. Body Armour, Helmet, Gloves, Boots
    const defLabel = profile.defenseLayer;
    slots.push({
      slot: `Peitoral (Body Armour · ${defLabel})`,
      bases: pickArmourBases("Body Armour"),
      prefixes: [`High Flat & % ${defLabel} (base principal de EHP)`, `Maximum Life (se não for CI)`, `Spirit (crucial para Herald of Ice + Wind Dancer + Projected Mirage)`],
      suffixes: [`Elemental Resistances (até 75% cap)`, `Chaos Resistance`, `Attributes (DEX/INT/STR para gemas e bases)`],
    });

    slots.push({
      slot: `Elmo (Helmet · ${defLabel})`,
      bases: pickArmourBases("Helmet"),
      prefixes: [`High ${defLabel} (no PoE 2, Elmo + Peitoral carregam grande parte da Evasão/ES)`, `Maximum Life`, `Accuracy Rating (em builds de Ataque)`],
      suffixes: [`Critical Hit Chance (se disponível) / Resistances`, `Chaos Resistance`, `Attributes (INT para suportes azuis/ES)`],
    });

    slots.push({
      slot: `Luvas (Gloves · ${defLabel})`,
      bases: pickArmourBases("Gloves"),
      prefixes: profile.isAttack
        ? [`Adds Flat ${elemLabel} & Physical Damage to Attacks`, `Maximum Life`, `Flat ${defLabel}`]
        : [`Maximum Life / Energy Shield`, `Flat ${defLabel}`, `Mana`],
      suffixes: profile.isAttack
        ? [`% increased Attack Speed`, `+Level to Melee/Attack Skills (se aplicável) / Accuracy`, `Elemental & Chaos Resistances`]
        : [`Cast Speed`, `Resistances`, `Attributes`],
    });

    slots.push({
      slot: `Botas (Boots · ${defLabel})`,
      bases: pickArmourBases("Boots"),
      prefixes: [`30%–35% increased Movement Speed (Obrigatório para sobrevivência e clear)`, `Maximum Life`, `Flat & % ${defLabel}`],
      suffixes: [`Elemental Resistances`, `Chaos Resistance`, `Attributes / Reduced Slow Potency`],
    });

    // 4. Jewellery
    const amulets = (bases["Amulet"] || []).slice(0, 4);
    const rings = (bases["Ring"] || []).slice(0, 4);
    const belts = (bases["Belt"] || []).slice(0, 3);
    slots.push({
      slot: "Acessórios (Amuleto, Anéis e Cinto)",
      bases: [...amulets.slice(0, 2), ...rings.slice(0, 2), ...belts.slice(0, 1)],
      prefixes: profile.isAttack
        ? [`Amuleto: +Spirit & Maximum Life / % Global Defences`, `Anéis: Flat ${elemLabel} & Physical Damage to Attacks + Maximum Life`, `Cinto: Maximum Life + Charm Slots`]
        : [`Amuleto: +Spirit & % Spell/Elemental Damage`, `Anéis: Maximum Mana & Life / Cast Speed`, `Cinto: Maximum Life + Charm Slots`],
      suffixes: [
        `Amuleto: +2/+3 to Level of all ${profile.isProjectile ? "Projectile" : profile.isSpell ? "Spell" : "Attack"} Skills`,
        `Critical Hit Chance / Critical Damage Bonus`,
        `All Elemental Resistances, Chaos Res & Attributes`,
      ],
    });

    // Misaligned armour base warning
    if (profile.defenseLayer.includes("EV") && !profile.defenseLayer.includes("AR")) {
      avoidBases.push({
        slot: "Armaduras (Body/Helm/Boots)",
        name: "Bases puras de Armour (STR)",
        lvl: 75,
        icon: "Art/2DItems/Armours/BodyArmours/Basetypes/BodyStr08.webp",
        reason: `Exigem muita Força (STR), reduzem sua velocidade de movimento base (penalidade oculta de armadura pesada) e desperdiçam os nós de Evasão/ES do lado da Ranger.`,
      });
    }

    // --- Item Attributes / Mods to AVOID ---
    if (profile.isAttack) {
      avoidMods.push({
        mod: "Increased Spell Damage / +Level to Spell Skills",
        severity: "CRÍTICO",
        reason: `${profile.skill.name} é um Ataque (Attack), NÃO uma Magia (Spell). Mods de Spell Damage ou +Spell Skills dão ZERO de dano.`,
      });
    }
    if (profile.isSpell) {
      avoidMods.push({
        mod: "Adds Damage to Attacks / Increased Weapon Physical Damage",
        severity: "CRÍTICO",
        reason: `${profile.skill.name} é uma Magia (Spell). Dano local da arma e 'Damage to Attacks' não escalam Spells.`,
      });
    }
    if (profile.convertsPhysTo && profile.convertsPhysTo.pct >= 75) {
      avoidMods.push({
        mod: "Physical Damage Leeched as Life / Mana (como única fonte de sustain)",
        severity: "ALTO",
        reason: `Como ${profile.skill.name} converte ${profile.convertsPhysTo.pct}%–100% do dano Físico para ${elemLabel}, quase não sobra dano Físico no hit para gerar Leech! Prefira Mana/Life on Kill, Life Gain on Hit ou Mana Recovery.`,
      });
      avoidMods.push({
        mod: `Convert Physical Damage to ${profile.primaryElement === "cold" ? "Fire ou Lightning" : "outro elemento"}`,
        severity: "CRÍTICO",
        reason: `Rouba parte da conversão de Físico para ${elemLabel}, fragmentando seu dano e enfraquecendo penetração elemental e Freeze.`,
      });
    }
    if (profile.primaryElement === "cold") {
      avoidMods.push({
        mod: "Flat Fire / Lightning Damage no lugar de Flat Cold ou Flat Physical",
        severity: "MÉDIO",
        reason: `Dano de Fogo/Raio não contribui para Freeze buildup (só dano Cold congela) e não se beneficia de Elemental Penetration com Cold Exposure.`,
      });
    }
    if (profile.isAttack) {
      avoidMods.push({
        mod: "Ignorar Accuracy Rating (ou usar itens sem precisão em builds de Ataque)",
        severity: "ALTO",
        reason: `No PoE 2, ataques à distância perdem precisão com a distância. Abaixo de 95% de chance de acerto, você perde DPS direto e erra confirmações de Crítico.`,
      });
    }
    avoidMods.push({
      mod: "Light Radius, Thorns Damage e Stun Recovery em slots ofensivos (Arma/Quiver/Luvas/Anéis)",
      severity: "MÉDIO",
      reason: `Mods mortos que ocupam prefixos/sufixos valiosos onde deveriam estar +Skill Level, Flat Damage, Crit, Attack Speed ou Resistências.`,
    });

    return { slots, avoidBases, avoidMods };
  }

  /**
   * Evaluates a single passive tree node for Offense, Defense, or Anti-Synergy (Avoid).
   */
  function evaluateTreeNode(node, statsText, profile) {
    const kind = node[3]; // 0=small, 1=notable, 2=keystone, 3=jewel, 4=start, 5=attr
    const name = (node[4] || "").toLowerCase();
    const t = statsText.toLowerCase();

    // --- 1. Check Anti-Synergy (Nodes to AVOID) ---
    let avoid = null;
    if (kind === 2) {
      // Keystones — 100% grounded in PoE 2 1.0 official tree_data.json
      if (name === "avatar of fire" && profile.primaryElement !== "fire") {
        avoid = {
          severity: "CRÍTICO",
          reason: `"Deal no Non-Fire Damage" — ZERA 100% do dano Cold e do Freeze da ${profile.skill.name}!`,
        };
      } else if (name === "resolute technique" && profile.scalingStyle === "crit") {
        avoid = {
          severity: "CRÍTICO",
          reason: `"Never deal Critical Hits" — anula todo o escalonamento de Crítico (Visceral Quiver, Bullseye da Deadeye e nós de Crit).`,
        };
      } else if (name === "embrace the night") {
        avoid = {
          severity: "CRÍTICO",
          reason: `"You have no Spirit" — desativa completamente Herald of Ice, Wind Dancer, Combat Frenzy e Projected Mirage!`,
        };
      } else if (name === "chaos inoculation" && profile.defenseLayer !== "ES") {
        avoid = {
          severity: "CRÍTICO",
          reason: `Reduz sua Vida Máxima para 1. Catastrófico em builds híbridas (${profile.defenseLayer}) sem gear puro de Energy Shield.`,
        };
      } else if (name === "eldritch battery" && profile.defenseLayer.includes("ES")) {
        avoid = {
          severity: "CRÍTICO",
          reason: `Converte 100% do Energy Shield em Mana e DOBRA o custo de Mana — destrói sua camada defensiva de ES e drena mana rápido.`,
        };
      } else if (name === "vaal pact" && profile.convertsPhysTo && profile.convertsPhysTo.pct >= 75) {
        avoid = {
          severity: "CRÍTICO",
          reason: `"Cannot Recover Life other than from Leech" — como ${profile.skill.name} converte 80–100% em Cold, quase não há Physical Leech e você perde frascos de vida e regeneração!`,
        };
      } else if (name === "arcane archery" && profile.weaponClass === "Bow") {
        avoid = {
          severity: "ALTO",
          reason: `Trocar o Quiver por uma Wand (com 50% menos bônus) faz você perder +2 Projectile Skills, Crit, Attack Speed e inutiliza Master Fletching / Wrapped Quiver!`,
        };
      } else if (name === "resonance" && profile.asc.name === "Deadeye") {
        avoid = {
          severity: "ALTO",
          reason: `Converte Frenzy Charges ganhas em Power Charges — quebra sinergias de Frenzy Charge da Deadeye (Combat Frenzy / Avidity / Thrilling Chase).`,
        };
      } else if (name === "iron reflexes" && profile.defenseLayer.includes("EV")) {
        avoid = {
          severity: "ALTO",
          reason: `Converte toda sua Evasão em Armadura — desativa Wind Dancer, esquiva e sinergias de Evasão/ES da Ranger.`,
        };
      } else if (name === "glancing blows" && profile.defenseLayer.includes("EV")) {
        avoid = {
          severity: "ALTO",
          reason: `"Chance to Evade is Unlucky" — penaliza diretamente a confiabilidade da sua camada principal de Evasão.`,
        };
      } else if (name === "blood magic") {
        avoid = {
          severity: "ALTO",
          reason: `Remove sua Mana e faz skills custarem Vida — arriscado com alto Attack Speed em builds EV/ES.`,
        };
      } else if (name === "mind over matter" && profile.defenseLayer !== "ES") {
        avoid = {
          severity: "ALTO",
          reason: `Drena toda sua Mana ao sofrer dano e corta regeneração de Mana em 50%, travando seus ataques no meio da luta.`,
        };
      } else if (name === "trusted kinship" && !profile.isMinion) {
        avoid = {
          severity: "MÉDIO",
          reason: `Aplica "20% less Reservation Efficiency of non-Companion Skills", encarecendo Herald of Ice e buffs de Spirit.`,
        };
      } else if (name === "giant's blood" && profile.weaponClass === "Bow") {
        avoid = {
          severity: "ALTO",
          reason: `Triplica requisitos de armas marciais e corta Vida de Força pela metade — não se aplica a Arcos.`,
        };
      } else if (name === "blackflame covenant" && profile.primaryElement === "cold") {
        avoid = {
          severity: "ALTO",
          reason: `Exclusivo para Fire Spells convertidas em Chaos/Ignite — zero sinergia com ataques Cold.`,
        };
      }
    } else if (kind === 1) {
      // Notable anti-synergy checks — carefully exclude defensive phrasing ("on you", "enemies ... cannot deal critical")
      const enemiesNoCrit = t.includes("enemies") && t.includes("cannot deal critical");
      const freezeOnYou = t.includes("freeze duration on you") || t.includes("freeze threshold");
      if (profile.scalingStyle === "crit" && !enemiesNoCrit && (t.includes("cannot deal critical") || t.includes("never deal critical") || t.includes("less critical hit chance"))) {
        avoid = { severity: "ALTO", reason: `Penaliza ou remove seus golpes críticos em uma build focada em Crítico.` };
      } else if (profile.isAttack && t.includes("reduced attack speed") && !t.includes("on enemies") && !t.includes("enemies")) {
        avoid = { severity: "MÉDIO", reason: `Reduz sua Attack Speed, piorando a fluidez e a velocidade de congelamento.` };
      } else if (profile.primaryElement === "cold" && !freezeOnYou && (t.includes("cannot inflict freeze") || t.includes("cannot freeze") || t.includes("cannot inflict elemental ailments"))) {
        avoid = { severity: "CRÍTICO", reason: `Impede você de aplicar Freeze/Ailments — vital para controle e burst da ${profile.skill.name}.` };
      } else if (profile.isAttack && !profile.isSpell && t.includes("increased spell damage") && !t.includes("attack") && !t.includes("elemental") && (name.includes("spell") || name.includes("arcane") || name.includes("elder") || name.includes("mystic"))) {
        avoid = { severity: "MÉDIO", reason: `Concede apenas Spell Damage (não escala ataques com arma como ${profile.skill.name}).` };
      } else if (profile.weaponClass === "Bow" && t.includes("melee") && t.includes("damage") && !t.includes("bow") && !t.includes("projectile") && (name.includes("blade") || name.includes("crushing") || name.includes("brutal") || name.includes("heavy"))) {
        avoid = { severity: "MÉDIO", reason: `Nó exclusivo de dano Melee — não aplica nenhum bônus a ataques de Arco à distância.` };
      }
    }

    if (avoid) {
      return { off: 0, def: 0, avoid };
    }

    // --- 2. Score Offense & Defense ---
    let off = 0;
    let def = 0;

    // Offense scoring
    if (profile.weaponClass === "Bow") {
      if (t.includes("bow")) off += 18;
      if (t.includes("quiver")) off += 24;
    } else if (profile.weaponClass === "Crossbow" && t.includes("crossbow")) {
      off += 20;
    } else if (profile.weaponClass === "Warstaff" && t.includes("quarterstaff")) {
      off += 20;
    } else if (profile.weaponClass.includes("Sword") && t.includes("sword")) {
      off += 20;
    } else if (profile.weaponClass.includes("Mace") && t.includes("mace")) {
      off += 20;
    } else if (profile.weaponClass === "Spear" && t.includes("spear")) {
      off += 20;
    } else if (profile.weaponClass === "Dagger" && t.includes("dagger")) {
      off += 20;
    }

    if (profile.isAttack) {
      if (t.includes("attack damage")) off += 14;
      if (t.includes("attack speed")) off += 16;
      if (t.includes("accuracy")) off += 9;
      if (t.includes("skill speed")) off += 14;
    }
    if (profile.isSpell) {
      if (t.includes("spell damage")) off += 18;
      if (t.includes("cast speed")) off += 16;
      if (t.includes("skill speed")) off += 12;
    }
    if (profile.isProjectile) {
      if (t.includes("projectile damage")) off += 16;
      if (t.includes("projectile speed")) off += 10;
      if (t.includes("additional projectile") || t.includes("additional arrow")) off += 25;
    }
    if (profile.isArea && t.includes("area damage")) off += 14;
    if (profile.isMelee && t.includes("melee")) off += 16;
    if (profile.isMinion && t.includes("minion")) off += 22;

    if (profile.primaryElement === "cold") {
      if (t.includes("cold damage")) off += 20;
      if (t.includes("cold penetration") || t.includes("penetrates") && t.includes("cold")) off += 24;
      if (t.includes("freeze") || t.includes("frozen")) off += 17;
      if (t.includes("chill")) off += 10;
    } else if (profile.primaryElement === "fire") {
      if (t.includes("fire damage") || t.includes("ignite")) off += 20;
    } else if (profile.primaryElement === "lightning") {
      if (t.includes("lightning damage") || t.includes("shock") || t.includes("electrocute")) off += 20;
    } else if (profile.primaryElement === "physical") {
      if (t.includes("physical damage") || t.includes("armour break")) off += 18;
    } else if (profile.primaryElement === "chaos") {
      if (t.includes("chaos damage") || t.includes("wither") || t.includes("poison")) off += 20;
    }

    if (profile.isElemental) {
      if (t.includes("elemental damage")) off += 16;
      if (t.includes("elemental penetration") || t.includes("exposure")) off += 18;
      if (t.includes("elemental ailment")) off += 10;
    }

    if (profile.scalingStyle === "crit") {
      if (t.includes("critical hit chance") || t.includes("critical strike chance")) off += 18;
      if (t.includes("critical damage bonus") || t.includes("critical strike multiplier")) off += 18;
    }
    if (t.includes("mark") && profile.skill.name === "Ice Shot") off += 10;
    if (t.includes("frenzy charge") && profile.asc.name === "Deadeye") off += 10;

    // Penalize mismatched weapon/type stats so we don't pick Melee/Spell/Minion nodes on Bow builds
    if (profile.weaponClass === "Bow") {
      if (t.includes("melee") || t.includes("spell damage") || t.includes("minion") || t.includes("totem") || t.includes("shield") || t.includes("crossbow") || t.includes("mace") || t.includes("quarterstaff") || t.includes("trap")) {
        off *= 0.15;
      }
    } else if (profile.isSpell) {
      if (t.includes("attack") || t.includes("bow") || t.includes("melee") || t.includes("mace") || t.includes("sword")) {
        off *= 0.15;
      }
    }

    // Defense scoring
    const dl = profile.defenseLayer;
    if (dl.includes("EV") && (t.includes("evasion") || t.includes("deflect"))) def += 22;
    if (dl.includes("ES") && t.includes("energy shield")) def += 22;
    if (dl.includes("AR") && t.includes("armour") && !t.includes("break armour")) def += 22;
    if (t.includes("maximum life")) def += dl === "ES" ? 3 : 20;
    if (t.includes("elemental resistance") || t.includes("all elemental resistances")) def += 18;
    if (t.includes("chaos resistance")) def += 16;
    if (t.includes("movement speed")) def += 16;
    if (t.includes("ailment threshold") || t.includes("stun threshold")) def += 12;
    if (t.includes("life regeneration") || t.includes("life recovery") || t.includes("mana recovery") || t.includes("mana regeneration") || t.includes("reduced mana cost") || t.includes("life on kill") || t.includes("mana on kill")) {
      def += 12;
    }

    // Jewel sockets are high value in PoE 2!
    if (kind === 3) {
      off += 18;
      def += 14;
    }

    // Notables get multiplier over small nodes
    if (kind === 1) {
      off *= 1.5;
      def *= 1.5;
    } else if (kind === 2) {
      // Only take keystones if strongly aligned
      off *= 0.9;
      def *= 0.9;
    }

    return { off: Math.round(off), def: Math.round(def), avoid: null };
  }

  /**
   * Graph-based Passive Skill Tree Optimizer (Multi-source BFS / Steiner heuristic)
   * on the real 4,916-node GGG PoE 2 1.0 graph!
   */
  function solvePassiveTree(dataset, profile) {
    const tree = dataset.tree;
    const nodes = tree.nodes;
    const nCount = nodes.length;

    // Build adjacency list (cached on dataset.tree._adj)
    if (!tree._adj) {
      const adj = Array.from({ length: nCount }, () => []);
      const idMap = new Map();
      for (let i = 0; i < nCount; i++) idMap.set(nodes[i][0], i);
      for (const [u, v] of tree.edges) {
        adj[u].push(v);
        adj[v].push(u);
      }
      tree._adj = adj;
      tree._idMap = idMap;
    }
    const adj = tree._adj;
    const startIdx = tree._idMap.get(profile.cls.startNodeId);

    // Pre-score every node
    const scores = new Array(nCount);
    const avoidNodes = [];
    for (let i = 0; i < nCount; i++) {
      const st = getNodeStatsText(tree, nodes[i]);
      const ev = evaluateTreeNode(nodes[i], st, profile);
      scores[i] = { ...ev, statsText: st };
      if (ev.avoid) {
        avoidNodes.push({
          idx: i,
          id: nodes[i][0],
          name: nodes[i][4],
          kind: nodes[i][3],
          stats: st,
          severity: ev.avoid.severity,
          reason: ev.avoid.reason,
        });
      }
    }

    // Compute BFS distance from startIdx to prioritize closer avoid nodes & region awareness
    const distFromStart = new Int32Array(nCount).fill(-1);
    {
      const q = new Int32Array(nCount);
      let head = 0, tail = 0;
      distFromStart[startIdx] = 0;
      q[tail++] = startIdx;
      while (head < tail) {
        const u = q[head++];
        const du = distFromStart[u] + 1;
        const nb = adj[u];
        for (let j = 0; j < nb.length; j++) {
          const v = nb[j];
          if (distFromStart[v] === -1) {
            distFromStart[v] = du;
            q[tail++] = v;
          }
        }
      }
    }

    // Iterative Steiner-Tree Greedy Allocation
    const allocated = new Set([startIdx]);
    const allocatedNotables = [];
    let offPts = 0;
    let defPts = 0;
    const budget = profile.pointBudget;

    // Reusable typed arrays for fast multi-source BFS
    const dist = new Int32Array(nCount);
    const parent = new Int32Array(nCount);
    const queue = new Int32Array(nCount);

    while (allocated.size - 1 < budget) {
      dist.fill(-1);
      parent.fill(-1);
      let head = 0, tail = 0;
      for (const a of allocated) {
        dist[a] = 0;
        queue[tail++] = a;
      }

      const remaining = budget - (allocated.size - 1);
      const maxSearchDepth = Math.min(remaining, 14);

      while (head < tail) {
        const u = queue[head++];
        const d = dist[u];
        if (d >= maxSearchDepth) continue;
        const nb = adj[u];
        for (let j = 0; j < nb.length; j++) {
          const v = nb[j];
          if (dist[v] !== -1) continue;
          // Never path through an avoid node or another class's start node
          if (scores[v].avoid) continue;
          if (nodes[v][3] === 4 && v !== startIdx) continue;
          dist[v] = d + 1;
          parent[v] = u;
          queue[tail++] = v;
        }
      }

      // Dynamic Offense vs Defense weight balancing
      const totalTagged = offPts + defPts + 1;
      const curOffShare = offPts / totalTagged;
      const needOff = curOffShare < profile.offenseRatio ? 1.35 : 0.8;
      const needDef = curOffShare >= profile.offenseRatio ? 1.45 : 0.85;

      let bestIdx = -1;
      let bestRatio = 0;
      let bestRole = "off";

      for (let i = 0; i < nCount; i++) {
        const d = dist[i];
        if (d <= 0 || d > remaining) continue;
        const kind = nodes[i][3];
        if (kind !== 1 && kind !== 3) continue; // Target Notables and Jewel Sockets
        const sc = scores[i];
        const weighted = sc.off * needOff + sc.def * needDef;
        if (weighted < 22) continue;

        // Include small-node value along the shortest path
        let pathBonus = 0;
        let cur = parent[i];
        while (cur !== -1 && !allocated.has(cur)) {
          pathBonus += (scores[cur].off * needOff + scores[cur].def * needDef) * 0.45;
          cur = parent[cur];
        }
        const ratio = (weighted + pathBonus) / Math.pow(d, 0.92);
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestIdx = i;
          bestRole = sc.off >= sc.def ? "off" : "def";
        }
      }

      if (bestIdx === -1) break;

      // Reconstruct path and allocate
      const path = [];
      let cur = bestIdx;
      while (cur !== -1 && !allocated.has(cur)) {
        path.push(cur);
        cur = parent[cur];
      }
      if (allocated.size - 1 + path.length > budget) break;

      for (const pIdx of path) {
        allocated.add(pIdx);
      }
      if (bestRole === "off") offPts += path.length;
      else defPts += path.length;

      allocatedNotables.push({
        idx: bestIdx,
        id: nodes[bestIdx][0],
        name: nodes[bestIdx][4] || (nodes[bestIdx][3] === 3 ? "Jewel Socket" : "Notable"),
        kind: nodes[bestIdx][3],
        role: bestRole,
        cost: path.length,
        off: scores[bestIdx].off,
        def: scores[bestIdx].def,
        stats: scores[bestIdx].statsText,
      });
    }

    // Sort avoidNodes by severity then proximity to class start
    const sevRank = { CRÍTICO: 3, ALTO: 2, MÉDIO: 1 };
    avoidNodes.sort((a, b) => {
      const sd = sevRank[b.severity] - sevRank[a.severity];
      if (sd !== 0) return sd;
      const da = distFromStart[a.idx] === -1 ? 999 : distFromStart[a.idx];
      const db = distFromStart[b.idx] === -1 ? 999 : distFromStart[b.idx];
      return da - db;
    });

    // Pick top 4 Ascendancy Notables (8 points) for selected Ascendancy
    const scoredAsc = (profile.asc.notables || []).map((an) => {
      const txt = (an.stats || []).join(" ").toLowerCase();
      const nm = an.name.toLowerCase();
      let s = 15;
      if (profile.asc.name === "Deadeye") {
        if (nm.includes("gathering winds")) s += 50;
        if (nm.includes("endless munitions")) s += 46;
        if (nm.includes("mirage deadeye")) s += 42;
        if (nm.includes("bullseye") && profile.scalingStyle === "crit") s += 38;
        if (nm.includes("called shots")) s += 32;
      }
      if (profile.isProjectile && (txt.includes("projectile") || txt.includes("arrow"))) s += 20;
      if (profile.scalingStyle === "crit" && txt.includes("critical")) s += 20;
      if (profile.isElemental && (txt.includes(profile.primaryElement) || txt.includes("elemental"))) s += 18;
      if (txt.includes("tailwind") || txt.includes("more")) s += 18;
      return { ...an, score: s };
    });
    scoredAsc.sort((a, b) => b.score - a.score);

    // Aggregate totals from allocated nodes
    const summaryStats = {
      pointsUsed: allocated.size - 1,
      notablesCount: allocatedNotables.filter((n) => n.kind === 1).length,
      jewelsCount: allocatedNotables.filter((n) => n.kind === 3).length,
      offenseSharePct: Math.round((offPts / Math.max(1, offPts + defPts)) * 100),
      defenseSharePct: Math.round((defPts / Math.max(1, offPts + defPts)) * 100),
    };

    return {
      startIdx,
      allocatedSet: allocated,
      allocatedNodeIds: Array.from(allocated).map((i) => nodes[i][0]),
      recommendedNotables: allocatedNotables,
      recommendedAscendancy: scoredAsc.slice(0, 4),
      avoidNodes: avoidNodes.slice(0, 14),
      avoidIdxSet: new Set(avoidNodes.slice(0, 14).map((x) => x.idx)),
      summary: summaryStats,
    };
  }

  const TIER_UNLOCK_MAP = {
    1: { level: 1, act: "Ato 1 (Início)" },
    2: { level: 3, act: "Ato 1" },
    3: { level: 6, act: "Ato 1 (Meio)" },
    4: { level: 10, act: "Ato 1 (Final · Spirit)" },
    5: { level: 14, act: "Ato 1 (Final) / Ato 2 (Início)" },
    6: { level: 18, act: "Ato 2" },
    7: { level: 22, act: "Ato 2 (Meio/Final)" },
    8: { level: 26, act: "Ato 2/3 (Spirit)" },
    9: { level: 31, act: "Ato 3 (Início)" },
    10: { level: 36, act: "Ato 3" },
    11: { level: 41, act: "Ato 3/4" },
    12: { level: 46, act: "Ato 4" },
    13: { level: 52, act: "Ato 4/5" },
    14: { level: 58, act: "Ato 5/6 (Spirit)" },
  };

  function getTierUnlock(tier) {
    const t = Math.max(1, Math.min(14, tier || 1));
    return TIER_UNLOCK_MAP[t] || { level: Math.max(1, t * 4 - 4), act: "Campanha" };
  }

  function levelToAct(lvl) {
    if (lvl <= 15) return "Ato 1";
    if (lvl <= 30) return "Ato 2";
    if (lvl <= 44) return "Ato 3";
    if (lvl <= 56) return "Ato 4";
    if (lvl <= 67) return "Ato 5–6";
    return "Endgame / Mapas";
  }

  /**
   * Computes exact weapon base upgrade breakpoints across Lv 1–80, highlighting
   * +10%, +15%, and +25%+ Base DPS jumps and skipping trap bases (e.g. Chaos/Poison on Elemental builds).
   */
  function buildWeaponProgression(dataset, profile) {
    const rawList = (dataset.bases[profile.weaponClass] || [])
      .filter((b) => !b.forged)
      .slice()
      .sort((a, b) => a.lvl - b.lvl || a.dps - b.dps);

    const breakpoints = [];
    const skippedTraps = [];

    // Handle spellcaster weapons (Wand/Staff/Sceptre) that scale via +Skill Level / implicits instead of weapon Phys DPS
    const hasPhysDps = rawList.some((b) => b.dps > 0);
    if (!hasPhysDps) {
      const targetLevels = [1, 16, 33, 45, 62, 75];
      let lastLvl = -10;
      for (const b of rawList) {
        if (b.lvl - lastLvl >= 12 || breakpoints.length === 0) {
          breakpoints.push({
            lvl: b.lvl,
            act: levelToAct(b.lvl),
            name: b.name,
            dps: 0,
            dmin: 0,
            dmax: 0,
            aps: 0,
            crit: b.crit,
            jumpPct: 0,
            cumMult: null,
            tier: breakpoints.length === 0 ? "INÍCIO" : "MARCO DE TIER (+Mods)",
            imp: (b.imp || [])[0] || "Habilita tiers maiores de +Level to Spell Skills e % Spell Damage",
            note: `No Nv ${b.lvl} (${levelToAct(b.lvl)}), procure esta base com +Level to ${profile.primaryElement.toUpperCase()} / All Spell Skills e Cast Speed.`,
          });
          lastLvl = b.lvl;
        }
      }
      return { weaponClass: profile.weaponClass, isCaster: true, breakpoints: breakpoints.slice(0, 7), skippedTraps };
    }

    let firstDps = 0;
    let prevDps = 0;

    for (const b of rawList) {
      if (!b.dps || b.dps <= 0) continue;
      const impL = (b.imp || []).join(" ").toLowerCase();

      // Detect trap weapon bases during leveling (e.g. Cultist/Adherent/Fanatic Bow with hidden Chaos on Elemental builds)
      if (profile.isElemental && impL.includes("chaos damage")) {
        skippedTraps.push({
          lvl: b.lvl,
          name: b.name,
          dps: b.dps,
          icon: b.icon || "",
          reason: `Base de dano Chaos oculto — pule em builds ${profile.primaryElement.toUpperCase()} (não gera Freeze/Shock nem escala com penetração elemental).`,
        });
        continue;
      }
      if (profile.isElemental && impL.includes("poison")) {
        skippedTraps.push({
          lvl: b.lvl,
          name: b.name,
          dps: b.dps,
          icon: b.icon || "",
          reason: `Implícito exclusivo de Poison — pule e guarde recursos para o próximo salto de DPS físico/elemental.`,
        });
        continue;
      }

      const isTacticalArrow =
        profile.weaponClass === "Bow" &&
        (impL.includes("additional arrow") || impL.includes("additional projectile") || (b.lvl >= 75 && impL.includes("chain")));

      if (prevDps === 0) {
        firstDps = b.dps;
        prevDps = b.dps;
        breakpoints.push({
          lvl: b.lvl,
          act: levelToAct(b.lvl),
          name: b.name,
          dps: b.dps,
          dmin: b.dmin,
          dmax: b.dmax,
          aps: b.aps,
          crit: b.crit,
          jumpPct: 0,
          cumMult: 1.0,
          tier: "INÍCIO",
          imp: (b.imp || [])[0] || "",
          icon: b.icon || "",
          note: "Base inicial no Ato 1 — troque assim que bater o primeiro salto de +25%+!",
        });
        continue;
      }

      const jumpPct = Math.round(((b.dps - prevDps) / prevDps) * 1000) / 10;

      // Record significant DPS jumps (+10%, +15%, +25%+) OR endgame top DPS OR tactical clear bases (Dualstring/Twin/Gemini/Guardian)
      const isEndgameTop = b.lvl >= 75 && b.dps > prevDps && jumpPct >= 6;
      if (jumpPct >= 10 || isEndgameTop) {
        let tier = "BOM (+10%+)";
        let note = "Upgrade sólido — vale trocar ao encontrar rara/mágica com % Phys ou Flat elemental.";
        if (jumpPct >= 25) {
          tier = "OBRIGATÓRIO (+25%+)";
          note = "SALTO MASSIVO de DPS base! Cheque vendors a cada nível e coloque Iron Runes (+% Phys) assim que equipar.";
        } else if (jumpPct >= 15) {
          tier = "ALTO (+15%+)";
          note = "Grande salto de dano base — prioridade alta de upgrade/craft (Transmute + Augment + Essence/Runes).";
        } else if (isEndgameTop) {
          tier = "ENDGAME BiS";
          note = "Maior DPS base físico da classe — ideal para craft final e Weapon Swap de Boss (Snipe).";
        }
        breakpoints.push({
          lvl: b.lvl,
          act: levelToAct(b.lvl),
          name: b.name,
          dps: b.dps,
          dmin: b.dmin,
          dmax: b.dmax,
          aps: b.aps,
          crit: b.crit,
          jumpPct,
          cumMult: Math.round((b.dps / firstDps) * 10) / 10,
          tier,
          imp: (b.imp || [])[0] || "",
          icon: b.icon || "",
          note,
        });
        prevDps = b.dps;
      } else if (isTacticalArrow) {
        breakpoints.push({
          lvl: b.lvl,
          act: levelToAct(b.lvl),
          name: b.name,
          dps: b.dps,
          dmin: b.dmin,
          dmax: b.dmax,
          aps: b.aps,
          crit: b.crit,
          jumpPct,
          cumMult: Math.round((b.dps / firstDps) * 10) / 10,
          tier: "TÁTICO (Clear)",
          imp: (b.imp || [])[0] || "",
          icon: b.icon || "",
          note: "DPS base menor que a opção pura, mas o implícito (+Arrow ou Chain) acelera muito a limpeza de mapas!",
        });
      }
    }

    return {
      weaponClass: profile.weaponClass,
      isCaster: false,
      breakpoints,
      skippedTraps,
    };
  }

  /**
   * Builds a multi-layer, low-cost respec leveling plan (skills + weapon base DPS jumps +
   * armour/resist/rune checkpoints + cheap respec budget).
   */
  function buildLevelingPlan(dataset, profile, mainSupports) {
    const targetSkill = profile.skill;
    const targetTier = targetSkill.tier || 1;
    const unlock = getTierUnlock(targetTier);
    const targetRecSupNames = new Set((mainSupports?.recommended || []).map((s) => s.name));
    const stripTier = (nm) => nm.replace(/\s+(I|II|III)$/i, "").trim().toLowerCase();
    const targetRecFams = new Set((mainSupports?.recommended || []).map((s) => stripTier(s.name)));

    const weaponProgression = buildWeaponProgression(dataset, profile);

    // Candidate active damage skills available at earlier tiers
    const damageCandidates = dataset.skills.filter((s) => {
      if (s.gemType !== "active" || s.id === targetSkill.id) return false;
      const tgs = new Set(s.tags || []);
      const nm = s.name.toLowerCase();
      const isPureUtility =
        (tgs.has("Buff") || tgs.has("Mark") || tgs.has("Aura") || tgs.has("Guard") || tgs.has("Travel")) &&
        !tgs.has("Attack") &&
        !tgs.has("Spell");
      if (isPureUtility) return false;
      if (tgs.has("Mark") || nm.includes("herald") || nm.includes("boon") || nm.includes("dancer") || nm.includes("frenzy") || nm.includes("mount") || nm.includes("barrage")) {
        return false;
      }
      if (!profile.tags.has("Shield") && (nm.includes("shield") || tgs.has("Shield"))) {
        return false;
      }
      if (!profile.isMinion && (tgs.has("Minion") || tgs.has("CreatesMinion"))) return false;
      return true;
    });

    function scoreTransitionSkill(cand) {
      const cTags = new Set(cand.tags || []);
      const cWeapons = new Set(cand.weapons || []);
      const targetWeapons = new Set(targetSkill.weapons || []);
      const cStatsL = (cand.stats || []).join(" ").toLowerCase();
      const nmL = cand.name.toLowerCase();

      let score = 0;
      let sameWeapon = false;
      let sameElement = false;
      const reasons = [];

      for (const w of targetWeapons) {
        if (cWeapons.has(w) || cTags.has(w)) {
          sameWeapon = true;
          score += 45;
          reasons.push(`Mesma arma (${w}) — reaproveita todos os upgrades de base`);
          break;
        }
      }
      if (!sameWeapon && profile.isSpell && cTags.has("Spell")) {
        sameWeapon = true;
        score += 42;
        reasons.push("Mesma base de Caster (Varinha/Foco)");
      }
      if (!sameWeapon) return { score: -1 };

      if (profile.isAttack && cTags.has("Attack")) score += 16;
      if (profile.isSpell && cTags.has("Spell")) score += 16;
      if (profile.isProjectile && cTags.has("Projectile")) {
        score += 18;
        reasons.push("Aproveita os mesmos nós de Projétil/Velocidade");
      }
      if (profile.isMelee && (cTags.has("Melee") || cTags.has("Slam"))) {
        score += 18;
        reasons.push("Aproveita os mesmos nós de Melee/Slam");
      }
      if (profile.isArea && cTags.has("Area")) score += 8;

      const elemTag = profile.primaryElement.charAt(0).toUpperCase() + profile.primaryElement.slice(1);
      if (cTags.has(elemTag) || cStatsL.includes(profile.primaryElement)) {
        sameElement = true;
        score += 22;
        reasons.push(`Mesmo elemento (${profile.primaryElement.toUpperCase()})`);
      } else if (profile.isElemental && (cTags.has("Cold") || cTags.has("Fire") || cTags.has("Lightning"))) {
        score += 15;
        reasons.push("Também é Elemental — transição com respec mínimo/barato");
      } else if (profile.primaryElement === "physical" && (cTags.has("Physical") || cTags.has("Slam") || cTags.has("Bow"))) {
        score += 14;
        reasons.push("Escala com o mesmo dano Físico/Arma");
      }

      if (profile.primaryElement !== "chaos" && (cTags.has("Chaos") || nmL.includes("poison") || nmL.includes("toxic") || nmL.includes("vine"))) {
        score -= 34;
      }
      if (nmL === "escape shot") score -= 22;
      if (nmL === "snipe") score -= 18;
      if (nmL === "freezing salvo") score -= 5;
      if (nmL === "lightning arrow" || nmL === "ice shot" || nmL === "rolling slam" || nmL === "earthquake" || nmL === "rain of arrows" || nmL === "frostbolt" || nmL === "spark") {
        score += 10;
      }

      const sharedSupports = (cand.recSupports || []).filter((rn) => targetRecSupNames.has(rn) || targetRecFams.has(stripTier(rn)));
      score += Math.min(12, sharedSupports.length * 4);

      const compatPct = Math.max(55, Math.min(99, Math.round((score / 105) * 100)));
      return { score, compatPct, sameWeapon, sameElement, reasons, sharedSupports };
    }

    const stageBreakpoints = [
      { minTier: 1, maxTier: 2, fromLv: 1, toLv: 5, act: "Ato 1 (Início)" },
      { minTier: 3, maxTier: 4, fromLv: 6, toLv: 13, act: "Ato 1 (Meio/Final)" },
      { minTier: 5, maxTier: 6, fromLv: 14, toLv: 21, act: "Ato 2 (Início)" },
      { minTier: 7, maxTier: 8, fromLv: 22, toLv: 30, act: "Ato 2–3" },
      { minTier: 9, maxTier: 10, fromLv: 31, toLv: 40, act: "Ato 3" },
      { minTier: 11, maxTier: 12, fromLv: 41, toLv: 51, act: "Ato 3–4" },
    ];

    const stages = [];
    for (const bp of stageBreakpoints) {
      if (bp.minTier >= targetTier) break;

      const pool = damageCandidates
        .filter((s) => s.tier <= bp.maxTier)
        .map((s) => ({ skill: s, eval: scoreTransitionSkill(s) }))
        .filter((x) => x.eval.score > 45)
        .sort((a, b) => {
          const elemBonusA = a.eval.sameElement ? 10 : 0;
          const elemBonusB = b.eval.sameElement ? 10 : 0;
          return (b.eval.score + elemBonusB + b.skill.tier * 1.1) - (a.eval.score + elemBonusA + a.skill.tier * 1.1);
        });

      if (!pool.length) continue;
      const best = pool[0];
      const alt = pool.find((x) => x.skill.id !== best.skill.id && x.skill.name !== best.skill.name);

      let companionNote = null;
      if (profile.weaponClass === "Bow") {
        if (bp.minTier === 1) companionNote = "Lightning Rod (Boss/Rare) + Escape Shot (Freeze rápido / mobilidade)";
        else if (bp.minTier === 3) companionNote = "Snipe (Tier 3 · Nv 6 — inicia combo Freeze + Burst em chefes!) + Herald of Ice & Wind Dancer (Spirit T4 · Nv 10)";
        else if (bp.minTier === 5) companionNote = "Barrage (Tier 5) + Herald of Ice & Wind Dancer ativos";
        else if (bp.minTier === 7) companionNote = "Freezing Mark (Tier 7 · Nv 22) + Combat Frenzy & Projected Mirage (Spirit T8 · Nv 26)";
        else if (bp.minTier === 9) companionNote = "Ice-Tipped Arrows (Tier 9 · Nv 31) + manter Snipe atualizado para chefes";
      } else if (profile.weaponClass.includes("Mace")) {
        if (bp.minTier === 1) companionNote = "Boneshatter (detona inimigos prontos para Stun)";
        else if (bp.minTier === 3) companionNote = "Armour Breaker + Infernal Cry (quebra armadura para o Sunder)";
        else if (bp.minTier === 5) companionNote = "Perfect Strike para chefes + Herald of Ash (Spirit T4)";
        else if (bp.minTier === 7) companionNote = "Seismic Cry (amplifica Slams e Aftershocks)";
      } else if (profile.isSpell) {
        if (bp.minTier === 1) companionNote = "Flame Wall ou Frost Bomb para chefes";
        else if (bp.minTier === 3) companionNote = "Hypothermia / Conductivity (reduz resistência elemental)";
        else if (bp.minTier === 5) companionNote = "Orb of Storms / Ice Nova em sinergia";
      }

      const prevStage = stages[stages.length - 1];
      if (prevStage && prevStage.primary.name === best.skill.name) {
        prevStage._toLv = Math.min(bp.toLv, unlock.level - 1);
        prevStage.label = `Nv ${prevStage._fromLv}–${prevStage._toLv} · ${prevStage._act} → ${bp.act}`;
        if (companionNote && (!prevStage.companion || !prevStage.companion.includes(companionNote))) {
          prevStage.companion = prevStage.companion ? `${prevStage.companion} · Depois: ${companionNote}` : companionNote;
        }
        continue;
      }

      const reusable = (mainSupports?.recommended || [])
        .filter((s) => s.tier <= Math.max(1, Math.min(3, Math.ceil(bp.maxTier / 3))))
        .map((s) => s.name.replace(/\s+(II|III)$/i, " I"));

      const toLv = Math.min(bp.toLv, unlock.level - 1);
      stages.push({
        _fromLv: bp.fromLv,
        _toLv: toLv,
        _act: bp.act,
        label: `Nv ${bp.fromLv}–${toLv} · ${bp.act}`,
        gemTier: `Uncut Gem Tier ${best.skill.tier}`,
        unlockLevel: getTierUnlock(best.skill.tier).level,
        isFinal: false,
        primary: {
          name: best.skill.name,
          tier: best.skill.tier,
          icon: best.skill.icon || "",
          compatPct: best.eval.compatPct,
          sameWeapon: best.eval.sameWeapon,
          sameElement: best.eval.sameElement,
          why: best.eval.reasons.join(" · "),
        },
        alternative: alt ? alt.skill.name : null,
        companion: companionNote,
        reusableSupports: Array.from(new Set(reusable)).slice(0, 4),
        respecCost: "0–2 nós (muito barato)",
      });
    }

    // Final Main Skill unlock milestone stage
    stages.push({
      label: `Nv ${unlock.level}+ · ${unlock.act} — TRANSIÇÃO PRINCIPAL`,
      gemTier: `Uncut Gem Tier ${targetTier}`,
      unlockLevel: unlock.level,
      isFinal: true,
      primary: {
        name: targetSkill.name,
        tier: targetTier,
        icon: targetSkill.icon || "",
        compatPct: 100,
        sameWeapon: true,
        sameElement: true,
        why: `Desbloqueio de ${targetSkill.name}! Transfira diretamente as gemas de suporte e mantenha a mesma arma (${profile.weaponClass}). Respec opcional mínimo (~3–6 nós baratos) apenas quando fizer o Crit Swap no Ato 4–5.`,
      },
      alternative: null,
      companion:
        targetSkill.name === "Ice Shot"
          ? "Sequência até o Endgame: Freezing Mark (Nv 22 · T7) → Combat Frenzy & Projected Mirage (Nv 26 · T8) → Ice-Tipped Arrows (Nv 31 · T9) → Crit Swap + Weapon Swap (Nv 55–77)."
          : profile.secondarySkill
          ? `Combine com ${profile.secondarySkill.name} (Tier ${profile.secondarySkill.tier} · Nv ${getTierUnlock(profile.secondarySkill.tier).level})${profile.spiritSkill ? " e " + profile.spiritSkill.name : ""}.`
          : null,
      reusableSupports: (mainSupports?.recommended || []).slice(0, 5).map((s) => s.name),
      respecCost: "0–4 nós (respec barato)",
    });

    // Multi-layer campaign progression (Armour, Resistances, Runes, Flasks, Crit Swap)
    const campaignLayers = [
      {
        phase: "Camada 1 · Ato 1 (Nv 1–15)",
        focus: "Velocidade & Salto de Arma Inicial",
        respecBudget: "0 nós (permanente)",
        weaponTip: weaponProgression.isCaster
          ? "Procure Varinha/Foco com +1 Spell Skills e Cast Speed nos vendors."
          : `Saltos críticos de base: ${weaponProgression.breakpoints.filter((b) => b.lvl <= 15).map((b) => `${b.name} (Nv ${b.lvl}${b.jumpPct ? ", +" + b.jumpPct + "%" : ""})`).join(" → ")}.`,
        gearAndDefense: "Priorize Botas com 10%–15% Movement Speed, Cold Resistance (40%+) para o chefe final do Ato 1 (Count Geonor) e anéis com Flat Damage to Attacks / Life.",
        runesAndCraft: "Encaixe Iron Runes (+20% Physical Damage local cada) na arma assim que pegar uma base com 2 sockets (ou faça Salvage em itens com socket para Artificer's Orbs!).",
      },
      {
        phase: "Camada 2 · Ato 2 (Nv 16–30)",
        focus: "Consolidação da Skill Principal + Spirit",
        respecBudget: "0–2 nós (opcional)",
        weaponTip: weaponProgression.isCaster
          ? "Upgrade para +2 Spell Skills + % Elemental Damage."
          : `Saltos de base no Ato 2: ${weaponProgression.breakpoints.filter((b) => b.lvl >= 16 && b.lvl <= 30).map((b) => `${b.name} (Nv ${b.lvl}${b.jumpPct > 0 ? ", +" + b.jumpPct + "%" : ""})`).join(" → ") || "Atualize para a maior base rara do ato"}.`,
        gearAndDefense: `Mire em 45%–60% Lightning/Fire Resistance, Life em Peitoral/Elmo/Anéis e garanta Spirit suficiente (quest + Peitoral/Amuleto) para manter ${profile.spiritSkill ? profile.spiritSkill.name : "seus buffs de Spirit"} + Wind Dancer ativos.`,
        runesAndCraft: "Use Transmutation + Augmentation + Essence de Físico/Cold em bases brancas de salto (+25%+) encontradas no chão ou no vendor.",
      },
      {
        phase: "Camada 3 · Ato 3 (Nv 31–44)",
        focus: "Maior Salto de DPS Base da Campanha",
        respecBudget: "0–3 nós (se trocar de elemento)",
        weaponTip: weaponProgression.isCaster
          ? "Varinha/Foco Nv 33+ com +2/+3 Spell Skills e Mana Regen."
          : `Salto massivo no Ato 3: ${weaponProgression.breakpoints.filter((b) => b.lvl >= 31 && b.lvl <= 44).map((b) => `${b.name} (Nv ${b.lvl}${b.jumpPct > 0 ? ", +" + b.jumpPct + "%" : ""})`).join(" → ") || "Upgrade de base do Ato 3"}!`,
        gearAndDefense: `Comece a migrar peças para sua camada defensiva final (${profile.defenseLayer}), suba Resistências Elementais para 60%–70% e mantenha Frascos de Vida/Mana no tier do seu nível.`,
        runesAndCraft: "Atenção às bases armadilha do Ato 3 (ex.: pule Cultist Bow Nv 33 se sua build for Cold/Lightning!).",
      },
      {
        phase: "Camada 4 · Ato 4–5 (Nv 45–62) · Crit Swap",
        focus: "Transição para Crítico & Bases de Alto Tier",
        respecBudget: "~4–8 nós (respec barato de alto retorno!)",
        weaponTip: weaponProgression.isCaster
          ? "Varinha +3/+4 Spell Skills + Spell Crit Chance."
          : `Bases-chave Ato 4–5: ${weaponProgression.breakpoints.filter((b) => b.lvl >= 45 && b.lvl <= 62).map((b) => `${b.name} (Nv ${b.lvl}${b.jumpPct > 0 ? ", +" + b.jumpPct + "%" : ""})`).join(" → ")}.`,
        gearAndDefense: "Aqui compensa gastar um pouco de ouro no The Hooded One para trocar ~4–8 nós temporários de dano flat/inicial por clusters de Crítico + Cold Penetration + Subterfuge Mask (Elmo EV/ES).",
        runesAndCraft: "Troque Iron Runes por Soul Cores/Runas de Crit ou Elemental apenas se o DPS da arma já tiver % Physical alto.",
      },
      {
        phase: "Camada 5 · Ato 6 & Mapas (Nv 63–80+)",
        focus: "Cap de Resistências + Weapon Swap Endgame",
        respecBudget: "Ajuste fino (≤ 5 nós)",
        weaponTip: weaponProgression.isCaster
          ? "Bases Endgame Lv 75+ com +4/+5 Skills."
          : `Bases Endgame: ${weaponProgression.breakpoints.filter((b) => b.lvl >= 63).map((b) => `${b.name} (Nv ${b.lvl}${b.jumpPct > 0 ? ", +" + b.jumpPct + "%" : ""})`).join(" → ")}.`,
        gearAndDefense: `Feche 75% todas Resistências Elementais + Chaos Resistance positiva, Botas 30%–35% Movement Speed e configure Weapon Swap (Clear Bow no Set I + High-DPS Crit Bow no Set II para Snipe!).`,
        runesAndCraft: "Complete 4º/5º socket (Greater/Perfect Jeweller's Orb) primeiro na skill de Boss (Snipe) e na skill principal (Ice Shot).",
      },
    ];

    // Low-cost Respec Guidelines
    const earlyTreeSafe = [];
    const earlyTreeCheapSwap = [];

    if (profile.weaponClass === "Bow") {
      earlyTreeSafe.push(
        "Núcleo permanente (0 ouro de respec): Honed Instincts, Clean Shot, Master Fletching, Precision Salvo, Catlike Agility e Escape Velocity — funcionam com qualquer skill de Arco do Nv 1 ao 100.",
        "Dano Elemental genérico (Attack Elemental Damage) escala Lightning Arrow, Freezing Salvo e Ice Shot igualmente.",
        "Respeite os saltos de base de Arco (+25%+: Shortbow Nv 5 → Warden Nv 11 → Recurve Nv 16 → Zealot Nv 39) — um Arco novo dá mais DPS do que 15 pontos na árvore!"
      );
      earlyTreeCheapSwap.push(
        "Respec barato inteligente (~4–8 nós no Nv 48–60): Pegue nós baratos de Attack Speed / Accuracy / Dano inicial para acelerar Atos 1–3 e só devolva esses 4–8 pontos no The Hooded One quando tiver Visceral Quiver + Arco com Local Crit para ativar Crítico!",
        "Evite desperdiçar ouro em 20+ pontos fora de rota (ex.: descer para Armour ou ir para nós exclusivos de Lightning/Shock se o alvo for Ice Shot Cold).",
        "Guarde Greater Jeweller's Orbs para a skill principal (Ice Shot) e o boss killer (Snipe)."
      );
    } else if (profile.isSpell) {
      earlyTreeSafe.push(
        "Núcleo permanente: Spell Damage, Cast Speed, Mana Regen e Energy Shield servem do Ato 1 ao Endgame.",
        "Atualize Varinha/Foco sempre que subir o tier de +Level to Spell Skills."
      );
      earlyTreeCheapSwap.push(
        "Respec barato (~4–8 nós): Troque nós de Mana/Vida iniciais por Crítico ou Chaos Inoculation apenas quando fechar alto ES no Nv 65+.",
        "Evite gastar muitos pontos em nós travados de um único elemento antes da transição final."
      );
    } else {
      earlyTreeSafe.push(
        `Núcleo permanente: ${profile.weaponClass}, Physical/Melee Damage, Area/Slam, Armour e Maximum Life.`,
        "Troque de Maça/Arma a cada salto de +25%+ DPS base (Oak Greathammer Nv 4 → Forge Maul Nv 11 → Studded Nv 16 → Temple Maul Nv 28 → Giant Maul Nv 61)."
      );
      earlyTreeCheapSwap.push(
        "Respec barato (~4–6 nós): Pegue nós de Accuracy/Velocidade iniciais para suavizar o Ato 1–2 e devolva quando pegar Resolute Technique ou Aftershock/Slam pesado.",
        "Não pegue habilidades/nós de Escudo se o plano for Maça 2H."
      );
    }

    const patch10Note =
      targetSkill.name === "Ice Shot"
        ? "Confirmado na 1.0 para Ranger: a Ice Shot libera cedo no Nível 14 (Uncut Skill Gem Tier 5 · final do Ato 1 / início do Ato 2)! Abaixo você tem as camadas completas de leveling (ponte Nv 1–13 → Ice Shot no Nv 14 → saltos de Arco +10%/+15%/+25%+ → Armaduras/Runas e Crit Swap barato) até o Endgame."
        : targetTier >= 9
        ? `${targetSkill.name} desbloqueia no Tier ${targetTier} (~Nível ${unlock.level} · ${unlock.act}). A trilha abaixo combina skills da mesma arma, saltos de base de arma (+10%/+15%/+25%+ DPS) e um respec barato (~4–8 nós no máximo) para você manter alto DPS em todos os atos.`
        : `${targetSkill.name} libera no Tier ${targetTier} (~Nível ${unlock.level} · ${unlock.act}). Combine as camadas de habilidades, saltos de base de arma e marcos de resistência/runas abaixo para subir rápido gastando o mínimo de ouro.`;

    return {
      unlockInfo: { tier: targetTier, level: unlock.level, act: unlock.act, patch10Note },
      needsTransition: targetTier > 1,
      stages,
      weaponProgression,
      campaignLayers,
      zeroRespecRules: {
        earlyTreeSafe,
        earlyTreeAvoid: earlyTreeCheapSwap,
        hoodedOneTip:
          "Estratégia de Ouro (The Hooded One): Não tenha medo de dar respec em 4–8 pontos baratos no Ato 4–5 (ex.: Crit Swap) — custa pouco ouro e faz você upar os Atos 1–3 muito mais rápido do que travar a árvore desde o início!",
      },
    };
  }

  /**
   * Builds a complete secondary, utility, mark/curse, mobility, and extra Spirit skill kit
   * with official 1.0 support gems, icons, unlock tiers, and rotation usage.
   */
  function buildAuxiliarySkills(dataset, profile) {
    const skillByName = new Map();
    for (const s of dataset.skills) {
      if (!skillByName.has(s.name)) skillByName.set(s.name, s);
    }
    const supByName = new Map();
    for (const g of dataset.supports) {
      if (!supByName.has(g.name)) supByName.set(g.name, g);
      const base = g.name.replace(/\s+(I|II|III)$/i, "").trim();
      if (!supByName.has(base)) supByName.set(base, g);
    }

    const usedIds = new Set(
      [profile.skill && profile.skill.id, profile.secondarySkill && profile.secondarySkill.id, profile.spiritSkill && profile.spiritSkill.id].filter(Boolean)
    );

    const resolveSupport = (name, why) => {
      const g = supByName.get(name) || supByName.get(name.replace(/\s+(I|II|III)$/i, "").trim());
      if (!g) return null;
      return {
        id: g.id,
        name: g.name,
        tier: g.tier || 1,
        cost: g.cost || 100,
        icon: g.icon || "",
        stats: (g.stats || []).slice(0, 2),
        why,
      };
    };

    const makeEntry = (skillName, role, whenToUse, curatedSupports = []) => {
      const sk = skillByName.get(skillName);
      if (!sk || usedIds.has(sk.id)) return null;
      usedIds.add(sk.id);
      const unlock = getTierUnlock(sk.tier);
      let supports = curatedSupports.map(([nm, why]) => resolveSupport(nm, why)).filter(Boolean);
      if (curatedSupports.length === 0 && supports.length < 3) {
        const auto = evaluateSupports(dataset, profile, sk).recommended.filter(
          (a) => !a.lineage && !String(a.name || "").includes("[DNT]")
        );
        for (const a of auto) {
          if (supports.length >= 4) break;
          if (!supports.some((x) => x.name === a.name)) {
            supports.push({
              id: a.id,
              name: a.name,
              tier: a.tier,
              cost: a.cost,
              icon: a.icon || "",
              stats: (a.stats || []).slice(0, 2),
              why: a.why,
            });
          }
        }
      }
      return {
        id: sk.id,
        name: sk.name,
        gemType: sk.gemType,
        role,
        tier: sk.tier || 1,
        unlockLevel: unlock.level,
        act: unlock.act,
        icon: sk.icon || "",
        whenToUse,
        supports,
      };
    };

    const kit = [];
    const mainName = profile.skill.name;
    const isBow = profile.weaponClass === "Bow";
    const isMace = profile.weaponClass === "Two Hand Mace" || profile.weaponClass === "One Hand Mace";
    const isCold = profile.primaryElement === "cold";
    const isLight = profile.primaryElement === "lightning";
    const isFire = profile.primaryElement === "fire";
    const hasES = profile.defenseLayer.includes("ES");
    const hasEV = profile.defenseLayer.includes("EV");
    const hasAR = profile.defenseLayer.includes("AR");

    const add = (entry) => {
      if (entry) kit.push(entry);
    };

    // 1. Mark / Curse / Boss Debuff
    if (isBow && isCold) {
      add(
        makeEntry(
          "Freezing Mark",
          "Marca · Boss & Raros",
          "Aplique no chefe/raro antes de congelar — ativa Bullseye (+10 Critical Weakness na Deadeye) e amplifica o burst do Snipe.",
          [
            ["Mark for Death II", "Marca o alvo para receber dano amplificado e facilita o burst em chefes."],
            ["Eternal Mark", "Evita ter que reaplicar a marca toda hora em lutas longas de chefe."],
            ["Prolonged Duration II", "Mantém a marca ativa por toda a janela de Freeze e Snipe."],
            ["Charged Mark", "Gera cargas adicionais ao consumir ou detonar o alvo marcado."],
          ]
        )
      );
    } else if (isBow && isLight) {
      add(
        makeEntry(
          "Voltaic Mark",
          "Marca · Shock & Boss",
          "Aplique no chefe para aumentar efeito de Shock e ativar explosões de raio ao abater alvos marcados.",
          [
            ["Mark for Death II", "Amplifica o dano recebido pelo chefe durante o combo de Lightning Rod."],
            ["Eternal Mark", "Mantém a marca persistente durante lutas de endgame."],
            ["Prolonged Duration II", "Estende a janela de debuff sem interromper sua rotação."],
            ["Charged Mark", "Reforça a geração de cargas em alvos marcados."],
          ]
        )
      );
    } else if (isBow) {
      add(
        makeEntry(
          "Sniper's Mark",
          "Marca · Crítico & Frenzy",
          "Aplique em chefes/raros para disparar multiplicador crítico e gerar Frenzy Charges no crítico.",
          [
            ["Mark for Death II", "Aumenta o dano sofrido pelo alvo marcado."],
            ["Eternal Mark", "Mantém a marca estável em encontros prolongados."],
            ["Prolonged Duration II", "Mais tempo útil entre reaplicações."],
          ]
        )
      );
    } else if (profile.isSpell && (isCold || isLight || isFire)) {
      add(
        makeEntry(
          "Elemental Weakness",
          "Maldição · Penetração",
          "Reduz as resistências elementais do chefe — maior multiplicador de dano efetivo contra Pinnacle Bosses.",
          [
            ["Heightened Curse", "Aumenta a potência da redução de resistência elemental."],
            ["Focused Curse", "Acelera a ativação da maldição no chão para não perder tempo em chefes móveis."],
            ["Prolonged Duration II", "Mantém o chefe amaldiçoado enquanto você spamma sua magia."],
            ["Cursed Ground", "Mantém uma zona contínua de maldição sob chefes estacionários."],
          ]
        )
      );
    }

    // 2. Utility / Combo / Burst / Mobility Active Skills
    if (isBow) {
      if (isCold || mainName === "Tornado Shot") {
        add(
          makeEntry(
            "Escape Shot",
            "Mobilidade & Freeze Instantâneo",
            "Pula para trás congelando inimigos que encostarem — seu botão de emergência em mapas juiced e Ato 1–6.",
            [
              ["Deep Freeze", "Estende drasticamente a duração do Freeze defensivo."],
              ["Freeze", "Aumenta o Freeze buildup para travar raros no primeiro salto."],
              ["Cold Exposure", "Aplica Exposure de Gelo enquanto você recua, preparando o contra-ataque."],
              ["Rapid Attacks II", "Torna o salto defensivo mais rápido e responsivo."],
            ]
          )
        );
        add(
          makeEntry(
            "Ice-Tipped Arrows",
            "Combo · Estilhaços de Gelo",
            "Carrega suas próximas flechas com fragmentos de gelo extras — excelente antes de abrir packs densos ou chefes.",
            [
              ["Second Wind II", "Permite acumular cargas extras da skill para janelas de burst."],
              ["Cooldown Recovery II", "Deixa o buff disponível com muito mais frequência."],
              ["Elemental Armament II", "Amplifica o dano elemental direto das flechas fortalecidas."],
              ["Longshot II", "Escala o dano dos estilhaços à distância."],
            ]
          )
        );
        add(
          makeEntry(
            "Barrage",
            "Combo · Repetição de Projéteis",
            "Repete o seu próximo ataque de Arco (e consome Frenzy Charges para repetições extras) — explode chefes junto com Ice Shot ou Tornado Shot.",
            [
              ["Second Wind II", "Mais usos de Barrage em sequência durante fases de chefe."],
              ["Cooldown Recovery II", "Reduz o tempo de recarga para encaixar em toda rotação."],
              ["Perpetual Charge", "Chance de não consumir Frenzy Charges ao ativar o Barrage."],
              ["Prolonged Duration II", "Mais folga para soltar o disparo fortalecido no timing certo."],
            ]
          )
        );
      } else if (isLight) {
        add(
          makeEntry(
            "Electrocuting Arrow",
            "Controle · Electrocute em Chefes",
            "Dispare no chefe para acumular Electrocute e travar o boss por vários segundos enquanto Lightning Rod derrete a barra de vida.",
            [
              ["Prolonged Electrocution", "Prolonga o tempo em que o chefe fica eletrocutado/paralisado."],
              ["Lightning Attunement", "Aumenta o dano de Raio para atingir o limiar de Electrocute mais rápido."],
              ["Elemental Armament II", "Escala o hit elemental da flecha."],
              ["Rapid Attacks II", "Disparo rápido sem quebrar o ritmo do combo."],
            ]
          )
        );
        add(
          makeEntry(
            "Barrage",
            "Combo · Explosão de Lightning Rod",
            "Ative antes de disparar Lightning Arrow sobre os Lightning Rods para multiplicar as detonações em cadeia.",
            [
              ["Second Wind II", "Mais cargas de Barrage em chefes."],
              ["Cooldown Recovery II", "Recarga rápida para repetir o burst."],
              ["Perpetual Charge", "Chance de preservar Frenzy Charges ao disparar o burst."],
            ]
          )
        );
      }
    } else if (profile.isSpell) {
      add(
        makeEntry(
          "Mana Tempest",
          "Combo · Burst de Dano Elemental",
          "Plante no chão durante fases de DPS em chefes para ganhar dano extra de Raio e Split nos projéteis.",
          [
            ["Efficiency II", "Reduz o alto custo contínuo de Mana enquanto a tempestade está ativa."],
            ["Magnified Area II", "Aumenta o círculo seguro para você se reposicionar sem sair do buff."],
            ["Cooldown Recovery II", "Reduz o cooldown entre janelas de burst."],
          ]
        )
      );
      add(
        makeEntry(
          "Flame Wall",
          "Combo · Flat Fire nos Projéteis",
          "Coloque na sua frente para que todos os projéteis (Spark, Frostbolt, etc.) atravessem a parede e ganhem dano flat extra.",
          [
            ["Prolonged Duration II", "Mantém a parede ativa por mais tempo com menos casts."],
            ["Magnified Area II", "Parede mais larga para cobrir toda a tela."],
            ["Rapid Casting II", "Cast quase instantâneo sem travar sua rotação."],
          ]
        )
      );
      add(
        makeEntry(
          "Blink",
          "Mobilidade · Esquiva Instantânea",
          "Substitui o Dodge Roll por teleporte instantâneo (requer Spirit) — essencial para atravessar ataques de chefes sem tomar hit.",
          [
            ["Second Wind II", "Garante duas cargas de teleporte seguidas em emergências."],
            ["Cooldown Recovery II", "Recupera o Blink muito mais rápido durante o mapa."],
            ["Clarity II", "Regeneração extra de Mana passiva ligada à reserva de Spirit."],
          ]
        )
      );
    } else if (isMace) {
      add(
        makeEntry(
          "Seismic Cry",
          "Warcry · Empower & Aftershock",
          "Grite antes do Sunder ou Hammer of the Gods para garantir Aftershock dobrado e empurrar inimigos próximos.",
          [
            ["Cooldown Recovery II", "Reduz o cooldown do grito para fortalecer quase todo Slam."],
            ["Enraged Warcry II", "Consome Rage para dar ainda mais multiplicador ao próximo Slam."],
            ["Raging Cry", "Gera Rage instantâneo ao gritar perto de inimigos/chefes."],
            ["Second Wind II", "Permite encadear warcries em sequência."],
          ]
        )
      );
      add(
        makeEntry(
          "Infernal Cry",
          "Warcry · Dano Extra de Fogo",
          "Fortalece seu próximo Slam com dano extra de Fogo e explode inimigos mortos para acelerar muito o clear.",
          [
            ["Cooldown Recovery II", "Mantém o grito disponível em praticamente todo pack/boss."],
            ["Enraged Warcry II", "Converte Rage em burst adicional no chefe."],
            ["Raging Cry", "Mantém o Rage sempre cheio em lutas."],
            ["Corrupting Cry II", "Adiciona Corrupted Blood contínuo ao gritar em packs."],
          ]
        )
      );
      add(
        makeEntry(
          "Leap Slam",
          "Mobilidade & Stun Priming",
          "Pula por cima de obstáculos e prepara Heavy Stun em packs — excelente mobilidade para Warrior 2H.",
          [
            ["Rapid Attacks II", "Remove a lentidão do salto com Maça 2H."],
            ["Magnified Area II", "Atinge um raio maior ao aterrissar."],
            ["Maim", "Reduz a velocidade dos inimigos atingidos."],
          ]
        )
      );
    }

    // 3. Extra Spirit Buffs (Defense, Charges, Sustain, Meta Triggers)
    if (hasEV) {
      add(
        makeEntry(
          "Wind Dancer",
          "Spirit · Defesa & Evasão (30 Spirit)",
          "Mantenha sempre ativo! Acumula stacks de % More Evasion e dispara uma explosão defensiva se algum inimigo acertar você.",
          [
            ["Blinding Potency", "Cega atacantes próximos, reduzindo ainda mais a chance de acerto deles."],
            ["Pin", "Prende inimigos que encostarem em você durante o contra-ataque."],
            ["Maim", "Desacelera inimigos atingidos pela explosão."],
            ["Cannibalism II", "Recupera vida ao abater inimigos (ótimo sustain de mapa)."],
          ]
        )
      );
    }
    if (hasEV && hasES) {
      add(
        makeEntry(
          "Ghost Dance",
          "Spirit · Recuperação EV/ES (30 Spirit)",
          "Uma das melhores defesas da 1.0 para EV/ES: recupera Energy Shield baseado na sua Evasão sempre que você toma um golpe!",
          [
            ["Vitality II", "Adiciona regeneração passiva de vida enquanto Ghost Dance está ativo."],
            ["Herbalism II", "Aumenta a recuperação dos seus Frascos de Vida."],
            ["Clarity II", "Suaviza a regeneração de Mana sem ocupar outro slot de Spirit."],
          ]
        )
      );
    }
    if (isBow && (isCold || isLight || mainName === "Tornado Shot")) {
      add(
        makeEntry(
          "Combat Frenzy",
          "Spirit · Geração de Frenzy (30 Spirit)",
          "Gera Frenzy Charges automaticamente ao aplicar Freeze, Electrocute ou Pin — combustível para Barrage e escalonamento da Deadeye!",
          [
            ["Charge Profusion II", "Chance de gerar o dobro de Frenzy Charges a cada proc!"],
            ["Precision II", "Aumenta sua Accuracy Rating sem precisar sacrificar sufixo no gear."],
            ["Clarity II", "Regeneração de Mana extra enquanto o buff estiver ativo."],
          ]
        )
      );
      add(
        makeEntry(
          "Projected Mirage",
          "Spirit · Cópia de Arco (60 Spirit)",
          "Espírito de Tier 8 (Nv 26) que dispara cópias da sua skill equipada ao rolar/atacar — excelente multiplicador de Clear/DPS quando sobrar Spirit.",
          [
            ["Elemental Armament II", "Aumenta o dano elemental disparado pela miragem."],
            ["Longshot II", "Amplifica os projéteis à distância da miragem."],
            isLight
              ? ["Lightning Attunement", "Adiciona dano extra de Raio aos tiros da cópia."]
              : ["Cold Attunement", "Adiciona dano extra de Gelo aos tiros da cópia."],
          ]
        )
      );
    }
    if (profile.isSpell) {
      add(
        makeEntry(
          "Cast on Elemental Ailment",
          "Spirit · Trigger Automático (60 Spirit)",
          "Dispara automaticamente uma magia ligada (ex.: Conduit, Ball Lightning ou Comet) sempre que você aplica Shock/Freeze!",
          [
            ["Boundless Energy II", "Gera muito mais Energia por Shock/Freeze para disparar com alta frequência."],
            ["Energy Retention", "Preserva parte da Energia após cada disparo automático."],
            ["Elemental Penetration", "Faz a magia disparada ignorar resistências do chefe."],
          ]
        )
      );
      add(
        makeEntry(
          "Archmage",
          "Spirit · Escalonamento de Mana (100 Spirit)",
          "Converte sua Mana máxima em enorme dano extra de Raio para todas as magias — o maior spike de endgame para Stormweaver.",
          [
            ["Clarity II", "Aumenta a regeneração de Mana para sustentar o custo extra do Archmage."],
            ["Vitality II", "Regeneração de vida constante com baixo custo adicional."],
          ]
        )
      );
    }
    if (hasAR && isMace) {
      add(
        makeEntry(
          "Scavenged Plating",
          "Spirit · Mais Armour (30 Spirit)",
          "Ganha stacks de More Armour ao quebrar armadura dos inimigos — sinergia natural com Sunder e Warrior.",
          [
            ["Vitality II", "Adiciona regeneração de Vida constante."],
            ["Cannibalism II", "Recupera Vida ao abater inimigos em mapas."],
            ["Herbalism II", "Potencializa frascos de vida em lutas difíceis."],
          ]
        )
      );
      add(
        makeEntry(
          "Herald of Ash",
          "Spirit · Overkill Clear (30 Spirit)",
          "Incendeia inimigos próximos baseado no dano excedente (Overkill) dos seus Slams pesados — limpa a tela toda!",
          [
            ["Magnified Area II", "Expande o raio das explosões de Overkill."],
            ["Elemental Armament II", "Amplifica o dano elemental das explosões de fogo."],
            ["Precision II", "Ajuda a fechar a Accuracy se não estiver usando Resolute Technique."],
          ]
        )
      );
      add(
        makeEntry(
          "Time of Need",
          "Spirit · Cura & Cleanse (30 Spirit)",
          "Remove maldições/ailments e restaura Vida periodicamente — salva vidas em mapas com Curse e Elemental Weakness.",
          [
            ["Cooldown Recovery II", "Faz o cleanse e a cura ativarem com mais frequência."],
            ["Vitality II", "Reforça a regeneração contínua."],
            ["Herbalism II", "Potencializa a recuperação dos frascos de vida."],
          ]
        )
      );
    }

    // Generic fallback for any other weapon/class combination (Crossbow, Quarterstaff, Spear, Minions, etc.)
    if (kit.length < 3) {
      if (profile.isAttack) {
        add(makeEntry("Sniper's Mark", "Marca · Boss Debuff", "Aplique em chefes para ampliar o dano crítico e gerar cargas.", [["Mark for Death II", "Aumenta dano sofrido pelo alvo."], ["Prolonged Duration II", "Mais duração da marca."]]));
      } else {
        add(makeEntry("Elemental Weakness", "Maldição · Boss Debuff", "Reduz resistências do chefe.", [["Heightened Curse", "Mais redução de resistência."], ["Prolonged Duration II", "Mais duração."]]));
      }
      if (hasEV) add(makeEntry("Wind Dancer", "Spirit · Defesa", "Aumenta Evasão e protege contra ataques corpo-a-corpo.", [["Blinding Potency", "Cega atacantes."], ["Cannibalism II", "Recupera vida ao abater."]]));
      if (hasES) add(makeEntry("Convalescence", "Spirit · Recuperação ES", "Ative para forçar recarga imediata do Energy Shield em emergências.", [["Cooldown Recovery II", "Recarga mais rápida."], ["Second Wind II", "Uso extra em chefes."]]));
      add(makeEntry("Overwhelming Presence", "Spirit · Stun & Ailment", "Reduz o limiar de Stun e Ailment dos inimigos próximos.", [["Clarity II", "Melhora sustain de Mana."], ["Vitality II", "Regeneração extra de Vida."]]));
    }

    return kit.slice(0, 8);
  }

  /**
   * Builds Act-by-Act best base progression (Act 1 -> Endgame) for Weapon, Body Armour,
   * Helmet, Gloves, Boots, Off-hand (Quiver/Focus/Shield), and Accessories (Ring/Amulet/Belt)
   * using real 1.0 Lv 1-80 dataset items and official icons.
   */
  function buildActGearProgression(dataset, profile, weaponProgression) {
    const bases = dataset.bases || {};
    const acts = [
      { id: "act1", label: "Ato 1", lvlRange: "Nv 1–15", minLvl: 1, maxLvl: 15, msTarget: "10–15% MS", resTarget: "Cold Res 40%+ (Count Geonor)" },
      { id: "act2", label: "Ato 2", lvlRange: "Nv 16–30", minLvl: 16, maxLvl: 30, msTarget: "15–20% MS", resTarget: "Lightning/Fire Res 45–60%" },
      { id: "act3", label: "Ato 3", lvlRange: "Nv 31–44", minLvl: 31, maxLvl: 44, msTarget: "20–25% MS", resTarget: "Resistências 60–70% · +Spirit" },
      { id: "act4", label: "Ato 4", lvlRange: "Nv 45–56", minLvl: 45, maxLvl: 56, msTarget: "25% MS", resTarget: "Resistências 70%+ · Crit Swap" },
      { id: "act56", label: "Ato 5–6", lvlRange: "Nv 57–67", minLvl: 57, maxLvl: 67, msTarget: "25–30% MS", resTarget: "Cap 75% Ele Res + Chaos Res > 0%" },
      { id: "endgame", label: "Endgame", lvlRange: "Nv 68–80+", minLvl: 68, maxLvl: 99, msTarget: "30–35% MS", resTarget: "75% All Ele Res + 40%+ Chaos Res" },
    ];

    const defScore = (b) => (b.ar || 0) + (b.ev || 0) + (b.es || 0) * 3;
    const fmtDef = (b) => {
      const p = [];
      if (b.ar) p.push(`AR ${b.ar}`);
      if (b.ev) p.push(`EV ${b.ev}`);
      if (b.es) p.push(`ES ${b.es}`);
      return p.join(" / ");
    };

    const byName = (cls) => {
      const m = new Map();
      for (const x of bases[cls] || []) {
        if (!m.has(x.name)) m.set(x.name, x);
      }
      return m;
    };
    const ringMap = byName("Ring");
    const amuMap = byName("Amulet");
    const beltMap = byName("Belt");
    const quiverMap = byName("Quiver");

    const pickByName = (map, names, why) => {
      for (const nm of names) {
        const it = map.get(nm);
        if (it) {
          return {
            name: it.name,
            lvl: it.lvl || 1,
            icon: it.icon || "",
            stat: (it.imp && it.imp[0]) ? it.imp[0] : "",
            why,
          };
        }
      }
      return null;
    };

    // Armour slot picker by Act
    const pickArmourForAct = (slotName, act, prevScore) => {
      const list = (bases[slotName] || []).filter((b) => !b.forged);
      const exact = list.filter((b) => b.defType === profile.defenseLayer);
      const pool = exact.length ? exact : list;
      if (!pool.length) return null;

      let inAct = pool.filter((b) => b.lvl >= act.minLvl && b.lvl <= act.maxLvl);
      let carried = false;
      if (!inAct.length) {
        inAct = pool.filter((b) => b.lvl <= act.maxLvl);
        carried = true;
      }
      if (!inAct.length) inAct = pool;

      // Sort by highest defense score, preferring impactful implicits in Endgame
      inAct.sort((a, b) => {
        const bonusA = act.id === "endgame" && a.imp && a.imp.length ? 30 : 0;
        const bonusB = act.id === "endgame" && b.imp && b.imp.length ? 30 : 0;
        return defScore(b) + bonusB - (defScore(a) + bonusA) || b.lvl - a.lvl;
      });
      const best = inAct[0];
      // Also find an optional runner-up with a distinct implicit in Endgame (e.g. Falconer's Jacket / Assassin Garb)
      let alt = null;
      if (act.id === "endgame") {
        const pureTop = [...inAct].sort((a, b) => defScore(b) - defScore(a))[0];
        if (pureTop && pureTop.name !== best.name) alt = pureTop;
      }

      const sc = defScore(best);
      const jumpPct = !carried && prevScore > 0 ? Math.round(((sc - prevScore) / prevScore) * 100) : 0;
      let why = carried ? "Mantenha do ato anterior (sem novo salto de base neste ato)." : `${fmtDef(best)}`;
      if (slotName === "Helmet" && profile.defenseLayer === "EV/ES" && !carried) {
        why += " · Sinergia Subterfuge Mask (+EV por ES do Elmo)";
      } else if (slotName === "Boots") {
        why += ` · Busque ${act.msTarget}`;
      } else if (best.imp && best.imp.length) {
        why += ` · ${best.imp[0]}`;
      }
      return {
        slot: slotName,
        name: best.name,
        lvl: best.lvl,
        icon: best.icon || "",
        defText: fmtDef(best),
        score: sc,
        jumpPct,
        carried,
        altName: alt ? alt.name : "",
        altDef: alt ? fmtDef(alt) : "",
        why,
      };
    };

    // Off-hand class determination
    const isTwoHand = ["Two Hand Mace", "Two Hand Sword", "Two Hand Axe", "Crossbow", "Warstaff", "Staff"].includes(profile.weaponClass);
    const shieldClass =
      profile.defenseLayer === "AR"
        ? "TowerShield"
        : profile.defenseLayer === "AR/ES"
        ? "CrestShield"
        : profile.defenseLayer === "AR/EV"
        ? "Targe"
        : "Buckler";

    const pickOffhandForAct = (act, prevOffScore) => {
      if (profile.weaponClass === "Bow") {
        const qByAct = {
          act1: [["Broadhead Quiver"], "Flat Physical que converte direto para o seu elemento no Ato 1."],
          act2: [["Two-Point Quiver", "Sacral Quiver"], "Accuracy alta para não errar tiros (ou Sacral para Life on Hit)."],
          act3: [["Serrated Quiver", "Two-Point Quiver"], "Segure um bom Two-Point/Broadhead ou migre para Serrated (pule Toxic/Blunt!)."],
          act4: [["Primed Quiver"], "Implícito de Attack Speed — acelera muito o Freeze buildup e DPS!"],
          act56: [["Visceral Quiver", "Volant Quiver"], "Visceral dá Critical Hit Chance implícito (BiS pós-Crit Swap); Volant dá Projectile Speed."],
          endgame: [["Visceral Quiver", "Primed Quiver"], "BiS de Crítico (Visceral) ou Attack Speed (Primed) com +2 Projectile Skills."],
        };
        const [names, why] = qByAct[act.id];
        const q = pickByName(quiverMap, names, why);
        return q ? { ...q, slot: "Quiver", defText: q.stat, jumpPct: 0, score: 0 } : null;
      }
      if (profile.isSpell || profile.weaponClass === "Wand" || profile.weaponClass === "Sceptre") {
        const list = (bases["Focus"] || []).filter((b) => !b.forged);
        let inAct = list.filter((b) => b.lvl >= act.minLvl && b.lvl <= act.maxLvl);
        let carried = false;
        if (!inAct.length) {
          inAct = list.filter((b) => b.lvl <= act.maxLvl);
          carried = true;
        }
        inAct.sort((a, b) => (b.es || 0) - (a.es || 0) || b.lvl - a.lvl);
        const best = inAct[0];
        if (!best) return null;
        const sc = (best.es || 0) * 3;
        const jumpPct = !carried && prevOffScore > 0 ? Math.round(((sc - prevOffScore) / prevOffScore) * 100) : 0;
        return {
          slot: "Focus",
          name: best.name,
          lvl: best.lvl,
          icon: best.icon || "",
          defText: `ES ${best.es}`,
          score: sc,
          jumpPct,
          carried,
          why: `Base de Focus do ${act.label} (ES ${best.es}) — busque +Level to Spell Skills e Spell Damage.`,
        };
      }
      if (!isTwoHand) {
        const list = (bases[shieldClass] || []).filter((b) => !b.forged);
        let inAct = list.filter((b) => b.lvl >= act.minLvl && b.lvl <= act.maxLvl);
        let carried = false;
        if (!inAct.length) {
          inAct = list.filter((b) => b.lvl <= act.maxLvl);
          carried = true;
        }
        inAct.sort((a, b) => defScore(b) - defScore(a) || b.lvl - a.lvl);
        const best = inAct[0];
        if (!best) return null;
        const sc = defScore(best);
        const jumpPct = !carried && prevOffScore > 0 ? Math.round(((sc - prevOffScore) / prevOffScore) * 100) : 0;
        return {
          slot: shieldClass,
          name: best.name,
          lvl: best.lvl,
          icon: best.icon || "",
          defText: `${fmtDef(best)} · Blk ${best.blk}%`,
          score: sc,
          jumpPct,
          carried,
          why: `Melhor escudo ${profile.defenseLayer} do ${act.label} (${best.blk}% Block).`,
        };
      }
      return null;
    };

    const pickAccessoriesForAct = (act) => {
      const isStr = profile.defenseLayer === "AR" || profile.weaponClass.includes("Mace");
      const isInt = profile.isSpell || profile.defenseLayer === "ES";
      const attrAmu = isStr ? "Amber Amulet" : isInt ? "Lapis Amulet" : "Jade Amulet";
      const cfg = {
        act1: {
          ring: isInt
            ? [["Sapphire Ring", "Lazuli Ring"], "Cold Res pro Count Geonor (Ato 1) + Mana base."]
            : [["Sapphire Ring", "Iron Ring"], "Sapphire salva contra Count Geonor (Cold) e Iron Ring dá Flat Phys."],
          amulet: isInt
            ? [["Azure Amulet", "Pearlescent Amulet", attrAmu], "Mana Regen inicial ou All Ele Res (Pearlescent)."]
            : [[attrAmu, "Pearlescent Amulet", "Crimson Amulet"], "Atributo principal para requisitos de gemas ou All Ele Res."],
          belt: isInt
            ? [["Linen Belt", "Wide Belt"], "Recuperação de Mana em frascos (ou Wide Belt no Nv 14)."]
            : [["Rawhide Belt", "Wide Belt"], "Mais recuperação de Vida nos frascos (Wide Belt no Nv 14)."],
        },
        act2: {
          ring: isInt
            ? [["Topaz Ring", "Amethyst Ring"], "Fecha Lightning/Chaos Res no Ato 2."]
            : [["Topaz Ring", "Emerald Ring"], "Lightning Res no Ato 2 ou Emerald (+Accuracy) no Nv 26."],
          amulet: [["Solar Amulet", "Stellar Amulet", "Bloodstone Amulet"], "Solar Amulet (Nv 30) libera +Spirit para auras extras! Stellar (Nv 25) fecha atributos."],
          belt: isStr
            ? [["Plate Belt", "Long Belt"], "Armour extra (Nv 25) ou duração de Charm (Long Belt)."]
            : [["Long Belt", "Wide Belt"], "Estende duração do Charm anti-Freeze/Stun no Ato 2."],
        },
        act3: {
          ring: isInt
            ? [["Pearl Ring", "Prismatic Ring"], "Pearl Ring (Nv 32) dá Cast Speed; Prismatic (Nv 35) fecha todas as resistências."]
            : [["Prismatic Ring", "Two-Stone Ring"], "Prismatic (Nv 35) facilita fechar 70% de Resistências elementais."],
          amulet: [["Solar Amulet", "Stellar Amulet"], "Priorize Solar Amulet (+Spirit) para manter Herald + Wind Dancer + Ghost Dance/Combat Frenzy!"],
          belt: isInt
            ? [["Invoking Belt", "Ornate Belt"], "Invoking Belt (Nv 32) dá Cast Speed + Charm Slot."]
            : isStr
            ? [["Sinew Belt", "Ornate Belt"], "Sinew Belt (Nv 32) dá +STR + Charm Slot."]
            : [["Ornate Belt", "Mail Belt"], "Reduz gasto de cargas de Charm/Flask em mapas densos."],
        },
        act4: {
          ring: [["Prismatic Ring", "Breach Ring", "Amethyst Ring"], "Breach/Prismatic com Flat Elemental/Phys + Life + Resistências."],
          amulet: [["Solar Amulet", "Stellar Amulet"], "Solar (+Spirit) + +Level to Projectile/Spell Skills + Crit."],
          belt: [["Heavy Belt", "Utility Belt", "Double Belt"], "Heavy Belt (Nv 50, Stun Threshold) ou Utility Belt (Nv 54, cura instantânea de frasco)."],
        },
        act56: {
          ring: [["Breach Ring", "Prismatic Ring", "Biostatic Ring"], "Comece a empilhar Chaos Res (Amethyst) ou qualidade 40–50% no Breach Ring."],
          amulet: [["Solar Amulet", "Stellar Amulet"], "+Spirit alto ou +All Attributes com Anoint (Distilled Emotions)."],
          belt: [["Fine Belt", "Heavy Belt", "Utility Belt"], "Fine Belt (Nv 61, recarga passiva de frascos) ou Heavy Belt (Stun Threshold)."],
        },
        endgame: {
          ring: [["Breach Ring", "Prismatic Ring", "Sapphire Ring"], "Breach Ring (qualidade até 40–50% em mods elementais/atributos) ou Prismatic/Biostatic."],
          amulet: [["Solar Amulet", "Stellar Amulet"], "BiS: +Spirit (Solar) ou +All Attrs (Stellar) com +3 Skills e Crit."],
          belt: [["Fine Belt", "Heavy Belt"], "BiS com 2–3 Charm Slots, Life alto, Resistências e Stun/Flasks."],
        },
      }[act.id];

      return [
        pickByName(ringMap, cfg.ring[0], cfg.ring[1]),
        pickByName(amuMap, cfg.amulet[0], cfg.amulet[1]),
        pickByName(beltMap, cfg.belt[0], cfg.belt[1]),
      ].filter(Boolean);
    };

    // Weapon per Act from weaponProgression breakpoints
    const wpList = (weaponProgression && weaponProgression.breakpoints) || [];
    const wClassList = bases[profile.weaponClass] || [];
    const resolveWeaponIcon = (wName) => {
      const exact = wClassList.find((x) => x.name === wName);
      if (exact && exact.icon) return exact.icon;
      const first = wClassList.find((x) => x.icon);
      return first ? first.icon : "";
    };
    const pickWeaponForAct = (act) => {
      const inAct = wpList.filter((w) => w.lvl >= act.minLvl && w.lvl <= act.maxLvl);
      if (inAct.length) {
        const top = inAct[inAct.length - 1];
        const names = inAct.map((x) => `${x.name} (Nv ${x.lvl}${x.jumpPct >= 10 ? `, +${x.jumpPct}%` : ""})`).join(" → ");
        return {
          name: top.name,
          lvl: top.lvl,
          icon: top.icon || resolveWeaponIcon(top.name),
          defText: top.dps ? `DPS ${top.dps}` : top.range || "",
          summary: names,
          jumpPct: top.jumpPct || 0,
        };
      }
      const fallback = [...wpList].filter((w) => w.lvl <= act.maxLvl).pop() || wpList[0];
      return fallback
        ? {
            name: fallback.name,
            lvl: fallback.lvl,
            icon: fallback.icon || resolveWeaponIcon(fallback.name),
            defText: fallback.dps ? `DPS ${fallback.dps}` : fallback.range || "",
            summary: `Mantenha ${fallback.name} (Nv ${fallback.lvl}) até o próximo salto`,
            jumpPct: 0,
          }
        : null;
    };

    const prevScores = { "Body Armour": 0, Helmet: 0, Gloves: 0, Boots: 0, offhand: 0 };
    return acts.map((act) => {
      const weapon = pickWeaponForAct(act);
      const body = pickArmourForAct("Body Armour", act, prevScores["Body Armour"]);
      const helmet = pickArmourForAct("Helmet", act, prevScores.Helmet);
      const gloves = pickArmourForAct("Gloves", act, prevScores.Gloves);
      const boots = pickArmourForAct("Boots", act, prevScores.Boots);
      const offhand = pickOffhandForAct(act, prevScores.offhand);
      const accessories = pickAccessoriesForAct(act);

      if (body && !body.carried) prevScores["Body Armour"] = body.score;
      if (helmet && !helmet.carried) prevScores.Helmet = helmet.score;
      if (gloves && !gloves.carried) prevScores.Gloves = gloves.score;
      if (boots && !boots.carried) prevScores.Boots = boots.score;
      if (offhand && !offhand.carried && offhand.score) prevScores.offhand = offhand.score;

      return {
        id: act.id,
        label: act.label,
        lvlRange: act.lvlRange,
        msTarget: act.msTarget,
        resTarget: act.resTarget,
        weapon,
        armours: [body, helmet, gloves, boots].filter(Boolean),
        offhand,
        accessories,
      };
    });
  }

  /**
   * Master generator: produces full build recommendation + anti-synergy report + tree route + leveling plan.
   */
  function generateBuild(dataset, config) {
    const profile = analyzeBuildProfile(dataset, config);
    const mainSupports = evaluateSupports(dataset, profile, profile.skill);
    const secondarySupports = profile.secondarySkill
      ? evaluateSupports(dataset, profile, profile.secondarySkill)
      : null;
    const spiritSupports = profile.spiritSkill
      ? evaluateSupports(dataset, profile, profile.spiritSkill)
      : null;
    const auxiliarySkills = buildAuxiliarySkills(dataset, profile);
    const equipment = evaluateEquipment(dataset, profile);
    const treePlan = solvePassiveTree(dataset, profile);
    const levelingPlan = buildLevelingPlan(dataset, profile, mainSupports);
    const actGearProgression = buildActGearProgression(dataset, profile, levelingPlan.weaponProgression);

    return {
      profile,
      mainSupports,
      secondarySupports,
      spiritSupports,
      auxiliarySkills,
      equipment,
      actGearProgression,
      treePlan,
      levelingPlan,
    };
  }

  const api = {
    analyzeBuildProfile,
    isSupportCompatible,
    evaluateSupports,
    evaluateEquipment,
    evaluateTreeNode,
    solvePassiveTree,
    buildWeaponProgression,
    buildActGearProgression,
    buildLevelingPlan,
    buildAuxiliarySkills,
    generateBuild,
    getNodeStatsText,
    getTierUnlock,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.PoE2ForgeEngine = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
