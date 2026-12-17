/**
 * PoE 2 Build Forge 1.0 — 7-Pillar Build Health Auditor & Adjustment Engine.
 * Cross-checks an imported NormalizedBuild against the official Patch 1.0 dataset
 * (4,916 passive tree nodes, 291 skills, 583 obtainable 1.0 supports, 1,015 item bases) and
 * PoE2ForgeEngine anti-synergy rules to surface flaws & concrete Before -> After fixes.
 */

(function (globalScope) {
  "use strict";

  const SEV_RANK = { CRÍTICO: 4, ALTO: 3, MÉDIO: 2, INFO: 1, OK: 0 };
  const SEV_PENALTY = { CRÍTICO: 18, ALTO: 9, MÉDIO: 4, INFO: 0, OK: 0 };

  const RENAMED_GEMS_1_0 = {
    "elemental armament iii": {
      now: "Elemental Confluence",
      note: "Na 1.0, Elemental Armament III foi renomeada para Elemental Confluence e bloqueia Ailments Elementais (quebra Freeze/Shock/Ignite). Use Elemental Armament II na skill aplicadora.",
    },
    "martial tempo": {
      now: "Rapid Attacks II",
      note: "Na 1.0, Martial Tempo foi atualizada para Rapid Attacks I/II (Rapid Attacks III foi removida).",
    },
    "arcane tempo": {
      now: "Rapid Casting II",
      note: "Na 1.0, Arcane Tempo foi atualizada para a família Rapid Casting I/II.",
    },
    "scattershot": {
      now: "Multishot II",
      note: "Na 1.0, Scattershot foi renomeada para a família Multishot I/II.",
    },
    "ambush": {
      now: "Find Weakness",
      note: "Na 1.0, Ambush foi renomeada para Find Weakness.",
    },
    "blind": {
      now: "Surprise Attack",
      note: "Na 1.0, Blind I foi renomeada para Surprise Attack (ou Blinding Potency para foco em Blind).",
    },
    "blind i": {
      now: "Surprise Attack",
      note: "Na 1.0, Blind I foi renomeada para Surprise Attack.",
    },
    "rupture": {
      now: "Compound Fracture",
      note: "Na 1.0, Rupture foi renomeada para Compound Fracture.",
    },
    "overcharge": {
      now: "Overamplification",
      note: "Na 1.0, Overcharge foi renomeada para Overamplification.",
    },
    "projectile deceleration": {
      now: "Heavy Projectiles",
      note: "Na 1.0, Projectile Deceleration foi renomeada para Heavy Projectiles.",
    },
    "brutality iii": {
      now: "Pure Brutality",
      note: "Na 1.0, Brutality III foi renomeada para Pure Brutality.",
    },
    "eternal flame iii": {
      now: "Inferno",
      note: "Na 1.0, Eternal Flame III foi renomeada para Inferno.",
    },
    "accelerated growth ii": {
      now: "Malignant Growth",
      note: "Na 1.0, Accelerated Growth II foi renomeada para Malignant Growth.",
    },
  };

  // Official Patch 1.0 (and pre-1.0) retired/unobtainable support gems
  const REMOVED_GEMS_1_0 = {
    "volatility": {
      severity: "CRÍTICO",
      replace: "Elemental Armament II",
      note: "Volatility foi completamente removida na 1.0 e cópias existentes são DELETADAS ao fazer login.",
    },
    "volatile power": {
      severity: "CRÍTICO",
      replace: "Supercritical",
      note: "Volatile Power foi removida junto com a mecânica Volatility na 1.0 e deletada ao logar.",
    },
    "catharsis": {
      severity: "CRÍTICO",
      replace: "Efficiency II",
      note: "Catharsis foi removida na 1.0 (deletada ao fazer login).",
    },
    "cold penetration": {
      severity: "ALTO",
      replace: "Elemental Penetration",
      note: "Cold Penetration não pode mais ser obtida na 1.0 — foi fundida na nova gema Elemental Penetration.",
    },
    "fire penetration": {
      severity: "ALTO",
      replace: "Elemental Penetration",
      note: "Fire Penetration não pode mais ser obtida na 1.0 — foi fundida na nova gema Elemental Penetration.",
    },
    "fire penetration ii": {
      severity: "ALTO",
      replace: "Elemental Penetration",
      note: "Fire Penetration II não pode mais ser obtida na 1.0 — substituída por Elemental Penetration.",
    },
    "lightning penetration": {
      severity: "ALTO",
      replace: "Elemental Penetration",
      note: "Lightning Penetration não pode mais ser obtida na 1.0 — foi fundida na nova gema Elemental Penetration.",
    },
    "bleed i": { severity: "ALTO", replace: "Open Wound II", note: "Bleed I–IV não podem mais ser obtidas na 1.0 (sangramento agora vem de skills nativas/árvore/Open Wound)." },
    "bleed ii": { severity: "ALTO", replace: "Open Wound II", note: "Bleed I–IV não podem mais ser obtidas na 1.0." },
    "bleed iii": { severity: "ALTO", replace: "Open Wound II", note: "Bleed I–IV não podem mais ser obtidas na 1.0." },
    "bleed iv": { severity: "ALTO", replace: "Open Wound II", note: "Bleed I–IV não podem mais ser obtidas na 1.0." },
    "poison i": { severity: "ALTO", replace: "Deadly Poison II", note: "Poison I–III não podem mais ser obtidas na 1.0 (use Deadly Poison I/II ou Escalating Poison)." },
    "poison ii": { severity: "ALTO", replace: "Deadly Poison II", note: "Poison I–III não podem mais ser obtidas na 1.0." },
    "poison iii": { severity: "ALTO", replace: "Deadly Poison II", note: "Poison I–III não podem mais ser obtidas na 1.0." },
    "pin ii": { severity: "ALTO", replace: "Pin", note: "Pin II e Pin III não podem mais ser obtidas na 1.0 — use Pin (Tier I) ou Pinned." },
    "pin iii": { severity: "ALTO", replace: "Pin", note: "Pin II e Pin III não podem mais ser obtidas na 1.0 — use Pin (Tier I) ou Pinned." },
    "pinpoint critical": { severity: "ALTO", replace: "Find Weakness", note: "Pinpoint Critical não pode mais ser obtida na 1.0 — troque por Find Weakness ou Supercritical." },
    "inexorable critical": { severity: "ALTO", replace: "Supercritical", note: "Inexorable Critical não pode mais ser obtida na 1.0." },
    "inexorable critical i": { severity: "ALTO", replace: "Supercritical", note: "Inexorable Critical I/II não podem mais ser obtidas na 1.0." },
    "inexorable critical ii": { severity: "ALTO", replace: "Supercritical", note: "Inexorable Critical I/II não podem mais ser obtidas na 1.0." },
    "avowed inexorable critical": { severity: "ALTO", replace: "Supercritical", note: "Avowed Inexorable Critical não pode mais ser obtida na 1.0." },
    "armour break": { severity: "ALTO", replace: "Break Endurance", note: "Armour Break I–III não podem mais ser obtidas na 1.0 (cópias antigas viraram Break Endurance)." },
    "armour break i": { severity: "ALTO", replace: "Break Endurance", note: "Armour Break I–III não podem mais ser obtidas na 1.0." },
    "armour break ii": { severity: "ALTO", replace: "Break Endurance", note: "Armour Break I–III não podem mais ser obtidas na 1.0." },
    "armour break iii": { severity: "ALTO", replace: "Break Endurance", note: "Armour Break I–III não podem mais ser obtidas na 1.0." },
    "rapid attacks iii": { severity: "ALTO", replace: "Rapid Attacks II", note: "Rapid Attacks III (Frantic Rapid Attacks) não pode mais ser obtida na 1.0 — use Rapid Attacks II." },
    "frantic rapid attacks": { severity: "ALTO", replace: "Rapid Attacks II", note: "Frantic Rapid Attacks (ex-Rapid Attacks III) não pode mais ser obtida na 1.0 — use Rapid Attacks II." },
    "projectile acceleration iii": { severity: "ALTO", replace: "Projectile Acceleration", note: "Projectile Acceleration III (Ballistics) não pode mais ser obtida na 1.0." },
    "ballistics": { severity: "ALTO", replace: "Projectile Acceleration", note: "Ballistics não pode mais ser obtida na 1.0." },
    "alignment i": { severity: "ALTO", replace: "Longshot II", note: "Alignment I–III não podem mais ser obtidas na 1.0." },
    "alignment ii": { severity: "ALTO", replace: "Longshot II", note: "Alignment I–III não podem mais ser obtidas na 1.0." },
    "alignment iii": { severity: "ALTO", replace: "Longshot II", note: "Alignment I–III não podem mais ser obtidas na 1.0." },
    "admixture": { severity: "ALTO", replace: "Elemental Armament II", note: "Admixture não pode mais ser obtida na 1.0." },
    "barbs iii": { severity: "ALTO", replace: "Barbs II", note: "Barbs III não pode mais ser obtida na 1.0." },
    "blindside": { severity: "ALTO", replace: "Surprise Attack", note: "Blindside não pode mais ser obtida na 1.0." },
    "bounty ii": { severity: "ALTO", replace: "Efficiency II", note: "Bounty II não pode mais ser obtida na 1.0." },
    "branching fissures": { severity: "ALTO", replace: "Aftershock II", note: "Branching Fissures I/II não podem mais ser obtidas na 1.0." },
    "branching fissures i": { severity: "ALTO", replace: "Aftershock II", note: "Branching Fissures I/II não podem mais ser obtidas na 1.0." },
    "branching fissures ii": { severity: "ALTO", replace: "Aftershock II", note: "Branching Fissures I/II não podem mais ser obtidas na 1.0." },
    "brutus' brain": { severity: "ALTO", replace: "Minion Mastery", note: "Brutus' Brain não pode mais ser obtida na 1.0." },
    "catha's brilliance": { severity: "ALTO", replace: "Arcane Surge", note: "Catha's Brilliance não pode mais ser obtida na 1.0." },
    "commiserate": { severity: "ALTO", replace: "Swift Affliction II", note: "Commiserate não pode mais ser obtida na 1.0." },
    "crackling barrier": { severity: "ALTO", replace: "Lightning Attunement", note: "Crackling Barrier não pode mais ser obtida na 1.0." },
    "excise": { severity: "ALTO", replace: "Cooldown Recovery II", note: "Excise não pode mais ser obtida na 1.0." },
    "execrate": { severity: "ALTO", replace: "Heightened Curse", note: "Execrate não pode mais ser obtida na 1.0." },
    "incision": { severity: "ALTO", replace: "Open Wound II", note: "Incision não pode mais ser obtida na 1.0." },
    "overreach": { severity: "ALTO", replace: "Magnified Area II", note: "Overreach não pode mais ser obtida na 1.0." },
    "overextend": { severity: "ALTO", replace: "Supercritical", note: "Overextend não pode mais ser obtida (removida antes da 1.0)." },
    "persistent ground iii": { severity: "ALTO", replace: "Prolonged Duration II", note: "Persistent Ground III não pode mais ser obtida na 1.0." },
    "practical magic ii": { severity: "ALTO", replace: "Efficiency II", note: "Practical Magic II não pode mais ser obtida na 1.0." },
    "premeditation": { severity: "ALTO", replace: "Cooldown Recovery II", note: "Premeditation não é mais craftável via Uncut Support Gem na 1.0." },
    "reinforced totems i": { severity: "ALTO", replace: "Overabundance II", note: "Reinforced Totems I/II não podem mais ser obtidas na 1.0." },
    "reinforced totems ii": { severity: "ALTO", replace: "Overabundance II", note: "Reinforced Totems I/II não podem mais ser obtidas na 1.0." },
    "remnant potency iii": { severity: "ALTO", replace: "Remnant Potency II", note: "Remnant Potency III não pode mais ser obtida na 1.0." },
    "rending apex": { severity: "ALTO", replace: "Brutality II", note: "Rending Apex não pode mais ser obtida na 1.0." },
    "ricochet iii": { severity: "ALTO", replace: "Ricochet II", note: "Ricochet III não pode mais ser obtida na 1.0 — use Ricochet II." },
    "shock conduction ii": { severity: "ALTO", replace: "Shock Conduction I", note: "Shock Conduction II não pode mais ser obtida — use Shock Conduction I." },
    "syzygy": { severity: "ALTO", replace: "Aftershock II", note: "Syzygy não pode mais ser obtida na 1.0." },
    "upwelling i": { severity: "ALTO", replace: "Clarity II", note: "Upwelling I/II não podem mais ser obtidas na 1.0." },
    "upwelling ii": { severity: "ALTO", replace: "Clarity II", note: "Upwelling I/II não podem mais ser obtidas na 1.0." },
    "urgent totems iii": { severity: "ALTO", replace: "Urgent Totems II", note: "Urgent Totems III não pode mais ser obtida na 1.0." },
    "infernal legion iii": { severity: "ALTO", replace: "Infernal Legion II", note: "Infernal Legion III não pode mais ser obtida — use Infernal Legion II." },
    "overabundance iii": { severity: "ALTO", replace: "Overabundance II", note: "Overabundance III não pode mais ser obtida — use Overabundance II." },
    "prolonged duration iii": { severity: "ALTO", replace: "Prolonged Duration II", note: "Prolonged Duration III não pode mais ser obtida — use Prolonged Duration II." },
  };

  function norm(str) {
    return String(str || "")
      .trim()
      .toLowerCase()
      .replace(/['’`]/g, "'")
      .replace(/\s+/g, " ");
  }

  function stripRomanTier(name) {
    return String(name || "")
      .replace(/\s+(I|II|III|IV|V)$/i, "")
      .trim()
      .toLowerCase();
  }

  function buildLookups(dataset) {
    const skillByName = new Map();
    const skillById = new Map();
    const skillByGemId = new Map();
    for (const s of dataset.skills || []) {
      skillByName.set(norm(s.name), s);
      if (s.id) skillById.set(norm(s.id), s);
      if (s.gemId) skillByGemId.set(norm(s.gemId), s);
    }

    const supByName = new Map();
    const supById = new Map();
    const supByFamily = new Map();
    for (const sp of dataset.supports || []) {
      supByName.set(norm(sp.name), sp);
      if (sp.skillId) supById.set(norm(sp.skillId), sp);
      if (sp.id) supById.set(norm(sp.id), sp);
      const fam = stripRomanTier(sp.name);
      if (!supByFamily.has(fam)) supByFamily.set(fam, []);
      supByFamily.get(fam).push(sp);
    }

    const baseByName = new Map();
    for (const [cls, list] of Object.entries(dataset.bases || {})) {
      for (const b of list || []) {
        baseByName.set(norm(b.name), { ...b, itemClass: cls });
      }
    }

    const nodeIdxById = new Map();
    const nodeIdxByName = new Map();
    const nodes = (dataset.tree && dataset.tree.nodes) || [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      nodeIdxById.set(String(n[0]), i);
      if (n[4]) {
        const nk = norm(n[4]);
        if (!nodeIdxByName.has(nk)) nodeIdxByName.set(nk, i);
      }
    }

    return { skillByName, skillById, skillByGemId, supByName, supById, supByFamily, baseByName, nodeIdxById, nodeIdxByName };
  }

  function resolveSkill(gem, lookups) {
    if (!gem) return null;
    const n = norm(gem.name);
    const sid = norm(gem.skillId);
    const gid = norm(gem.gemId);
    return (
      lookups.skillByName.get(n) ||
      lookups.skillById.get(sid) ||
      lookups.skillByGemId.get(gid) ||
      lookups.skillById.get(n) ||
      null
    );
  }

  function resolveSupport(gem, lookups) {
    if (!gem) return null;
    const rawName = String(gem.name || "").replace(/\s+Support$/i, "").trim();
    const n = norm(rawName);
    const sid = norm(gem.skillId);
    const gid = norm(gem.gemId);
    const direct =
      lookups.supByName.get(n) ||
      lookups.supById.get(sid) ||
      lookups.supById.get(gid) ||
      lookups.supByName.get(`${n} ii`) ||
      lookups.supByName.get(`${n} i`);
    if (direct) return direct;

    const fam = stripRomanTier(rawName);
    const famList = lookups.supByFamily.get(fam);
    if (famList && famList.length) {
      return famList[famList.length - 1];
    }
    return null;
  }

  function resolveClassAndAsc(dataset, build) {
    const clsName = norm(build.className);
    const ascName = norm(build.ascendancyName);

    let cls = null;
    let asc = null;

    // 1. Try matching ascendancy first (strongest signal, e.g. "Deadeye" or "Ranger1")
    if (ascName) {
      for (const c of dataset.classes || []) {
        const foundAsc = (c.ascendancies || []).find(
          (a) => norm(a.name) === ascName || norm(a.id) === ascName
        );
        if (foundAsc) {
          cls = c;
          asc = foundAsc;
          break;
        }
      }
    }

    // 2. Match class name / id
    if (!cls && clsName) {
      cls = (dataset.classes || []).find(
        (c) => norm(c.name) === clsName || norm(c.id) === clsName
      );
    }

    if (!cls) cls = dataset.classes[0];
    if (!asc) asc = (cls.ascendancies && cls.ascendancies[0]) || { id: "", name: "" };
    return { cls, asc };
  }

  function inferDefenseLayer(build, lookups, cls) {
    const ps = build.pobStats || {};
    const ar = Number(ps.Armour || 0);
    const ev = Number(ps.Evasion || 0);
    const es = Number(ps.EnergyShield || 0);

    if (ar + ev + es > 300) {
      const hasAR = ar >= Math.max(800, (ar + ev + es) * 0.25);
      const hasEV = ev >= Math.max(800, (ar + ev + es) * 0.25);
      const hasES = es >= Math.max(400, (ar + ev + es) * 0.22);
      if (hasEV && hasES && !hasAR) return "EV/ES";
      if (hasAR && hasEV && !hasES) return "AR/EV";
      if (hasAR && hasES && !hasEV) return "AR/ES";
      if (hasES && !hasEV && !hasAR) return "ES";
      if (hasAR && !hasEV && !hasES) return "AR";
      if (hasEV && !hasAR && !hasES) return "EV";
    }

    // Fallback: inspect Body Armour / Helmet base defType
    const counts = {};
    for (const it of build.items || []) {
      const base = lookups.baseByName.get(norm(it.baseName));
      if (base && base.defType) {
        counts[base.defType] = (counts[base.defType] || 0) + (it.slot === "Body Armour" ? 3 : 1);
      }
    }
    const topDef = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (topDef) return topDef[0];

    // Class default
    const attrs = cls.attrs || [];
    if (attrs.includes("DEX") && attrs.includes("INT")) return "EV/ES";
    if (attrs.includes("DEX")) return "EV/ES";
    if (attrs.includes("INT")) return "ES";
    if (attrs.includes("STR")) return "AR";
    return "EV/ES";
  }

  function inferScalingStyle(build, mainSkillObj, allocatedNodesText) {
    const ps = build.pobStats || {};
    const critChance = Number(ps.CritChance || ps.PreEffectiveCritChance || 0);
    if (critChance >= 25) return "crit";
    const t = allocatedNodesText.toLowerCase();
    if (t.includes("never deal critical") || t.includes("resolute technique")) return "noncrit";
    const critMentions = (t.match(/critical/g) || []).length;
    if (critMentions >= 4) return "crit";
    const tags = new Set((mainSkillObj && mainSkillObj.tags) || []);
    if (tags.has("DamageOverTime")) return "ailment";
    return "crit";
  }

  /**
   * Estimates resistances and basic stats from equipped items when PoB PlayerStat isn't present.
   */
  function extractEffectiveStats(build) {
    const ps = build.pobStats || {};
    const hasPobRes =
      ps.FireResist !== undefined ||
      ps.ColdResist !== undefined ||
      ps.LightningResist !== undefined;

    let fireRes = ps.FireResist;
    let coldRes = ps.ColdResist;
    let lightRes = ps.LightningResist;
    let chaosRes = ps.ChaosResist;
    let resSource = "pob";

    if (!hasPobRes && (build.items || []).length > 0) {
      resSource = "estimated_items";
      // Endgame PoE2 campaign penalty (-60% elem above lv 65, -30% lv 40-64, 0 below)
      const penalty = build.level >= 65 ? -60 : build.level >= 40 ? -30 : 0;
      let f = penalty, c = penalty, l = penalty, ch = 0;
      for (const it of build.items || []) {
        for (const mod of it.allMods || []) {
          const mAll = mod.match(/\+?(\d+)%\s+to\s+all\s+elemental\s+resistances/i);
          if (mAll) {
            const v = parseInt(mAll[1], 10);
            f += v; c += v; l += v;
            continue;
          }
          const mFire = mod.match(/\+?(\d+)%\s+to\s+(?:fire(?:\s+and\s+\w+)?|\w+\s+and\s+fire)\s+resistance/i);
          if (mFire) f += parseInt(mFire[1], 10);
          const mCold = mod.match(/\+?(\d+)%\s+to\s+(?:cold(?:\s+and\s+\w+)?|\w+\s+and\s+cold)\s+resistance/i);
          if (mCold) c += parseInt(mCold[1], 10);
          const mLight = mod.match(/\+?(\d+)%\s+to\s+(?:lightning(?:\s+and\s+\w+)?|\w+\s+and\s+lightning)\s+resistance/i);
          if (mLight) l += parseInt(mLight[1], 10);
          const mChaos = mod.match(/\+?(\d+)%\s+to\s+chaos\s+resistance/i);
          if (mChaos) ch += parseInt(mChaos[1], 10);
        }
      }
      fireRes = f;
      coldRes = c;
      lightRes = l;
      chaosRes = ch;
    }

    const life = ps.Life !== undefined ? Math.round(ps.Life) : null;
    const es = ps.EnergyShield !== undefined ? Math.round(ps.EnergyShield) : null;
    const evasion = ps.Evasion !== undefined ? Math.round(ps.Evasion) : null;
    const armour = ps.Armour !== undefined ? Math.round(ps.Armour) : null;
    const hitChance =
      ps.HitChance !== undefined
        ? Math.round(ps.HitChance * 10) / 10
        : ps.MeleeHitChance !== undefined
        ? Math.round(ps.MeleeHitChance * 10) / 10
        : null;
    const combinedDps =
      ps.CombinedDPS ?? ps.FullDPS ?? ps.TotalDPS ?? ps.WithIgniteDPS ?? ps.AverageDamage ?? null;
    const spirit = ps.Spirit !== undefined ? Math.round(ps.Spirit) : null;
    const spiritUnreserved =
      ps.SpiritUnreserved !== undefined
        ? Math.round(ps.SpiritUnreserved)
        : spirit !== null && ps.SpiritReserved !== undefined
        ? Math.round(spirit - ps.SpiritReserved)
        : null;
    const critChance = ps.CritChance !== undefined ? Math.round(ps.CritChance * 10) / 10 : null;
    const moveSpeedPct =
      ps.EffectiveMovementSpeedMod !== undefined
        ? Math.round((ps.EffectiveMovementSpeedMod - 1) * 100)
        : ps.MovementSpeedMod !== undefined
        ? Math.round((ps.MovementSpeedMod - 1) * 100)
        : null;

    return {
      resSource,
      fireRes: fireRes !== undefined ? Math.round(fireRes) : null,
      coldRes: coldRes !== undefined ? Math.round(coldRes) : null,
      lightRes: lightRes !== undefined ? Math.round(lightRes) : null,
      chaosRes: chaosRes !== undefined ? Math.round(chaosRes) : null,
      life,
      es,
      ehpPool: life !== null || es !== null ? (life || 0) + (es || 0) : null,
      evasion,
      armour,
      hitChance,
      combinedDps: combinedDps !== null ? Math.round(combinedDps) : null,
      spirit,
      spiritUnreserved,
      critChance,
      moveSpeedPct,
      str: ps.Str !== undefined ? Math.round(ps.Str) : null,
      dex: ps.Dex !== undefined ? Math.round(ps.Dex) : null,
      int: ps.Int !== undefined ? Math.round(ps.Int) : null,
    };
  }

  /**
   * Audits an imported NormalizedBuild against dataset 1.0 and PoE2ForgeEngine.
   */
  function auditBuild(dataset, build, engineOverride) {
    const engine =
      engineOverride ||
      (typeof window !== "undefined" && window.PoE2ForgeEngine) ||
      (typeof require === "function" ? require("./engine.js") : null);

    if (!engine) throw new Error("PoE2ForgeEngine não carregado.");

    const lookups = buildLookups(dataset);
    const findings = [];
    const adjustments = [];
    const addFinding = (f) => findings.push({ id: `f_${findings.length + 1}`, ...f });
    const addAdjustment = (a) => adjustments.push({ id: `a_${adjustments.length + 1}`, ...a });

    const { cls, asc } = resolveClassAndAsc(dataset, build);

    // Resolve all skill groups (active + supports)
    const parsedGroups = [];
    for (const grp of build.skills || []) {
      if (!grp.enabled) continue;
      let activeGem = null;
      let activeObj = null;
      const supports = [];

      for (const g of grp.gems || []) {
        if (!g.enabled) continue;
        const skObj = resolveSkill(g, lookups);
        const spObj = resolveSupport(g, lookups);
        if (skObj && !activeObj) {
          activeGem = g;
          activeObj = skObj;
        } else if (spObj) {
          supports.push({ raw: g, obj: spObj });
        } else if (!activeGem && !/support/i.test(g.name) && !/support/i.test(g.gemId)) {
          activeGem = g;
        } else {
          supports.push({ raw: g, obj: null });
        }
      }

      if (activeGem || supports.length) {
        parsedGroups.push({
          index: grp.index,
          slot: grp.slot,
          label: grp.label || (activeObj && activeObj.name) || (activeGem && activeGem.name) || "Skill",
          activeGem,
          activeObj,
          supports,
          isMainGroup: grp.index === build.mainSocketGroup,
        });
      }
    }

    // Identify Main Skill
    let mainGroup =
      parsedGroups.find((g) => g.isMainGroup && g.activeObj && g.activeObj.gemType === "active") ||
      parsedGroups.find((g) => g.activeObj && g.activeObj.gemType === "active") ||
      parsedGroups[0] ||
      null;

    // Fallback to a matching class skill if no skill could be matched
    const mainSkillObj =
      (mainGroup && mainGroup.activeObj) ||
      dataset.skills.find((s) => s.name === "Ice Shot") ||
      dataset.skills[0];

    // Map allocated passive nodes in dataset.tree
    const tree = dataset.tree;
    const nodes = tree.nodes;
    const allocatedSet = new Set();
    const unmappedNodeIds = [];
    let allocatedNodesText = "";

    for (const rawId of build.passiveNodeIds || []) {
      const key = String(rawId).trim();
      let idx = lookups.nodeIdxById.get(key);
      if (idx === undefined) idx = lookups.nodeIdxByName.get(norm(key));
      if (idx !== undefined) {
        allocatedSet.add(idx);
        const n = nodes[idx];
        allocatedNodesText += ` ${n[4] || ""} ${engine.getNodeStatsText(tree, n)}`;
      } else if (key) {
        unmappedNodeIds.push(key);
      }
    }

    const defenseLayer = inferDefenseLayer(build, lookups, cls);
    const scalingStyle = inferScalingStyle(build, mainSkillObj, allocatedNodesText);

    // Build normalized PoE2ForgeEngine profile for cross-checking
    const profile = engine.analyzeBuildProfile(dataset, {
      classId: cls.id,
      ascendancyId: asc.id,
      mainSkillId: mainSkillObj.id,
      defenseLayer,
      scalingStyle,
      pointBudget: Math.max(60, allocatedSet.size || 95),
      offenseRatio: 0.62,
    });

    const stats = extractEffectiveStats(build);
    const level = Math.max(1, build.level || 1);
    const isEndgame = level >= 65;
    const isMidgame = level >= 35 && level < 65;

    // =========================================================================
    // PILLAR 1: Patch 1.0 Compatibility & Structural Integrity
    // =========================================================================
    if (build.isPoE2 === false) {
      addFinding({
        pillar: "Patch 1.0",
        severity: "CRÍTICO",
        title: "Código PoB de Path of Exile 1 detectado",
        detail: "O XML começa com <PathOfBuilding> (PoE 1) em vez de <PathOfBuilding2>. As gemas, bases e a árvore do PoE 1 não são compatíveis com PoE 2 (1.0).",
        fix: "Exporte o código usando o Path of Building Community (PoE 2) ou copie diretamente de poe2.ninja / Mobalytics PoE 2 / Maxroll PoE 2.",
      });
    }

    const tv = String(build.treeVersion || "");
    if (tv && !tv.startsWith("1_0") && !tv.startsWith("1.0")) {
      addFinding({
        pillar: "Patch 1.0",
        severity: unmappedNodeIds.length > 5 ? "ALTO" : "MÉDIO",
        title: `Árvore de versão legada detectada (${tv})`,
        detail: `Esta build foi salva na árvore ${tv} (anterior ao Patch 1.0 Conquerors of Wraeclast). ${
          unmappedNodeIds.length
            ? `${unmappedNodeIds.length} nós alocados não existem mais ou mudaram de ID na 1.0.`
            : "Algumas conexões e Keystones foram rebalanceadas na 1.0."
        }`,
        fix: "Converta a árvore para a versão 1_0 no PoB2 ou revise os nós destacados na aba da Árvore Interativa.",
      });
    } else if (unmappedNodeIds.length > 8) {
      addFinding({
        pillar: "Patch 1.0",
        severity: "MÉDIO",
        title: `${unmappedNodeIds.length} nós da árvore não mapeados no grafo 1.0`,
        detail: "Alguns IDs (ex.: nós de Ascendancy legados ou joias/weapon set antigos) não correspondem aos 4.916 nós da árvore 1.0.",
        fix: "Confira se todos os pontos de Ascendancy e caminhos principais estão conectados após o patch 1.0.",
      });
    }

    // Check removed/retired and renamed 1.0 gems across all groups
    for (const grp of parsedGroups) {
      for (const sp of grp.supports) {
        const rawNorm = norm(String(sp.raw.name || "").replace(/\s+Support$/i, ""));
        const rm = REMOVED_GEMS_1_0[rawNorm];
        if (rm) {
          sp.isRemoved10 = true;
          const replObj = lookups.supByName.get(norm(rm.replace)) || null;
          addFinding({
            pillar: "Patch 1.0",
            severity: rm.severity,
            title: `Suporte removido na 1.0 em ${grp.label}: ${sp.raw.name}`,
            detail: rm.note,
            fix: `Substitua ${sp.raw.name} por ${rm.replace} (suporte ativo e craftável no Patch 1.0).`,
          });
          addAdjustment({
            pillar: "Patch 1.0",
            severity: rm.severity,
            before: `${grp.label}: ${sp.raw.name} (Removida 1.0)`,
            after: `${grp.label}: ${rm.replace}`,
            beforeIcon: "",
            afterIcon: (replObj && replObj.icon) || "",
            iconKind: "gem",
            impact: rm.note,
          });
          continue;
        }
        const rn = RENAMED_GEMS_1_0[rawNorm];
        if (rn) {
          addFinding({
            pillar: "Patch 1.0",
            severity: "MÉDIO",
            title: `Gema renomeada na 1.0: ${sp.raw.name} → ${rn.now}`,
            detail: rn.note,
            fix: `Atualize o socket de ${grp.label} para a versão 1.0 (${rn.now === "Elemental Confluence" ? "Elemental Armament II" : rn.now}).`,
          });
        }
      }
    }

    // =========================================================================
    // PILLAR 2: Gems & Supports Audit
    // =========================================================================
    const mainSupportEval = engine.evaluateSupports(dataset, profile, mainSkillObj);
    const auxSuggestions = engine.buildAuxiliarySkills(dataset, profile);

    if (parsedGroups.length === 0) {
      addFinding({
        pillar: "Gemas & Suportes",
        severity: "ALTO",
        title: "Nenhuma gema de habilidade detectada na build importada",
        detail: "O código ou arquivo importado não trouxe links de habilidades configurados.",
        fix: `Configure ${mainSkillObj.name} com os suportes recomendados e adicione seu kit de Spirit/Boss.`,
      });
    } else {
      for (const grp of parsedGroups) {
        const skObj = grp.activeObj;
        if (!skObj) continue;
        const supEval =
          skObj.id === mainSkillObj.id
            ? mainSupportEval
            : engine.evaluateSupports(dataset, profile, skObj);

        const avoidByName = new Map();
        const avoidByFam = new Map();
        for (const a of supEval.avoid || []) {
          avoidByName.set(norm(a.name), a);
          avoidByFam.set(stripRomanTier(a.name), a);
        }

        const usedFams = new Map();
        const equippedNames = new Set(grp.supports.map((s) => stripRomanTier(s.obj ? s.obj.name : s.raw.name)));
        const replacementPool = (supEval.recommended || []).filter(
          (r) => !equippedNames.has(stripRomanTier(r.name))
        );
        let replCursor = 0;

        for (const sp of grp.supports) {
          if (sp.isRemoved10) continue;
          const spObj = sp.obj;
          const spName = spObj ? spObj.name : sp.raw.name;
          const spFam = stripRomanTier(spName);

          // Duplicate support family check
          if (usedFams.has(spFam)) {
            addFinding({
              pillar: "Gemas & Suportes",
              severity: "ALTO",
              title: `Suporte duplicado em ${skObj.name}: ${spName}`,
              detail: `No PoE 2, duas gemas da mesma família (${spFam}) não acumulam efeito na mesma skill.`,
              fix: `Remova a cópia extra de ${spName} e coloque um multiplicador diferente.`,
            });
          } else {
            usedFams.set(spFam, spName);
          }

          // RePoE compatibility check
          if (spObj && !engine.isSupportCompatible(skObj, spObj)) {
            const repl = replacementPool[replCursor++] || supEval.recommended[0];
            addFinding({
              pillar: "Gemas & Suportes",
              severity: "CRÍTICO",
              title: `Suporte incompatível em ${skObj.name}: ${spName}`,
              detail: `${spName} não é compatível com as tags de ${skObj.name} (${(skObj.tags || []).slice(0, 5).join(", ")}) — este socket está entregando ZERO benefício.`,
              fix: repl ? `Substitua ${spName} por ${repl.name} (${repl.why}).` : `Remova ${spName} e use um suporte compatível.`,
            });
            if (repl) {
              addAdjustment({
                pillar: "Gemas & Suportes",
                severity: "CRÍTICO",
                before: `${skObj.name}: ${spName}`,
                after: `${skObj.name}: ${repl.name}`,
                beforeIcon: spObj.icon || "",
                afterIcon: repl.icon || "",
                iconKind: "gem",
                impact: `Corrige socket morto em ${skObj.name} — ${repl.why}`,
              });
            }
            continue;
          }

          // Anti-synergy / trap check
          const trap = avoidByName.get(norm(spName)) || avoidByFam.get(spFam);
          if (trap) {
            const repl = replacementPool[replCursor++] || supEval.recommended[0];
            addFinding({
              pillar: "Gemas & Suportes",
              severity: trap.severity,
              title: `Armadilha em ${skObj.name}: ${spName}`,
              detail: trap.reason,
              fix: repl ? `Troque ${spName} por ${repl.name} (${repl.why}).` : `Remova ${spName} desta habilidade.`,
            });
            if (repl) {
              addAdjustment({
                pillar: "Gemas & Suportes",
                severity: trap.severity,
                before: `${skObj.name}: ${spName}`,
                after: `${skObj.name}: ${repl.name}`,
                beforeIcon: (spObj && spObj.icon) || "",
                afterIcon: repl.icon || "",
                iconKind: "gem",
                impact: trap.reason,
              });
            }
          } else if (isEndgame && /\bI$/i.test(spName)) {
            // Check if Tier II or III upgrade exists in dataset (excluding trap tiers like Elemental Confluence!)
            const famList = lookups.supByFamily.get(spFam) || [];
            const higher = famList.find(
              (cand) =>
                (/\bII$/i.test(cand.name) || /\bIII$/i.test(cand.name)) &&
                !avoidByName.has(norm(cand.name))
            );
            if (higher && grp === mainGroup) {
              addFinding({
                pillar: "Gemas & Suportes",
                severity: "MÉDIO",
                title: `Suporte Tier I em Endgame (${skObj.name}): ${spName}`,
                detail: `Você ainda está usando ${spName} no Nv ${level}, quando a versão superior ${higher.name} já está disponível.`,
                fix: `Faça upgrade de ${spName} → ${higher.name}.`,
              });
              addAdjustment({
                pillar: "Gemas & Suportes",
                severity: "MÉDIO",
                before: `${skObj.name}: ${spName}`,
                after: `${skObj.name}: ${higher.name}`,
                beforeIcon: (spObj && spObj.icon) || "",
                afterIcon: higher.icon || "",
                iconKind: "gem",
                impact: "Upgrade direto de Tier do suporte na skill principal.",
              });
            }
          }
        }

        // Under-socketed main skill check
        if (grp === mainGroup) {
          const supCount = grp.supports.length;
          if (level >= 75 && supCount < 5) {
            const missing = replacementPool.slice(0, 5 - supCount);
            addFinding({
              pillar: "Gemas & Suportes",
              severity: supCount <= 3 ? "ALTO" : "MÉDIO",
              title: `${skObj.name} com apenas ${supCount} suporte(s) no Nv ${level}`,
              detail: `No endgame (Nv 75+), sua skill principal deve rodar com 5 suportes (6-socket via Perfect/Greater Jeweller's Orb). Cada suporte faltante custa ~20%–35% de DPS multiplicativo.`,
              fix: missing.length
                ? `Adicione: ${missing.map((m) => m.name).join(", ")}.`
                : "Abra os sockets restantes na gema principal.",
            });
            if (missing[0]) {
              addAdjustment({
                pillar: "Gemas & Suportes",
                severity: supCount <= 3 ? "ALTO" : "MÉDIO",
                before: `${skObj.name}: ${supCount}/5 suportes`,
                after: `Adicionar ${missing.slice(0, 2).map((m) => m.name).join(" + ")}`,
                beforeIcon: skObj.icon || "",
                afterIcon: missing[0].icon || "",
                iconKind: "gem",
                impact: "Ganha multiplicadores 'More Damage' nos sockets vazios da skill principal.",
              });
            }
          } else if (level >= 40 && level < 75 && supCount < 3) {
            addFinding({
              pillar: "Gemas & Suportes",
              severity: "MÉDIO",
              title: `${skObj.name} com apenas ${supCount} suporte(s) no Nv ${level}`,
              detail: "A partir do Ato 3 (Nv 35–40), use ao menos 3 suportes (Lesser Jeweller's Orb) na habilidade principal.",
              fix: `Adicione ${(replacementPool[0] && replacementPool[0].name) || "suportes compatíveis"} na ${skObj.name}.`,
            });
          }
        }
      }

      // Check presence of Spirit/Herald buffs
      const hasSpiritSkill = parsedGroups.some(
        (g) =>
          g.activeObj &&
          (g.activeObj.gemType === "spirit" ||
            (g.activeObj.tags || []).includes("HasReservation") ||
            /herald|wind dancer|ghost dance|combat frenzy|archmage|blasphemy|grim feast/i.test(g.activeObj.name))
      );
      if (level >= 30 && !hasSpiritSkill && auxSuggestions.length) {
        const bestSpirit =
          auxSuggestions.find((a) => a.category === "spirit" || a.category === "defense") || auxSuggestions[0];
        addFinding({
          pillar: "Gemas & Suportes",
          severity: "ALTO",
          title: "Nenhuma Aura / Buff de Spirit detectada",
          detail: "A partir do Ato 2 (30+ Spirit) e Endgame (100+ Spirit), deixar de reservar Spirit desperdiça enormes camadas de Clear e Defesa.",
          fix: `Ative ${bestSpirit.name} (${bestSpirit.role}) com ${(bestSpirit.supports || []).slice(0, 2).map((s) => s.name).join(" + ")}.`,
        });
        addAdjustment({
          pillar: "Gemas & Suportes",
          severity: "ALTO",
          before: "Sem skill de Spirit equipada",
          after: `${bestSpirit.name} (${bestSpirit.spiritCost || "30 Spirit"})`,
          beforeIcon: "",
          afterIcon: bestSpirit.icon || "",
          iconKind: "gem",
          impact: bestSpirit.why,
        });
      }
    }

    // =========================================================================
    // PILLAR 3: Defenses, Resistances & EHP Pool
    // =========================================================================
    const resTarget = isEndgame ? 75 : isMidgame ? 50 : 30;
    const elemChecks = [
      { key: "fireRes", label: "Fire Resistance", val: stats.fireRes, ring: "Ruby Ring" },
      { key: "coldRes", label: "Cold Resistance", val: stats.coldRes, ring: "Sapphire Ring" },
      { key: "lightRes", label: "Lightning Resistance", val: stats.lightRes, ring: "Topaz Ring" },
    ];
    let uncappedCount = 0;
    for (const rc of elemChecks) {
      if (rc.val === null) continue;
      if (rc.val < resTarget) {
        uncappedCount++;
        const gap = resTarget - rc.val;
        const sev = isEndgame && rc.val < 70 ? "CRÍTICO" : gap >= 15 ? "ALTO" : "MÉDIO";
        const srcNote = stats.resSource === "estimated_items" ? " (estimado pelos itens)" : "";
        addFinding({
          pillar: "Defesa & Resistências",
          severity: sev,
          title: `${rc.label} abaixo do cap: ${rc.val}%${srcNote} (faltam +${gap}%)`,
          detail: `Em mapas, cada 15% abaixo de 75% faz você receber +60% mais dano elemental daquele tipo. Meta para Nv ${level}: ${resTarget}%.`,
          fix: `Complete +${gap}% de ${rc.label} com Runas elementais em sockets de armadura, ${rc.ring} / Prismatic Ring ou sufixo no Cinto/Botas.`,
        });
        addAdjustment({
          pillar: "Defesa & Resistências",
          severity: sev,
          before: `${rc.label}: ${rc.val}%`,
          after: `Fechar ${resTarget}% (+${gap}% via Runas / ${rc.ring})`,
          beforeIcon: "",
          afterIcon: (lookups.baseByName.get(norm(rc.ring)) || {}).icon || "",
          iconKind: "item",
          impact: `Reduz drasticamente risco de morte instantânea para dano ${rc.label.split(" ")[0]}.`,
        });
      }
    }
    if (uncappedCount === 0 && stats.fireRes !== null) {
      addFinding({
        pillar: "Defesa & Resistências",
        severity: "OK",
        title: `Resistências Elementais fechadas (${stats.fireRes}% / ${stats.coldRes}% / ${stats.lightRes}%)`,
        detail: `Todas as resistências elementais atendem a meta de ${resTarget}% para o Nv ${level}.`,
        fix: "Mantenha 75% de cap ao trocar peças de gear.",
      });
    }

    if (stats.chaosRes !== null) {
      if (level >= 72 && stats.chaosRes < 0) {
        addFinding({
          pillar: "Defesa & Resistências",
          severity: "ALTO",
          title: `Chaos Resistance negativa no Endgame: ${stats.chaosRes}%`,
          detail: "Em mapas T10+ (Breach, Ritual, Delirium e venenos), Chaos Res negativa causa mortes súbitas que ignoram parte da mitigação elemental.",
          fix: "Busque ao menos 0%–35% de Chaos Res usando Amethyst Ring, sufixos em Elmo/Botas ou Soul Core de Chaos.",
        });
        addAdjustment({
          pillar: "Defesa & Resistências",
          severity: "ALTO",
          before: `Chaos Res: ${stats.chaosRes}%`,
          after: "Amethyst Ring / Sufixos de Chaos Res (meta ≥ 25%)",
          beforeIcon: "",
          afterIcon: (lookups.baseByName.get("amethyst ring") || {}).icon || "",
          iconKind: "item",
          impact: "Evita one-shots de projéteis de Caos e Poças de Veneno em mapas altos.",
        });
      } else if (level >= 85 && stats.chaosRes < 35) {
        addFinding({
          pillar: "Defesa & Resistências",
          severity: "MÉDIO",
          title: `Chaos Resistance baixa para mapas T15+: ${stats.chaosRes}%`,
          detail: "Para conteúdo Pinnacle e mapas juiced T15+, recomenda-se ≥ 35%–75% de Chaos Resistance.",
          fix: "Reserve 1–2 sufixos de Chaos Res em anéis/cinto ou Amethyst Charm.",
        });
      }
    }

    // EHP Pool (Life + ES)
    const hasCI = allocatedNodesText.toLowerCase().includes("maximum life becomes 1");
    if (stats.ehpPool !== null) {
      if (hasCI && (stats.es || 0) < (level >= 80 ? 3500 : 2000)) {
        addFinding({
          pillar: "Defesa & Resistências",
          severity: "CRÍTICO",
          title: `Chaos Inoculation com Energy Shield baixo (${stats.es || 0} ES no Nv ${level})`,
          detail: "Com Chaos Inoculation (1 de Vida), você depende 100% do Energy Shield para sobreviver a golpes físicos e Stun/Freeze.",
          fix: "Alcance ao menos 3.500–5.000+ ES (peitoral e elmo puros de ES + nós de ES/Stun Threshold) antes de alocar CI.",
        });
      } else if (!hasCI && level >= 78 && stats.ehpPool < 2200) {
        addFinding({
          pillar: "Defesa & Resistências",
          severity: "CRÍTICO",
          title: `Pool de Vida + ES muito baixo para Nv ${level}: ${stats.ehpPool} (${stats.life || 0} Vida + ${stats.es || 0} ES)`,
          detail: "Abaixo de 2.200 de Vida+ES combinados no endgame, chefes e raros de mapas T12+ vão dar one-shot mesmo com Evasão alta.",
          fix: "Garanta prefixo de Maximum Life em Peitoral, Elmo, Luvas, Botas, Anéis e Cinto, e escale bases EV/ES de alto tier.",
        });
      } else if (!hasCI && level >= 65 && stats.ehpPool < 1600) {
        addFinding({
          pillar: "Defesa & Resistências",
          severity: "ALTO",
          title: `Vida + ES abaixo do ideal para início de mapas: ${stats.ehpPool}`,
          detail: "Recomenda-se ≥ 1.800–2.400 Vida+ES combinados para entrar com segurança em Waystones.",
          fix: "Troque peças sem Maximum Life e priorize um Peitoral com flat/percentual defensivo alto.",
        });
      }
    }

    // =========================================================================
    // PILLAR 4: Weapons, Bases, Accuracy, Movement Speed & Dead Mods
    // =========================================================================
    const equipmentEval = engine.evaluateEquipment(dataset, profile);
    const weaponProg = engine.buildWeaponProgression(dataset, profile);
    const itemsBySlot = new Map();
    for (const it of build.items || []) {
      if (it.slot && !itemsBySlot.has(it.slot)) itemsBySlot.set(it.slot, it);
    }

    // 4a. Weapon Base & DPS breakpoint check
    const weaponItem = itemsBySlot.get("Weapon 1");
    if (weaponItem && weaponItem.baseName) {
      const wBase = lookups.baseByName.get(norm(weaponItem.baseName));
      const badWeapon = (equipmentEval.avoidBases || []).find(
        (b) => norm(b.name) === norm(weaponItem.baseName)
      );
      if (badWeapon) {
        const bestW = equipmentEval.slots[0] && equipmentEval.slots[0].bases[0];
        addFinding({
          pillar: "Equipamentos & Bases",
          severity: "CRÍTICO",
          title: `Base de Arma armadilha equipada: ${weaponItem.baseName}`,
          detail: badWeapon.reason,
          fix: bestW
            ? `Migre para ${bestW.name} (Nv ${bestW.lvl}) para alinhar implícito e DPS base com ${mainSkillObj.name}.`
            : "Troque a base da arma para uma compatível com o elemento principal.",
        });
        if (bestW) {
          addAdjustment({
            pillar: "Equipamentos & Bases",
            severity: "CRÍTICO",
            before: `Arma: ${weaponItem.baseName}`,
            after: `Arma: ${bestW.name} (Nv ${bestW.lvl})`,
            beforeIcon: (wBase && wBase.icon) || "",
            afterIcon: bestW.icon || "",
            iconKind: "item",
            impact: badWeapon.reason,
          });
        }
      } else if (wBase && wBase.dps > 0 && weaponProg && weaponProg.breakpoints) {
        // Compare against best unlocked breakpoint for current character level
        const eligible = weaponProg.breakpoints.filter((bp) => bp.lvl <= level && bp.dps > 0);
        const topBp = eligible[eligible.length - 1];
        if (topBp && topBp.dps > wBase.dps * 1.15 && norm(topBp.name) !== norm(wBase.name)) {
          const gainPct = Math.round(((topBp.dps - wBase.dps) / wBase.dps) * 100);
          addFinding({
            pillar: "Equipamentos & Bases",
            severity: gainPct >= 25 ? "ALTO" : "MÉDIO",
            title: `Base de Arma defasada para o Nv ${level}: ${wBase.name} (Nv ${wBase.lvl})`,
            detail: `Sua arma atual tem DPS base ${wBase.dps}, enquanto ${topBp.name} (Nv ${topBp.lvl}) entrega DPS base ${topBp.dps} (+${gainPct}% de dano base antes dos mods!).`,
            fix: `Faça upgrade para ${topBp.name} assim que possível — ganho estimado de +${gainPct}% no dano base.`,
          });
          addAdjustment({
            pillar: "Equipamentos & Bases",
            severity: gainPct >= 25 ? "ALTO" : "MÉDIO",
            before: `${wBase.name} (Nv ${wBase.lvl} · DPS ${wBase.dps})`,
            after: `${topBp.name} (Nv ${topBp.lvl} · DPS ${topBp.dps}, +${gainPct}%)`,
            beforeIcon: wBase.icon || "",
            afterIcon: topBp.icon || "",
            iconKind: "item",
            impact: `Salto de +${gainPct}% no dano base da arma para o seu nível atual.`,
          });
        }
      }
    }

    // 4b. Off-hand bad base check
    const offhandItem = itemsBySlot.get("Weapon 2");
    if (offhandItem && offhandItem.baseName) {
      const badOH = (equipmentEval.avoidBases || []).find(
        (b) => norm(b.name) === norm(offhandItem.baseName)
      );
      if (badOH) {
        const ohSlot = equipmentEval.slots.find((s) => s.slot.includes("Mão Secundária"));
        const bestOH = ohSlot && ohSlot.bases && ohSlot.bases[0];
        addFinding({
          pillar: "Equipamentos & Bases",
          severity: "ALTO",
          title: `Base de Off-hand fora de sinergia: ${offhandItem.baseName}`,
          detail: badOH.reason,
          fix: bestOH ? `Substitua por ${bestOH.name} (${bestOH.note}).` : "Troque a base de off-hand.",
        });
        if (bestOH) {
          addAdjustment({
            pillar: "Equipamentos & Bases",
            severity: "ALTO",
            before: `Off-hand: ${offhandItem.baseName}`,
            after: `Off-hand: ${bestOH.name}`,
            beforeIcon: (lookups.baseByName.get(norm(offhandItem.baseName)) || {}).icon || "",
            afterIcon: bestOH.icon || "",
            iconKind: "item",
            impact: badOH.reason,
          });
        }
      }
    }

    // 4c. Boots Movement Speed check
    const bootsItem = itemsBySlot.get("Boots");
    if (bootsItem) {
      const msLine = (bootsItem.allMods || []).find((m) => /increased movement speed/i.test(m));
      const msVal = msLine ? parseInt((msLine.match(/(\d+)%/) || [])[1] || "0", 10) : 0;
      if (!msLine || msVal === 0) {
        addFinding({
          pillar: "Equipamentos & Bases",
          severity: "ALTO",
          title: "Botas sem Movement Speed!",
          detail: "No PoE 2, Movement Speed nas botas é essencial tanto para sobreviver a mecânicas de chefes quanto para velocidade de clear.",
          fix: `Procure botas com ${level >= 65 ? "30%–35%" : level >= 35 ? "20%–25%" : "10%–15%"} increased Movement Speed.`,
        });
        addAdjustment({
          pillar: "Equipamentos & Bases",
          severity: "ALTO",
          before: `Botas (${bootsItem.baseName || "equipadas"}): 0% Move Speed`,
          after: `Botas com ${level >= 65 ? "30%–35%" : "20%+"} Movement Speed`,
          beforeIcon: (lookups.baseByName.get(norm(bootsItem.baseName)) || {}).icon || "",
          afterIcon: (lookups.baseByName.get(norm(bootsItem.baseName)) || {}).icon || "",
          iconKind: "item",
          impact: "Melhora imediatamente sobrevivência (esquiva manual) e clear speed.",
        });
      } else if (level >= 68 && msVal < 25) {
        addFinding({
          pillar: "Equipamentos & Bases",
          severity: "MÉDIO",
          title: `Movement Speed baixo nas Botas para Endgame (${msVal}%)`,
          detail: `Você está no Nv ${level} com apenas ${msVal}% de Movement Speed nas botas (ideal: 30%–35%).`,
          fix: "Faça upgrade para botas com 30%–35% Movement Speed + Life + Resistências.",
        });
      }
    }

    // 4d. Armour base alignment check (e.g. heavy STR Armour chest on EV/ES build)
    const bodyItem = itemsBySlot.get("Body Armour");
    if (bodyItem && bodyItem.baseName) {
      const bBase = lookups.baseByName.get(norm(bodyItem.baseName));
      if (bBase && bBase.defType === "AR" && defenseLayer.includes("EV") && !defenseLayer.includes("AR")) {
        addFinding({
          pillar: "Equipamentos & Bases",
          severity: "ALTO",
          title: `Peitoral de Armour pura (${bodyItem.baseName}) em build ${defenseLayer}`,
          detail: "Peitorais pesados de STR têm penalidade oculta de velocidade de movimento (-5%), exigem muita Força e não escalam com nós de Evasão/ES.",
          fix: `Troque por uma base ${defenseLayer} compatível com sua classe.`,
        });
      }
    }

    // 4e. Accuracy / Hit Chance check (Attack builds)
    if (profile.isAttack && stats.hitChance !== null && stats.hitChance < 95) {
      const sev = stats.hitChance < 88 ? "CRÍTICO" : "ALTO";
      addFinding({
        pillar: "Equipamentos & Bases",
        severity: sev,
        title: `Chance de Acerto (Hit Chance) baixa: ${stats.hitChance}% (meta ≥ 95%)`,
        detail: "No PoE 2, ataques à distância perdem precisão com a distância. Abaixo de 95%, você perde DPS direto e falha na confirmação de golpes Críticos.",
        fix: "Adicione Accuracy Rating no Elmo, Luvas, Anel ou pegue nós de Accuracy / DEX na árvore.",
      });
      addAdjustment({
        pillar: "Equipamentos & Bases",
        severity: sev,
        before: `Hit Chance: ${stats.hitChance}%`,
        after: "Atingir 98%–100% (Accuracy em Elmo/Luvas/Anel ou nó de Precisão)",
        beforeIcon: "",
        afterIcon: "",
        iconKind: "item",
        impact: `Recupera +${Math.round(100 - stats.hitChance)}% de acerto efetivo e consistência de Crítico.`,
      });
    }

    // 4f. Dead / Conflicting item mods across equipped items
    let spellModsOnAttack = [];
    let attackModsOnSpell = [];
    let physLeechOnConverted = [];
    let deadUtilityMods = [];
    let hasSkillLevelMod = false;

    for (const it of build.items || []) {
      const slot = it.slot || "Item";
      const isOffSlot = ["Weapon 1", "Weapon 2", "Amulet", "Gloves", "Ring 1", "Ring 2"].includes(slot);
      for (const mod of it.allMods || []) {
        const ml = mod.toLowerCase();
        if (/\+\d+\s+to\s+level\s+of\s+all\s+/i.test(mod)) hasSkillLevelMod = true;
        if (profile.isAttack && !profile.isSpell && isOffSlot && (ml.includes("increased spell damage") || ml.includes("to level of all spell"))) {
          spellModsOnAttack.push(`${slot}: "${mod}"`);
        }
        if (profile.isSpell && !profile.isAttack && isOffSlot && (ml.includes("damage to attacks") || ml.includes("increased physical damage") && slot === "Weapon 1")) {
          attackModsOnSpell.push(`${slot}: "${mod}"`);
        }
        if (profile.convertsPhysTo && profile.convertsPhysTo.pct >= 75 && ml.includes("physical attack damage leeched as")) {
          physLeechOnConverted.push(`${slot}: "${mod}"`);
        }
        if (isOffSlot && (ml.includes("light radius") || ml.includes("thorns damage"))) {
          deadUtilityMods.push(`${slot}: "${mod}"`);
        }
      }
    }

    if (spellModsOnAttack.length) {
      addFinding({
        pillar: "Equipamentos & Bases",
        severity: "ALTO",
        title: `Mod de Spell Damage em build de Ataque (${mainSkillObj.name})`,
        detail: `${mainSkillObj.name} é um Ataque (Attack), não uma Magia (Spell). Mods desperdiçados: ${spellModsOnAttack.slice(0, 3).join(" · ")}.`,
        fix: "Substitua esses mods por Flat Damage to Attacks, +Projectile/Attack Skills, Attack Speed ou Crit.",
      });
    }
    if (attackModsOnSpell.length) {
      addFinding({
        pillar: "Equipamentos & Bases",
        severity: "ALTO",
        title: `Mod de Ataque em build de Magia (${mainSkillObj.name})`,
        detail: `${mainSkillObj.name} é uma Magia (Spell). Mods desperdiçados: ${attackModsOnSpell.slice(0, 3).join(" · ")}.`,
        fix: "Busque +Level to Spell/Elemental Skills, % Spell Damage, Cast Speed e Gain as Extra Elemental.",
      });
    }
    if (physLeechOnConverted.length) {
      addFinding({
        pillar: "Equipamentos & Bases",
        severity: "MÉDIO",
        title: `Physical Leech com conversão ${profile.convertsPhysTo.pct}%+ para ${profile.primaryElement.toUpperCase()}`,
        detail: `Quase não sobra dano Físico no hit final para gerar Leech efetivo (${physLeechOnConverted[0]}).`,
        fix: "Prefira Mana/Life on Kill, Life Gain on Hit ou Mana Regeneration Rate em vez de Physical Leech.",
      });
    }
    if (deadUtilityMods.length >= 2) {
      addFinding({
        pillar: "Equipamentos & Bases",
        severity: "MÉDIO",
        title: `${deadUtilityMods.length} mods mortos (Light Radius / Thorns) em slots ofensivos`,
        detail: `Mods sem impacto ocupando prefixos/sufixos: ${deadUtilityMods.slice(0, 3).join(" · ")}.`,
        fix: "Substitua por peças com Life, Resistências, Crit, Attack/Cast Speed ou Flat Damage.",
      });
    }
    if (isEndgame && (build.items || []).length >= 5 && !hasSkillLevelMod) {
      addFinding({
        pillar: "Equipamentos & Bases",
        severity: "MÉDIO",
        title: "Nenhum mod de '+Level to Skills' detectado nos equipamentos",
        detail: "No PoE 2, +Level to Projectile / Spell / Attack / Melee Skills na Arma, Quiver/Focus ou Amuleto é um dos maiores multiplicadores de DPS do jogo.",
        fix: `Busque +2/+3 to Level of all ${profile.isProjectile ? "Projectile" : profile.isSpell ? "Spell" : "Attack"} Skills na Arma, Off-hand ou Amuleto.`,
      });
    }

    // =========================================================================
    // PILLAR 5: Passive Tree Audit (4,916 Official 1.0 Nodes + BFS Upgrades)
    // =========================================================================
    const trapAllocated = [];
    const trapAllocatedSet = new Set();
    let offAllocated = 0;
    let defAllocated = 0;
    let notableCount = 0;
    let keystoneCount = 0;
    let jewelCount = 0;
    let travelCount = 0;

    // Build adjacency list & score all nodes once
    const nCount = nodes.length;
    const adj = Array.from({ length: nCount }, () => []);
    for (let i = 0; i < tree.edges.length; i++) {
      const e = tree.edges[i];
      if (!Array.isArray(e)) continue;
      const a = e[0];
      const b = e[1];
      if (a < nCount && b < nCount) {
        adj[a].push(b);
        adj[b].push(a);
      }
    }

    const nodeScores = new Array(nCount);
    for (let i = 0; i < nCount; i++) {
      const st = engine.getNodeStatsText(tree, nodes[i]);
      const ev = engine.evaluateTreeNode(nodes[i], st, profile);
      nodeScores[i] = { ...ev, statsText: st };
    }

    for (const idx of allocatedSet) {
      const n = nodes[idx];
      const kind = n[3];
      const sc = nodeScores[idx];

      if (kind === 1) notableCount++;
      else if (kind === 2) keystoneCount++;
      else if (kind === 3) jewelCount++;
      else if (kind === 5 || kind === 0) travelCount++;

      if (sc.off > sc.def && sc.off >= 10) offAllocated++;
      else if (sc.def >= sc.off && sc.def >= 10) defAllocated++;

      if (sc.avoid) {
        trapAllocatedSet.add(idx);
        trapAllocated.push({
          idx,
          id: n[0],
          name: n[4] || "Nó",
          kind,
          severity: sc.avoid.severity,
          reason: sc.avoid.reason,
          stats: sc.statsText,
        });
      }
    }

    for (const tr of trapAllocated) {
      addFinding({
        pillar: "Árvore de Passivas",
        severity: tr.severity,
        title: `Nó armadilha alocado na árvore: ${tr.name}`,
        detail: tr.reason,
        fix: `Desaloque ${tr.name} imediatamente e redirecione os pontos para os upgrades recomendados próximos.`,
        nodeIdx: tr.idx,
      });
      addAdjustment({
        pillar: "Árvore de Passivas",
        severity: tr.severity,
        before: `Árvore: ${tr.name} (alocado)`,
        after: `Desalocar ${tr.name} e realocar em Notable sinérgico`,
        beforeIcon: "",
        afterIcon: "",
        iconKind: "tree",
        impact: tr.reason,
        nodeIdx: tr.idx,
      });
    }

    const totalTagged = offAllocated + defAllocated;
    const defSharePct = totalTagged > 0 ? Math.round((defAllocated / totalTagged) * 100) : 0;
    const offSharePct = totalTagged > 0 ? 100 - defSharePct : 0;

    if (allocatedSet.size >= 45 && totalTagged >= 10 && defSharePct < 18) {
      addFinding({
        pillar: "Árvore de Passivas",
        severity: "ALTO",
        title: `Árvore muito focada só em Dano ("Glass Cannon"): ${offSharePct}% Dano / ${defSharePct}% Defesa`,
        detail: `Com apenas ${defSharePct}% de nós defensivos na árvore (${allocatedSet.size} pontos gastos), sua sobrevivência em mapas altos fica vulnerável.`,
        fix: `Aloque 2–3 clusters de ${defenseLayer} / Deflection / Resistências próximos à sua rota atual (veja as sugestões de 1–4 pontos abaixo).`,
      });
    }

    // BFS from user's ACTUAL allocated tree to find Top 5 nearby upgrades (1-4 pts away!)
    const nearestUpgrades = [];
    const freeAdjacentJewels = [];
    const upgradeTargetSet = new Set();
    const upgradePathSet = new Set();

    if (allocatedSet.size > 0) {
      const dist = new Int32Array(nCount).fill(-1);
      const parent = new Int32Array(nCount).fill(-1);
      const queue = new Int32Array(nCount);
      let head = 0, tail = 0;

      for (const a of allocatedSet) {
        dist[a] = 0;
        queue[tail++] = a;
      }

      const maxDepth = 6;
      while (head < tail) {
        const u = queue[head++];
        const d = dist[u];
        if (d >= maxDepth) continue;
        const nb = adj[u];
        for (let j = 0; j < nb.length; j++) {
          const v = nb[j];
          if (dist[v] !== -1) continue;
          if (nodeScores[v].avoid) continue;
          if (nodes[v][3] === 4) continue;
          dist[v] = d + 1;
          parent[v] = u;
          queue[tail++] = v;
        }
      }

      const preferDef = defSharePct < 28 ? 1.55 : 1.0;
      const candidates = [];

      for (let i = 0; i < nCount; i++) {
        const d = dist[i];
        if (d <= 0 || d > maxDepth) continue;
        const kind = nodes[i][3];
        if (kind === 3 && d <= 2) {
          freeAdjacentJewels.push({ idx: i, id: nodes[i][0], name: "Jewel Socket", cost: d });
        }
        if (kind !== 1) continue; // Notables
        const sc = nodeScores[i];
        const weighted = sc.off + sc.def * preferDef;
        if (weighted < 18) continue;
        const ratio = weighted / Math.pow(d, 0.9);
        candidates.push({
          idx: i,
          id: nodes[i][0],
          name: nodes[i][4] || "Notable",
          cost: d,
          role: sc.def * preferDef > sc.off ? "def" : "off",
          off: sc.off,
          def: sc.def,
          ratio,
          stats: sc.statsText,
        });
      }

      candidates.sort((a, b) => b.ratio - a.ratio);
      for (const cand of candidates.slice(0, 5)) {
        nearestUpgrades.push(cand);
        upgradeTargetSet.add(cand.idx);
        let cur = cand.idx;
        while (cur !== -1 && !allocatedSet.has(cur)) {
          upgradePathSet.add(cur);
          cur = parent[cur];
        }
      }

      if (freeAdjacentJewels.length) {
        const j0 = freeAdjacentJewels[0];
        addFinding({
          pillar: "Árvore de Passivas",
          severity: "MÉDIO",
          title: `Jewel Socket livre a apenas ${j0.cost} ponto(s) da sua árvore`,
          detail: "Jewels bem rolados (Crit, Attack/Cast Speed, % ES, Evasion, Freeze/Elemental) oferecem o melhor valor por ponto no PoE 2.",
          fix: `Invista ${j0.cost} pt(s) para abrir o Jewel Socket adjacente.`,
          nodeIdx: j0.idx,
        });
      }

      if (nearestUpgrades.length) {
        const topUp = nearestUpgrades[0];
        addAdjustment({
          pillar: "Árvore de Passivas",
          severity: "MÉDIO",
          before: "Próximo ponto de nível / respec barato",
          after: `Pegar ${topUp.name} (+${topUp.cost} pt${topUp.cost > 1 ? "s" : ""} · ${topUp.role === "def" ? "Defesa" : "DPS"})`,
          beforeIcon: "",
          afterIcon: "",
          iconKind: "tree",
          impact: topUp.stats,
          nodeIdx: topUp.idx,
        });
      }
    }

    // =========================================================================
    // PILLAR 6: Spirit & Attributes
    // =========================================================================
    if (stats.spirit !== null && stats.spiritUnreserved !== null) {
      if (stats.spiritUnreserved < 0) {
        addFinding({
          pillar: "Spirit & Atributos",
          severity: "CRÍTICO",
          title: `Spirit excedido em ${Math.abs(stats.spiritUnreserved)} pontos!`,
          detail: `Sua build tenta reservar mais Spirit do que o total disponível (${stats.spirit}). Uma ou mais auras/Heralds ficam desativadas no jogo.`,
          fix: "Equipe um Solar Amulet (+Spirit implícito), Peitoral com +Spirit ou remova suportes que aumentam o custo de reserva de Spirit.",
        });
      } else if (level >= 45 && stats.spiritUnreserved >= 30) {
        const recSp = auxSuggestions.find((a) => a.category === "defense" || a.category === "spirit");
        addFinding({
          pillar: "Spirit & Atributos",
          severity: "MÉDIO",
          title: `${stats.spiritUnreserved} de Spirit livre sem uso (de ${stats.spirit} total)`,
          detail: "Você tem Spirit sobrando suficiente para ativar mais uma aura defensiva ou utilitária sem perder nada.",
          fix: recSp
            ? `Ative ${recSp.name} (${recSp.role}) para aproveitar esse Spirit ocioso.`
            : "Ative Wind Dancer, Ghost Dance, Clarity ou Herbalism no Spirit livre.",
        });
      }
    }

    // =========================================================================
    // SCORE, GRADE & OVERLAY TREE PLAN
    // =========================================================================
    // Cap penalty per pillar so one bad category doesn't unfairly zero everything unless truly broken
    const pillarPenalty = {};
    for (const f of findings) {
      const pen = SEV_PENALTY[f.severity] || 0;
      if (!pen) continue;
      pillarPenalty[f.pillar] = Math.min(40, (pillarPenalty[f.pillar] || 0) + pen);
    }
    const totalPenalty = Object.values(pillarPenalty).reduce((acc, v) => acc + v, 0);
    const score = Math.max(5, Math.min(100, 100 - totalPenalty));
    const grade =
      score >= 90 ? "S" : score >= 75 ? "A" : score >= 60 ? "B" : score >= 40 ? "C" : "D";
    const verdict =
      grade === "S"
        ? "Excelente — build alinhada com a 1.0 e pronta para Endgame."
        : grade === "A"
        ? "Sólida — pequenos ajustes pontuais vão liberar mais DPS/EHP."
        : grade === "B"
        ? "Funcional, mas possui gargalos claros que reduzem DPS ou sobrevivência."
        : grade === "C"
        ? "Atenção — há falhas importantes em suportes, resistências ou passivas."
        : "Crítico — problemas graves estão sabotando o dano ou a sobrevivência da build.";

    // Sort findings & adjustments by severity
    findings.sort((a, b) => (SEV_RANK[b.severity] || 0) - (SEV_RANK[a.severity] || 0));
    adjustments.sort((a, b) => (SEV_RANK[b.severity] || 0) - (SEV_RANK[a.severity] || 0));

    const counts = {
      crit: findings.filter((f) => f.severity === "CRÍTICO").length,
      high: findings.filter((f) => f.severity === "ALTO").length,
      med: findings.filter((f) => f.severity === "MÉDIO").length,
      ok: findings.filter((f) => f.severity === "OK").length,
    };

    // Build importedTreePlan compatible with PassiveTreeCanvas
    const startIdx = lookups.nodeIdxById.get(String(cls.startNodeId)) ?? (allocatedSet.size ? Array.from(allocatedSet)[0] : 0);
    const importedNotables = [];
    for (const idx of allocatedSet) {
      const n = nodes[idx];
      if (n[3] === 1 || n[3] === 2 || n[3] === 3) {
        const sc = nodeScores[idx];
        importedNotables.push({
          idx,
          id: n[0],
          name: n[4] || (n[3] === 3 ? "Jewel Socket" : "Notable"),
          kind: n[3],
          role: sc.avoid ? "avoid" : sc.def > sc.off ? "def" : "off",
          cost: 0,
          stats: sc.statsText,
        });
      }
    }

    const importedTreePlan = {
      mode: "imported",
      startIdx,
      allocatedSet,
      avoidIdxSet: trapAllocatedSet,
      trapAllocatedSet,
      upgradeTargetSet,
      upgradePathSet,
      recommendedNotables: [
        ...nearestUpgrades.map((u) => ({ ...u, isUpgrade: true })),
        ...importedNotables,
      ],
      avoidNodes: trapAllocated,
      summaryStats: {
        pointsUsed: allocatedSet.size,
        notablesCount: notableCount,
        keystonesCount: keystoneCount,
        jewelsCount: jewelCount,
        travelCount,
        offenseSharePct: offSharePct,
        defenseSharePct: defSharePct,
      },
    };

    return {
      build,
      detected: {
        classId: cls.id,
        className: cls.name,
        ascendancyId: asc.id,
        ascendancyName: asc.name,
        mainSkillId: mainSkillObj.id,
        mainSkillName: mainSkillObj.name,
        mainSkillIcon: mainSkillObj.icon || "",
        defenseLayer,
        scalingStyle,
        level,
      },
      score,
      grade,
      verdict,
      counts,
      stats,
      parsedGroups,
      findings,
      adjustments,
      nearestUpgrades,
      importedTreePlan,
    };
  }

  /**
   * Generates realistic PoB2 XML demo builds (1 with classic traps + 1 healthy)
   * using real Patch 1.0 passive tree node IDs from the loaded dataset!
   */
  function createDemoPobXml(dataset, preset = "faulty_ice_shot") {
    const findNodeId = (name) => {
      const n = (dataset.tree && dataset.tree.nodes || []).find(
        (x) => x[4] && x[4].toLowerCase() === name.toLowerCase()
      );
      return n ? String(n[0]) : null;
    };

    if (preset === "faulty_spark") {
      const start = (dataset.classes.find((c) => c.id === "sorceress") || {}).startNodeId || "54447";
      const ids = [
        start,
        findNodeId("Resolute Technique"),
        findNodeId("Pure Power"),
        findNodeId("Stormcharged"),
      ].filter(Boolean);
      return `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="81" targetVersion="1_0" className="Sorceress" ascendClassName="Stormweaver" mainSocketGroup="1" name="Demo Spark com Falhas">
    <PlayerStat stat="Life" value="1120"/>
    <PlayerStat stat="EnergyShield" value="780"/>
    <PlayerStat stat="Evasion" value="0"/>
    <PlayerStat stat="Armour" value="200"/>
    <PlayerStat stat="FireResist" value="62"/>
    <PlayerStat stat="ColdResist" value="75"/>
    <PlayerStat stat="LightningResist" value="48"/>
    <PlayerStat stat="ChaosResist" value="-35"/>
    <PlayerStat stat="Spirit" value="100"/>
    <PlayerStat stat="SpiritUnreserved" value="100"/>
    <PlayerStat stat="CritChance" value="31"/>
    <PlayerStat stat="CombinedDPS" value="42000"/>
  </Build>
  <Tree activeSpec="1">
    <Spec treeVersion="1_0" nodes="${ids.join(",")}"/>
  </Tree>
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true" slot="Weapon 1" label="Spark" mainActiveSkill="1">
        <Gem nameSpec="Spark" level="19" quality="0" enabled="true"/>
        <Gem nameSpec="Brutality I" level="19" quality="0" enabled="true"/>
        <Gem nameSpec="Controlled Destruction" level="19" quality="0" enabled="true"/>
        <Gem nameSpec="Arcane Tempo" level="19" quality="0" enabled="true"/>
      </Skill>
    </SkillSet>
  </Skills>
  <Items activeItemSet="1">
    <Item id="1">
Rarity: RARE
Blight Spire
Withered Wand
Item Level: 76
Implicits: 0
Adds 12 to 24 Physical Damage to Attacks
+18% to Fire Resistance
+15% to Light Radius
    </Item>
    <Item id="2">
Rarity: RARE
Gale Tread
Velvet Slippers
Item Level: 72
Implicits: 0
+42 to Maximum Life
+22% to Cold Resistance
    </Item>
    <ItemSet id="1">
      <Slot name="Weapon 1" itemId="1"/>
      <Slot name="Boots" itemId="2"/>
    </ItemSet>
  </Items>
</PathOfBuilding2>`;
    }

    // Default: Faulty Ice Shot Deadeye (classic traps for demo)
    const rangerStart = (dataset.classes.find((c) => c.id === "ranger") || {}).startNodeId || "50459";
    const ids = [
      rangerStart,
      findNodeId("Avatar of Fire"),
      findNodeId("Honed Instincts"),
      findNodeId("Master Fletching"),
      findNodeId("Falcon Dive"),
      findNodeId("Blur"),
    ].filter(Boolean);

    return `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="82" targetVersion="1_0" className="Ranger" ascendClassName="Deadeye" mainSocketGroup="1" name="Demo Ice Shot com Armadilhas (Mobalytics/PoB2)">
    <PlayerStat stat="Life" value="1380"/>
    <PlayerStat stat="EnergyShield" value="490"/>
    <PlayerStat stat="Evasion" value="9400"/>
    <PlayerStat stat="Armour" value="0"/>
    <PlayerStat stat="FireResist" value="75"/>
    <PlayerStat stat="ColdResist" value="54"/>
    <PlayerStat stat="LightningResist" value="66"/>
    <PlayerStat stat="ChaosResist" value="-25"/>
    <PlayerStat stat="Spirit" value="100"/>
    <PlayerStat stat="SpiritUnreserved" value="40"/>
    <PlayerStat stat="HitChance" value="87.5"/>
    <PlayerStat stat="CritChance" value="38.2"/>
    <PlayerStat stat="CombinedDPS" value="58400"/>
  </Build>
  <Tree activeSpec="1">
    <Spec treeVersion="1_0" nodes="${ids.join(",")}"/>
  </Tree>
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true" slot="Weapon 1" label="Ice Shot" mainActiveSkill="1">
        <Gem nameSpec="Ice Shot" level="19" quality="10" enabled="true"/>
        <Gem nameSpec="Elemental Confluence" level="19" quality="0" enabled="true"/>
        <Gem nameSpec="Multishot I" level="19" quality="0" enabled="true"/>
        <Gem nameSpec="Biting Frost I" level="19" quality="0" enabled="true"/>
      </Skill>
      <Skill enabled="true" slot="Body Armour" label="Herald of Ice" mainActiveSkill="1">
        <Gem nameSpec="Herald of Ice" level="18" quality="0" enabled="true"/>
        <Gem nameSpec="Ice Bite I" level="18" quality="0" enabled="true"/>
      </Skill>
    </SkillSet>
  </Skills>
  <Items activeItemSet="1">
    <Item id="1">
Rarity: RARE
Viper String
Composite Bow
Item Level: 75
Implicits: 0
+48% increased Spell Damage
Adds 14 to 28 Cold Damage to Attacks
4% of Physical Attack Damage Leeched as Mana
    </Item>
    <Item id="2">
Rarity: RARE
Bramble Quiver
Toxic Quiver
Item Level: 76
Implicits: 1
25% increased Poison Magnitude
Adds 8 to 15 Fire Damage to Attacks
+12% to Light Radius
    </Item>
    <Item id="3">
Rarity: RARE
Iron Greaves
Steel Plate
Item Level: 78
Implicits: 0
+85 to Maximum Life
+26% to Fire Resistance
    </Item>
    <Item id="4">
Rarity: RARE
Dusk Stride
Laced Boots
Item Level: 74
Implicits: 0
+54 to Maximum Life
+22% to Lightning Resistance
    </Item>
    <ItemSet id="1">
      <Slot name="Weapon 1" itemId="1"/>
      <Slot name="Weapon 2" itemId="2"/>
      <Slot name="Body Armour" itemId="3"/>
      <Slot name="Boots" itemId="4"/>
    </ItemSet>
  </Items>
</PathOfBuilding2>`;
  }

  function formatAuditReportText(report) {
    const lines = [];
    lines.push(`=== PoE 2 BUILD FORGE 1.0 — RELATÓRIO DE AUDITORIA ===`);
    lines.push(`Build: ${report.build.buildName} (${report.build.sourceLabel})`);
    lines.push(`Classe/Skill: ${report.detected.className} (${report.detected.ascendancyName}) · ${report.detected.mainSkillName} · Nv ${report.detected.level}`);
    lines.push(`Nota de Saúde: ${report.score}/100 (Rank ${report.grade}) — ${report.verdict}`);
    lines.push(`Resumo: ${report.counts.crit} Crítico(s) · ${report.counts.high} Alto(s) · ${report.counts.med} Médio(s)`);
    lines.push("");
    lines.push("-- PROBLEMAS DETECTADOS --");
    for (const f of report.findings) {
      if (f.severity === "OK") continue;
      lines.push(`[${f.severity}] (${f.pillar}) ${f.title}`);
      lines.push(`   Causa: ${f.detail}`);
      lines.push(`   Ajuste: ${f.fix}`);
    }
    if (report.adjustments.length) {
      lines.push("");
      lines.push("-- PLANO DE AÇÃO (ANTES -> DEPOIS) --");
      report.adjustments.forEach((a, i) => {
        lines.push(`${i + 1}. [${a.severity}] ${a.before}  ==>  ${a.after}`);
      });
    }
    if (report.nearestUpgrades.length) {
      lines.push("");
      lines.push("-- MELHORES NOTABLES A 1-4 PONTOS DA SUA ÁRVORE --");
      report.nearestUpgrades.forEach((u) => {
        lines.push(`• ${u.name} (+${u.cost} pts · ${u.role === "def" ? "DEF" : "DPS"}): ${u.stats}`);
      });
    }
    return lines.join("\n");
  }

  const api = {
    auditBuild,
    createDemoPobXml,
    formatAuditReportText,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.PoE2BuildAuditor = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
