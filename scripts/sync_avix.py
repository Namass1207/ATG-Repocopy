#!/usr/bin/env python3
"""
Sync ATG TOOLS database directly from the 6 official AVIX Google Sheets:
  01 - Heroes        (1q5hF1lfAZbeLkWD8UjfjgcImahYrgbAg6b0VtxhtuBA)
  02 - Equipments    (1GS-viVYsad269uHHE5oHQA-jR75M67pZDq1JSkq_vE0)
  03 - Arcanas       (1brVR0QEC4xXEkt_1osQjnCHJ9ZzXCU8ekZdW2Cxe_H8)
  04 - Enchantments  (1C2C53u7wR7GJR_tzRweJ5JCx6beIbz4mvTcaoLOWDF4)
  05 - Talents       (1oDXemYpZ6be2bZhN1dSczHITCrFOTf36xyzZe-RG6ng)
  06 - i18n          (1HXCFtBxNtvPfuHO8fJqAHyLDyAud6mGJbdsdN9khzLw)

Usage:
  python scripts/sync_avix.py                 # Live fetch via `gsheets` CLI
  python scripts/sync_avix.py --from-cache <dir>  # Build from cached read-all JSONs
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"

SPREADSHEETS = {
    "avix_01_heroes": "1q5hF1lfAZbeLkWD8UjfjgcImahYrgbAg6b0VtxhtuBA",
    "avix_02_equipments": "1GS-viVYsad269uHHE5oHQA-jR75M67pZDq1JSkq_vE0",
    "avix_03_arcanas": "1brVR0QEC4xXEkt_1osQjnCHJ9ZzXCU8ekZdW2Cxe_H8",
    "avix_04_enchantments": "1C2C53u7wR7GJR_tzRweJ5JCx6beIbz4mvTcaoLOWDF4",
    "avix_05_talents": "1oDXemYpZ6be2bZhN1dSczHITCrFOTf36xyzZe-RG6ng",
    "avix_06_i18n": "1HXCFtBxNtvPfuHO8fJqAHyLDyAud6mGJbdsdN9khzLw",
}

ROLE_VI = {
    "tank": "Đỡ đòn",
    "warrior": "Đấu sĩ",
    "assassin": "Sát thủ",
    "mage": "Pháp sư",
    "marksman": "Xạ thủ",
    "support": "Trợ thủ",
}
ROLE_EN = {
    "tank": "Tank",
    "warrior": "Warrior",
    "assassin": "Assassin",
    "mage": "Mage",
    "marksman": "Marksman",
    "support": "Support",
}
LANE_VI = {
    "slayer": "DSL",
    "jungle": "Rừng",
    "mid": "Mid",
    "dragon": "AD",
    "roam": "SP",
}
CAT_VI = {
    "attack": "Công",
    "magic": "Phép",
    "defense": "Thủ",
    "movement": "Tốc độ",
    "jungling": "Đi rừng",
    "support": "Trợ thủ",
}
CAT_EN = {
    "attack": "Attack",
    "magic": "Magic",
    "defense": "Defense",
    "movement": "Movement",
    "jungling": "Jungling",
    "support": "Support",
}
FACTION_VI = {
    "veda": "Tháp quang minh",
    "lokheim": "Vực hỗn mang",
    "afata": "Rừng nguyên sinh",
    "leagueofhumans": "Thành khởi nguyên",
}
FACTION_EN = {
    "veda": "Veda",
    "lokheim": "Lokheim",
    "afata": "Afata",
    "leagueofhumans": "League of Humans",
}
COLOR_VI = {
    "red": "Ngọc Đỏ",
    "purple": "Ngọc Tím",
    "teal": "Ngọc Xanh",
}

# Exact mapping from AVIX heroId -> existing local hero slug (preserves local avatar/splash/skills & saved builds)
HERO_ID_TO_LOCAL_SLUG = {
    "azzenka": "azzen-ka",
    "bolt_baron": "bolt-baron",
    "darcy": "d-arcy",
    "diaochan": "dieu-thuyen",
    "elandorr": "eland-orr",
    "flowborn_mage": "flowborn-phap-su",
    "flowborn_marksman": "flowborn-xa-thu",
    "kilgroth": "kil-groth",
    "lubu": "lu-bo",
    "telannas": "tel-annas",
    "terri": "teeri",
    "the_flash": "the-flash",
    "wonderwoman": "wonder-woman",
    "wukong": "ngo-khong",
    "ybneth": "y-bneth",
    "zanis": "trieu-van",
}

# 24 standardized AVIX stat fields -> (VI label, EN label, is_percent)
STAT_META: dict[str, tuple[str, str, bool]] = {
    "attackDamage": ("Công vật lý", "Attack Damage", False),
    "abilityPower": ("Công phép", "Ability Power", False),
    "attackSpeed": ("Tốc đánh", "Attack Speed", True),
    "criticalRate": ("Tỷ lệ chí mạng", "Critical Rate", True),
    "criticalDamage": ("Sát thương chí mạng", "Critical Damage", True),
    "physicalPierce": ("Xuyên giáp", "Physical Pierce", False),
    "physicalPiercePct": ("Xuyên giáp", "Physical Pierce", True),
    "magicPierce": ("Xuyên giáp phép", "Magic Pierce", False),
    "magicPiercePct": ("Xuyên giáp phép", "Magic Pierce", True),
    "physicalLifesteal": ("Hút máu", "Life Steal", True),
    "lifesteal": ("Hút máu", "Life Steal", True),
    "magicLifesteal": ("Hút máu phép", "Magic Life Steal", True),
    "physicalArmor": ("Giáp", "Armor", False),
    "magicArmor": ("Giáp phép", "Magic Defense", False),
    "resistance": ("Kháng hiệu ứng", "Resistance", True),
    "maxHp": ("Máu tối đa", "Max HP", False),
    "hpRegen": ("Hồi máu/5s", "HP Regen/5s", False),
    "maxMana": ("Năng lượng tối đa", "Max Mana", False),
    "manaRegen": ("Hồi năng lượng/5s", "Mana Regen/5s", False),
    "movementSpeed": ("Tốc chạy", "Movement Speed", False),  # note: <= 15 is % in AVIX arcanas/items
    "cooldownReduction": ("Giảm hồi chiêu", "Cooldown Reduction", True),
    "damageDealt": ("Sát thương gây ra", "Damage Dealt", True),
    "damageReduction": ("Miễn thương", "Damage Reduction", True),
    "healingEfficiency": ("Hiệu quả hồi máu", "Healing Efficiency", True),
    "slowEfficiency": ("Hiệu quả làm chậm", "Slow Efficiency", True),
}


def parse_read_all_text(text: str) -> dict[str, list[list[str]]]:
    parts = re.split(r"^--- (.+?) ---\r?\n", text, flags=re.M)
    tabs: dict[str, list[list[str]]] = {}
    for i in range(1, len(parts), 2):
        tname = parts[i].strip()
        body = parts[i + 1].strip()
        tabs[tname] = json.loads(body) if body else []
    return tabs


def load_workbook(key: str, cache_dir: Path | None) -> dict[str, list[list[str]]]:
    if cache_dir is not None:
        fp = cache_dir / f"{key}.json"
        return parse_read_all_text(fp.read_text(encoding="utf-8-sig"))
    sid = SPREADSHEETS[key]
    print(f"  Fetching {key} ({sid}) via gsheets CLI...")
    proc = subprocess.run(
        ["gsheets", "readonly", "read-all", sid, "--json"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return parse_read_all_text(proc.stdout)


def parse_num(val: Any) -> float | None:
    if val is None:
        return None
    s = str(val).strip().replace("%", "").replace(",", ".")
    if not s:
        return None
    try:
        n = float(s)
        return int(n) if n.is_integer() else round(n, 4)
    except ValueError:
        return None


def fmt_num(n: float | int) -> str:
    return str(int(n)) if float(n).is_integer() else str(n)


def format_stat_line(key: str, val: float | int, lang: str, is_pct_override: bool | None = None) -> str:
    vi_lbl, en_lbl, is_pct = STAT_META.get(key, (key, key, False))
    if is_pct_override is not None:
        is_pct = is_pct_override
    elif key == "movementSpeed":
        # In AoV, flat movement speed on boots is >= 30 (e.g. 60), while % MS on items/arcanas is <= 15 (e.g. 5, 7, 10, 1)
        is_pct = float(val) <= 20
    lbl = vi_lbl if lang == "vi" else en_lbl
    unit = "%" if is_pct else ""
    return f"+{fmt_num(val)}{unit} {lbl}"


def build_i18n_map(wb_i18n: dict[str, list[list[str]]]) -> dict[str, dict[str, str]]:
    out: dict[str, dict[str, str]] = {}
    for tname, rows in wb_i18n.items():
        if tname.startswith("__") or len(rows) < 2:
            continue
        headers = rows[0]
        for r in rows[1:]:
            if not r or not r[0]:
                continue
            k = r[0].strip()
            entry = {}
            for idx, col in enumerate(headers[1:], start=1):
                if idx < len(r) and str(r[idx]).strip():
                    entry[col] = str(r[idx]).strip()
            out[k] = entry
    return out


def tr(i18n: dict[str, dict[str, str]], key: str, lang: str, fallback: str = "") -> str:
    entry = i18n.get(key, {})
    return entry.get(lang) or entry.get("en") or entry.get("vi") or fallback


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync ATG TOOLS database from AVIX Google Sheets")
    parser.add_argument("--from-cache", type=Path, default=None, help="Directory with cached avix_*.json files")
    args = parser.parse_args()

    print("Loading 6 AVIX workbooks...")
    wbs = {k: load_workbook(k, args.from_cache) for k in SPREADSHEETS}
    i18n = build_i18n_map(wbs["avix_06_i18n"])
    print(f"  Loaded {len(i18n)} i18n keys.")

    # Load existing local files for preserving non-AVIX-yet assets (hero skins/skills, arcana I/II, enchant/talent icons)
    old_heroes = {h["slug"]: h for h in json.loads((DATA_DIR / "heroes.json").read_text(encoding="utf-8"))}
    old_arcanas = json.loads((DATA_DIR / "arcanas.json").read_text(encoding="utf-8"))
    old_enchs = json.loads((DATA_DIR / "enchantments.json").read_text(encoding="utf-8"))
    old_talents = json.loads((DATA_DIR / "talents.json").read_text(encoding="utf-8"))

    # -------------------- 1. HEROES --------------------
    heroes_out = []
    for r in wbs["avix_01_heroes"]["1_heroes"][1:]:
        if not r or not r[0]:
            continue
        r = r + [""] * (9 - len(r))
        hid, r1, r2, l1, l2, l3, nkey, av, sp = [x.strip() for x in r[:9]]
        slug = HERO_ID_TO_LOCAL_SLUG.get(hid, hid)
        old = old_heroes.get(slug, {})
        role_ids = [x for x in (r1, r2) if x]
        lane_ids = [x for x in (l1, l2, l3) if x]
        name_vi = tr(i18n, nkey, "vi", old.get("name", hid))
        name_en = tr(i18n, nkey, "en", name_vi)
        avatar_rel = old.get("avatar") or (f"img/heroes/{hid}.webp" if (ROOT_DIR / "img" / "heroes" / f"{hid}.webp").exists() else ("img/heroes/flowborn_m_mage.webp" if hid == "flowborn_mage" else ""))
        splash_rel = old.get("splash") or avatar_rel
        heroes_out.append({
            "slug": slug,
            "avixId": hid,
            "name": name_vi,
            "name_vi": name_vi,
            "name_en": name_en,
            "roles": [ROLE_VI.get(x, x) for x in role_ids],
            "roles_en": [ROLE_EN.get(x, x) for x in role_ids],
            "roleIds": role_ids,
            "lanes": [LANE_VI.get(x, x) for x in lane_ids],
            "laneIds": lane_ids,
            "avatar": avatar_rel,
            "splash": splash_rel,
            "skills": old.get("skills", []),
        })
    heroes_out.sort(key=lambda x: x["name"].lower())
    print(f"  Mapped {len(heroes_out)} heroes.")

    # -------------------- 2. EQUIPMENTS --------------------
    img_items_map = {f.lower(): f for f in os.listdir(ROOT_DIR / "img" / "items")}
    stat_rows = wbs["avix_02_equipments"]["2_equipment-stats"]
    stat_headers = stat_rows[0]
    eq_stats_by_id: dict[str, dict[str, float | int]] = {}
    for r in stat_rows[1:]:
        if not r or not r[0]:
            continue
        eid = r[0].strip()
        st: dict[str, float | int] = {}
        for idx, col in enumerate(stat_headers[1:], start=1):
            if idx < len(r):
                num = parse_num(r[idx])
                if num is not None and num != 0:
                    st[col] = num
        eq_stats_by_id[eid] = st

    passives_by_id: dict[str, list[dict[str, Any]]] = {}
    for r in wbs["avix_02_equipments"]["3_equipment-passives"][1:]:
        if not r or len(r) < 2 or not r[1]:
            continue
        r = r + [""] * (7 - len(r))
        pid, eid, p_idx, nkey, dkey, cd, ugrp = [x.strip() for x in r[:7]]
        passives_by_id.setdefault(eid, []).append({
            "id": pid,
            "index": int(p_idx) if p_idx.isdigit() else 1,
            "name_vi": tr(i18n, nkey, "vi"),
            "name_en": tr(i18n, nkey, "en"),
            "desc_vi": tr(i18n, dkey, "vi"),
            "desc_en": tr(i18n, dkey, "en"),
            "cooldown": cd,
            "uniqueGroup": ugrp,
        })

    equipments_out = []
    for r in wbs["avix_02_equipments"]["1_equipments"][1:]:
        if not r or not r[0]:
            continue
        r = r + [""] * (9 - len(r))
        eid, cat_id, lvl, num, price, recipe_str, is_active, nkey, asset = [x.strip() for x in r[:9]]
        tier_int = int(lvl) if lvl.isdigit() else 1
        recipe = [x.strip() for x in recipe_str.split("|") if x.strip()]
        st = eq_stats_by_id.get(eid, {})
        passives = sorted(passives_by_id.get(eid, []), key=lambda p: p["index"])

        effects_vi = [format_stat_line(k, v, "vi") for k, v in st.items()]
        effects_en = [format_stat_line(k, v, "en") for k, v in st.items()]
        for p in passives:
            cd_vi = f" (Hồi chiêu: {p['cooldown']}s)" if p["cooldown"] else ""
            cd_en = f" (CD: {p['cooldown']}s)" if p["cooldown"] else ""
            prefix_vi = f"Nội tại – {p['name_vi']}: " if p["name_vi"] else ""
            prefix_en = f"Passive – {p['name_en']}: " if p["name_en"] else ""
            if p["desc_vi"]:
                effects_vi.append(f"{prefix_vi}{p['desc_vi']}{cd_vi}")
            if p["desc_en"]:
                effects_en.append(f"{prefix_en}{p['desc_en']}{cd_en}")

        bn = os.path.basename(asset).lower()
        icon_file = img_items_map.get(bn)
        icon_rel = f"img/items/{icon_file}" if icon_file else ""
        name_vi = tr(i18n, nkey, "vi", eid)
        name_en = tr(i18n, nkey, "en", name_vi)

        equipments_out.append({
            "slug": eid,
            "avixId": eid,
            "name": name_vi,
            "name_vi": name_vi,
            "name_en": name_en,
            "category": CAT_VI.get(cat_id, cat_id),
            "category_en": CAT_EN.get(cat_id, cat_id),
            "categoryId": cat_id,
            "level": f"Cấp {tier_int}",
            "tier": tier_int,
            "number": int(num) if num.isdigit() else 0,
            "price": int(price) if price.isdigit() else 0,
            "isActive": is_active == "active",
            "recipe": recipe,
            "stats": st,
            "passives": passives,
            "effects": effects_vi,
            "effects_en": effects_en,
            "icon": icon_rel,
        })
    print(f"  Mapped {len(equipments_out)} equipments (missing icons: {sum(1 for x in equipments_out if not x['icon'])}).")

    # -------------------- 3. ARCANAS --------------------
    arc_stat_rows = wbs["avix_03_arcanas"]["2_arcana-stats"]
    arc_stat_headers = arc_stat_rows[0]
    arc_stats_by_id: dict[str, dict[str, float | int]] = {}
    for r in arc_stat_rows[1:]:
        if not r or not r[0]:
            continue
        aid = r[0].strip()
        st = {}
        for idx, col in enumerate(arc_stat_headers[1:], start=1):
            if idx < len(r):
                num = parse_num(r[idx])
                if num is not None and num != 0:
                    st[col] = num
        arc_stats_by_id[aid] = st

    # Build fingerprint matcher to attach exact Vietnamese name & icon from existing Tier-III arcanas
    ARCANA_EXACT_FALLBACK = {
        "purple_undying": ("tim-iii-mau-toi-da-hoi-mau", "Tím III Máu tối đa/Hồi máu", "arcanas/tim-iii-mau-toi-da-hoi-mau.webp"),
        "purple_reliever": ("tim-iii-mau-hoi-mau-toc-chay", "Tím III Máu/Hồi máu/Tốc chạy", "arcanas/tim-iii-mau-hoi-mau-toc-chay.webp"),
    }

    def old_arc_sig(a: dict[str, Any]) -> tuple[str, tuple[tuple[str, float], ...]]:
        pairs = []
        for s in a.get("stats", []):
            m = re.match(r"^(.+?)\s*\+([\d.]+)(%?)$", s.strip())
            if m:
                pairs.append((m.group(1).strip().lower(), round(float(m.group(2)), 2)))
        return (a["color"], tuple(sorted(pairs)))

    def avix_arc_sig(color_vi: str, st: dict[str, float | int]) -> tuple[str, tuple[tuple[str, float], ...]]:
        pairs = []
        for k, v in st.items():
            vi_lbl = STAT_META.get(k, (k, k, False))[0].lower()
            pairs.append((vi_lbl, round(float(v), 2)))
        return (color_vi, tuple(sorted(pairs)))

    old_t3_by_sig = {old_arc_sig(a): a for a in old_arcanas if a["level"] == "Cấp III"}
    arcanas_out = []
    matched_t3_slugs = set()

    for r in wbs["avix_03_arcanas"]["1_arcanas"][1:]:
        if not r or not r[0]:
            continue
        aid, color_id, nkey, asset = [x.strip() for x in (r + [""] * 4)[:4]]
        color_vi = COLOR_VI.get(color_id, color_id)
        st = arc_stats_by_id.get(aid, {})
        name_en = tr(i18n, nkey, "en", aid)
        old_match = old_t3_by_sig.get(avix_arc_sig(color_vi, st))
        if old_match and old_match.get("icon"):
            matched_t3_slugs.add(old_match["slug"])
            name_vi = old_match["name"]
            icon_rel = old_match["icon"]
            slug = old_match["slug"]
        elif aid in ARCANA_EXACT_FALLBACK:
            slug, name_vi, icon_rel = ARCANA_EXACT_FALLBACK[aid]
            matched_t3_slugs.add(slug)
        else:
            name_vi = f"{color_vi.replace('Ngọc ', '')} III {name_en}"
            icon_rel = ""
            slug = aid

        arcanas_out.append({
            "slug": slug,
            "avixId": aid,
            "name": name_vi,
            "name_vi": name_vi,
            "name_en": f"{color_id.title()} III {name_en}",
            "color": color_vi,
            "colorId": color_id,
            "level": "Cấp III",
            "statsObj": st,
            "stats": [format_stat_line(k, v, "vi").replace("+", "") for k, v in st.items()],
            "stats_en": [format_stat_line(k, v, "en") for k, v in st.items()],
            "icon": icon_rel,
        })
        # Format stats back to "Label +Val" style for compatibility with computeArcanaSummary
        arcanas_out[-1]["stats"] = [
            f"{STAT_META[k][0]} +{fmt_num(v)}{'%' if (STAT_META[k][2] or (k == 'movementSpeed' and float(v) <= 20)) else ''}"
            for k, v in st.items()
        ]

    # Preserve Tier I and Tier II arcanas so lower-tier users aren't broken
    for a in old_arcanas:
        if a["level"] != "Cấp III":
            arcanas_out.append({
                **a,
                "name_vi": a["name"],
                "name_en": a["name"],
            })
    print(f"  Mapped {len(matched_t3_slugs)}/30 AVIX Tier-III arcanas (total arcanas incl. I/II: {len(arcanas_out)}).")

    # -------------------- 4. ENCHANTMENTS --------------------
    old_ench_by_vi = {e["name"].lower().strip(): e for e in old_enchs}
    ench_out = []
    for r in wbs["avix_04_enchantments"]["1_enchantments"][1:]:
        if not r or not r[0]:
            continue
        r = r + [""] * (8 - len(r))
        eid, fac_id, lvl, num, nkey, ukey, dkey, asset = [x.strip() for x in r[:8]]
        name_vi = tr(i18n, nkey, "vi", eid)
        name_en = tr(i18n, nkey, "en", name_vi)
        usage_vi = tr(i18n, ukey, "vi", "")
        usage_en = tr(i18n, ukey, "en", "")
        if usage_vi.upper() == "N/A":
            usage_vi = ""
        if usage_en.upper() == "N/A":
            usage_en = ""
        desc_vi = tr(i18n, dkey, "vi", "")
        desc_en = tr(i18n, dkey, "en", desc_vi)
        old = old_ench_by_vi.get(name_vi.lower().strip())
        # Fallback fuzzy match for slight spelling differences (e.g. "Tương phản" vs "Ma tính")
        if not old:
            for e in old_enchs:
                if e["faction"] == FACTION_VI.get(fac_id) and e["tier"] == int(lvl):
                    if e["slug"].replace("-", "") == eid.lower() or name_vi.lower()[:4] in e["name"].lower():
                        old = e
                        break
        ench_out.append({
            "slug": old["slug"] if old else eid,
            "avixId": eid,
            "name": name_vi,
            "name_vi": name_vi,
            "name_en": name_en,
            "faction": FACTION_VI.get(fac_id, fac_id),
            "faction_en": FACTION_EN.get(fac_id, fac_id),
            "factionId": fac_id,
            "tier": int(lvl) if lvl.isdigit() else 1,
            "type": old.get("type", "") if old else "",
            "usage": usage_vi,
            "usage_en": usage_en,
            "description": desc_vi,
            "description_en": desc_en,
            "icon": old["icon"] if old else "",
        })
    print(f"  Mapped {len(ench_out)} enchantments (missing icons: {sum(1 for x in ench_out if not x['icon'])}).")

    # -------------------- 5. TALENTS --------------------
    old_tal_by_vi = {t["name"].lower().strip(): t for t in old_talents}
    tal_alias = {
        "cấp cứu": "cấp cứu",
        "tốc hành": "tốc hành",
        "trừng trị": "trừng trị",
        "bộc phá": "bộc phá",
        "tốc biến": "tốc biến",
        "gầm thét": "gầm thét",
        "ngất ngư": "ngất ngư",
        "thanh tẩy": "thanh tẩy",
        "suy nhược": "suy nhược",
        "dịch chuyển": "dịch chuyển",
        "ma chủng hắc ám": "ma chủng hắc ám",
    }
    talents_out = []
    for r in wbs["avix_05_talents"]["1_talents"][1:]:
        if not r or not r[0]:
            continue
        r = r + [""] * (6 - len(r))
        tid, num, cd, nkey, dkey, asset = [x.strip() for x in r[:6]]
        name_vi = tr(i18n, nkey, "vi", tid)
        name_en = tr(i18n, nkey, "en", name_vi)
        desc_vi = tr(i18n, dkey, "vi", "")
        desc_en = tr(i18n, dkey, "en", desc_vi)
        old = old_tal_by_vi.get(tal_alias.get(name_vi.lower().strip(), name_vi.lower().strip()))
        talents_out.append({
            "slug": old["slug"] if old else tid,
            "avixId": tid,
            "name": name_vi,
            "name_vi": name_vi,
            "name_en": name_en,
            "cooldown": cd,
            "description": f"{desc_vi} (Hồi chiêu: {cd})" if cd and cd not in desc_vi else desc_vi,
            "description_en": f"{desc_en} (CD: {cd})" if cd and cd not in desc_en else desc_en,
            "icon": old["icon"] if old else "",
        })
    print(f"  Mapped {len(talents_out)} talents (missing icons: {sum(1 for x in talents_out if not x['icon'])}).")

    # -------------------- 6. SYNC LANES INTO draft_meta.json --------------------
    draft_path = DATA_DIR / "draft_meta.json"
    if draft_path.exists():
        draft = json.loads(draft_path.read_text(encoding="utf-8"))
        for h in heroes_out:
            if h["slug"] in draft["heroes"] and h["lanes"]:
                draft["heroes"][h["slug"]]["lanes"] = h["lanes"]
        draft_path.write_text(json.dumps(draft, ensure_ascii=False, indent=2), encoding="utf-8")
        print("  Updated hero lanes in data/draft_meta.json from AVIX 01-Heroes.")

    # -------------------- WRITE LEAN PER-TABLE AVIX JSONs --------------------
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "heroes.json").write_text(json.dumps(heroes_out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA_DIR / "equipments.json").write_text(json.dumps(equipments_out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA_DIR / "arcanas.json").write_text(json.dumps(arcanas_out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA_DIR / "enchantments.json").write_text(json.dumps(ench_out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA_DIR / "talents.json").write_text(json.dumps(talents_out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("\nDONE! Written lean AVIX table JSONs to data/.")


if __name__ == "__main__":
    main()
