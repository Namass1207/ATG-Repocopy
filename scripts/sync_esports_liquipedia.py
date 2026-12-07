#!/usr/bin/env python3
"""
Sync latest AoV Esports data directly from Liquipedia official MediaWiki API:
  4 latest tournaments (3 domestic: AOG VN, RPL TH, GCS TW + 1 international: AIC 2026)

Respects Liquipedia API Terms of Use:
  - Descriptive User-Agent + Accept-Encoding: gzip
  - Polite delay (>= 2.2s) between parse requests

Outputs: data/esports.json
"""

from __future__ import annotations

import datetime
import json
import re
import time
from pathlib import Path
from typing import Any

import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
API_URL = "https://liquipedia.net/arenaofvalor/api.php"
HEADERS = {
    "User-Agent": "ATG-Tools-EsportsSync/1.0 (https://github.com/tienanhkz/ATG-Repository; contact: tienanh.ng.work@gmail.com)",
    "Accept-Encoding": "gzip",
}

# 4 latest AoV 2026 tournaments: 3 domestic (VN, TH, TW) + 1 international (AIC 2026)
TOURNAMENTS = [
    {
        "id": 1,
        "name": "AOG Winter 2026",
        "slug": "aog-winter-2026",
        "year": 2026,
        "split": "Winter",
        "region": "VN",
        "tier": "S",
        "pages": [
            ("Group Stage - First Leg", "Arena of Glory/2026/Winter/Group Stage/First Leg"),
            ("Group Stage - Second Leg", "Arena of Glory/2026/Winter/Group Stage/Second Leg"),
            ("Playoffs", "Arena of Glory/2026/Winter/Playoffs"),
        ],
    },
    {
        "id": 2,
        "name": "RPL Winter 2026",
        "slug": "rpl-winter-2026",
        "year": 2026,
        "split": "Winter",
        "region": "TH",
        "tier": "S",
        "pages": [
            ("Group Stage", "RoV Pro League/2026/Winter/Group Stage"),
            ("Playoffs", "RoV Pro League/2026/Winter/Playoffs"),
        ],
    },
    {
        "id": 3,
        "name": "GCS Summer 2026",
        "slug": "gcs-summer-2026",
        "year": 2026,
        "split": "Summer",
        "region": "TW",
        "tier": "S",
        "pages": [
            ("Regular Season", "Garena Challenger Series/2026/Summer/Regular Season"),
            ("Playoffs", "Garena Challenger Series/2026/Summer/Playoffs"),
        ],
    },
    {
        "id": 4,
        "name": "AIC 2026",
        "slug": "aic-2026",
        "year": 2026,
        "split": "International",
        "region": "INTL",
        "tier": "S",
        "pages": [
            ("Wildcard", "Arena of Valor International Championship/2026/Wildcard"),
            ("Swiss Stage", "Arena of Valor International Championship/2026/Swiss Stage"),
            ("Playoffs", "Arena of Valor International Championship/2026/Playoffs"),
        ],
    },
    {
        "id": 5,
        "name": "AOG Spring 2026",
        "slug": "aog-spring-2026",
        "year": 2026,
        "split": "Spring",
        "region": "VN",
        "tier": "S",
        "pages": [
            ("Group Stage 1", "Arena of Glory/2026/Spring/Group Stage 1"),
            ("Group Stage 2", "Arena of Glory/2026/Spring/Group Stage 2"),
            ("Playoffs", "Arena of Glory/2026/Spring/Playoffs"),
        ],
    },
    {
        "id": 6,
        "name": "RPL Summer 2026",
        "slug": "rpl-summer-2026",
        "year": 2026,
        "split": "Summer",
        "region": "TH",
        "tier": "S",
        "pages": [
            ("Group Stage", "RoV Pro League/2026/Summer/Group Stage"),
            ("Playoffs", "RoV Pro League/2026/Summer/Playoffs"),
        ],
    },
    {
        "id": 7,
        "name": "GCS Spring 2026",
        "slug": "gcs-spring-2026",
        "year": 2026,
        "split": "Spring",
        "region": "TW",
        "tier": "S",
        "pages": [
            ("Regular Season", "Garena Challenger Series/2026/Spring/Regular Season"),
            ("Playoffs", "Garena Challenger Series/2026/Spring/Playoffs"),
        ],
    },
    {
        "id": 8,
        "name": "APL 2026",
        "slug": "apl-2026",
        "year": 2026,
        "split": "International",
        "region": "INTL",
        "tier": "S",
        "pages": [
            ("Wildcard", "Arena of Valor Premier League/2026/Wildcard"),
            ("Swiss Stage", "Arena of Valor Premier League/2026/Swiss Stage"),
            ("Group Stage", "Arena of Valor Premier League/2026/Group Stage"),
            ("Playoffs", "Arena of Valor Premier League/2026/Playoffs"),
        ],
    },
]

# Canonical team normalization: alias (lowercase) -> (Code, Display Name, Region)
TEAM_CANONICAL: dict[str, tuple[str, str, str]] = {
    # VN (AOG)
    "sp": ("SGP", "Saigon Phantom", "VN"),
    "sgp": ("SGP", "Saigon Phantom", "VN"),
    "saigon phantom": ("SGP", "Saigon Phantom", "VN"),
    "fl": ("FPT", "FPT x Flash", "VN"),
    "fpt": ("FPT", "FPT x Flash", "VN"),
    "team flash": ("FPT", "FPT x Flash", "VN"),
    "fpt x flash": ("FPT", "FPT x Flash", "VN"),
    "fpt flash": ("FPT", "FPT x Flash", "VN"),
    "1s": ("1S", "One Star Esports", "VN"),
    "one star esports": ("1S", "One Star Esports", "VN"),
    "box": ("BOX", "BOX Gaming", "VN"),
    "box gaming": ("BOX", "BOX Gaming", "VN"),
    "fpl": ("FPL", "FPT Polytechnic", "VN"),
    "fp": ("FPL", "FPT Polytechnic", "VN"),
    "fpt polytechnic": ("FPL", "FPT Polytechnic", "VN"),
    "gam": ("GAM", "GAM Esports", "VN"),
    "ge": ("GAM", "GAM Esports", "VN"),
    "gam esports": ("GAM", "GAM Esports", "VN"),
    "ts": ("TS", "Team Secret", "VN"),
    "secret": ("TS", "Team Secret", "VN"),
    "secr": ("TS", "Team Secret", "VN"),
    "team secret": ("TS", "Team Secret", "VN"),
    "spn": ("RRQ", "RRQ", "VN"),
    "super nova": ("RRQ", "RRQ", "VN"),
    "boom vn": ("BOOM", "BOOM Esports", "VN"),
    "boom esports vn": ("BOOM", "BOOM Esports", "VN"),
    "bv": ("BOOM", "BOOM Esports", "VN"),
    "bev": ("BOOM", "BOOM Esports", "VN"),
    "rrq vn": ("RRQ", "RRQ", "VN"),
    "rrq": ("RRQ", "RRQ", "VN"),
    "rv": ("RRQ", "RRQ", "VN"),
    "tdt": ("TDT", "The DareDevil Team", "VN"),
    "the daredevil team": ("TDT", "The DareDevil Team", "VN"),
    # TH (RPL)
    "bac": ("BAC", "Bacon Time", "TH"),
    "bacon time": ("BAC", "Bacon Time", "TH"),
    "bru": ("BRU", "Buriram United", "TH"),
    "buriram united esports": ("BRU", "Buriram United", "TH"),
    "fs": ("FS", "Full Sense", "TH"),
    "full sense": ("FS", "Full Sense", "TH"),
    "ea": ("eA", "eArena", "TH"),
    "earena": ("eA", "eArena", "TH"),
    "eaarena": ("eA", "eArena", "TH"),
    "hd": ("HD", "Hydra", "TH"),
    "hydra": ("HD", "Hydra", "TH"),
    "hydra esports": ("HD", "Hydra", "TH"),
    "kog": ("KOG", "King of Gamers", "TH"),
    "king of gamers club": ("KOG", "King of Gamers", "TH"),
    "godji check": ("GJC", "Godji Check", "TH"),
    "gc": ("GJC", "Godji Check", "TH"),
    "gjc": ("GJC", "Godji Check", "TH"),
    "solyx": ("SLX", "Solyx", "TH"),
    "soly": ("SLX", "Solyx", "TH"),
    "slx": ("SLX", "Solyx", "TH"),
    "tenacity": ("TEN", "Tenacity", "TH"),
    "tena": ("TEN", "Tenacity", "TH"),
    "ten": ("TEN", "Tenacity", "TH"),
    "tln": ("TLN", "Talon", "TH"),
    "talon": ("TLN", "Talon", "TH"),
    "talon esports": ("TLN", "Talon", "TH"),
    # TW (GCS)
    "fw": ("FW", "Flash Wolves", "TW"),
    "flash wolves": ("FW", "Flash Wolves", "TW"),
    "hka": ("HKA", "Hong Kong Attitude", "TW"),
    "hong kong attitude": ("HKA", "Hong Kong Attitude", "TW"),
    "one": ("ONE", "ONE Team", "TW"),
    "one team": ("ONE", "ONE Team", "TW"),
    "one team esports": ("ONE", "ONE Team", "TW"),
    "cathay one team": ("ONE", "ONE Team", "TW"),
    "dcg": ("DCG", "Deep Cross Gaming", "TW"),
    "deep cross gaming": ("DCG", "Deep Cross Gaming", "TW"),
    "bmg": ("BMG", "BanMei Gaming", "TW"),
    "banmei gaming": ("BMG", "BanMei Gaming", "TW"),
    "ank": ("ANK", "ANK Gaming", "TW"),
    "ank gaming": ("ANK", "ANK Gaming", "TW"),
    "lit": ("LIT", "LIT Team", "TW"),
    "lt": ("LIT", "LIT Team", "TW"),
    "lit team": ("LIT", "LIT Team", "TW"),
    "bro": ("BRO", "Bikertopia Esports", "TW"),
    "bikertopia esports": ("BRO", "Bikertopia Esports", "TW"),
}


def norm_key(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def canonical_team(name: str, fallback_region: str = "") -> tuple[str, str, str]:
    clean = re.sub(r"\s+", " ", (name or "").strip())
    low = clean.lower()
    if low in TEAM_CANONICAL:
        return TEAM_CANONICAL[low]
    words = [w for w in re.split(r"[^A-Za-z0-9]+", clean) if w]
    code = words[0][:4].upper() if len(words) == 1 else "".join(w[0] for w in words[:4]).upper()
    reg = fallback_region if fallback_region != "INTL" else ""
    return (code, clean, reg)


def extract_templates(text: str, tpl_name: str) -> list[str]:
    """Extract all balanced {{tpl_name|...}} template bodies."""
    out = []
    pat = re.compile(r"\{\{\s*" + re.escape(tpl_name) + r"\b", re.I)
    pos = 0
    while True:
        m = pat.search(text, pos)
        if not m:
            break
        start = m.start()
        depth = 0
        i = start
        n = len(text)
        while i < n - 1:
            if text[i : i + 2] == "{{":
                depth += 1
                i += 2
            elif text[i : i + 2] == "}}":
                depth -= 1
                i += 2
                if depth == 0:
                    out.append(text[start:i])
                    pos = i
                    break
            else:
                i += 1
        else:
            break
    return out


def parse_top_params(tpl: str) -> dict[str, str]:
    """Parse top-level |key=value parameters inside a {{...}} template."""
    # Strip outer {{ and }}
    inner = tpl[2:-2]
    # Strip HTML comments
    inner = re.sub(r"<!--.*?-->", "", inner, flags=re.S)
    params: dict[str, str] = {}
    depth = 0
    parts: list[str] = []
    cur: list[str] = []
    i = 0
    n = len(inner)
    while i < n:
        if inner[i : i + 2] in ("{{", "[["):
            depth += 1
            cur.append(inner[i : i + 2])
            i += 2
        elif inner[i : i + 2] in ("}}", "]]"):
            depth = max(0, depth - 1)
            cur.append(inner[i : i + 2])
            i += 2
        elif inner[i] == "|" and depth == 0:
            parts.append("".join(cur))
            cur = []
            i += 1
        else:
            cur.append(inner[i])
            i += 1
    if cur:
        parts.append("".join(cur))

    for p in parts[1:]:
        if "=" in p:
            k, v = p.split("=", 1)
            params[k.strip().lower()] = v.strip()
    return params


def parse_opponent_name(raw_opp: str) -> str:
    if not raw_opp:
        return ""
    m = re.search(r"\{\{\s*TeamOpponent\s*\|([^|}]+)", raw_opp, re.I)
    if m:
        name = m.group(1).strip()
        if "=" not in name:
            return name
    m2 = re.search(r"\b1\s*=\s*([^|}]+)", raw_opp)
    if m2:
        return m2.group(1).strip()
    return ""


# Mui gio Liquipedia hay dung ({{Abbr/XXX}}) -> lech so voi UTC (gio)
TZ_OFFSET = {"ICT": 7, "WIB": 7, "SGT": 8, "PHT": 8, "CST": 8, "HKT": 8, "KST": 9, "JST": 9, "UTC": 0, "GMT": 0, "CET": 1, "CEST": 2}
VN_OFFSET = 7


def parse_date_time(raw_date: str) -> tuple[str, str]:
    """Tra ve (YYYY-MM-DD, HH:MM) theo gio Viet Nam (GMT+7). Doc ca ten thang day du (November) lan viet tat (Dec)."""
    if not raw_date:
        return "", ""
    tz = re.search(r"\{\{\s*Abbr/([A-Za-z]+)\s*\}\}", raw_date)
    clean = re.sub(r"\{\{.*?\}\}", "", raw_date).strip()
    m = re.search(r"([A-Za-z]+)\.?\s+(\d{1,2}),\s*(\d{4})(?:\s*-\s*(\d{1,2}):(\d{2}))?", clean)
    if m:
        dt = None
        for fmt in ("%B %d %Y", "%b %d %Y"):
            try:
                dt = datetime.datetime.strptime(f"{m.group(1)[:3] if fmt == '%b %d %Y' else m.group(1)} {m.group(2)} {m.group(3)}", fmt)
                break
            except ValueError:
                continue
        if dt:
            if m.group(4) is None:
                return dt.strftime("%Y-%m-%d"), ""
            dt = dt.replace(hour=int(m.group(4)), minute=int(m.group(5)))
            off = TZ_OFFSET.get(tz.group(1).upper()) if tz else None
            if off is not None:
                dt += datetime.timedelta(hours=VN_OFFSET - off)
            return dt.strftime("%Y-%m-%d"), dt.strftime("%H:%M")
    m2 = re.search(r"(\d{4}-\d{2}-\d{2})", clean)
    return (m2.group(1) if m2 else ""), ""


def parse_duration(raw_len: str) -> int:
    m = re.match(r"^\s*(\d+):(\d{1,2})\s*$", raw_len or "")
    if m:
        return int(m.group(1)) * 60 + int(m.group(2))
    return 0


def fetch_all_wikitexts(pages: list[str]) -> dict[str, str]:
    """Batch-fetch wikitext of all pages in 1 single MediaWiki API query (fast & respects rate limits)."""
    out: dict[str, str] = {}
    # Chunk by 10 titles max
    for i in range(0, len(pages), 10):
        chunk = pages[i : i + 10]
        for attempt in range(1, 4):
            try:
                r = requests.get(
                    API_URL,
                    params={
                        "action": "query",
                        "prop": "revisions",
                        "rvprop": "content",
                        "rvslots": "main",
                        "titles": "|".join(chunk),
                        "format": "json",
                    },
                    headers=HEADERS,
                    timeout=30,
                )
                if r.status_code == 200:
                    qpages = r.json().get("query", {}).get("pages", {})
                    for pinfo in qpages.values():
                        title = pinfo.get("title", "")
                        revs = pinfo.get("revisions", [])
                        if revs:
                            content = revs[0].get("slots", {}).get("main", {}).get("*", "") or revs[0].get("*", "")
                            out[title] = content
                    break
                if r.status_code in (403, 429):
                    # Bi chan: dung ngay, khong thu lai (thu lai lien tuc de bi chan lau hon / vinh vien)
                    print(f"  [STOP] HTTP {r.status_code} - Liquipedia dang chan, dung sync, giu du lieu cu.")
                    return {}
                print(f"  [WARN] batch HTTP {r.status_code} (attempt {attempt}/3)")
            except Exception as exc:
                print(f"  [WARN] batch error: {exc} (attempt {attempt}/3)")
            time.sleep(30 * attempt)
        else:
            # Het 3 lan van loi: bo ca lan sync de khong ghi de du lieu thieu
            print("  [STOP] Batch loi 3 lan, dung sync, giu du lieu cu.")
            return {}
        if i + 10 < len(pages):
            time.sleep(10.0)
    return out


def main() -> None:
    our_heroes = json.loads((DATA_DIR / "heroes.json").read_text(encoding="utf-8"))
    by_norm: dict[str, str] = {}
    for h in our_heroes:
        for cand in (h["slug"], h.get("avixId", ""), h["name"], h.get("name_en", "")):
            if cand:
                by_norm[norm_key(cand)] = h["slug"]

    hero_alias = {
        "diaochan": "dieu-thuyen",
        "zanis": "trieu-van",
        "wukong": "ngo-khong",
        "lubu": "lu-bo",
        "terri": "teeri",
        "kilgroth": "kil-groth",
        "telannas": "tel-annas",
        "elandorr": "eland-orr",
        "darcy": "d-arcy",
        "azzenka": "azzen-ka",
        "ybneth": "y-bneth",
        "wonderwoman": "wonder-woman",
        "theflash": "the-flash",
        "boltbaron": "bolt-baron",
        "flowbornmage": "flowborn-phap-su",
        "flowbornmarksman": "flowborn-xa-thu",
        "flowbornm": "flowborn-xa-thu",
        "flowbornmm": "flowborn-xa-thu",
        "flowborn": "flowborn-xa-thu",
        "riktor": "richter",
        "wirosableng": "wiro",
        "jinnar": "jinna",
        "mortos": "arthur",
        "heino": "heino",
        "stuart": "stuart",
        "joker": "stuart",
        "peura": "helen",
        "payna": "helen",
        "batman": "kaine",
        "krixi": "krixi",
        "aleister": "aleister",
        "cresht": "cresht",
        "krinak": "kriknak",
        "zill": "zill",
        "evita": "evita",
        "tamyn": "tamyn",
        "edras": "edras",
        "goverra": "goverra",
        "dyadia": "dyadia",
        "biron": "biron",
        "billow": "billow",
        "dolia": "dolia",
        "charlotte": "charlotte",
        "ming": "ming",
        "erin": "erin",
    }

    unmatched_heroes: set[str] = set()

    def map_hero(raw_h: str) -> str | None:
        if not raw_h:
            return None
        k = norm_key(raw_h)
        if not k or k in ("none", "tbd", "skip"):
            return None
        sl = by_norm.get(k) or hero_alias.get(k)
        if not sl:
            unmatched_heroes.add(raw_h.strip())
        return sl

    session = requests.Session()
    teams_by_name: dict[str, dict[str, Any]] = {}
    matches_out: list[dict[str, Any]] = []
    games_out: list[dict[str, Any]] = []
    next_team_id = 1
    next_match_id = 1
    next_game_id = 1

    def get_or_create_team(name: str, region: str) -> dict[str, Any]:
        nonlocal next_team_id
        code, disp_name, canon_reg = canonical_team(name, region)
        key = code.lower()
        if key not in teams_by_name:
            teams_by_name[key] = {
                "id": next_team_id,
                "code": code,
                "name": disp_name,
                "region": canon_reg,
                "score": 0,
                "mw": 0,
                "ml": 0,
                "gw": 0,
                "gl": 0,
            }
            next_team_id += 1
        elif not teams_by_name[key]["region"] and canon_reg:
            teams_by_name[key]["region"] = canon_reg
        return teams_by_name[key]

    all_page_titles = [page for t in TOURNAMENTS for _, page in t["pages"]]
    print(f"Batch-fetching {len(all_page_titles)} Liquipedia pages in 1 API call...")
    wikitexts = fetch_all_wikitexts(all_page_titles)
    print(f"  Received {len(wikitexts)}/{len(all_page_titles)} pages.")

    for t in TOURNAMENTS:
        t_matches = 0
        t_games = 0
        for stage_label, page in t["pages"]:
            wt = wikitexts.get(page, "")
            if not wt:
                continue
            match_tpls = extract_templates(wt, "Match")
            for mt in match_tpls:
                mp = parse_top_params(mt)
                opp1 = parse_opponent_name(mp.get("opponent1", ""))
                opp2 = parse_opponent_name(mp.get("opponent2", ""))
                if not opp1 or not opp2 or opp1.lower() in ("tbd", "bye") or opp2.lower() in ("tbd", "bye"):
                    continue

                c1, _, r1 = canonical_team(opp1, t["region"])
                c2, _, r2 = canonical_team(opp2, t["region"])
                # Only keep matches between the 3 major regions (VN, TH, TW) — exclude ID/Wildcard/other teams
                if r1 not in ("VN", "TH", "TW") or r2 not in ("VN", "TH", "TW"):
                    continue

                tm1 = get_or_create_team(opp1, t["region"])
                tm2 = get_or_create_team(opp2, t["region"])
                m_date, m_time = parse_date_time(mp.get("date", ""))

                # Extract maps (map1, map2, ...)
                match_games = []
                s1, s2 = 0, 0
                for g_num in range(1, 10):
                    raw_map = mp.get(f"map{g_num}")
                    if not raw_map:
                        continue
                    map_tpls = extract_templates(raw_map, "Map")
                    if not map_tpls:
                        continue
                    gp = parse_top_params(map_tpls[0])
                    w_str = gp.get("winner", "").strip()
                    if w_str not in ("1", "2"):
                        continue
                    if w_str == "1":
                        s1 += 1
                    else:
                        s2 += 1

                    t1_side = gp.get("team1side", "blue").strip().lower()
                    t1_picks = [map_hero(gp.get(f"t1h{k}", "")) for k in range(1, 6)]
                    t2_picks = [map_hero(gp.get(f"t2h{k}", "")) for k in range(1, 6)]
                    t1_bans = [x for x in (map_hero(gp.get(f"t1b{k}", "")) for k in range(1, 6)) if x]
                    t2_bans = [x for x in (map_hero(gp.get(f"t2b{k}", "")) for k in range(1, 6)) if x]

                    if not any(t1_picks) and not any(t2_picks):
                        continue

                    if t1_side == "red":
                        bt, rt = tm2["id"], tm1["id"]
                        bp, rp = t2_picks, t1_picks
                        bb, rb = t2_bans, t1_bans
                    else:
                        bt, rt = tm1["id"], tm2["id"]
                        bp, rp = t1_picks, t2_picks
                        bb, rb = t1_bans, t2_bans

                    wt_id = tm1["id"] if w_str == "1" else tm2["id"]
                    match_games.append({
                        "id": next_game_id,
                        "mid": next_match_id,
                        "g": g_num,
                        "dur": parse_duration(gp.get("length", "")),
                        "bt": bt,
                        "rt": rt,
                        "wt": wt_id,
                        "bp": bp,
                        "rp": rp,
                        "bb": bb,
                        "rb": rb,
                    })
                    next_game_id += 1

                if not match_games:
                    continue

                matches_out.append({
                    "id": next_match_id,
                    "tid": t["id"],
                    "date": m_date,
                    "time": m_time,
                    "t1": tm1["code"],
                    "t2": tm2["code"],
                    "s1": s1,
                    "s2": s2,
                    "stage": stage_label,
                })
                games_out.extend(match_games)
                next_match_id += 1
                t_matches += 1
                t_games += len(match_games)
        print(f"  -> {t['name']}: {t_matches} matches, {t_games} games")

    # Attach local team & league logo paths automatically so daily sync preserves all logos
    team_logo_dir = ROOT_DIR / "img" / "teams"
    team_logos = {}
    if team_logo_dir.exists():
        for p in team_logo_dir.glob("*.png"):
            team_logos[p.stem.upper()] = f"img/teams/{p.name}"
    if "BRU" in team_logos:
        team_logos["BU"] = team_logos["BRU"]

    teams_out = []
    for tm in teams_by_name.values():
        logo = team_logos.get(tm["code"].upper())
        if logo:
            tm["logo"] = logo
        teams_out.append(tm)

    league_logo_dir = ROOT_DIR / "img" / "leagues"
    tourn_out = []
    for t in TOURNAMENTS:
        row = {
            "id": t["id"],
            "name": t["name"],
            "slug": t["slug"],
            "year": t["year"],
            "split": t["split"],
            "tier": t["tier"],
            "status": "completed",
        }
        name_up = t["name"].upper()
        for lg in ("AOG", "RPL", "GCS", "AIC", "APL"):
            cand = league_logo_dir / f"{lg.lower()}_logo.png"
            if name_up.startswith(lg) and cand.exists():
                row["logo"] = f"img/leagues/{cand.name}"
                break
        tourn_out.append(row)

    out_obj = {
        "source": "Liquipedia Arena of Valor (2026 Pro Tournaments)",
        "syncedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "tournaments": tourn_out,
        "teams": teams_out,
        "matches": matches_out,
        "games": games_out,
    }
    if not games_out:
        print("[ERROR] No games fetched (likely temporary HTTP 429 rate-limit). Keeping existing data/esports.json untouched.")
        raise SystemExit(1)

    out_path = DATA_DIR / "esports.json"
    out_path.write_text(json.dumps(out_obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"\nDONE! Saved {out_path} ({out_path.stat().st_size:,} bytes)")
    print(f"Total: {len(tourn_out)} tournaments, {len(teams_by_name)} teams, {len(matches_out)} matches, {len(games_out)} games")
    if unmatched_heroes:
        print("Unmatched hero names:", sorted(unmatched_heroes))


if __name__ == "__main__":
    main()
