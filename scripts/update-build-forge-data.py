#!/usr/bin/env python3
"""
ETL pipeline for Path of Exile 2 (1.0) Build Forge.
Reads official GGG passive tree export (grindinggear/poe2-skilltree-export)
and RePoE PoE2 JSON exports (repoe-fork/poe2), producing a compact,
browser-ready dataset in public/data/poe2_1_0_dataset.json.
"""

import json
import os
import re
import sys
import urllib.request
from collections import deque

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(BASE_DIR, "raw-data")
OUT_DIR = os.path.join(BASE_DIR, "public", "build-forge", "data")
os.makedirs(RAW_DIR, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

RAW_SOURCES = {
    "tree_data.json": "https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/data.json",
    "skill_gems.json": "https://raw.githubusercontent.com/repoe-fork/poe2/master/data/skill_gems.json",
    "skills.json": "https://raw.githubusercontent.com/repoe-fork/poe2/master/data/skills.json",
    "base_items.json": "https://raw.githubusercontent.com/repoe-fork/poe2/master/data/base_items.json",
    "mods.json": "https://raw.githubusercontent.com/repoe-fork/poe2/master/data/mods.json",
}


def ensure_raw_files(force_refresh: bool = False):
    for filename, url in RAW_SOURCES.items():
        dest = os.path.join(RAW_DIR, filename)
        if force_refresh or not os.path.exists(dest):
            print(f"Downloading {filename} from {url} ...")
            urllib.request.urlretrieve(url, dest)



def clean_markup(text: str) -> str:
    if not text:
        return ""
    # Replace [InternalId|Display Text] -> Display Text, and [Keyword] -> Keyword
    text = re.sub(r"\[[^|\]]+\|([^\]]+)\]", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]", r"\1", text)
    text = re.sub(r"<[^>]+>\{([^}]+)\}", r"\1", text)
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\s+", " ", text).strip()


def format_mod_stats(mod: dict) -> str:
    parts = []
    for st in mod.get("stats") or []:
        sid = st.get("id", "")
        lo, hi = st.get("min", 0), st.get("max", 0)
        val = f"{lo}" if lo == hi else f"{lo}-{hi}"
        pretty = sid.replace("_", " ").replace("+%", "%").strip()
        # Human-friendly implicit formatting for common stats
        replacements = {
            "local additional arrows": f"Attacks fire +{val} additional Arrow(s)",
            "additional arrows": f"Attacks fire +{val} additional Arrow(s)",
            "chance to fire 1 additional projectile % with rollover with bow attacks": f"{val}% chance to fire 1 additional Arrow with Bow Attacks",
            "local additional attack chain chance %": f"{val}% chance for Attacks to Chain",
            "local chance to chain %": f"{val}% chance for Arrows to Chain",
            "bow rain skills number of arrows %": f"{val}% more Arrows for Rain/Volley Bow Skills",
            "number of additional poison stacks": f"+{val} to Maximum Poison Stacks",
            "local weapon implicit hidden added minimum chaos damage": f"Adds {val} Min Chaos Damage",
            "local weapon implicit hidden added maximum chaos damage": f"to {val} Max Chaos Damage",
            "arrow speed +%": f"{val}% increased Projectile Speed",
            "arrow speed %": f"{val}% increased Projectile Speed",
            "projectile speed +%": f"{val}% increased Projectile Speed",
            "projectile speed %": f"{val}% increased Projectile Speed",
            "critical strike chance +%": f"{val}% increased Critical Hit Chance",
            "critical strike chance %": f"{val}% increased Critical Hit Chance",
            "attack speed +%": f"{val}% increased Attack Speed",
            "attack speed %": f"{val}% increased Attack Speed",
            "local attack speed +%": f"{val}% increased Attack Speed",
            "accuracy rating +%": f"{val}% increased Accuracy Rating",
            "accuracy rating %": f"{val}% increased Accuracy Rating",
            "accuracy rating": f"+{val} to Accuracy Rating",
            "base life gain per target": f"Gain {val} Life per Enemy Hit",
            "life gained on hit": f"Gain {val} Life per Enemy Hit",
            "hit damage stun multiplier %": f"{val}% increased Stun Buildup",
            "base poison effect %": f"{val}% increased Poison Magnitude",
            "arrow additional pierce": f"Arrows Pierce +{val} target(s)",
            "maximum life": f"+{val} to Maximum Life",
            "maximum mana": f"+{val} to Maximum Mana",
            "base spirit": f"+{val} to Spirit",
            "spirit": f"+{val} to Spirit",
            "movement velocity +%": f"{val}% increased Movement Speed",
            "cold damage resistance %": f"+{val}% to Cold Resistance",
            "fire damage resistance %": f"+{val}% to Fire Resistance",
            "lightning damage resistance %": f"+{val}% to Lightning Resistance",
            "chaos damage resistance %": f"+{val}% to Chaos Resistance",
            "all elemental resistances %": f"+{val}% to all Elemental Resistances",
            "additional strength": f"+{val} to Strength",
            "additional dexterity": f"+{val} to Dexterity",
            "additional intelligence": f"+{val} to Intelligence",
            "additional all attributes": f"+{val} to all Attributes",
            "attack minimum added physical damage": f"Adds {val} Min Physical Damage to Attacks",
            "attack maximum added physical damage": f"to {val} Max Physical Damage to Attacks",
            "attack minimum added fire damage": f"Adds {val} Min Fire Damage to Attacks",
            "attack maximum added fire damage": f"to {val} Max Fire Damage to Attacks",
            "attack minimum added cold damage": f"Adds {val} Min Cold Damage to Attacks",
            "attack maximum added cold damage": f"to {val} Max Cold Damage to Attacks",
            "attack minimum added lightning damage": f"Adds {val} Min Lightning Damage to Attacks",
            "attack maximum added lightning damage": f"to {val} Max Lightning Damage to Attacks",
        }
        if pretty in replacements:
            parts.append(replacements[pretty])
        else:
            parts.append(f"{pretty} ({val})")
    return "; ".join(parts)


def build_tree_and_classes(tree_raw: dict):
    nodes_raw = tree_raw["nodes"]
    classes_raw = tree_raw["classes"]

    # Map class index -> start node id
    class_index_to_start = {}
    for nid, n in nodes_raw.items():
        if nid == "root":
            continue
        csi = n.get("classStartIndex")
        if csi is not None:
            for idx in csi:
                class_index_to_start[idx] = nid

    # Playable 1.0 classes (those with at least 1 named ascendancy)
    class_attr_map = {
        "Warrior": ["STR"],
        "Witch": ["INT"],
        "Sorceress": ["INT"],
        "Ranger": ["DEX"],
        "Huntress": ["DEX"],
        "Duelist": ["STR", "DEX"],
        "Mercenary": ["STR", "DEX"],
        "Shadow": ["DEX", "INT"],
        "Monk": ["DEX", "INT"],
        "Druid": ["STR", "INT"],
    }

    # Collect ascendancy notable/small nodes by ascendancyId
    asc_nodes_by_id = {}
    for nid, n in nodes_raw.items():
        aid = n.get("ascendancyId")
        if not aid:
            continue
        if n.get("isAscendancyStart"):
            continue
        asc_nodes_by_id.setdefault(aid, []).append({
            "id": nid,
            "name": n.get("name", ""),
            "notable": bool(n.get("isNotable")),
            "stats": [clean_markup(s) for s in (n.get("stats") or []) if s],
        })

    playable_classes = []
    for idx, cls in enumerate(classes_raw):
        cname = cls.get("name")
        ascs = [a for a in (cls.get("ascendancies") or []) if a and a.get("name")]
        if not ascs:
            continue
        asc_list = []
        for a in ascs:
            aid = a.get("id")
            anodes = asc_nodes_by_id.get(aid, [])
            notables = [x for x in anodes if x["notable"]]
            asc_list.append({
                "id": aid,
                "name": a.get("name"),
                "notables": notables,
            })
        playable_classes.append({
            "id": cname.lower(),
            "name": cname,
            "classIndex": idx,
            "startNodeId": class_index_to_start.get(idx),
            "attrs": class_attr_map.get(cname, ["DEX"]),
            "ascendancies": asc_list,
        })

    # Build main passive tree graph (exclude root and ascendancy nodes)
    main_ids = [
        nid for nid, n in nodes_raw.items()
        if nid != "root"
        and not n.get("ascendancyId")
        and n.get("x") is not None
        and n.get("y") is not None
    ]
    main_id_set = set(main_ids)
    id_to_idx = {nid: i for i, nid in enumerate(main_ids)}

    # Deduplicate stat strings
    stat_pool = []
    stat_to_idx = {}

    def intern_stat(s: str) -> int:
        s = clean_markup(s)
        if not s:
            return -1
        if s not in stat_to_idx:
            stat_to_idx[s] = len(stat_pool)
            stat_pool.append(s)
        return stat_to_idx[s]

    compact_nodes = []
    for nid in main_ids:
        n = nodes_raw[nid]
        if n.get("classStartIndex") is not None:
            kind = 4
        elif n.get("isKeystone"):
            kind = 2
        elif n.get("isNotable"):
            kind = 1
        elif n.get("isJewelSocket"):
            kind = 3
        elif n.get("isGenericAttribute"):
            kind = 5
        else:
            kind = 0

        s_idxs = []
        for s in (n.get("stats") or []):
            si = intern_stat(s)
            if si >= 0:
                s_idxs.append(si)

        compact_nodes.append([
            nid,
            round(float(n["x"]), 1),
            round(float(n["y"]), 1),
            kind,
            n.get("name", ""),
            s_idxs,
        ])

    # Build undirected edges within main_id_set
    edge_set = set()
    for nid in main_ids:
        n = nodes_raw[nid]
        u = id_to_idx[nid]
        neighbors = set(n.get("out") or []) | set(n.get("in") or [])
        for conn in (n.get("connections") or []):
            to_id = conn.get("to")
            if to_id:
                neighbors.add(str(to_id))
        for nb in neighbors:
            nb = str(nb)
            if nb in main_id_set and nb != nid:
                v = id_to_idx[nb]
                a, b = (u, v) if u < v else (v, u)
                edge_set.add((a, b))

    edges = sorted(edge_set)

    # Verify reachability from Ranger start node
    adj = [[] for _ in range(len(compact_nodes))]
    for a, b in edges:
        adj[a].append(b)
        adj[b].append(a)
    ranger_start = id_to_idx[class_index_to_start[2]]
    visited = {ranger_start}
    q = deque([ranger_start])
    while q:
        cur = q.popleft()
        for nxt in adj[cur]:
            if nxt not in visited:
                visited.add(nxt)
                q.append(nxt)
    print(f"Tree: {len(compact_nodes)} main nodes, {len(edges)} edges, {len(stat_pool)} unique stats, reachable from Ranger: {len(visited)}")

    return playable_classes, {
        "bounds": [
            round(float(tree_raw.get("min_x", -10000)), 1),
            round(float(tree_raw.get("min_y", -10000)), 1),
            round(float(tree_raw.get("max_x", 10000)), 1),
            round(float(tree_raw.get("max_y", 10000)), 1),
        ],
        "statPool": stat_pool,
        "nodes": compact_nodes,
        "edges": edges,
    }


def extract_stat_texts(sk: dict) -> list:
    texts = []
    seen = set()
    for ss in (sk.get("stat_sets") or []):
        st_map = (ss.get("static") or {}).get("stat_text") or {}
        for _, txt in st_map.items():
            c = clean_markup(txt)
            if c and c not in seen:
                seen.add(c)
                texts.append(c)
    return texts


DEV_PLACEHOLDER_MARKERS = ("[DNT", "UNUSED", "Coming Soon", "Unimplemented")


def is_dev_placeholder(name: str) -> bool:
    return any(tok in name for tok in DEV_PLACEHOLDER_MARKERS)


def build_gems(sg_raw: dict, skills_raw: dict, bases_raw: dict):
    active_skills = []
    support_gems = []
    support_id_to_name = {}
    valid_support_ids = set()

    # First identify genuinely obtainable Patch 1.0 support gems:
    # - Uncut Support Gems (crafting_level > 0, Tiers I-V)
    # - Lineage Support Gems (is_lineage == True, drop-only endgame supports)
    # - Kalguuran Runeforged Support Gems ('runeforged' base item tag)
    # Excludes all retired/removed supports (crafting_level == 0, non-lineage, non-runeforged)
    # such as Bleed I-IV, Poison I-III, Pin II-III, Pinpoint Critical, Volatility, Catharsis,
    # Armour Break I-III, Fire/Cold/Lightning Penetration legacy copies, etc., plus [DNT] entries.
    for gid, g in sg_raw.items():
        bi = g.get("base_item") or {}
        if bi.get("release_state") != "released":
            continue
        if g.get("gem_type") != "support":
            continue
        name = bi.get("display_name") or ""
        sup_text = g.get("support_text") or ""
        if not name or "Unique" in gid or is_dev_placeholder(name) or is_dev_placeholder(sup_text):
            continue
        gs = g.get("grants_skills") or []
        if not gs or gs[0] not in skills_raw:
            continue
        btags = (bases_raw.get(gid) or {}).get("tags") or []
        is_craftable = (g.get("crafting_level") or 0) > 0
        is_lineage = bool(g.get("is_lineage"))
        is_runeforged = "runeforged" in btags
        if not (is_craftable or is_lineage or is_runeforged):
            continue
        sk_check = skills_raw[gs[0]]
        st_check = extract_stat_texts(sk_check)
        if not st_check and not clean_markup(sup_text):
            continue
        valid_support_ids.add(gid)
        support_id_to_name[gid] = name

    seen_active = set()
    seen_support_names = set()
    for gid, g in sg_raw.items():
        bi = g.get("base_item") or {}
        if bi.get("release_state") != "released":
            continue
        name = bi.get("display_name") or ""
        if not name or "Unique" in gid or is_dev_placeholder(name):
            continue
        gt = g.get("gem_type")
        gs = g.get("grants_skills") or []
        if not gs or gs[0] not in skills_raw:
            continue
        sk = skills_raw[gs[0]]

        icon_dds = g.get("icon_dds_file") or ""
        icon_webp = re.sub(r"\.dds$", ".webp", icon_dds, flags=re.IGNORECASE) if icon_dds else ""
        if "InfusionInhibitorSupport.webp" in icon_webp:
            icon_webp = "Art/2DArt/SkillIcons/Support/4k/InhibitorSupport.webp"

        if gt in ("active", "spirit"):
            if (g.get("crafting_level") or 0) <= 0:
                continue
            key = (name, gt)
            if key in seen_active:
                continue
            seen_active.add(key)

            ask = sk.get("active_skill") or {}
            types = list(ask.get("types") or [])
            crafting_types = list(g.get("crafting_types") or [])
            stat_texts = extract_stat_texts(sk)
            rec_names = []
            for rsid in (g.get("recommended_supports") or []):
                rn = support_id_to_name.get(rsid)
                if rn and rn not in rec_names:
                    rec_names.append(rn)

            active_skills.append({
                "id": gs[0],
                "gemId": gid,
                "name": name,
                "gemType": gt,
                "color": g.get("color", "w"),
                "tier": g.get("crafting_level", 1),
                "weapons": crafting_types,
                "tags": types,
                "desc": clean_markup(ask.get("description") or ""),
                "stats": stat_texts[:8],
                "recSupports": rec_names[:12],
                "icon": icon_webp,
            })

        elif gt == "support":
            if gid not in valid_support_ids:
                continue
            if name in seen_support_names:
                continue
            sgm = sk.get("support_gem") or {}
            stat_texts = extract_stat_texts(sk)
            if not stat_texts:
                fallback_txt = clean_markup(g.get("support_text") or "")
                if fallback_txt:
                    stat_texts = [fallback_txt]
                else:
                    continue
            seen_support_names.add(name)
            btags = (bases_raw.get(gid) or {}).get("tags") or []
            cost_mult = (sk.get("static") or {}).get("cost_multiplier", 100)
            support_gems.append({
                "id": gid,
                "skillId": gs[0],
                "name": name,
                "color": g.get("color", "w"),
                "tier": g.get("crafting_level") or 0,
                "lineage": bool(g.get("is_lineage")),
                "runeforged": "runeforged" in btags,
                "cost": cost_mult,
                "allowed": list(sgm.get("allowed_types") or []),
                "excluded": list(sgm.get("excluded_types") or []),
                "stats": stat_texts[:5],
                "icon": icon_webp,
            })

    active_skills.sort(key=lambda x: (x["gemType"], x["name"]))
    support_gems.sort(key=lambda x: (x["lineage"], x["runeforged"], x["name"]))
    print(f"Gems: {len(active_skills)} active/spirit, {len(support_gems)} obtainable 1.0 supports")
    return active_skills, support_gems


def build_base_items(bases_raw: dict, mods_raw: dict):
    target_classes = {
        # Weapons
        "Bow", "Crossbow", "Warstaff", "Spear", "One Hand Sword", "Two Hand Sword",
        "One Hand Mace", "Two Hand Mace", "One Hand Axe", "Two Hand Axe",
        "Dagger", "Claw", "Flail", "Wand", "Staff", "Sceptre", "Talisman",
        # Off-hand
        "Quiver", "Focus", "Buckler", "Targe", "TowerShield", "CrestShield",
        # Armour
        "Body Armour", "Helmet", "Gloves", "Boots",
        # Jewellery
        "Amulet", "Ring", "Belt",
    }

    by_class = {}
    for bid, b in bases_raw.items():
        if b.get("release_state") != "released":
            continue
        ic = b.get("item_class")
        if ic not in target_classes:
            continue
        name = b.get("name") or ""
        if not name or name.startswith("[DNT]") or "Royale" in name:
            continue

        req = b.get("requirements") or {}
        props = b.get("properties") or {}
        imp_texts = []
        for imp_id in (b.get("implicits") or []):
            m = mods_raw.get(imp_id)
            if m:
                txt = format_mod_stats(m)
                if txt:
                    imp_texts.append(txt)

        lvl = (req.get("level") or 0) or (b.get("drop_level") or 0)
        # Compute defense/offense metrics
        dmin = props.get("physical_damage_min") or 0
        dmax = props.get("physical_damage_max") or 0
        atime = props.get("attack_time") or 0
        aps = round(1000.0 / atime, 2) if atime > 0 else 0
        dps = round(((dmin + dmax) / 2.0) * aps, 1) if aps > 0 and dmax > 0 else 0
        crit = round((props.get("critical_strike_chance") or 0) / 100.0, 2)
        def prop_num(val):
            if isinstance(val, dict):
                return int(val.get("max") or val.get("min") or 0)
            return int(val or 0)

        arm = prop_num(props.get("armour"))
        eva = prop_num(props.get("evasion"))
        es = prop_num(props.get("energy_shield"))
        blk = prop_num(props.get("block"))

        # Defense archetype tag for armour/shield
        def_type = []
        if arm > 0:
            def_type.append("AR")
        if eva > 0:
            def_type.append("EV")
        if es > 0:
            def_type.append("ES")

        is_forged = name.startswith("Runeforged ") or name.startswith("Runemastered ")
        if name in ("Body Armour", "Ring", "Amulet", "Belt"):
            continue
        vis_dds = (b.get("visual_identity") or {}).get("dds_file") or ""
        icon_webp = re.sub(r"\.dds$", ".webp", vis_dds, flags=re.IGNORECASE) if vis_dds else ""

        entry = {
            "name": name,
            "cls": ic,
            "lvl": lvl,
            "str": req.get("strength") or 0,
            "dex": req.get("dexterity") or 0,
            "int": req.get("intelligence") or 0,
            "dps": dps,
            "dmin": dmin,
            "dmax": dmax,
            "aps": aps,
            "crit": crit,
            "ar": arm,
            "ev": eva,
            "es": es,
            "blk": blk,
            "defType": "/".join(def_type),
            "imp": imp_texts,
            "forged": is_forged,
            "icon": icon_webp,
        }
        by_class.setdefault(ic, []).append(entry)

    # Keep full Lv 1-80 progression for weapons, armour, off-hands, and accessories!
    weapon_classes = {
        "Bow", "Crossbow", "Warstaff", "Spear", "One Hand Sword", "Two Hand Sword",
        "One Hand Mace", "Two Hand Mace", "One Hand Axe", "Two Hand Axe",
        "Dagger", "Claw", "Flail", "Wand", "Staff", "Sceptre", "Talisman",
    }
    curated = {}
    for ic, items in by_class.items():
        if ic in ("Body Armour", "Helmet", "Gloves", "Boots"):
            std_items = [it for it in items if not it["forged"]]
            std_items.sort(key=lambda x: (x["lvl"], x["ar"] + x["ev"] + x["es"], len(x["imp"])), reverse=True)
            seen_n = set()
            dedup = []
            for x in std_items:
                if x["name"] not in seen_n:
                    seen_n.add(x["name"])
                    dedup.append(x)
            curated[ic] = dedup
        elif ic in weapon_classes:
            # Keep ALL standard campaign+endgame bases (Lv 1-80) for exact DPS jump calculation!
            std_items = [x for x in items if not x["forged"]]
            std_items.sort(key=lambda x: (x["lvl"], x["dps"], len(x["imp"])))
            seen_n = set()
            dedup = []
            for x in std_items:
                if x["name"] not in seen_n:
                    seen_n.add(x["name"])
                    dedup.append(x)
            curated[ic] = dedup
        else:
            # Keep ALL standard Lv 1-80 Quivers, Foci, Shields, Bucklers, Rings, Amulets, Belts
            std_items = [x for x in items if not x["forged"]]
            std_items.sort(key=lambda x: (x["lvl"], x["ar"] + x["ev"] + x["es"], len(x["imp"])), reverse=True)
            seen_n = set()
            dedup = []
            for x in std_items:
                if x["name"] not in seen_n:
                    seen_n.add(x["name"])
                    dedup.append(x)
            curated[ic] = dedup

    total = sum(len(v) for v in curated.values())
    print(f"Base Items: {total} full Lv 1-80 bases across {len(curated)} item classes")
    return curated


def main():
    force_refresh = "--refresh" in sys.argv
    ensure_raw_files(force_refresh=force_refresh)
    print("Loading raw PoE 2 1.0 datasets...")
    with open(os.path.join(RAW_DIR, "tree_data.json")) as f:
        tree_raw = json.load(f)
    with open(os.path.join(RAW_DIR, "skill_gems.json")) as f:
        sg_raw = json.load(f)
    with open(os.path.join(RAW_DIR, "skills.json")) as f:
        skills_raw = json.load(f)
    with open(os.path.join(RAW_DIR, "base_items.json")) as f:
        bases_raw = json.load(f)
    with open(os.path.join(RAW_DIR, "mods.json")) as f:
        mods_raw = json.load(f)

    classes, tree = build_tree_and_classes(tree_raw)
    active_skills, support_gems = build_gems(sg_raw, skills_raw, bases_raw)
    base_items = build_base_items(bases_raw, mods_raw)

    dataset = {
        "meta": {
            "game": "Path of Exile 2",
            "version": "1.0.0 (Conquerors of Wraeclast)",
            "schemaVersion": 4,
            "sources": [
                "grindinggear/poe2-skilltree-export",
                "repoe-fork/poe2",
                "poe2db.tw",
                "vaal.tools",
            ],
        },
        "classes": classes,
        "tree": tree,
        "skills": active_skills,
        "supports": support_gems,
        "bases": base_items,
    }

    out_path = os.path.join(OUT_DIR, "poe2_1_0_dataset.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(dataset, f, separators=(",", ":"), ensure_ascii=False)

    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"Wrote {out_path} ({size_kb:.1f} KB)")

    write_guia_gems_json(active_skills, support_gems)


def write_guia_gems_json(active_skills: list, support_gems: list):
    """Syncs public/data/gems.json (used by native Build Tracker) with verified Patch 1.0 obtainable gems."""
    color_to_attr = {"r": "str", "g": "dex", "b": "int"}
    entries = []
    seen = set()

    for sk in active_skills:
        name_l = (sk.get("name") or "").strip().lower()
        gtype = "spirit" if sk.get("gemType") == "spirit" else "skill"
        key = (name_l, gtype)
        if not name_l or key in seen:
            continue
        seen.add(key)
        entries.append({
            "name": name_l,
            "type": gtype,
            "tier": int(sk.get("tier") or 0),
            "attr": color_to_attr.get(sk.get("color", ""), "none"),
        })

    for sp in support_gems:
        name_l = (sp.get("name") or "").strip().lower()
        key = (name_l, "support")
        if not name_l or key in seen:
            continue
        seen.add(key)
        entries.append({
            "name": name_l,
            "type": "support",
            "tier": int(sp.get("tier") or 0),
            "attr": color_to_attr.get(sp.get("color", ""), "none"),
        })

    entries.sort(key=lambda x: (x["name"], x["type"]))
    gems_out_path = os.path.join(BASE_DIR, "public", "data", "gems.json")
    payload = {
        "_source": "RePoE PoE2 1.0.0 (Conquerors of Wraeclast) — apenas gemas ativas, de espírito e suportes obteníveis na 1.0 (Uncut Tiers I-V, Lineage e Kalguuran Runeforged).",
        "gems": entries,
    }
    with open(gems_out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"Wrote {gems_out_path} ({len(entries)} verified Patch 1.0 gems)")


if __name__ == "__main__":
    main()
