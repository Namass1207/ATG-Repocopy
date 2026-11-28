#!/usr/bin/env python3
"""
Extract real AoV Esports Data (franchises, tournaments, teams, 203 matches, 806 pro game drafts)
from ATG Academy SQL dump into a compact static JSON file: data/esports.json
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
SQL_PATH = Path(r"e:\demo (1)\demo (1)\database\dev\atg_academy_full_dev_dump.sql")


def parse_sql_tuples(values_str: str) -> list[list[Any]]:
    """Fast, accurate MySQL VALUES (...) tuple parser handling escaped quotes and NULLs."""
    rows: list[list[Any]] = []
    i = 0
    n = len(values_str)
    while i < n:
        # Find start of tuple '('
        while i < n and values_str[i] != "(":
            i += 1
        if i >= n:
            break
        i += 1  # skip '('
        row: list[Any] = []
        while i < n:
            while i < n and values_str[i] in " \t\r\n":
                i += 1
            if i < n and values_str[i] == "'":
                i += 1
                buf = []
                while i < n:
                    ch = values_str[i]
                    if ch == "\\" and i + 1 < n:
                        nxt = values_str[i + 1]
                        buf.append({ "n": "\n", "r": "\r", "t": "\t", "'": "'", '"': '"', "\\": "\\" }.get(nxt, nxt))
                        i += 2
                    elif ch == "'":
                        if i + 1 < n and values_str[i + 1] == "'":
                            buf.append("'")
                            i += 2
                        else:
                            i += 1
                            break
                    else:
                        buf.append(ch)
                        i += 1
                row.append("".join(buf))
            else:
                start = i
                while i < n and values_str[i] not in ",)":
                    i += 1
                tok = values_str[start:i].strip()
                if tok.upper() == "NULL" or tok == "":
                    row.append(None)
                elif tok.startswith("b'") and tok.endswith("'"):
                    row.append(tok == "b'1'")
                else:
                    try:
                        row.append(int(tok))
                    except ValueError:
                        try:
                            row.append(float(tok))
                        except ValueError:
                            row.append(tok)
            while i < n and values_str[i] in " \t\r\n":
                i += 1
            if i < n and values_str[i] == ",":
                i += 1
            elif i < n and values_str[i] == ")":
                i += 1
                break
        rows.append(row)
    return rows


def extract_table(sql: str, table: str) -> list[dict[str, Any]]:
    m = re.search(rf"CREATE TABLE `{re.escape(table)}` \((.*?)\) ENGINE=", sql, re.S)
    if not m:
        return []
    cols = re.findall(r"^\s*`([^`]+)`", m.group(1), re.M)
    blocks = re.findall(rf"INSERT INTO `{re.escape(table)}` VALUES (.*?);\r?\n", sql, re.S)
    out: list[dict[str, Any]] = []
    for blk in blocks:
        for tup in parse_sql_tuples(blk):
            if len(tup) == len(cols):
                out.append(dict(zip(cols, tup)))
    return out


def norm_key(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def main() -> None:
    raw = SQL_PATH.read_bytes()
    sql = raw.decode("utf-16") if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else raw.decode("utf-8", errors="replace")

    # Map SQL hero.id -> our AVIX data/heroes.json slug
    our_heroes = json.loads((DATA_DIR / "heroes.json").read_text(encoding="utf-8"))
    by_norm = {}
    for h in our_heroes:
        for cand in (h["slug"], h.get("avixId", ""), h["name"], h.get("name_en", "")):
            if cand:
                by_norm[norm_key(cand)] = h["slug"]

    alias = {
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
    }

    sql_heroes = extract_table(sql, "heroes")
    hero_id_to_slug: dict[int, str] = {}
    unmatched = []
    for sh in sql_heroes:
        k1 = norm_key(sh["slug"] or "")
        k2 = norm_key(sh["name"] or "")
        slug = by_norm.get(k1) or by_norm.get(k2) or alias.get(k1) or alias.get(k2)
        if slug:
            hero_id_to_slug[sh["id"]] = slug
        else:
            unmatched.append((sh["id"], sh["name"], sh["slug"]))
    print(f"Mapped SQL heroes: {len(hero_id_to_slug)}/{len(sql_heroes)} (unmatched: {unmatched})")

    tournaments = extract_table(sql, "esports_tournaments")
    teams = extract_table(sql, "esports_teams")
    matches = extract_table(sql, "esports_matches")
    drafts = extract_table(sql, "esports_game_drafts")

    print(f"Extracted: {len(tournaments)} tournaments, {len(teams)} teams, {len(matches)} matches, {len(drafts)} game drafts")

    # Compact, clean output structure
    tourn_out = [
        {
            "id": t["id"],
            "name": t["name"],
            "slug": t["slug"],
            "year": t["season_year"],
            "split": t["split_name"] or "",
            "tier": t["tier_level"] or t["aer_tier"] or "",
            "status": t["status"] or "",
        }
        for t in tournaments
    ]
    team_out = [
        {
            "id": tm["id"],
            "code": tm["team_code"],
            "name": tm["team_name"],
            "region": tm["region"] or "",
            "score": tm["score"] or 0,
            "mw": tm["match_wins"] or 0,
            "ml": tm["match_losses"] or 0,
            "gw": tm["game_wins"] or 0,
            "gl": tm["game_losses"] or 0,
        }
        for tm in teams
    ]
    match_out = [
        {
            "id": m["id"],
            "tid": m["tournament_id"],
            "date": str(m["match_date"] or "")[:10],
            "t1": m["team1_code"],
            "t2": m["team2_code"],
            "s1": m["score1"] or 0,
            "s2": m["score2"] or 0,
            "stage": m["stage"] or "",
        }
        for m in matches
    ]

    def mh(hid: Any) -> str | None:
        return hero_id_to_slug.get(hid) if hid is not None else None

    games_out = []
    for g in drafts:
        bp = [mh(g["blue_dsl_hero_id"]), mh(g["blue_jgl_hero_id"]), mh(g["blue_mid_hero_id"]), mh(g["blue_adl_hero_id"]), mh(g["blue_sup_hero_id"])]
        rp = [mh(g["red_dsl_hero_id"]), mh(g["red_jgl_hero_id"]), mh(g["red_mid_hero_id"]), mh(g["red_adl_hero_id"]), mh(g["red_sup_hero_id"])]
        bb = [x for x in (mh(g[f"blue_ban_{k}_hero_id"]) for k in range(1, 6)) if x]
        rb = [x for x in (mh(g[f"red_ban_{k}_hero_id"]) for k in range(1, 6)) if x]
        games_out.append({
            "id": g["id"],
            "mid": g["match_id"],
            "g": g["game_number"] or 1,
            "dur": g["duration_seconds"] or 0,
            "bt": g["blue_team_id"],
            "rt": g["red_team_id"],
            "wt": g["winner_team_id"],
            "bp": bp,
            "rp": rp,
            "bb": bb,
            "rb": rb,
        })

    out_obj = {
        "tournaments": tourn_out,
        "teams": team_out,
        "matches": match_out,
        "games": games_out,
    }
    out_path = DATA_DIR / "esports.json"
    out_path.write_text(json.dumps(out_obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Written {out_path} ({out_path.stat().st_size:,} bytes)")
    for t in tourn_out:
        cnt_m = sum(1 for m in match_out if m["tid"] == t["id"])
        print(f"  Tournament #{t['id']}: {t['name']} ({t['year']}) — {cnt_m} matches")


if __name__ == "__main__":
    main()
