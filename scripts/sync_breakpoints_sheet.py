#!/usr/bin/env python3
"""
Dong bo Breakpoint toc danh tu Google Sheet -> data/breakpoints.json
(chay tay khi Tien Anh yeu cau, KHONG chay theo lich).

Sheet: "Trang tinh41" (gid 1541098650) trong file Google Sheets ATG, che do "ai co link deu xem duoc".
Bo cuc sheet can giu nguyen:
  - Dong 1: tieu de "BREAKPOINT TOC DANH | LIEN QUAN <phien ban>"
  - Muc "01 | ...": dong "Frame, Model X, Model Y, ..." roi moi dong: so frame, % toc danh tung Model
  - Muc "02 | ...": xen ke dong ten nhom (VD "Model C / mac dinh") va dong danh sach tuong cach nhau boi dau phay
  - Muc "03 | ...": moi dong mot ghi chu ngoai le; dong bat dau bang "Nguon:" la nguon

Chay:  python scripts/sync_breakpoints_sheet.py
"""
from __future__ import annotations

import csv
import datetime
import io
import json
import re
import sys
import urllib.request
from pathlib import Path

SHEET_ID = "1BF1cDSl8ojPie8oQgtBcpR-_GBeZzVaiyPHpVTPHn38"
GID = "1541098650"
URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/export?format=csv&gid={GID}"
OUT = Path(__file__).resolve().parent.parent / "data" / "breakpoints.json"

MODEL_COLORS = {"C": "#fb923c", "E": "#4ade80", "F": "#facc15", "G": "#2dd4bf", "H": "#60a5fa", "I": "#c084fc"}
GROUP_IDS = [  # (tu khoa trong ten nhom, id, mau)
    ("chuỗi đòn", "SPECIAL", "#f472b6"),
    ("đặc biệt", "SPECIAL", "#f472b6"),
    ("không hưởng", "NONE", "#f87171"),
    ("chưa xác minh", "TBD", "#9ca3af"),
]
EXTRA_COLORS = ["#a3e635", "#f0abfc", "#fda4af", "#93c5fd"]


def fetch_rows() -> list[list[str]]:
    req = urllib.request.Request(URL, headers={"User-Agent": "ATG-Tools-BreakpointSync/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        text = r.read().decode("utf-8")
    if text.lstrip().startswith("<"):
        raise SystemExit("[ERROR] Google tra ve HTML thay vi CSV: sheet chua de che do 'ai co link deu xem duoc'?")
    return [[c.strip() for c in row] for row in csv.reader(io.StringIO(text))]


def first(row: list[str]) -> str:
    return row[0] if row else ""


def section_start(rows: list[list[str]], prefix: str) -> int:
    for i, r in enumerate(rows):
        if re.match(rf"^{prefix}\s*\|", first(r)):
            return i
    raise SystemExit(f"[ERROR] Khong tim thay muc '{prefix} | ...' trong sheet (bo cuc da doi?)")


def parse_pct(v: str) -> float | None:
    v = v.replace("%", "").replace(",", ".").strip()
    if not v:
        return None
    return round(float(v), 2)


def main() -> None:
    rows = fetch_rows()
    title = first(rows[0]) if rows else ""
    m_ver = re.search(r"(\d+\.\d+(?:\.\d+)?)\s*$", title)
    version = m_ver.group(1) if m_ver else ""

    # 01 | Moc breakpoint
    s1 = section_start(rows, "01")
    hdr_i = next(i for i in range(s1, len(rows)) if first(rows[i]).lower() == "frame")
    hdr = rows[hdr_i]
    model_cols = [(j, re.sub(r"(?i)^model\s*", "", h).strip()) for j, h in enumerate(hdr) if j > 0 and h]
    models = {mid: {} for _, mid in model_cols}
    i = hdr_i + 1
    while i < len(rows) and re.fullmatch(r"\d+(\.0)?", first(rows[i])):
        frame = int(float(first(rows[i])))
        for j, mid in model_cols:
            pct = parse_pct(rows[i][j]) if j < len(rows[i]) else None
            if pct is not None:
                models[mid][frame] = pct
        i += 1
    table_note = first(rows[i]) if i < len(rows) else ""
    models_out = []
    for _, mid in model_cols:
        rr = models[mid]
        if not rr:
            continue
        models_out.append({
            "id": mid,
            "name": f"Model {mid}",
            "color": MODEL_COLORS.get(mid, "#e5e7eb"),
            "rows": {str(f): [p, f"{15 / f:.2f}"] for f, p in sorted(rr.items(), reverse=True)},
            "maxFrame": min(rr),
        })
    model_ids = {m["id"] for m in models_out}

    # 02 | Danh sach tuong theo Model
    s2 = section_start(rows, "02")
    s3 = section_start(rows, "03")
    lines = [first(r) for r in rows[s2 + 1 : s3] if first(r)]
    group_note = next((l for l in lines if l.startswith("*")), "")
    lines = [l for l in lines if not l.startswith("*")]
    groups = []
    extra = 0
    k = 0
    while k + 1 < len(lines):
        title_g, heroes_line = lines[k], lines[k + 1]
        k += 2
        heroes = [h.strip() for h in heroes_line.split(",") if h.strip()]
        mm = re.match(r"(?i)^model\s+([A-Z][\w-]*)", title_g)
        if mm and mm.group(1) in model_ids:
            gid, color = mm.group(1), MODEL_COLORS.get(mm.group(1), "#e5e7eb")
        else:
            low = title_g.lower()
            hit = next(((g, c) for kw, g, c in GROUP_IDS if kw in low), None)
            if hit:
                gid, color = hit
            else:
                gid, color = f"X{extra}", EXTRA_COLORS[extra % len(EXTRA_COLORS)]
                extra += 1
        groups.append({"id": gid, "title": title_g, "color": color, "heroes": heroes})

    # 03 | Ngoai le
    notes, source = [], ""
    for r in rows[s3 + 1 :]:
        t = first(r)
        if not t:
            continue
        if t.lower().startswith("nguồn"):
            source = t
        else:
            notes.append(t)

    if not models_out or not groups:
        raise SystemExit("[ERROR] Khong doc duoc bang moc hoac danh sach tuong, giu nguyen file cu.")

    out = {
        "source": f"Google Sheet (gid {GID})",
        "sheetTitle": title,
        "version": version,
        "syncedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "tableNote": table_note,
        "groupNote": group_note,
        "models": models_out,
        "groups": groups,
        "exceptions": notes,
        "credit": source,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Saved {OUT} | ban {version} | {len(models_out)} Model ({', '.join(m['id'] for m in models_out)}) | "
          f"{len(groups)} nhom, {sum(len(g['heroes']) for g in groups)} tuong | {len(notes)} ghi chu")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        print(f"[ERROR] {exc}", file=sys.stderr)
        raise
