/**
 * PoE 2 Build Forge 1.0 — Universal Build Importer & Normalizer.
 * Decodes PoB2 share codes (URL-safe Base64 + zlib -> <PathOfBuilding2> XML),
 * raw XML, GGG .build JSON (Mobalytics / Maxroll / In-Game Build Planner),
 * Maxroll PoE2Planner JSON, and external URLs via local start.py proxy.
 * Zero third-party dependencies — works in modern browsers & Node.js.
 */

(function (globalScope) {
  "use strict";

  const SLOT_ALIASES = {
    weapon: "Weapon 1",
    "weapon 1": "Weapon 1",
    mainhand: "Weapon 1",
    "main hand": "Weapon 1",
    offhand: "Weapon 2",
    "off hand": "Weapon 2",
    "weapon 2": "Weapon 2",
    "weapon 1 swap": "Weapon 1 Swap",
    "weapon 2 swap": "Weapon 2 Swap",
    helm: "Helmet",
    helmet: "Helmet",
    bodyarmour: "Body Armour",
    "body armour": "Body Armour",
    body: "Body Armour",
    chest: "Body Armour",
    gloves: "Gloves",
    boots: "Boots",
    amulet: "Amulet",
    ring: "Ring 1",
    ring1: "Ring 1",
    "ring 1": "Ring 1",
    ring2: "Ring 2",
    "ring 2": "Ring 2",
    belt: "Belt",
  };

  function normalizeSlotName(slot) {
    if (!slot) return "";
    const key = String(slot).trim().toLowerCase().replace(/_/g, " ");
    return SLOT_ALIASES[key] || String(slot).trim();
  }

  function decodeHtmlEntities(str) {
    return String(str || "")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
  }

  function detectPlatformFromUrl(url) {
    const u = String(url || "").toLowerCase();
    if (u.includes("mobalytics.gg")) return { platform: "mobalytics", label: "Mobalytics" };
    if (u.includes("poe2.ninja") || u.includes("poe.ninja")) return { platform: "poe2ninja", label: "poe2.ninja" };
    if (u.includes("maxroll.gg")) return { platform: "maxroll", label: "Maxroll" };
    if (u.includes("pobb.in")) return { platform: "pobbin", label: "pobb.in" };
    if (u.includes("pob.codes")) return { platform: "pobcodes", label: "pob.codes" };
    if (u.includes("poe2db.tw")) return { platform: "poe2db", label: "poe2db.tw" };
    return { platform: "url", label: "Link Externo" };
  }

  function detectInputType(rawInput) {
    const text = String(rawInput || "").trim();
    if (!text) return { type: "empty" };

    if (/^https?:\/\/\S+$/i.test(text)) {
      const info = detectPlatformFromUrl(text);
      return { type: "url", ...info, value: text };
    }

    if (text.startsWith("<") && /<PathOfBuilding2?\b/i.test(text)) {
      return { type: "pob_xml", platform: "pob2", label: "Path of Building 2 (XML)", value: text };
    }

    if (text.startsWith("{") || text.startsWith("[")) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object") {
          if (parsed.profiles || (parsed.data && typeof parsed.data === "string" && parsed.id)) {
            return { type: "maxroll_json", platform: "maxroll", label: "Maxroll PoE2Planner (JSON)", value: parsed };
          }
          return { type: "ggg_build_json", platform: "ggg_build", label: "Build File (.build JSON)", value: parsed };
        }
      } catch (_) {
        // Fall through
      }
    }

    // Raw PoB2 share code (URL-safe base64 + zlib)
    const cleaned = text.replace(/[^A-Za-z0-9+/_=-]/g, "");
    if (cleaned.length >= 40 && (cleaned.startsWith("eN") || cleaned.startsWith("eJ"))) {
      return { type: "pob_code", platform: "pob2", label: "Código Path of Building 2", value: cleaned };
    }

    // Check if user pasted text containing an embedded URL or PoB code
    const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
    if (urlMatch) {
      const info = detectPlatformFromUrl(urlMatch[0]);
      return { type: "url", ...info, value: urlMatch[0] };
    }
    const codeMatch = text.match(/e[NJ][A-Za-z0-9+/_=-]{60,}/);
    if (codeMatch) {
      return { type: "pob_code", platform: "pob2", label: "Código Path of Building 2", value: codeMatch[0] };
    }

    return { type: "unknown", value: text };
  }

  function base64UrlToBytes(b64) {
    let clean = String(b64 || "").replace(/[^A-Za-z0-9+/_-]/g, "");
    clean = clean.replace(/-/g, "+").replace(/_/g, "/");
    while (clean.length % 4 !== 0) clean += "=";

    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(clean, "base64"));
    }
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  function bytesToBase64Url(bytes) {
    let b64;
    if (typeof Buffer !== "undefined") {
      b64 = Buffer.from(bytes).toString("base64");
    } else {
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      b64 = btoa(bin);
    }
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  async function decompressZlibBytes(bytes) {
    // Node.js path
    if (typeof process !== "undefined" && process.versions && process.versions.node) {
      const zlib = require("zlib");
      try {
        return zlib.inflateSync(Buffer.from(bytes)).toString("utf8");
      } catch (_) {
        return zlib.inflateRawSync(Buffer.from(bytes)).toString("utf8");
      }
    }

    // Modern browser path (DecompressionStream is standard in Chrome 80+, Firefox 113+, Safari 16.4+)
    if (typeof DecompressionStream !== "undefined") {
      const tryStream = async (algo) => {
        const ds = new DecompressionStream(algo);
        const writer = ds.writable.getWriter();
        writer.write(bytes);
        writer.close();
        const resp = new Response(ds.readable);
        return await resp.text();
      };
      try {
        return await tryStream("deflate");
      } catch (_) {
        return await tryStream("deflate-raw");
      }
    }

    throw new Error(
      "Seu navegador não suporta DecompressionStream nativo. Atualize o Chrome/Edge/Firefox ou cole o XML bruto."
    );
  }

  async function encodePobCode(xmlStr) {
    const encoder = new TextEncoder();
    const raw = encoder.encode(String(xmlStr || ""));
    if (typeof process !== "undefined" && process.versions && process.versions.node) {
      const zlib = require("zlib");
      return bytesToBase64Url(zlib.deflateSync(Buffer.from(raw)));
    }
    if (typeof CompressionStream !== "undefined") {
      const cs = new CompressionStream("deflate");
      const writer = cs.writable.getWriter();
      writer.write(raw);
      writer.close();
      const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      return bytesToBase64Url(buf);
    }
    throw new Error("CompressionStream indisponível neste ambiente.");
  }

  async function decodePobCode(code) {
    const bytes = base64UrlToBytes(code);
    if (!bytes.length) throw new Error("Código PoB2 vazio ou malformado.");
    const xml = await decompressZlibBytes(bytes);
    if (!xml || !/<PathOfBuilding2?\b/i.test(xml)) {
      throw new Error("O código decodificado não contém um XML <PathOfBuilding2> válido.");
    }
    return xml;
  }

  function cleanModLine(line) {
    return String(line || "")
      .replace(/\{[^}]*\}/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parsePobItemText(rawText) {
    const lines = String(rawText || "")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    let rarity = "RARE";
    let name = "";
    let baseName = "";
    let itemLevel = 0;
    let quality = 0;
    let sockets = "";
    let corrupted = false;
    let implicitCount = 0;
    const implicits = [];
    const explicits = [];
    const runes = [];

    const headerLines = [];
    let metaEnded = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^Rarity:\s*/i.test(line)) {
        rarity = line.replace(/^Rarity:\s*/i, "").trim().toUpperCase();
        continue;
      }
      if (/^(Unique ID|Item Level|Quality|Sockets|LevelReq|Implicits|Variant|Selected Variant|Has Alt Variant|Selected Alt Variant|Armour|Evasion|Energy Shield|Physical Damage|Elemental Damage|Critical Hit Chance|Attacks per Second|Radius|Limited to|Crafted|Prefix|Suffix|League|Mirrored|Split|Sanctified|Charm Slots|Spirit):/i.test(line)) {
        metaEnded = true;
        if (/^Item Level:\s*(\d+)/i.test(line)) itemLevel = parseInt(RegExp.$1, 10) || 0;
        else if (/^Quality:\s*\+?(\d+)/i.test(line)) quality = parseInt(RegExp.$1, 10) || 0;
        else if (/^Sockets:\s*(.+)/i.test(line)) sockets = RegExp.$1.trim();
        else if (/^Implicits:\s*(\d+)/i.test(line)) implicitCount = parseInt(RegExp.$1, 10) || 0;
        continue;
      }
      if (/^Corrupted$/i.test(line)) {
        corrupted = true;
        continue;
      }
      if (/^--------$/.test(line)) {
        metaEnded = true;
        continue;
      }

      if (!metaEnded && headerLines.length < 2) {
        headerLines.push(line);
        continue;
      }

      // Mod lines after metadata
      const isRune = /\{rune\}|\(rune\)/i.test(line);
      const isImpTag = /\{implicit\}|\(implicit\)/i.test(line);
      const cleaned = cleanModLine(line).replace(/\(implicit\)|\(rune\)|\(enchant\)/gi, "").trim();
      if (!cleaned) continue;

      if (isRune) {
        runes.push(cleaned);
      } else if (isImpTag || (implicitCount > 0 && implicits.length < implicitCount)) {
        implicits.push(cleaned);
      } else {
        explicits.push(cleaned);
      }
    }

    if (headerLines.length >= 2) {
      name = headerLines[0];
      baseName = headerLines[1];
    } else if (headerLines.length === 1) {
      name = headerLines[0];
      baseName = headerLines[0];
    }

    return {
      rarity,
      name,
      baseName,
      itemLevel,
      quality,
      sockets,
      corrupted,
      implicits,
      explicits,
      runes,
      allMods: [...implicits, ...explicits, ...runes],
      rawText: String(rawText || "").trim(),
    };
  }

  function parseXmlAttrs(attrStr) {
    const attrs = {};
    const re = /([A-Za-z0-9_:-]+)\s*=\s*"([^"]*)"/g;
    let m;
    while ((m = re.exec(attrStr || "")) !== null) {
      attrs[m[1]] = decodeHtmlEntities(m[2]);
    }
    return attrs;
  }

  /**
   * Parses <PathOfBuilding2> XML into NormalizedBuild.
   * Uses DOMParser in browser and a fast tag parser in Node.js (zero external deps).
   */
  function parsePobXml(xmlStr, sourceHint = {}) {
    const xml = String(xmlStr || "").trim();
    const isPoE2 = /<PathOfBuilding2\b/i.test(xml);

    let level = 1;
    let className = "";
    let ascendancyName = "";
    let mainSocketGroup = 1;
    let targetVersion = "";
    let buildName = "";
    const pobStats = {};
    let treeVersion = "";
    let passiveNodeIds = [];
    let specCount = 0;
    const skills = [];
    const items = [];

    if (typeof DOMParser !== "undefined") {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xml, "application/xml");
      const buildEl = doc.querySelector("Build");
      if (buildEl) {
        level = parseInt(buildEl.getAttribute("level") || "1", 10) || 1;
        className = buildEl.getAttribute("className") || "";
        ascendancyName = buildEl.getAttribute("ascendClassName") || "";
        mainSocketGroup = parseInt(buildEl.getAttribute("mainSocketGroup") || "1", 10) || 1;
        targetVersion = buildEl.getAttribute("targetVersion") || "";
        buildName = buildEl.getAttribute("name") || "";
        buildEl.querySelectorAll("PlayerStat").forEach((ps) => {
          const k = ps.getAttribute("stat");
          const v = parseFloat(ps.getAttribute("value"));
          if (k && !isNaN(v)) pobStats[k] = v;
        });
      }

      // Passive Tree (active spec)
      const treeEl = doc.querySelector("Tree");
      if (treeEl) {
        const activeSpecIdx = Math.max(1, parseInt(treeEl.getAttribute("activeSpec") || "1", 10)) - 1;
        const specs = Array.from(treeEl.querySelectorAll("Spec"));
        specCount = specs.length;
        const spec = specs[activeSpecIdx] || specs[0];
        if (spec) {
          treeVersion = spec.getAttribute("treeVersion") || "";
          const nodesAttr = spec.getAttribute("nodes") || "";
          passiveNodeIds = nodesAttr
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        }
      }

      // Skills (active skill set)
      const skillsEl = doc.querySelector("Skills");
      if (skillsEl) {
        const activeSetId = skillsEl.getAttribute("activeSkillSet");
        const skillSets = Array.from(skillsEl.querySelectorAll("SkillSet"));
        let container = skillsEl;
        if (skillSets.length) {
          container = skillSets.find((s) => s.getAttribute("id") === activeSetId) || skillSets[0];
        }
        const skillEls = Array.from(container.querySelectorAll(":scope > Skill"));
        skillEls.forEach((sk, idx) => {
          const enabled = sk.getAttribute("enabled") !== "false";
          const slot = normalizeSlotName(sk.getAttribute("slot") || "");
          const label = sk.getAttribute("label") || "";
          const mainActiveIdx = Math.max(1, parseInt(sk.getAttribute("mainActiveSkill") || "1", 10));
          const gemEls = Array.from(sk.querySelectorAll("Gem"));
          const gems = gemEls.map((g) => ({
            name: g.getAttribute("nameSpec") || g.getAttribute("skillId") || "",
            skillId: g.getAttribute("skillId") || "",
            gemId: g.getAttribute("gemId") || "",
            level: parseInt(g.getAttribute("level") || "1", 10) || 1,
            quality: parseInt(g.getAttribute("quality") || "0", 10) || 0,
            enabled: g.getAttribute("enabled") !== "false",
          }));
          if (gems.length) {
            skills.push({
              index: idx + 1,
              enabled,
              slot,
              label,
              mainActiveIdx,
              gems,
            });
          }
        });
      }

      // Items (active item set)
      const itemsEl = doc.querySelector("Items");
      if (itemsEl) {
        const itemById = new Map();
        itemsEl.querySelectorAll("Item").forEach((it) => {
          const id = it.getAttribute("id");
          if (id) itemById.set(id, parsePobItemText(it.textContent || ""));
        });
        const activeSetId = itemsEl.getAttribute("activeItemSet");
        const itemSets = Array.from(itemsEl.querySelectorAll("ItemSet"));
        const slotContainer =
          (itemSets.length && (itemSets.find((s) => s.getAttribute("id") === activeSetId) || itemSets[0])) ||
          itemsEl;

        slotContainer.querySelectorAll("Slot").forEach((sl) => {
          const slotName = normalizeSlotName(sl.getAttribute("name") || "");
          const itemId = sl.getAttribute("itemId");
          if (slotName && itemId && itemId !== "0" && itemById.has(itemId)) {
            items.push({ slot: slotName, ...itemById.get(itemId) });
          }
        });
      }
    } else {
      // Lightweight Node.js XML parser fallback (zero dependencies)
      const buildTag = xml.match(/<Build\b([^>]*)>/i);
      if (buildTag) {
        const a = parseXmlAttrs(buildTag[1]);
        level = parseInt(a.level || "1", 10) || 1;
        className = a.className || "";
        ascendancyName = a.ascendClassName || "";
        mainSocketGroup = parseInt(a.mainSocketGroup || "1", 10) || 1;
        targetVersion = a.targetVersion || "";
        buildName = a.name || "";
      }
      const statRe = /<PlayerStat\b([^>]*)\/>/gi;
      let sm;
      while ((sm = statRe.exec(xml)) !== null) {
        const a = parseXmlAttrs(sm[1]);
        const v = parseFloat(a.value);
        if (a.stat && !isNaN(v)) pobStats[a.stat] = v;
      }

      const treeBlock = xml.match(/<Tree\b([^>]*)>([\s\S]*?)<\/Tree>/i);
      if (treeBlock) {
        const ta = parseXmlAttrs(treeBlock[1]);
        const activeSpecIdx = Math.max(1, parseInt(ta.activeSpec || "1", 10)) - 1;
        const specs = [...treeBlock[2].matchAll(/<Spec\b([^>]*)(?:\/>|>[\s\S]*?<\/Spec>)/gi)];
        specCount = specs.length;
        const chosen = specs[activeSpecIdx] || specs[0];
        if (chosen) {
          const sa = parseXmlAttrs(chosen[1]);
          treeVersion = sa.treeVersion || "";
          passiveNodeIds = (sa.nodes || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        }
      }

      const skillsBlock = xml.match(/<Skills\b([^>]*)>([\s\S]*?)<\/Skills>/i);
      if (skillsBlock) {
        const ska = parseXmlAttrs(skillsBlock[1]);
        let inner = skillsBlock[2];
        const sets = [...inner.matchAll(/<SkillSet\b([^>]*)>([\s\S]*?)<\/SkillSet>/gi)];
        if (sets.length) {
          const matchedSet =
            sets.find((s) => parseXmlAttrs(s[1]).id === ska.activeSkillSet) || sets[0];
          inner = matchedSet[2];
        }
        const skMatches = [...inner.matchAll(/<Skill\b([^>]*)>([\s\S]*?)<\/Skill>/gi)];
        skMatches.forEach((m, idx) => {
          const a = parseXmlAttrs(m[1]);
          const gemMatches = [...m[2].matchAll(/<Gem\b([^>]*)\/>/gi)];
          const gems = gemMatches.map((gm) => {
            const ga = parseXmlAttrs(gm[1]);
            return {
              name: ga.nameSpec || ga.skillId || "",
              skillId: ga.skillId || "",
              gemId: ga.gemId || "",
              level: parseInt(ga.level || "1", 10) || 1,
              quality: parseInt(ga.quality || "0", 10) || 0,
              enabled: ga.enabled !== "false",
            };
          });
          if (gems.length) {
            skills.push({
              index: idx + 1,
              enabled: a.enabled !== "false",
              slot: normalizeSlotName(a.slot || ""),
              label: a.label || "",
              mainActiveIdx: Math.max(1, parseInt(a.mainActiveSkill || "1", 10)),
              gems,
            });
          }
        });
      }

      const itemsBlock = xml.match(/<Items\b([^>]*)>([\s\S]*?)<\/Items>/i);
      if (itemsBlock) {
        const ita = parseXmlAttrs(itemsBlock[1]);
        const inner = itemsBlock[2];
        const itemById = new Map();
        const itMatches = [...inner.matchAll(/<Item\b([^>]*)>([\s\S]*?)<\/Item>/gi)];
        for (const im of itMatches) {
          const ia = parseXmlAttrs(im[1]);
          if (ia.id) itemById.set(ia.id, parsePobItemText(decodeHtmlEntities(im[2])));
        }
        let slotRegion = inner;
        const itemSets = [...inner.matchAll(/<ItemSet\b([^>]*)>([\s\S]*?)<\/ItemSet>/gi)];
        if (itemSets.length) {
          const matchedSet =
            itemSets.find((s) => parseXmlAttrs(s[1]).id === ita.activeItemSet) || itemSets[0];
          slotRegion = matchedSet[2];
        }
        const slMatches = [...slotRegion.matchAll(/<Slot\b([^>]*)\/>/gi)];
        for (const slm of slMatches) {
          const sa = parseXmlAttrs(slm[1]);
          const slotName = normalizeSlotName(sa.name || "");
          if (slotName && sa.itemId && sa.itemId !== "0" && itemById.has(sa.itemId)) {
            items.push({ slot: slotName, ...itemById.get(sa.itemId) });
          }
        }
      }
    }

    return {
      format: "pob2_xml",
      isPoE2,
      source: sourceHint.source || "pob2",
      sourceLabel: sourceHint.sourceLabel || "Path of Building 2",
      buildName: buildName || `${ascendancyName || className || "Build"} (Nv ${level})`,
      level,
      className,
      ascendancyName: ascendancyName === "None" ? "" : ascendancyName,
      treeVersion: treeVersion || targetVersion || "1_0",
      specCount,
      mainSocketGroup,
      skills,
      items,
      passiveNodeIds,
      pobStats,
    };
  }

  /**
   * Parses official GGG .build JSON (Mobalytics / Maxroll / In-Game Build Planner).
   */
  function parseGggBuildJson(obj, sourceHint = {}) {
    const root = obj.build && typeof obj.build === "object" ? obj.build : obj;
    const buildName = root.name || root.title || "Build Importada (.build)";
    let className = root.class_name || root.class || "";
    let ascendancyName = root.ascendancy || root.ascendancy_name || "";
    const level = parseInt(root.level || "90", 10) || 90;

    // Normalize GGG ascendancy table IDs like "Ranger1" -> className "Ranger"
    const ascTableMatch = String(ascendancyName).match(/^([A-Za-z]+)\d+$/);
    if (ascTableMatch && !className) {
      className = ascTableMatch[1];
    }

    // Passives: array of strings/numbers or { id, node_id, hash }
    const rawPassives = root.passives || root.passive_skills || root.tree?.nodes || [];
    const passiveNodeIds = [];
    for (const p of Array.isArray(rawPassives) ? rawPassives : []) {
      if (typeof p === "string" || typeof p === "number") {
        passiveNodeIds.push(String(p));
      } else if (p && typeof p === "object") {
        const id = p.id ?? p.node_id ?? p.hash ?? p.skill_id;
        if (id !== undefined && id !== null) passiveNodeIds.push(String(id));
      }
    }

    // Skills: array of { id/name, supports: [...] }
    const rawSkills = root.skills || root.skill_gems || root.gems || [];
    const skills = [];
    if (Array.isArray(rawSkills)) {
      rawSkills.forEach((sk, idx) => {
        if (!sk) return;
        const activeName =
          typeof sk === "string"
            ? sk
            : sk.name || sk.skill || sk.active_gem || sk.id || "";
        const rawSups = sk.supports || sk.support_gems || [];
        const gems = [];
        if (activeName) {
          gems.push({
            name: String(activeName),
            skillId: String(sk.id || ""),
            gemId: String(sk.gem_id || ""),
            level: parseInt(sk.level || "20", 10) || 20,
            quality: parseInt(sk.quality || "0", 10) || 0,
            enabled: true,
          });
        }
        for (const sp of Array.isArray(rawSups) ? rawSups : []) {
          const spName = typeof sp === "string" ? sp : sp.name || sp.id || "";
          if (spName) {
            gems.push({
              name: String(spName),
              skillId: typeof sp === "object" ? String(sp.id || "") : "",
              gemId: typeof sp === "object" ? String(sp.gem_id || "") : "",
              level: typeof sp === "object" ? parseInt(sp.level || "20", 10) || 20 : 20,
              quality: 0,
              enabled: true,
            });
          }
        }
        if (gems.length) {
          skills.push({
            index: idx + 1,
            enabled: true,
            slot: normalizeSlotName(sk.slot || ""),
            label: sk.label || activeName,
            mainActiveIdx: 1,
            gems,
          });
        }
      });
    }

    // Items: array of { inventory_id, unique_name, base_type, additional_text, mods }
    const rawItems = root.items || root.equipment || [];
    const items = [];
    if (Array.isArray(rawItems)) {
      for (const it of rawItems) {
        if (!it || typeof it !== "object") continue;
        const slot = normalizeSlotName(it.inventory_id || it.slot || "");
        const uniqueName = it.unique_name || "";
        const additional = String(it.additional_text || "");
        const mods = Array.isArray(it.mods)
          ? it.mods.map(cleanModLine)
          : additional
              .split(/\r?\n/)
              .map((l) => l.replace(/<[^>]+>/g, "").trim())
              .filter(Boolean);
        items.push({
          slot: slot || "Item",
          rarity: uniqueName ? "UNIQUE" : String(it.rarity || "RARE").toUpperCase(),
          name: uniqueName || it.name || it.base_type || slot || "Item",
          baseName: it.base_type || it.base || uniqueName || it.name || "",
          itemLevel: parseInt(it.item_level || "80", 10) || 80,
          quality: parseInt(it.quality || "0", 10) || 0,
          sockets: "",
          corrupted: !!it.corrupted,
          implicits: Array.isArray(it.implicits) ? it.implicits : [],
          explicits: mods,
          runes: Array.isArray(it.runes) ? it.runes : [],
          allMods: [...(Array.isArray(it.implicits) ? it.implicits : []), ...mods],
          rawText: additional,
        });
      }
    }

    return {
      format: "ggg_build_json",
      isPoE2: true,
      source: sourceHint.source || "ggg_build",
      sourceLabel: sourceHint.sourceLabel || "Arquivo .build (Mobalytics / GGG)",
      buildName,
      level,
      className,
      ascendancyName,
      treeVersion: root.tree_version || "1_0",
      specCount: 1,
      mainSocketGroup: 1,
      skills,
      items,
      passiveNodeIds,
      pobStats: {},
    };
  }

  /**
   * Parses Maxroll PoE2Planner JSON payloads.
   */
  function parseMaxrollPlannerJson(obj) {
    let data = obj;
    if (obj && typeof obj.data === "string") {
      try {
        data = JSON.parse(obj.data);
      } catch (_) {
        data = obj;
      }
    }
    const profiles = Array.isArray(data.profiles) ? data.profiles : null;
    const active = profiles ? profiles[data.activeProfile || 0] || profiles[0] : data;

    const className = active.class || active.className || data.class || "";
    const ascendancyName = active.ascendancy || active.ascendancyName || data.ascendancy || "";
    const level = parseInt(active.level || data.level || "90", 10) || 90;
    const buildName = obj.name || active.name || `${ascendancyName || className || "Maxroll"} Planner`;

    // Passives
    const rawTree = active.passives || active.passiveTree || active.tree?.nodes || data.passives || [];
    let passiveNodeIds = [];
    if (Array.isArray(rawTree)) {
      passiveNodeIds = rawTree.map((x) => String(typeof x === "object" ? x.id ?? x.hash : x)).filter(Boolean);
    } else if (rawTree && typeof rawTree === "object") {
      passiveNodeIds = Object.keys(rawTree).filter((k) => rawTree[k]);
    }

    // Skills
    const rawSkills = active.skills || active.skillGroups || data.skills || [];
    const skills = [];
    if (Array.isArray(rawSkills)) {
      rawSkills.forEach((sk, idx) => {
        if (!sk) return;
        const gems = [];
        if (sk.name || sk.skill || sk.active) {
          gems.push({
            name: String(sk.name || sk.skill || sk.active),
            skillId: String(sk.id || ""),
            gemId: "",
            level: parseInt(sk.level || "20", 10) || 20,
            quality: parseInt(sk.quality || "0", 10) || 0,
            enabled: sk.enabled !== false,
          });
        }
        const sups = sk.supports || sk.gems || [];
        for (const sp of Array.isArray(sups) ? sups : []) {
          const nm = typeof sp === "string" ? sp : sp.name || sp.id || "";
          if (nm) {
            gems.push({
              name: String(nm),
              skillId: "",
              gemId: "",
              level: typeof sp === "object" ? parseInt(sp.level || "20", 10) || 20 : 20,
              quality: 0,
              enabled: true,
            });
          }
        }
        if (gems.length) {
          skills.push({
            index: idx + 1,
            enabled: sk.enabled !== false,
            slot: normalizeSlotName(sk.slot || ""),
            label: sk.label || gems[0].name,
            mainActiveIdx: 1,
            gems,
          });
        }
      });
    }

    // Items
    const rawItems = active.items || active.equipment || data.items || {};
    const items = [];
    const pushItem = (slot, it) => {
      if (!it || typeof it !== "object") return;
      const implicits = Array.isArray(it.implicits) ? it.implicits.map(cleanModLine) : [];
      const explicits = Array.isArray(it.explicits || it.mods)
        ? (it.explicits || it.mods).map(cleanModLine)
        : [];
      const runes = Array.isArray(it.runes) ? it.runes.map(cleanModLine) : [];
      items.push({
        slot: normalizeSlotName(slot || it.slot || ""),
        rarity: String(it.rarity || "RARE").toUpperCase(),
        name: it.name || it.base || it.baseName || slot,
        baseName: it.base || it.baseName || it.type || it.name || "",
        itemLevel: parseInt(it.ilvl || it.itemLevel || "80", 10) || 80,
        quality: parseInt(it.quality || "0", 10) || 0,
        sockets: "",
        corrupted: !!it.corrupted,
        implicits,
        explicits,
        runes,
        allMods: [...implicits, ...explicits, ...runes],
        rawText: "",
      });
    };

    if (Array.isArray(rawItems)) {
      rawItems.forEach((it) => pushItem(it.slot || it.inventory_id, it));
    } else if (rawItems && typeof rawItems === "object") {
      Object.entries(rawItems).forEach(([slot, it]) => pushItem(slot, it));
    }

    return {
      format: "maxroll_planner",
      isPoE2: true,
      source: "maxroll",
      sourceLabel: "Maxroll PoE2Planner",
      buildName,
      level,
      className,
      ascendancyName,
      treeVersion: "1_0",
      specCount: profiles ? profiles.length : 1,
      mainSocketGroup: 1,
      skills,
      items,
      passiveNodeIds,
      pobStats: {},
    };
  }

  /**
   * Master async importer: auto-detects input type, calls local proxy for URLs,
   * and returns NormalizedBuild.
   */
  async function importBuild(rawInput, options = {}) {
    const detected = detectInputType(rawInput);

    if (detected.type === "empty") {
      throw Object.assign(new Error("Cole um link, código PoB2 ou solte um arquivo .build / .xml."), {
        code: "EMPTY_INPUT",
      });
    }

    if (detected.type === "url") {
      if (options.offlineOnly) {
        throw Object.assign(
          new Error(
            `Links diretos (${detected.label}) não podem ser baixados no modo HTML offline por restrição de CORS do navegador.`
          ),
          {
            code: "OFFLINE_CORS",
            hint:
              "Copie o Código PoB2 (eN...) ou baixe o arquivo .build na página e cole/solte aqui — ou rode o app local com 'python3 scripts/start.py' para importar URLs diretamente.",
          }
        );
      }

      let data;
      if (typeof options.urlResolver === "function") {
        data = (await options.urlResolver(detected.value)) || {};
        if (!data.ok) {
          throw Object.assign(
            new Error(data.error || `Falha ao importar URL de ${detected.label}.`),
            {
              code: data.code || "IMPORT_URL_FAILED",
              hint:
                data.hint ||
                "Copie o código PoB2 (eN...) ou baixe o arquivo .build no site e cole/solte diretamente aqui.",
            }
          );
        }
      } else {
        const proxyEndpoint = options.proxyEndpoint || "/api/import-url";
        let resp;
        try {
          resp = await fetch(proxyEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: detected.value }),
          });
        } catch (_) {
          throw Object.assign(
            new Error("Proxy local (/api/import-url) indisponível."),
            {
              code: "PROXY_UNAVAILABLE",
              hint:
                "Rode no aplicativo desktop Electron para buscar URLs diretamente, ou cole o código PoB2 (eN...) / arquivo .build aqui.",
            }
          );
        }

        data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) {
          throw Object.assign(
            new Error(data.error || `Falha ao importar URL de ${detected.label}.`),
            {
              code: data.code || "IMPORT_URL_FAILED",
              hint:
                data.hint ||
                "Copie o código PoB2 (eN...) ou baixe o arquivo .build no site e cole/solte diretamente aqui.",
            }
          );
        }
      }

      const sourceLabelMap = {
        mobalytics: "Mobalytics",
        poe2ninja: "poe2.ninja",
        "poe2.ninja": "poe2.ninja",
        maxroll: "Maxroll",
        "pobb.in": "pobb.in",
        "pob.codes": "pob.codes",
        poe2db: "poe2db.tw",
      };
      const srcLabel = sourceLabelMap[data.source] || detected.label;

      if (data.kind === "pob_code") {
        const xml = await decodePobCode(data.payload);
        return parsePobXml(xml, { source: data.source || detected.platform, sourceLabel: `${srcLabel} (PoB2)` });
      }
      if (data.kind === "maxroll_planner") {
        return parseMaxrollPlannerJson(data.payload);
      }
      if (data.kind === "ggg_build") {
        return parseGggBuildJson(data.payload, { source: data.source || detected.platform, sourceLabel: srcLabel });
      }
      throw new Error("Formato retornado pelo proxy não reconhecido.");
    }

    if (detected.type === "pob_code") {
      const xml = await decodePobCode(detected.value);
      return parsePobXml(xml, { source: "pob2", sourceLabel: "Código PoB2" });
    }

    if (detected.type === "pob_xml") {
      return parsePobXml(detected.value, { source: "pob2", sourceLabel: "XML PoB2" });
    }

    if (detected.type === "ggg_build_json") {
      return parseGggBuildJson(detected.value, {
        source: "ggg_build",
        sourceLabel: "Arquivo .build (Mobalytics / Maxroll / GGG)",
      });
    }

    if (detected.type === "maxroll_json") {
      return parseMaxrollPlannerJson(detected.value);
    }

    throw Object.assign(
      new Error("Formato não reconhecido. Cole um link (Mobalytics, poe2.ninja, Maxroll, pobb.in), um código PoB2 (eN...), XML <PathOfBuilding2> ou arquivo .build JSON."),
      {
        code: "UNKNOWN_FORMAT",
        hint: "No Mobalytics use 'Copy PoB Code' ou 'Download Build File (.build)'. No poe2.ninja use 'Copy PoB' ou o link poe.ninja/poe2/pob/...",
      }
    );
  }

  const api = {
    detectInputType,
    decodePobCode,
    encodePobCode,
    parsePobXml,
    parseGggBuildJson,
    parseMaxrollPlannerJson,
    parsePobItemText,
    importBuild,
    normalizeSlotName,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.PoE2BuildImporter = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
