/**
 * UI Controller for PoE 2 Build Forge 1.0 Web Application.
 */

(function () {
  "use strict";

  const PRESETS = {
    ice_shot: {
      classId: "ranger",
      ascendancyId: "Ranger1",
      mainSkillId: "IceShotPlayer",
      secondarySkillId: "SnipePlayer",
      spiritSkillId: "HeraldOfIcePlayer",
      defenseLayer: "EV/ES",
      scalingStyle: "crit",
      pointBudget: 95,
      offenseRatio: 0.62,
    },
    tornado_shot: {
      classId: "ranger",
      ascendancyId: "Ranger1",
      mainSkillId: "TornadoShotPlayer",
      secondarySkillId: "SnipePlayer",
      spiritSkillId: "HeraldOfIcePlayer",
      defenseLayer: "EV/ES",
      scalingStyle: "crit",
      pointBudget: 95,
      offenseRatio: 0.65,
    },
    lightning_arrow: {
      classId: "ranger",
      ascendancyId: "Ranger1",
      mainSkillId: "LightningArrowPlayer",
      secondarySkillId: "LightningRodPlayer",
      spiritSkillId: "HeraldOfThunderPlayer",
      defenseLayer: "EV/ES",
      scalingStyle: "crit",
      pointBudget: 95,
      offenseRatio: 0.65,
    },
    spark: {
      classId: "sorceress",
      ascendancyId: "Sorceress1",
      mainSkillId: "SparkPlayer",
      secondarySkillId: "OrbOfStormsPlayer",
      spiritSkillId: "ArchmagePlayer",
      defenseLayer: "ES",
      scalingStyle: "crit",
      pointBudget: 95,
      offenseRatio: 0.6,
    },
    sunder: {
      classId: "warrior",
      ascendancyId: "Warrior1",
      mainSkillId: "SunderPlayer",
      secondarySkillId: "HammerOfTheGodsPlayer",
      spiritSkillId: "AncestralWarriorTotemPlayer",
      defenseLayer: "AR",
      scalingStyle: "noncrit",
      pointBudget: 95,
      offenseRatio: 0.55,
    },
  };

  let dataset = null;
  let currentBuild = null;
  let treeCanvas = null;
  let sidebarMode = "rec";
  let actGearFilter = "all";
  let auditReport = null;
  let auditFilter = "all";
  let auditInputCache = "";
  let auditError = null;
  let auditBusy = false;
  let treeViewMode = "recommended";

  const state = { ...PRESETS.ice_shot };

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function sevBadge(sev) {
    const cls =
      sev === "CRÍTICO"
        ? "badge-crit"
        : sev === "ALTO"
        ? "badge-high"
        : sev === "OK"
        ? "badge-ok"
        : sev === "INFO"
        ? "badge-cyan"
        : "badge-med";
    return `<span class="badge ${cls}">${esc(sev)}</span>`;
  }

  const ART_CDNS = [
    "https://cdn.jsdelivr.net/gh/repoe-fork/poe2@master/data/",
    "https://repoe-fork.github.io/poe2/",
    "https://raw.githubusercontent.com/repoe-fork/poe2/master/data/",
  ];

  window.__poeIconFallback = function (img) {
    const step = parseInt(img.dataset.fb || "0", 10) + 1;
    const p = img.dataset.path || "";
    if (step < ART_CDNS.length && p) {
      img.dataset.fb = String(step);
      img.src = ART_CDNS[step] + p;
    } else if (img.parentElement) {
      img.parentElement.style.display = "none";
    }
  };

  // CSP-safe image fallback listener (no inline onerror attributes required)
  document.addEventListener(
    "error",
    (ev) => {
      const target = ev.target;
      if (target && target.tagName === "IMG" && target.dataset && target.dataset.path) {
        window.__poeIconFallback(target);
      }
    },
    true
  );

  // Host postMessage bridge when running inside Guia do Exilado (Angular + Electron)
  const pendingHostCalls = new Map();
  let hostReqSeq = 1;
  window.addEventListener("message", (ev) => {
    const d = ev.data;
    if (!d || d.type !== "build-forge:import-url:reply") return;
    const cb = pendingHostCalls.get(d.reqId);
    if (cb) {
      pendingHostCalls.delete(d.reqId);
      cb(d.result);
    }
  });

  function resolveUrlViaHost(url) {
    return new Promise((resolve) => {
      const reqId = `bf_${hostReqSeq++}_${Date.now()}`;
      const timer = setTimeout(() => {
        if (pendingHostCalls.has(reqId)) {
          pendingHostCalls.delete(reqId);
          resolve({
            ok: false,
            code: "HOST_TIMEOUT",
            error: "Tempo esgotado aguardando o importador do Guia do Exilado.",
            hint: "Cole o código PoB2 (eN...) ou arquivo .build diretamente aqui.",
          });
        }
      }, 15000);
      pendingHostCalls.set(reqId, (result) => {
        clearTimeout(timer);
        resolve(result);
      });
      window.parent.postMessage({ type: "build-forge:import-url", reqId, url }, "*");
    });
  }

  function copyTextSafe(text) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "build-forge:copy", text: String(text || "") }, "*");
    }
    navigator.clipboard?.writeText(String(text || "")).catch(() => {});
  }

  function poeIconHtml(iconPath, kind = "gem", alt = "") {
    if (!iconPath) return "";
    const p = esc(iconPath);
    const cls = kind === "item" ? "poe-icon-wrap poe-icon-item" : "poe-icon-wrap poe-icon-gem";
    return `<span class="${cls}"><img src="${ART_CDNS[0]}${p}" data-path="${p}" data-fb="0" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" /></span>`;
  }

  function populateSelects() {
    const selClass = document.getElementById("sel-class");
    selClass.innerHTML = dataset.classes
      .map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${c.attrs.join("/")})</option>`)
      .join("");
    selClass.value = state.classId;
    populateAscendancies();

    const activeOnly = dataset.skills.filter((s) => s.gemType === "active");
    const spiritPool = dataset.skills.filter(
      (s) => s.gemType === "spirit" || s.name.toLowerCase().includes("herald") || s.name.toLowerCase().includes("wind dancer") || s.name.toLowerCase().includes("combat frenzy")
    );

    const skillOpts = activeOnly
      .map((s) => {
        const ul = window.PoE2ForgeEngine.getTierUnlock(s.tier).level;
        return `<option value="${esc(s.id)}">${esc(s.name)} [Nv ${ul} · T${s.tier}] ${s.weapons.length ? "(" + s.weapons[0] + ")" : ""}</option>`;
      })
      .join("");

    document.getElementById("sel-main-skill").innerHTML = skillOpts;
    document.getElementById("sel-sec-skill").innerHTML = `<option value="">— Nenhuma —</option>${skillOpts}`;
    document.getElementById("sel-spirit-skill").innerHTML =
      `<option value="">— Nenhuma —</option>` +
      spiritPool.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");

    syncControlsFromState();
  }

  function populateAscendancies() {
    const cls = dataset.classes.find((c) => c.id === state.classId) || dataset.classes[0];
    const selAsc = document.getElementById("sel-asc");
    selAsc.innerHTML = cls.ascendancies.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join("");
    if (!cls.ascendancies.some((a) => a.id === state.ascendancyId)) {
      state.ascendancyId = cls.ascendancies[0].id;
    }
    selAsc.value = state.ascendancyId;
  }

  function syncControlsFromState() {
    document.getElementById("sel-class").value = state.classId;
    populateAscendancies();
    const setIfExists = (id, val) => {
      const el = document.getElementById(id);
      if (Array.from(el.options).some((o) => o.value === val)) el.value = val;
    };
    setIfExists("sel-main-skill", state.mainSkillId);
    setIfExists("sel-sec-skill", state.secondarySkillId || "");
    setIfExists("sel-spirit-skill", state.spiritSkillId || "");
    document.getElementById("sel-defense").value = state.defenseLayer;
    document.getElementById("sel-scaling").value = state.scalingStyle;
    document.getElementById("rng-points").value = state.pointBudget;
    document.getElementById("lbl-points").textContent = `${state.pointBudget} pts`;
    const pct = Math.round(state.offenseRatio * 100);
    document.getElementById("rng-ratio").value = pct;
    document.getElementById("lbl-ratio").textContent = `${pct}% Dano / ${100 - pct}% Def`;
  }

  function recompute() {
    currentBuild = window.PoE2ForgeEngine.generateBuild(dataset, state);
    renderKPIs();
    renderOverview();
    renderLeveling();
    renderGems();
    renderGear();
    renderAvoidAll();
    renderTreeSidebar();
    if (treeCanvas) {
      treeCanvas.setData(dataset.tree, getActiveTreePlan());
    }
  }

  function renderKPIs() {
    const { profile, mainSupports, equipment, treePlan } = currentBuild;
    const totalTraps =
      mainSupports.avoid.length +
      equipment.avoidBases.length +
      equipment.avoidMods.length +
      treePlan.avoidNodes.length;

    document.getElementById("kpi-strip").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Arquétipo Ativo</div>
        <div class="kpi-val">${esc(profile.skill.name)}</div>
        <div class="kpi-sub">${esc(profile.cls.name)} · ${esc(profile.asc.name)} · ${esc(profile.primaryElement.toUpperCase())}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Rota Calculada na Árvore 1.0</div>
        <div class="kpi-val">${treePlan.summary.pointsUsed} pts</div>
        <div class="kpi-sub">${treePlan.summary.notablesCount} Notables · ${treePlan.summary.jewelsCount} Jewel(s) · ${treePlan.summary.offenseSharePct}% Dano / ${treePlan.summary.defenseSharePct}% Def</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Arma &amp; Defesa Base</div>
        <div class="kpi-val">${esc(profile.weaponClass)} · ${esc(profile.defenseLayer)}</div>
        <div class="kpi-sub">${esc(equipment.slots[0]?.bases[0]?.name || "")}${equipment.slots[1]?.bases[0] ? " + " + esc(equipment.slots[1].bases[0].name) : ""}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Armadilhas Detectadas</div>
        <div class="kpi-val" style="color:var(--red)">${totalTraps} alertas</div>
        <div class="kpi-sub">${mainSupports.avoid.length} gemas · ${treePlan.avoidNodes.length} passivas · ${equipment.avoidBases.length + equipment.avoidMods.length} gear/mods</div>
      </div>
    `;
  }

  function buildExportText() {
    const { profile, mainSupports, secondarySupports, spiritSupports, auxiliarySkills, equipment, actGearProgression, treePlan, levelingPlan } = currentBuild;
    const lines = [
      `=== PoE 2 BUILD FORGE (Patch 1.0 Conquerors of Wraeclast) ===`,
      `Classe: ${profile.cls.name} (${profile.asc.name})`,
      `Habilidade Principal: ${profile.skill.name} [Tier ${levelingPlan.unlockInfo.tier} · Nv ${levelingPlan.unlockInfo.level} · ${profile.primaryElement.toUpperCase()} · ${profile.weaponClass}]`,
      `Defesa: ${profile.defenseLayer} | Escalonamento: ${profile.scalingStyle.toUpperCase()}`,
      ``,
      `-- TRILHA DE LEVELING & RESPEC BARATO --`,
      ...levelingPlan.stages.map((st) => `* [${st.label}] ${st.primary.name} (${st.gemTier} · ${st.respecCost})${st.companion ? " | Combo: " + st.companion : ""}`),
      ``,
      `-- SALTOS DE BASE DE ARMA (${levelingPlan.weaponProgression.weaponClass}) --`,
      ...levelingPlan.weaponProgression.breakpoints.map((bp) => `* Lv ${bp.lvl} (${bp.act}) ${bp.name}: ${bp.dps ? "DPS " + bp.dps + " (" + (bp.jumpPct >= 0 ? "+" : "") + bp.jumpPct + "%) " : ""}[${bp.tier}]`),
      ``,
      `-- MELHORES BASES POR ATO (ARMADURAS, OFF-HAND & ACESSÓRIOS) --`,
      ...(actGearProgression || []).map((a) => {
        const arm = a.armours.map((x) => `${x.slot}: ${x.name} (Nv ${x.lvl})`).join(" | ");
        const off = a.offhand ? ` | ${a.offhand.slot}: ${a.offhand.name}` : "";
        const acc = a.accessories.map((x) => x.name).join(" / ");
        return `* ${a.label} (${a.lvlRange}): ${arm}${off} | Acessórios: ${acc}`;
      }),
      ``,
      `-- ASCENDANCY (8 PONTOS) --`,
      ...treePlan.recommendedAscendancy.map((a, i) => `${i + 1}. ${a.name}: ${(a.stats || []).join("; ")}`),
      ``,
      `-- SUPORTES RECOMENDADOS (${profile.skill.name}) --`,
      ...mainSupports.recommended.map((s) => `+ ${s.name} (${s.stats.join(" | ")})`),
    ];
    if (secondarySupports) {
      lines.push(``, `-- SKILL SECUNDÁRIA (${profile.secondarySkill.name}) --`);
      secondarySupports.recommended.forEach((s) => lines.push(`+ ${s.name}`));
    }
    if (spiritSupports) {
      lines.push(``, `-- SPIRIT / HERALD (${profile.spiritSkill.name}) --`);
      spiritSupports.recommended.forEach((s) => lines.push(`+ ${s.name}`));
    }
    if (auxiliarySkills && auxiliarySkills.length) {
      lines.push(``, `-- KIT DE HABILIDADES SECUNDÁRIAS, UTILIDADE & SPIRIT --`);
      auxiliarySkills.forEach((ax) => {
        lines.push(`* ${ax.name} [${ax.role} · T${ax.tier} Nv ${ax.unlockLevel}]: ${ax.supports.map((s) => s.name).join(" + ")}`);
      });
    }
    lines.push(``, `-- BASES DE EQUIPAMENTO --`);
    equipment.slots.forEach((sl) => {
      lines.push(`* ${sl.slot}: ${sl.bases.map((b) => b.name).join(" / ")}`);
    });
    lines.push(``, `-- PASSIVE TREE (${treePlan.summary.pointsUsed} PTS) --`);
    treePlan.recommendedNotables.forEach((n) => lines.push(`* ${n.name} [${n.role.toUpperCase()}] (+${n.cost} pts)`));
    lines.push(``, `-- O QUE EVITAR (NÃO PREJUDICAR O DANO) --`);
    mainSupports.avoid.slice(0, 6).forEach((s) => lines.push(`! Gema [${s.severity}] ${s.name}: ${s.reason}`));
    treePlan.avoidNodes.slice(0, 6).forEach((n) => lines.push(`! Passiva [${n.severity}] ${n.name}: ${n.reason}`));
    equipment.avoidMods.slice(0, 4).forEach((m) => lines.push(`! Mod [${m.severity}] ${m.mod}: ${m.reason}`));
    lines.push(``, `GGG 1.0 Allocated Node IDs (${treePlan.allocatedNodeIds.length}):`, treePlan.allocatedNodeIds.join(","));
    return lines.join("\n");
  }

  function renderLeveling() {
    const { profile, levelingPlan } = currentBuild;
    const { unlockInfo, stages, weaponProgression, campaignLayers, zeroRespecRules } = levelingPlan;

    const tierBadge = (tier) => {
      if (tier.includes("25%")) return `<span class="badge badge-crit">🔥 ${esc(tier)}</span>`;
      if (tier.includes("15%")) return `<span class="badge badge-high">⚡ ${esc(tier)}</span>`;
      if (tier.includes("10%")) return `<span class="badge badge-off">📈 ${esc(tier)}</span>`;
      if (tier.includes("TÁTICO")) return `<span class="badge badge-gold">🎯 ${esc(tier)}</span>`;
      if (tier.includes("ENDGAME")) return `<span class="badge badge-def">★ ${esc(tier)}</span>`;
      return `<span class="badge badge-med">${esc(tier)}</span>`;
    };

    const maxDps = Math.max(1, ...weaponProgression.breakpoints.map((b) => b.dps || 0));

    document.getElementById("tab-leveling").innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2>1. Saltos de Base de Arma (${esc(weaponProgression.weaponClass)}) — +10% / +15% / +25%+ DPS Base</h2>
          <span class="badge badge-gold">${weaponProgression.breakpoints.length} marcos do Nv 1 ao Endgame</span>
        </div>
        <div class="tip-banner" style="margin-top:0;margin-bottom:14px">${esc(unlockInfo.patch10Note)}</div>
        <div class="item-list">
          ${weaponProgression.breakpoints
            .map(
              (bp) => `
            <div class="row-item ${bp.tier.includes("25%") ? "is-good" : bp.tier.includes("15%") ? "is-def" : ""}">
              <div class="row-with-icon">
                ${poeIconHtml(bp.icon, "item", bp.name)}
                <div class="row-body">
                  <div class="row-title">
                    <span><strong>Nv ${bp.lvl}</strong> (${esc(bp.act)}) — <strong>${esc(bp.name)}</strong>${bp.dps ? ` · <span style="color:var(--gold)">${bp.dps} DPS base</span> <span style="color:var(--text-muted);font-weight:400">(${bp.dmin}-${bp.dmax} @ ${bp.aps} APS · ${bp.crit}% crit · ${bp.cumMult}x vs Nv1)</span>` : ""}</span>
                    <span style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                      ${bp.jumpPct > 0 ? `<span class="badge ${bp.jumpPct >= 25 ? "badge-crit" : bp.jumpPct >= 15 ? "badge-high" : "badge-off"}">+${bp.jumpPct}% DPS</span>` : ""}
                      ${tierBadge(bp.tier)}
                    </span>
                  </div>
                  ${
                    bp.dps
                      ? `<div style="height:6px;background:var(--surface-elevated);border-radius:4px;overflow:hidden;margin:6px 0"><div style="height:100%;width:${Math.max(6, Math.round((bp.dps / maxDps) * 100))}%;background:${bp.jumpPct >= 25 ? "var(--gold)" : bp.jumpPct >= 15 ? "var(--ice)" : "var(--green)"}"></div></div>`
                      : ""
                  }
                  ${bp.imp ? `<div class="row-stats"><strong>Implícito:</strong> ${esc(bp.imp)}</div>` : ""}
                  <div class="row-why">${esc(bp.note)}</div>
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>
        ${
          weaponProgression.skippedTraps.length
            ? `<div style="margin-top:12px">
                <div style="font-size:12px;font-weight:700;color:var(--red);margin-bottom:6px">Bases de Arma Puladas no Leveling (Armadilhas):</div>
                <div class="item-list">
                  ${weaponProgression.skippedTraps
                    .map(
                      (t) => `<div class="row-item is-avoid"><div class="row-with-icon">${poeIconHtml(t.icon, "item", t.name)}<div class="row-body"><div class="row-title"><span>Pular: ${esc(t.name)} (Nv ${t.lvl} · DPS ${t.dps})</span><span class="badge badge-crit">EVITAR</span></div><div class="row-why">${esc(t.reason)}</div></div></div></div>`
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }
      </div>

      <div class="card">
        <div class="card-header">
          <h2>2. Transição de Habilidades &amp; Suportes — ${esc(profile.skill.name)}</h2>
          <span class="badge badge-gold">Desbloqueio 1.0: Tier ${unlockInfo.tier} (~Nv ${unlockInfo.level} · ${esc(unlockInfo.act)})</span>
        </div>
        <div class="item-list">
          ${stages
            .map(
              (st, idx) => `
            <div class="row-item ${st.isFinal ? "is-def" : "is-good"}">
              <div class="row-with-icon">
                ${poeIconHtml(st.primary.icon, "gem", st.primary.name)}
                <div class="row-body">
                  <div class="row-title">
                    <span>${idx + 1}. ${esc(st.label)} — <strong>${esc(st.primary.name)}</strong>${st.alternative ? ` <span style="color:var(--text-muted);font-weight:400">(Alt: ${esc(st.alternative)})</span>` : ""}</span>
                    <span style="display:flex;gap:6px;flex-wrap:wrap">
                      <span class="badge badge-gold">${esc(st.gemTier)}</span>
                      <span class="badge badge-def">${st.primary.compatPct}% compat · Respec: ${esc(st.respecCost)}</span>
                    </span>
                  </div>
                  <div class="row-why">${esc(st.primary.why)}</div>
                  ${st.companion ? `<div class="row-stats" style="margin-top:5px"><strong>Combo / Spirit nesta faixa:</strong> ${esc(st.companion)}</div>` : ""}
                  ${
                    st.reusableSupports && st.reusableSupports.length
                      ? `<div class="row-stats" style="margin-top:4px"><strong>Suportes reaproveitados:</strong> ${st.reusableSupports.map((x) => esc(x)).join(" · ")}</div>`
                      : ""
                  }
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2>3. Camadas de Campanha por Ato (Armaduras, Resistências, Runas &amp; Crit Swap)</h2>
          <span class="badge badge-off">Ato 1 → Mapas</span>
        </div>
        <div class="item-list">
          ${campaignLayers
            .map(
              (cl) => `
            <div class="row-item is-good">
              <div class="row-title">
                <span>${esc(cl.phase)} — ${esc(cl.focus)}</span>
                <span class="badge badge-gold">Respec estimado: ${esc(cl.respecBudget)}</span>
              </div>
              <div class="row-stats"><strong>Arma:</strong> ${esc(cl.weaponTip)}</div>
              <div class="row-why" style="margin-top:3px"><strong>Defesa &amp; Gear:</strong> ${esc(cl.gearAndDefense)}</div>
              <div class="row-stats" style="margin-top:4px"><strong>Runas &amp; Craft:</strong> ${esc(cl.runesAndCraft)}</div>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="two-col">
        <div class="card">
          <div class="card-header">
            <h3>4. Núcleo Permanente da Árvore (0 Ouro)</h3>
            <span class="badge badge-def">Base Sólida</span>
          </div>
          <div class="item-list">
            ${zeroRespecRules.earlyTreeSafe.map((r) => `<div class="row-item is-def"><div class="row-why">${esc(r)}</div></div>`).join("")}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>5. Estratégia de Respec Barato (Quando Vale Gastar Ouro)</h3>
            <span class="badge badge-high">Alto Custo-Benefício</span>
          </div>
          <div class="item-list">
            ${zeroRespecRules.earlyTreeAvoid.map((r) => `<div class="row-item is-avoid"><div class="row-why">${esc(r)}</div></div>`).join("")}
          </div>
          <div class="tip-banner">${esc(zeroRespecRules.hoodedOneTip)}</div>
        </div>
      </div>
    `;
  }

  function renderOverview() {
    const { profile, mainSupports, treePlan, equipment } = currentBuild;
    const isIceShot = profile.skill.name === "Ice Shot";
    document.getElementById("tab-overview").innerHTML = `
      <div class="two-col">
        <div class="card">
          <div class="card-header">
            <div style="display:flex;align-items:center;gap:10px">
              ${poeIconHtml(profile.skill.icon, "gem", profile.skill.name)}
              <h2>Mecânica da Habilidade: ${esc(profile.skill.name)}</h2>
            </div>
            <span class="badge badge-off">Tier ${profile.skill.tier} · ${esc(profile.primaryElement.toUpperCase())}</span>
          </div>
          <p style="margin-top:0">${esc(profile.skill.desc)}</p>
          <div class="item-list">
            ${(profile.skill.stats || []).map((st) => `<div class="row-item is-good"><div class="row-why">${esc(st)}</div></div>`).join("")}
          </div>
          ${
            isIceShot
              ? `<div class="tip-banner"><strong>Rotação Modelo Ice Shot Deadeye 1.0:</strong> Use <strong>Ice Shot</strong> para limpar packs, aplicar Chill/Freeze e ativar <em>Herald of Ice + Ice Bite II</em>. Em chefes/raros, aplique <strong>Freezing Mark</strong> → congele com <strong>Ice Shot</strong> → dispare <strong>Snipe</strong> com <em>Perfect Timing</em> (consumindo Freeze múltiplas vezes na 1.0!).</div>`
              : ""
          }
        </div>

        <div class="card">
          <div class="card-header">
            <h2>Ordem de Ascendancy: ${esc(profile.asc.name)}</h2>
            <span class="badge badge-gold">8 Pontos</span>
          </div>
          <div class="item-list">
            ${treePlan.recommendedAscendancy
              .map(
                (a, idx) => `
              <div class="row-item is-good">
                <div class="row-title"><span>${idx + 1}. ${esc(a.name)}</span><span class="badge badge-gold">Lab ${idx + 1}</span></div>
                <div class="row-stats">${esc((a.stats || []).join(" · ") || "Habilidade especial de Ascendancy")}</div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="two-col">
        <div class="card">
          <div class="card-header">
            <h2>Resumo Rápido: Usar vs. Evitar</h2>
            <span class="badge badge-crit">Proteção de DPS</span>
          </div>
          <div class="item-list">
            <div class="row-item is-good">
              <div class="row-title"><span>Top Suportes (${esc(profile.skill.name)})</span></div>
              <div class="row-why">${mainSupports.recommended.map((s) => esc(s.name)).join(" · ")}</div>
            </div>
            <div class="row-item is-avoid">
              <div class="row-title"><span>Suportes para EVITAR</span><span class="badge badge-crit">Trap</span></div>
              <div class="row-why">${mainSupports.avoid.slice(0, 5).map((s) => esc(s.name)).join(" · ")}</div>
            </div>
            <div class="row-item is-avoid">
              <div class="row-title"><span>Keystones / Passivas para EVITAR</span><span class="badge badge-crit">Trap</span></div>
              <div class="row-why">${treePlan.avoidNodes.slice(0, 6).map((n) => esc(n.name)).join(" · ")}</div>
            </div>
            <div class="row-item is-avoid">
              <div class="row-title"><span>Bases / Mods para EVITAR</span><span class="badge badge-high">Armadilha</span></div>
              <div class="row-why">${equipment.avoidBases.slice(0, 4).map((b) => esc(b.name)).join(" · ")}</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2>Exportação (Guia + IDs da Árvore GGG 1.0)</h2>
            <button id="btn-copy-export" class="btn btn-sm btn-primary">Copiar Blueprint</button>
          </div>
          <textarea id="export-box" class="export-box" readonly>${esc(buildExportText())}</textarea>
        </div>
      </div>
    `;

    document.getElementById("btn-copy-export").addEventListener("click", () => {
      const box = document.getElementById("export-box");
      box.select();
      copyTextSafe(box.value);
      const btn = document.getElementById("btn-copy-export");
      btn.textContent = "Copiado!";
      setTimeout(() => (btn.textContent = "Copiar Blueprint"), 1600);
    });
  }

  function renderSupportBlock(title, sub, result, skillIcon = "") {
    return `
      <div class="two-col">
        <div class="card">
          <div class="card-header">
            <div style="display:flex;align-items:center;gap:10px">
              ${poeIconHtml(skillIcon, "gem", title)}
              <h2>Suportes Recomendados — ${esc(title)}</h2>
            </div>
            <span class="badge badge-off">${esc(sub)}</span>
          </div>
          <div class="item-list">
            ${result.recommended
              .map(
                (s, i) => `
              <div class="row-item is-good">
                <div class="row-with-icon">
                  ${poeIconHtml(s.icon, "gem", s.name)}
                  <div class="row-body">
                    <div class="row-title">
                      <span>${i + 1}. ${esc(s.name)}</span>
                      <span class="badge badge-gold">Tier ${s.tier} · Cost ${s.cost}%</span>
                    </div>
                    <div class="row-stats">${esc(s.stats.join(" · "))}</div>
                    <div class="row-why"><strong>Por quê:</strong> ${esc(s.why)}</div>
                  </div>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2>Gemas de Suporte a EVITAR — ${esc(title)}</h2>
            <span class="badge badge-crit">Prejudicam o Dano</span>
          </div>
          <div class="item-list">
            ${
              result.avoid.length
                ? result.avoid
                    .map(
                      (s) => `
              <div class="row-item is-avoid">
                <div class="row-with-icon">
                  ${poeIconHtml(s.icon, "gem", s.name)}
                  <div class="row-body">
                    <div class="row-title">
                      <span>${esc(s.name)}</span>
                      ${sevBadge(s.severity)}
                    </div>
                    <div class="row-stats">${esc(s.stats.join(" · "))}</div>
                    <div class="row-why">${esc(s.reason)}</div>
                  </div>
                </div>
              </div>`
                    )
                    .join("")
                : `<div class="row-item"><div class="row-stats">Nenhuma armadilha crítica detectada para esta skill.</div></div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderGems() {
    const { profile, mainSupports, secondarySupports, spiritSupports, auxiliarySkills } = currentBuild;
    let html = renderSupportBlock(profile.skill.name, "Habilidade Principal", mainSupports, profile.skill.icon);
    if (secondarySupports) {
      html += renderSupportBlock(profile.secondarySkill.name, "Secundária / Boss Killer", secondarySupports, profile.secondarySkill.icon);
    }
    if (spiritSupports) {
      html += renderSupportBlock(profile.spiritSkill.name, "Spirit / Herald Principal", spiritSupports, profile.spiritSkill.icon);
    }
    if (auxiliarySkills && auxiliarySkills.length) {
      html += `
        <div class="card">
          <div class="card-header">
            <h2>Kit Completo de Habilidades Secundárias, Utilidade &amp; Spirit (${auxiliarySkills.length} skills 1.0)</h2>
            <span class="badge badge-gold">Barra Completa + Suportes</span>
          </div>
          <div class="two-col" style="margin-bottom:0">
            ${auxiliarySkills
              .map(
                (ax) => `
              <div class="card" style="margin-bottom:0;background:var(--bg-soft)">
                <div class="card-header">
                  <div style="display:flex;align-items:center;gap:10px">
                    ${poeIconHtml(ax.icon, "gem", ax.name)}
                    <div>
                      <h3 style="margin:0">${esc(ax.name)}</h3>
                      <div style="font-size:11px;color:var(--text-muted);margin-top:2px">Tier ${ax.tier} · Nv ${ax.unlockLevel} (${esc(ax.act)})</div>
                    </div>
                  </div>
                  <span class="badge badge-off">${esc(ax.role)}</span>
                </div>
                <div class="row-why" style="margin-bottom:10px">${esc(ax.whenToUse)}</div>
                <div class="item-list">
                  ${ax.supports
                    .map(
                      (s, idx) => `
                    <div class="row-item is-good">
                      <div class="row-with-icon">
                        ${poeIconHtml(s.icon, "gem", s.name)}
                        <div class="row-body">
                          <div class="row-title">
                            <span>${idx + 1}. ${esc(s.name)}</span>
                            <span class="badge badge-gold">T${s.tier} · ${s.cost}%</span>
                          </div>
                          ${s.stats && s.stats.length ? `<div class="row-stats">${esc(s.stats.join(" · "))}</div>` : ""}
                          <div class="row-why">${esc(s.why)}</div>
                        </div>
                      </div>
                    </div>`
                    )
                    .join("")}
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      `;
    }
    document.getElementById("tab-gems").innerHTML = html;
  }

  function renderGear() {
    const { profile, equipment, actGearProgression } = currentBuild;
    const acts = actGearProgression || [];
    const filteredActs = actGearFilter === "all" ? acts : acts.filter((a) => a.id === actGearFilter);
    const slotPt = { "Body Armour": "Peitoral", Helmet: "Elmo", Gloves: "Luvas", Boots: "Botas" };

    const actGearHtml = acts.length
      ? `
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;gap:8px">
          <div>
            <h2>Melhores Bases por Ato (${esc(profile.defenseLayer)} · ${esc(profile.weaponClass)})</h2>
            <div style="font-size:12px;color:var(--text-muted);margin-top:2px">Progressão oficial 1.0 de Armas, Armaduras, Off-hand e Acessórios do Ato 1 ao Endgame — clique no Ato em que você está jogando.</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${[{ id: "all", label: "Todos os Atos" }, ...acts.map((a) => ({ id: a.id, label: a.label }))]
              .map(
                (f) => `<button class="btn btn-sm ${actGearFilter === f.id ? "btn-primary" : ""}" data-act-gear="${f.id}">${esc(f.label)}</button>`
              )
              .join("")}
          </div>
        </div>
        <div class="item-list" style="gap:14px">
          ${filteredActs
            .map(
              (act) => `
            <div class="row-item is-good" style="padding:12px 14px">
              <div class="row-title" style="flex-wrap:wrap;gap:8px;margin-bottom:8px">
                <span style="font-size:14px"><strong>${esc(act.label)}</strong> · ${esc(act.lvlRange)}</span>
                <div style="display:flex;flex-wrap:wrap;gap:6px">
                  <span class="badge badge-gold">Botas: ${esc(act.msTarget)}</span>
                  <span class="badge badge-def">${esc(act.resTarget)}</span>
                </div>
              </div>
              ${
                act.weapon
                  ? `
                <div class="base-pill" style="display:flex;align-items:center;gap:10px;margin-bottom:8px;width:100%">
                  ${poeIconHtml(act.weapon.icon, "item", act.weapon.name)}
                  <div style="min-width:0;flex:1">
                    <div><strong>Arma (${esc(profile.weaponClass)}):</strong> ${esc(act.weapon.summary)}</div>
                    ${act.weapon.defText ? `<div style="font-size:11.5px;color:var(--text-muted)">Topo do Ato: ${esc(act.weapon.name)} (${esc(act.weapon.defText)})</div>` : ""}
                  </div>
                </div>`
                  : ""
              }
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px">
                ${act.armours
                  .map(
                    (ar) => `
                  <div class="base-pill" style="display:flex;align-items:flex-start;gap:9px">
                    ${poeIconHtml(ar.icon, "item", ar.name)}
                    <div style="min-width:0;flex:1">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
                        <span><strong>${esc(slotPt[ar.slot] || ar.slot)}:</strong> ${esc(ar.name)} <span style="color:var(--text-muted)">(Nv ${ar.lvl})</span></span>
                        ${
                          ar.jumpPct >= 15
                            ? `<span class="badge badge-off" style="font-size:10.5px">+${ar.jumpPct}% def</span>`
                            : ar.carried
                            ? `<span class="badge" style="font-size:10px">manter</span>`
                            : ""
                        }
                      </div>
                      <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">${esc(ar.why)}</div>
                      ${ar.altName ? `<div style="font-size:11px;color:var(--gold);margin-top:2px">Alt pure base: ${esc(ar.altName)} (${esc(ar.altDef)})</div>` : ""}
                    </div>
                  </div>`
                  )
                  .join("")}
                ${
                  act.offhand
                    ? `
                  <div class="base-pill" style="display:flex;align-items:flex-start;gap:9px">
                    ${poeIconHtml(act.offhand.icon, "item", act.offhand.name)}
                    <div style="min-width:0;flex:1">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
                        <span><strong>${esc(act.offhand.slot)}:</strong> ${esc(act.offhand.name)} <span style="color:var(--text-muted)">(Nv ${act.offhand.lvl})</span></span>
                        ${act.offhand.jumpPct >= 15 ? `<span class="badge badge-off" style="font-size:10.5px">+${act.offhand.jumpPct}% ES/Def</span>` : ""}
                      </div>
                      <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">${esc(act.offhand.why)}</div>
                    </div>
                  </div>`
                    : ""
                }
              </div>
              <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border)">
                <div style="font-size:11.5px;font-weight:700;color:var(--gold);margin-bottom:6px">Acessórios Recomendados no ${esc(act.label)} (Anel · Amuleto · Cinto)</div>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px">
                  ${act.accessories
                    .map(
                      (ac) => `
                    <div class="base-pill" style="display:flex;align-items:flex-start;gap:8px">
                      ${poeIconHtml(ac.icon, "item", ac.name)}
                      <div style="min-width:0;flex:1">
                        <div><strong>${esc(ac.name)}</strong> <span style="color:var(--text-muted)">(Nv ${ac.lvl}+)</span></div>
                        <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">${esc(ac.why)}</div>
                      </div>
                    </div>`
                    )
                    .join("")}
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>`
      : "";

    const slotsHtml = equipment.slots
      .map(
        (sl) => `
      <div class="card">
        <div class="card-header">
          <h3>${esc(sl.slot)}</h3>
          <span class="badge badge-gold">${sl.bases.length} base(s) 1.0</span>
        </div>
        <div class="gear-tags">
          ${sl.bases
            .map(
              (b) => `
            <div class="base-pill" style="display:flex;align-items:center;gap:9px">
              ${poeIconHtml(b.icon, "item", b.name)}
              <div>
                <strong>${esc(b.name)}</strong> (Lv ${b.lvl})
                ${b.dps ? ` · DPS ${b.dps} · Crit ${b.crit}%` : ""}
                ${b.ev ? ` · EV ${b.ev}` : ""}${b.es ? ` · ES ${b.es}` : ""}${b.ar ? ` · AR ${b.ar}` : ""}
                ${b.imp && b.imp.length ? `<div style="color:var(--text-muted);margin-top:2px">${esc(b.imp[0])}</div>` : ""}
              </div>
            </div>`
            )
            .join("")}
        </div>
        <div class="two-col" style="margin-top:10px">
          <div class="row-item is-good">
            <div class="row-title"><span>Prefixos Desejados</span></div>
            <ul style="margin:4px 0 0 16px;padding:0;font-size:12.5px">
              ${sl.prefixes.map((p) => `<li>${esc(p)}</li>`).join("")}
            </ul>
          </div>
          <div class="row-item is-def">
            <div class="row-title"><span>Sufixos Desejados</span></div>
            <ul style="margin:4px 0 0 16px;padding:0;font-size:12.5px">
              ${sl.suffixes.map((s) => `<li>${esc(s)}</li>`).join("")}
            </ul>
          </div>
        </div>
        ${sl.tip ? `<div class="tip-banner">${esc(sl.tip)}</div>` : ""}
      </div>`
      )
      .join("");

    const avoidHtml = `
      <div class="two-col">
        <div class="card">
          <div class="card-header">
            <h2>Bases de Equipamentos a EVITAR</h2>
            <span class="badge badge-crit">Armadilhas de Base</span>
          </div>
          <div class="item-list">
            ${equipment.avoidBases
              .map(
                (b) => `
              <div class="row-item is-avoid">
                <div class="row-with-icon">
                  ${poeIconHtml(b.icon, "item", b.name)}
                  <div class="row-body">
                    <div class="row-title"><span>${esc(b.name)}</span><span class="badge badge-high">${esc(b.slot)}</span></div>
                    <div class="row-why">${esc(b.reason)}</div>
                  </div>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>
        <div class="card">
          <div class="card-header">
            <h2>Atributos / Mods de Itens a EVITAR</h2>
            <span class="badge badge-crit">Erros de Craft/Compra</span>
          </div>
          <div class="item-list">
            ${equipment.avoidMods
              .map(
                (m) => `
              <div class="row-item is-avoid">
                <div class="row-title"><span>${esc(m.mod)}</span>${sevBadge(m.severity)}</div>
                <div class="row-why">${esc(m.reason)}</div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;

    const tabGear = document.getElementById("tab-gear");
    tabGear.innerHTML = actGearHtml + slotsHtml + avoidHtml;
    tabGear.querySelectorAll("[data-act-gear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        actGearFilter = btn.dataset.actGear;
        renderGear();
      });
    });
  }

  function renderAvoidAll() {
    const { mainSupports, equipment, treePlan } = currentBuild;
    document.getElementById("tab-avoid").innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2>1. Passivas &amp; Keystones a EVITAR na Árvore 1.0</h2>
          <span class="badge badge-crit">${treePlan.avoidNodes.length} nós críticos/arriscados</span>
        </div>
        <div class="two-col">
          ${treePlan.avoidNodes
            .map(
              (n) => `
            <div class="row-item is-avoid clickable-node" data-jump-node="${n.idx}">
              <div class="row-title"><span>${esc(n.name)}</span>${sevBadge(n.severity)}</div>
              <div class="row-stats">${esc(n.stats)}</div>
              <div class="row-why">${esc(n.reason)}</div>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="two-col">
        <div class="card">
          <div class="card-header">
            <h2>2. Gemas de Suporte a EVITAR</h2>
            <span class="badge badge-crit">Quebram DPS / Freeze</span>
          </div>
          <div class="item-list">
            ${mainSupports.avoid
              .map(
                (s) => `
              <div class="row-item is-avoid">
                <div class="row-with-icon">
                  ${poeIconHtml(s.icon, "gem", s.name)}
                  <div class="row-body">
                    <div class="row-title"><span>${esc(s.name)}</span>${sevBadge(s.severity)}</div>
                    <div class="row-stats">${esc(s.stats.join(" · "))}</div>
                    <div class="row-why">${esc(s.reason)}</div>
                  </div>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2>3. Bases &amp; Atributos de Itens a EVITAR</h2>
            <span class="badge badge-high">Desperdício / Anti-Sinergia</span>
          </div>
          <div class="item-list">
            ${equipment.avoidBases
              .map(
                (b) => `
              <div class="row-item is-avoid">
                <div class="row-with-icon">
                  ${poeIconHtml(b.icon, "item", b.name)}
                  <div class="row-body">
                    <div class="row-title"><span>Base: ${esc(b.name)}</span><span class="badge badge-high">${esc(b.slot)}</span></div>
                    <div class="row-why">${esc(b.reason)}</div>
                  </div>
                </div>
              </div>`
              )
              .join("")}
            ${equipment.avoidMods
              .map(
                (m) => `
              <div class="row-item is-avoid">
                <div class="row-title"><span>Mod: ${esc(m.mod)}</span>${sevBadge(m.severity)}</div>
                <div class="row-why">${esc(m.reason)}</div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;

    document.querySelectorAll("[data-jump-node]").forEach((el) => {
      el.addEventListener("click", () => {
        const idx = parseInt(el.getAttribute("data-jump-node"), 10);
        switchTab("tree");
        setTimeout(() => treeCanvas && treeCanvas.focusOnNode(idx), 60);
      });
    });
  }

  function getActiveTreePlan() {
    if (treeViewMode === "imported" && auditReport && auditReport.importedTreePlan) {
      return auditReport.importedTreePlan;
    }
    return currentBuild ? currentBuild.treePlan : null;
  }

  function syncTreeModeUI() {
    const toggleBtn = document.getElementById("btn-tree-mode-toggle");
    const titleEl = document.getElementById("tree-sidebar-title");
    if (!toggleBtn) return;
    if (auditReport && auditReport.importedTreePlan) {
      toggleBtn.style.display = "inline-flex";
      const isImp = treeViewMode === "imported";
      toggleBtn.textContent = isImp ? "🌳 Vendo: Build Importada (Trocar p/ Recomendada)" : "🌳 Vendo: Rota Recomendada (Trocar p/ Importada)";
      toggleBtn.classList.toggle("btn-audit-quick", isImp);
      if (titleEl) {
        titleEl.textContent = isImp
          ? `Árvore Importada (${auditReport.importedTreePlan.summaryStats.pointsUsed} pts · Upgrades & Falhas)`
          : "Notables da Rota & Nós a Evitar";
      }
    } else {
      toggleBtn.style.display = "none";
      if (titleEl) titleEl.textContent = "Notables da Rota & Nós a Evitar";
    }
  }

  async function runBuildAudit(rawText) {
    auditInputCache = rawText || "";
    auditError = null;
    auditBusy = true;
    renderAuditTab();

    try {
      const isEmbedded = window.parent && window.parent !== window;
      const normalized = await window.PoE2BuildImporter.importBuild(rawText, {
        proxyEndpoint: "/api/import-url",
        urlResolver: isEmbedded ? resolveUrlViaHost : undefined,
      });
      auditReport = window.PoE2BuildAuditor.auditBuild(dataset, normalized, window.PoE2ForgeEngine);
      auditFilter = "all";
      auditError = null;
      syncTreeModeUI();
      if (treeViewMode === "imported" && treeCanvas) {
        treeCanvas.setData(dataset.tree, auditReport.importedTreePlan);
        renderTreeSidebar();
      }
    } catch (err) {
      auditError = {
        message: (err && err.message) || "Erro desconhecido ao importar a build.",
        hint: (err && err.hint) || "",
      };
    } finally {
      auditBusy = false;
      renderAuditTab();
    }
  }

  function renderAuditTab() {
    const panel = document.getElementById("tab-audit");
    if (!panel) return;

    const r = auditReport;
    const fmtNum = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("pt-BR"));
    const fmtRes = (v) => {
      if (v === null || v === undefined) return "—";
      const col = v >= 75 ? "#4ade80" : v >= 60 ? "#fbbf24" : "#f87171";
      return `<span style="color:${col}">${v}%</span>`;
    };

    const filteredFindings = r
      ? r.findings.filter((f) => {
          if (auditFilter === "all") return true;
          return f.severity === auditFilter;
        })
      : [];

    panel.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2>🔍 Importar &amp; Auditar Build (Mobalytics · poe2.ninja · Maxroll · PoB2)</h2>
          <span class="badge badge-cyan">Diagnóstico em 7 Pilares · Patch 1.0</span>
        </div>

        <div class="audit-platform-pills">
          <span class="platform-pill">Mobalytics (Copy PoB Code / .build / URL)</span>
          <span class="platform-pill">poe2.ninja (Link PoB / Copy PoB)</span>
          <span class="platform-pill">Maxroll (PoB Link / Planner / .build)</span>
          <span class="platform-pill">pobb.in &amp; PoB2 (eN... / XML)</span>
        </div>

        <div id="audit-dropzone" class="audit-dropzone">
          <textarea id="audit-input" class="audit-textarea" placeholder="Cole aqui:&#10;• Link do poe.ninja/poe2/pob/..., maxroll.gg/poe2/pob/..., maxroll.gg/poe2/planner/..., pobb.in/... ou mobalytics.gg/poe-2/...&#10;• Código bruto do Path of Building 2 (eN...)&#10;• Conteúdo XML <PathOfBuilding2> ou JSON .build — ou arraste o arquivo .build / .xml aqui!">${esc(auditInputCache)}</textarea>
          <div class="audit-actions">
            <button id="btn-run-audit" class="btn btn-primary" ${auditBusy ? "disabled" : ""}>${auditBusy ? "⏳ Analisando Build..." : "🔍 Auditar Build Agora"}</button>
            <label class="btn" style="cursor:pointer">
              📁 Carregar arquivo (.build / .xml / .pob)
              <input id="audit-file-input" type="file" accept=".build,.xml,.pob,.json,.txt" style="display:none" />
            </label>
            <button id="btn-demo-iceshot" class="btn btn-sm">🧪 Demo: Ice Shot com Falhas</button>
            <button id="btn-demo-spark" class="btn btn-sm">🧪 Demo: Spark com Falhas</button>
            ${auditInputCache || r ? `<button id="btn-clear-audit" class="btn btn-sm">Limpar</button>` : ""}
          </div>
        </div>

        ${
          auditError
            ? `<div class="audit-error-box">
                <strong>Não foi possível importar diretamente:</strong> ${esc(auditError.message)}
                ${auditError.hint ? `<div style="margin-top:6px;color:#fde68a"><strong>💡 Como resolver em 1 clique:</strong> ${esc(auditError.hint)}</div>` : ""}
              </div>`
            : ""
        }
      </div>

      ${
        r
          ? `
        <div class="card">
          <div class="audit-hero">
            <div class="audit-score-ring grade-${esc(r.grade)}">
              <div class="audit-score-num">${r.score}</div>
              <div class="audit-score-grade">RANK ${esc(r.grade)}</div>
            </div>
            <div>
              <div class="row-title" style="margin-bottom:6px">
                <div style="display:flex;align-items:center;gap:10px">
                  ${poeIconHtml(r.detected.mainSkillIcon, "gem", r.detected.mainSkillName)}
                  <div>
                    <div style="font-size:16px;font-weight:700">${esc(r.build.buildName)}</div>
                    <div style="font-size:12.5px;color:var(--text-muted)">
                      ${esc(r.detected.className)} (${esc(r.detected.ascendancyName)}) · ${esc(r.detected.mainSkillName)} · Nv ${r.detected.level} · Defesa: ${esc(r.detected.defenseLayer)} · Fonte: ${esc(r.build.sourceLabel)}
                    </div>
                  </div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  <span class="badge badge-crit">${r.counts.crit} Crítico</span>
                  <span class="badge badge-high">${r.counts.high} Alto</span>
                  <span class="badge badge-med">${r.counts.med} Médio</span>
                </div>
              </div>
              <div class="row-why" style="margin-bottom:10px">${esc(r.verdict)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:8px">
                <button id="btn-view-imported-tree" class="btn btn-sm btn-audit-quick">🌳 Ver Build Importada na Árvore (${r.importedTreePlan.summaryStats.pointsUsed} pts)</button>
                <button id="btn-sync-builder" class="btn btn-sm btn-primary">⚡ Carregar Arquétipo no Montador</button>
                <button id="btn-copy-audit" class="btn btn-sm">📋 Copiar Relatório</button>
              </div>
              <div class="audit-kpi-grid">
                <div class="audit-kpi">
                  <div class="audit-kpi-label">Resistências (F / C / L)</div>
                  <div class="audit-kpi-val">${fmtRes(r.stats.fireRes)} / ${fmtRes(r.stats.coldRes)} / ${fmtRes(r.stats.lightRes)}</div>
                </div>
                <div class="audit-kpi">
                  <div class="audit-kpi-label">Chaos Resistance</div>
                  <div class="audit-kpi-val">${r.stats.chaosRes === null ? "—" : `<span style="color:${r.stats.chaosRes >= 25 ? "#4ade80" : r.stats.chaosRes >= 0 ? "#fbbf24" : "#f87171"}">${r.stats.chaosRes}%</span>`}</div>
                </div>
                <div class="audit-kpi">
                  <div class="audit-kpi-label">Pool Vida + ES</div>
                  <div class="audit-kpi-val">${fmtNum(r.stats.ehpPool)}${r.stats.life !== null ? ` <span style="font-size:11px;color:var(--text-muted)">(${fmtNum(r.stats.life)}L + ${fmtNum(r.stats.es || 0)}ES)</span>` : ""}</div>
                </div>
                <div class="audit-kpi">
                  <div class="audit-kpi-label">Hit Chance / Crit</div>
                  <div class="audit-kpi-val">${r.stats.hitChance !== null ? `${r.stats.hitChance}%` : "—"} · ${r.stats.critChance !== null ? `${r.stats.critChance}%` : "—"}</div>
                </div>
                <div class="audit-kpi">
                  <div class="audit-kpi-label">Spirit (Livre / Total)</div>
                  <div class="audit-kpi-val">${r.stats.spirit !== null ? `${r.stats.spiritUnreserved ?? "—"} / ${r.stats.spirit}` : "—"}</div>
                </div>
                <div class="audit-kpi">
                  <div class="audit-kpi-label">DPS Combinado (PoB2)</div>
                  <div class="audit-kpi-val">${fmtNum(r.stats.combinedDps)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        ${
          r.adjustments.length
            ? `
          <div class="card">
            <div class="card-header">
              <h3>🛠 Plano de Ação Prioritário — Ajustes Sugeridos (Antes → Depois)</h3>
              <span class="badge badge-gold">${r.adjustments.length} ajustes ordenados por impacto</span>
            </div>
            <div class="item-list">
              ${r.adjustments
                .map(
                  (a, idx) => `
                <div class="row-item ${a.severity === "CRÍTICO" || a.severity === "ALTO" ? "is-avoid" : "is-good"}">
                  <div class="row-title">
                    <span>#${idx + 1} · ${esc(a.pillar)}</span>
                    <div style="display:flex;gap:6px;align-items:center">
                      ${a.nodeIdx !== undefined ? `<button class="btn btn-sm" data-audit-jump="${a.nodeIdx}">Ver na Árvore</button>` : ""}
                      ${sevBadge(a.severity)}
                    </div>
                  </div>
                  <div class="audit-ba-row">
                    <div class="audit-ba-box audit-ba-before">
                      ${a.beforeIcon ? poeIconHtml(a.beforeIcon, a.iconKind === "item" ? "item" : "gem", a.before) : ""}
                      <div><strong>Atual:</strong> ${esc(a.before)}</div>
                    </div>
                    <div class="audit-ba-arrow">→</div>
                    <div class="audit-ba-box audit-ba-after">
                      ${a.afterIcon ? poeIconHtml(a.afterIcon, a.iconKind === "item" ? "item" : "gem", a.after) : ""}
                      <div><strong>Ajuste:</strong> ${esc(a.after)}</div>
                    </div>
                  </div>
                  <div class="row-stats" style="margin-top:6px;margin-bottom:0">${esc(a.impact)}</div>
                </div>`
                )
                .join("")}
            </div>
          </div>`
            : ""
        }

        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <h3>🩺 Diagnóstico Detalhado (7 Pilares)</h3>
              <div style="display:flex;flex-wrap:wrap;gap:5px">
                ${[
                  ["all", `Todos (${r.findings.length})`],
                  ["CRÍTICO", `Crítico (${r.counts.crit})`],
                  ["ALTO", `Alto (${r.counts.high})`],
                  ["MÉDIO", `Médio (${r.counts.med})`],
                  ["OK", `OK (${r.counts.ok})`],
                ]
                  .map(
                    ([val, lbl]) =>
                      `<button class="btn btn-sm ${auditFilter === val ? "btn-primary" : ""}" data-audit-filter="${val}">${lbl}</button>`
                  )
                  .join("")}
              </div>
            </div>
            <div class="item-list">
              ${
                filteredFindings.length
                  ? filteredFindings
                      .map(
                        (f) => `
                  <div class="row-item ${f.severity === "OK" ? "is-def" : f.severity === "MÉDIO" ? "is-good" : "is-avoid"}">
                    <div class="row-title">
                      <span>${esc(f.title)}</span>
                      <div style="display:flex;gap:6px;align-items:center">
                        <span class="badge badge-med">${esc(f.pillar)}</span>
                        ${sevBadge(f.severity)}
                      </div>
                    </div>
                    <div class="row-stats">${esc(f.detail)}</div>
                    <div class="row-why"><strong>Ajuste:</strong> ${esc(f.fix)}</div>
                    ${
                      f.nodeIdx !== undefined
                        ? `<div style="margin-top:6px"><button class="btn btn-sm" data-audit-jump="${f.nodeIdx}">📍 Localizar nó na árvore</button></div>`
                        : ""
                    }
                  </div>`
                      )
                      .join("")
                  : `<div class="row-item is-def"><div class="row-why">Nenhum problema encontrado neste filtro!</div></div>`
              }
            </div>
          </div>

          <div>
            <div class="card">
              <div class="card-header">
                <h3>✨ Melhores Notables a 1–4 Pontos da Sua Árvore</h3>
                <span class="badge badge-cyan">Respec Barato (BFS 1.0)</span>
              </div>
              <div class="item-list">
                ${
                  r.nearestUpgrades.length
                    ? r.nearestUpgrades
                        .map(
                          (u) => `
                    <div class="row-item ${u.role === "def" ? "is-def" : "is-good"} clickable-node" data-audit-jump="${u.idx}">
                      <div class="row-title">
                        <span>${esc(u.name)}</span>
                        <span class="badge ${u.role === "def" ? "badge-def" : "badge-off"}">${u.role === "def" ? "DEF" : "DPS"} · +${u.cost} pt${u.cost > 1 ? "s" : ""}</span>
                      </div>
                      <div class="row-stats">${esc(u.stats)}</div>
                    </div>`
                        )
                        .join("")
                    : `<div class="row-item"><div class="row-stats">Importe uma build com nós da árvore alocados para receber sugestões de Notables adjacentes.</div></div>`
                }
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h3>💎 Skills &amp; Suportes Lidos da Build</h3>
                <span class="badge badge-gold">${r.parsedGroups.length} grupos</span>
              </div>
              <div class="item-list">
                ${
                  r.parsedGroups.length
                    ? r.parsedGroups
                        .slice(0, 8)
                        .map(
                          (g) => `
                    <div class="row-item ${g.isMainGroup ? "is-good" : ""}">
                      <div class="row-title">
                        <div style="display:flex;align-items:center;gap:8px">
                          ${g.activeObj && g.activeObj.icon ? poeIconHtml(g.activeObj.icon, "gem", g.label) : ""}
                          <span>${esc(g.activeObj ? g.activeObj.name : g.label)}</span>
                        </div>
                        ${g.isMainGroup ? `<span class="badge badge-gold">PRINCIPAL</span>` : `<span class="badge badge-med">${esc(g.slot || "Secundária")}</span>`}
                      </div>
                      <div class="gear-tags">
                        ${g.supports
                          .map(
                            (s) =>
                              `<span class="base-pill">${esc(s.obj ? s.obj.name : s.raw.name)}</span>`
                          )
                          .join("") || `<span class="row-stats">Sem suportes</span>`}
                      </div>
                    </div>`
                        )
                        .join("")
                    : `<div class="row-item"><div class="row-stats">Nenhuma gema lida nesta build.</div></div>`
                }
              </div>
            </div>
          </div>
        </div>
      `
          : `
        <div class="card">
          <div class="card-header">
            <h3>Como exportar sua build em 10 segundos</h3>
          </div>
          <div class="grid-3">
            <div class="row-item is-good">
              <div class="row-title"><span>1. Mobalytics</span></div>
              <div class="row-stats">Na página da build, clique em <strong>Path of Building Code → Copy Code</strong> ou baixe o arquivo oficial <strong>Download Build File (.build)</strong> e solte aqui.</div>
            </div>
            <div class="row-item is-good">
              <div class="row-title"><span>2. poe2.ninja</span></div>
              <div class="row-stats">Abra seu personagem ou build no ladder, clique no botão <strong>PoB / Copy</strong> no topo direito e cole o link <code>poe.ninja/poe2/pob/...</code> ou o código <code>eN...</code>.</div>
            </div>
            <div class="row-item is-good">
              <div class="row-title"><span>3. Maxroll</span></div>
              <div class="row-stats">Cole o link <code>maxroll.gg/poe2/pob/...</code>, <code>maxroll.gg/poe2/planner/...</code>, o código PoB2 ou o arquivo <code>.build</code> exportado do planner.</div>
            </div>
          </div>
        </div>`
      }
    `;

    // Bind Audit Tab events
    const textarea = document.getElementById("audit-input");
    const dropzone = document.getElementById("audit-dropzone");
    const fileInput = document.getElementById("audit-file-input");

    if (textarea) {
      textarea.addEventListener("input", () => {
        auditInputCache = textarea.value;
      });
    }

    const btnRun = document.getElementById("btn-run-audit");
    if (btnRun) {
      btnRun.addEventListener("click", () => {
        const val = textarea ? textarea.value.trim() : auditInputCache.trim();
        runBuildAudit(val);
      });
    }

    if (fileInput) {
      fileInput.addEventListener("change", async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const txt = await f.text();
        auditInputCache = txt;
        runBuildAudit(txt);
      });
    }

    if (dropzone) {
      dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("is-dragover");
      });
      dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-dragover"));
      dropzone.addEventListener("drop", async (e) => {
        e.preventDefault();
        dropzone.classList.remove("is-dragover");
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) {
          const txt = await f.text();
          auditInputCache = txt;
          runBuildAudit(txt);
        }
      });
    }

    const btnDemoIce = document.getElementById("btn-demo-iceshot");
    if (btnDemoIce) {
      btnDemoIce.addEventListener("click", async () => {
        const xml = window.PoE2BuildAuditor.createDemoPobXml(dataset, "faulty_ice_shot");
        const code = await window.PoE2BuildImporter.encodePobCode(xml).catch(() => xml);
        runBuildAudit(code);
      });
    }

    const btnDemoSpark = document.getElementById("btn-demo-spark");
    if (btnDemoSpark) {
      btnDemoSpark.addEventListener("click", async () => {
        const xml = window.PoE2BuildAuditor.createDemoPobXml(dataset, "faulty_spark");
        const code = await window.PoE2BuildImporter.encodePobCode(xml).catch(() => xml);
        runBuildAudit(code);
      });
    }

    const btnClear = document.getElementById("btn-clear-audit");
    if (btnClear) {
      btnClear.addEventListener("click", () => {
        auditInputCache = "";
        auditReport = null;
        auditError = null;
        treeViewMode = "recommended";
        syncTreeModeUI();
        if (treeCanvas && currentBuild) treeCanvas.setData(dataset.tree, currentBuild.treePlan);
        renderTreeSidebar();
        renderAuditTab();
      });
    }

    const btnViewTree = document.getElementById("btn-view-imported-tree");
    if (btnViewTree && r) {
      btnViewTree.addEventListener("click", () => {
        treeViewMode = "imported";
        syncTreeModeUI();
        if (treeCanvas) treeCanvas.setData(dataset.tree, r.importedTreePlan);
        renderTreeSidebar();
        switchTab("tree");
      });
    }

    const btnSyncBuilder = document.getElementById("btn-sync-builder");
    if (btnSyncBuilder && r) {
      btnSyncBuilder.addEventListener("click", () => {
        state.classId = r.detected.classId;
        state.ascendancyId = r.detected.ascendancyId;
        state.mainSkillId = r.detected.mainSkillId;
        state.defenseLayer = r.detected.defenseLayer;
        state.scalingStyle = r.detected.scalingStyle;
        syncControlsFromState();
        recompute();
        btnSyncBuilder.textContent = "✅ Arquétipo Sincronizado nas Abas!";
        setTimeout(() => {
          btnSyncBuilder.textContent = "⚡ Carregar Arquétipo no Montador";
        }, 1800);
      });
    }

    const btnCopyAudit = document.getElementById("btn-copy-audit");
    if (btnCopyAudit && r) {
      btnCopyAudit.addEventListener("click", () => {
        const txt = window.PoE2BuildAuditor.formatAuditReportText(r);
        copyTextSafe(txt);
        btnCopyAudit.textContent = "✅ Relatório Copiado!";
        setTimeout(() => (btnCopyAudit.textContent = "📋 Copiar Relatório"), 1500);
      });
    }

    panel.querySelectorAll("[data-audit-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        auditFilter = btn.getAttribute("data-audit-filter") || "all";
        renderAuditTab();
      });
    });

    panel.querySelectorAll("[data-audit-jump]").forEach((el) => {
      el.addEventListener("click", () => {
        const idx = parseInt(el.getAttribute("data-audit-jump"), 10);
        if (r && r.importedTreePlan) {
          treeViewMode = "imported";
          syncTreeModeUI();
          if (treeCanvas) treeCanvas.setData(dataset.tree, r.importedTreePlan);
          renderTreeSidebar();
        }
        switchTab("tree");
        setTimeout(() => treeCanvas && treeCanvas.focusOnNode(idx), 60);
      });
    });
  }

  function renderTreeSidebar() {
    const treePlan = getActiveTreePlan();
    if (!treePlan) return;
    const container = document.getElementById("tree-sidebar-list");
    if (sidebarMode === "rec") {
      container.innerHTML = treePlan.recommendedNotables
        .map(
          (n) => `
        <div class="row-item ${n.isUpgrade ? "is-good" : n.role === "def" ? "is-def" : n.role === "avoid" ? "is-avoid" : "is-good"} clickable-node" data-focus-idx="${n.idx}">
          <div class="row-title">
            <span>${n.isUpgrade ? "✨ " : ""}${esc(n.name)}</span>
            ${
              n.isUpgrade
                ? `<span class="badge badge-cyan">UPGRADE · +${n.cost}pt</span>`
                : n.role === "avoid"
                ? `<span class="badge badge-crit">FALHA ALOCADA</span>`
                : `<span class="badge ${n.role === "def" ? "badge-def" : "badge-off"}">${n.role === "def" ? "DEF" : "DPS"}${n.cost ? ` · +${n.cost}pt` : ""}</span>`
            }
          </div>
          <div class="row-stats">${esc(n.stats || "Jewel Socket")}</div>
        </div>`
        )
        .join("");
    } else {
      container.innerHTML = treePlan.avoidNodes
        .map(
          (n) => `
        <div class="row-item is-avoid clickable-node" data-focus-idx="${n.idx}">
          <div class="row-title"><span>${esc(n.name)}</span>${sevBadge(n.severity)}</div>
          <div class="row-why">${esc(n.reason)}</div>
        </div>`
        )
        .join("");
    }

    container.querySelectorAll("[data-focus-idx]").forEach((el) => {
      el.addEventListener("click", () => {
        const idx = parseInt(el.getAttribute("data-focus-idx"), 10);
        if (treeCanvas) treeCanvas.focusOnNode(idx);
      });
    });
  }

  function renderNodeInspector(idx) {
    const box = document.getElementById("node-inspector");
    const treePlan = getActiveTreePlan();
    if (idx < 0 || !dataset || !treePlan) return;
    const node = dataset.tree.nodes[idx];
    const stats = window.PoE2ForgeEngine.getNodeStatsText(dataset.tree, node);
    const isAlloc = treePlan.allocatedSet.has(idx);
    const isUpgrade = treePlan.upgradeTargetSet && treePlan.upgradeTargetSet.has(idx);
    const avoidInfo = treePlan.avoidNodes.find((a) => a.idx === idx);
    const kindLabels = ["Passiva Menor", "Notable", "Keystone", "Jewel Socket", "Início da Classe", "Atributo"];

    box.innerHTML = `
      <div class="row-title">
        <span>${esc(node[4] || kindLabels[node[3]] || "Nó")}</span>
        ${
          avoidInfo
            ? sevBadge("EVITAR · " + avoidInfo.severity)
            : isUpgrade
            ? `<span class="badge badge-cyan">UPGRADE PRÓXIMO</span>`
            : isAlloc
            ? `<span class="badge badge-gold">${treePlan.mode === "imported" ? "ALOCADO NA BUILD" : "ALOCADO NA ROTA"}</span>`
            : `<span class="badge badge-med">${esc(kindLabels[node[3]] || "")}</span>`
        }
      </div>
      <div class="row-stats" style="margin-top:4px">${esc(stats || "Nó de conexão / atributo (+5 STR/DEX/INT)")}</div>
      ${avoidInfo ? `<div class="row-why" style="color:#f87171;margin-top:6px"><strong>Por que evitar:</strong> ${esc(avoidInfo.reason)}</div>` : ""}
    `;
  }

  function switchTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-tab") === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("panel-hidden", p.id !== `tab-${tabName}`);
    });
    if (tabName === "tree" && treeCanvas) {
      setTimeout(() => {
        treeCanvas.resize();
        treeCanvas.focusOnRoute();
      }, 30);
    }
  }

  function bindUI() {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.getAttribute("data-tab")));
    });

    const btnOpenAudit = document.getElementById("btn-open-audit");
    if (btnOpenAudit) {
      btnOpenAudit.addEventListener("click", () => switchTab("audit"));
    }

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-preset");
        Object.assign(state, PRESETS[key]);
        treeViewMode = "recommended";
        syncTreeModeUI();
        syncControlsFromState();
        recompute();
      });
    });

    document.getElementById("sel-class").addEventListener("change", (e) => {
      state.classId = e.target.value;
      populateAscendancies();
      recompute();
    });
    document.getElementById("sel-asc").addEventListener("change", (e) => {
      state.ascendancyId = e.target.value;
      recompute();
    });
    document.getElementById("sel-main-skill").addEventListener("change", (e) => {
      state.mainSkillId = e.target.value;
      recompute();
    });
    document.getElementById("sel-sec-skill").addEventListener("change", (e) => {
      state.secondarySkillId = e.target.value || null;
      recompute();
    });
    document.getElementById("sel-spirit-skill").addEventListener("change", (e) => {
      state.spiritSkillId = e.target.value || null;
      recompute();
    });
    document.getElementById("sel-defense").addEventListener("change", (e) => {
      state.defenseLayer = e.target.value;
      recompute();
    });
    document.getElementById("sel-scaling").addEventListener("change", (e) => {
      state.scalingStyle = e.target.value;
      recompute();
    });
    document.getElementById("rng-points").addEventListener("input", (e) => {
      state.pointBudget = parseInt(e.target.value, 10);
      document.getElementById("lbl-points").textContent = `${state.pointBudget} pts`;
      recompute();
    });
    document.getElementById("rng-ratio").addEventListener("input", (e) => {
      const pct = parseInt(e.target.value, 10);
      state.offenseRatio = pct / 100;
      document.getElementById("lbl-ratio").textContent = `${pct}% Dano / ${100 - pct}% Def`;
      recompute();
    });

    // Tree controls
    document.getElementById("tree-search").addEventListener("input", (e) => {
      if (treeCanvas) treeCanvas.setSearch(e.target.value);
    });
    const btnTreeMode = document.getElementById("btn-tree-mode-toggle");
    if (btnTreeMode) {
      btnTreeMode.addEventListener("click", () => {
        treeViewMode = treeViewMode === "imported" ? "recommended" : "imported";
        syncTreeModeUI();
        const plan = getActiveTreePlan();
        if (treeCanvas && plan) treeCanvas.setData(dataset.tree, plan);
        renderTreeSidebar();
      });
    }
    document.getElementById("btn-focus-route").addEventListener("click", () => treeCanvas?.focusOnRoute());
    document.getElementById("btn-focus-full").addEventListener("click", () => treeCanvas?.focusFullTree());
    document.getElementById("btn-zoom-in").addEventListener("click", () => treeCanvas?.zoomBy(1.3));
    document.getElementById("btn-zoom-out").addEventListener("click", () => treeCanvas?.zoomBy(1 / 1.3));
    document.getElementById("chk-show-avoid").addEventListener("change", (e) => treeCanvas?.setShowAvoid(e.target.checked));

    document.getElementById("btn-list-rec").addEventListener("click", () => {
      sidebarMode = "rec";
      document.getElementById("btn-list-rec").classList.add("btn-primary");
      document.getElementById("btn-list-avoid").classList.remove("btn-primary");
      renderTreeSidebar();
    });
    document.getElementById("btn-list-avoid").addEventListener("click", () => {
      sidebarMode = "avoid";
      document.getElementById("btn-list-avoid").classList.add("btn-primary");
      document.getElementById("btn-list-rec").classList.remove("btn-primary");
      renderTreeSidebar();
    });
  }

  async function init() {
    const resp = await fetch(`./data/poe2_1_0_dataset.json?v=${Date.now()}`, { cache: "no-store" });
    dataset = await resp.json();

    const hasIcons =
      dataset &&
      dataset.meta &&
      (dataset.meta.schemaVersion || 0) >= 2 &&
      dataset.skills &&
      dataset.skills.some((s) => s.icon);
    if (!hasIcons) {
      const shell = document.querySelector(".app-shell");
      if (shell) {
        const warn = document.createElement("div");
        warn.className = "tip-banner";
        warn.style.borderColor = "rgba(239,68,68,0.6)";
        warn.style.marginBottom = "12px";
        warn.innerHTML =
          "<strong>Dataset local desatualizado (sem os ícones oficiais):</strong> rode <code>python3 scripts/etl_poe2_data.py</code> (ou inicie com <code>python3 scripts/start.py</code>) e atualize a página (Ctrl+F5) para carregar as imagens oficiais das gemas e bases.";
        shell.insertBefore(warn, shell.children[1] || null);
      }
    }

    populateSelects();
    bindUI();

    const canvas = document.getElementById("passive-canvas");
    treeCanvas = new window.PassiveTreeCanvas(canvas, {
      onHover: (idx) => {
        if (idx >= 0) renderNodeInspector(idx);
      },
      onSelect: (idx) => renderNodeInspector(idx),
    });

    recompute();
    renderAuditTab();
    syncTreeModeUI();
  }

  window.addEventListener("DOMContentLoaded", init);
})();
