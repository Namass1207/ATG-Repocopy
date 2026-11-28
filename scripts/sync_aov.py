#!/usr/bin/env python3
"""
ATG-Repository — Official Garena Liên Quân Mobile (AoV VN) Asset & Data Sync Script.
Crawls https://lienquan.garena.vn/hoc-vien/ for:
  - Heroes (avatars, default splashes, roles, skins list, skills)
  - Equipments (icons, price, category, level, stats & passives)
  - Arcanas / Bảng ngọc (icons, color, level, stats)
  - Enchantments / Phù hiệu (icons, faction, tier, type, description)
  - Talents / Phép bổ trợ (icons, description)

All images are converted to optimized .webp format; structured metadata is saved to data/*.json
and summarized in manifest.yaml.
"""

from __future__ import annotations

import argparse
import io
import json
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests
import yaml
from bs4 import BeautifulSoup
from PIL import Image
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE_URL = "https://lienquan.garena.vn/hoc-vien"
URLS = {
    "heroes": f"{BASE_URL}/tuong-skin/",
    "equipments": f"{BASE_URL}/trang-bi/",
    "arcanas": f"{BASE_URL}/bang-ngoc/",
    "enchantments": f"{BASE_URL}/phu-hieu/",
    "talents": f"{BASE_URL}/phu-tro/",
}

HERO_ROLE_MAP = {
    "28": "Đấu sĩ",
    "29": "Pháp sư",
    "30": "Trợ thủ",
    "31": "Đỡ đòn",
    "32": "Sát thủ",
    "33": "Xạ thủ",
}

EQUIP_TYPE_MAP = {
    "19": "Công",
    "20": "Phép",
    "21": "Thủ",
    "22": "Tốc độ",
    "23": "Đi rừng",
    "24": "Trợ thủ",
}

EQUIP_LEVEL_MAP = {
    "25": "Cấp 1",
    "26": "Cấp 2",
    "27": "Cấp 3",
}

ARCANA_TYPE_MAP = {
    "13": "Ngọc Đỏ",
    "14": "Ngọc Xanh",
    "15": "Ngọc Tím",
}

ARCANA_LEVEL_MAP = {
    "16": "Cấp I",
    "17": "Cấp II",
    "18": "Cấp III",
}

ROOT_DIR = Path(__file__).resolve().parent.parent


def make_session() -> requests.Session:
    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            )
        }
    )
    retry = Retry(
        total=3,
        backoff_factor=0.6,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=("GET",),
    )
    adapter = HTTPAdapter(max_retries=retry, pool_connections=20, pool_maxsize=20)
    session.mount("http://", adapter)
    session.mount("https://", adapter)
    return session


def slugify(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.lower().strip()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-") or "item"


def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("\xa0", " ")).strip()


def download_webp(
    session: requests.Session, url: str, dest: Path, quality: int = 85
) -> bool:
    if not url:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    resp = session.get(url, timeout=25)
    resp.raise_for_status()
    img = Image.open(io.BytesIO(resp.content))
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
    img.save(dest, format="WEBP", quality=quality, method=6)
    return True


def fetch_soup(session: requests.Session, url: str) -> BeautifulSoup:
    resp = session.get(url, timeout=20)
    resp.raise_for_status()
    return BeautifulSoup(resp.text, "html.parser")


def sync_heroes(session: requests.Session, workers: int) -> list[dict[str, Any]]:
    print("[1/5] Fetching heroes list...")
    soup = fetch_soup(session, URLS["heroes"])
    items = soup.select(".st-heroes__item")
    print(f"      Found {len(items)} heroes on Garena AoV VN.")

    raw_heroes = []
    seen_slugs: dict[str, int] = {}
    for el in items:
        href = el.get("href", "").strip()
        name = clean_text(el.select_one(".st-heroes__item--name").get_text())
        img_el = el.select_one(".st-heroes__item--img img")
        avatar_url = img_el.get("src", "").strip() if img_el else ""

        type_raw = el.get("data-type", "")
        role_ids = re.findall(r"\d+", type_raw)
        roles = [HERO_ROLE_MAP.get(rid, rid) for rid in role_ids]

        # Derive clean slug from name (disambiguate duplicates like 2 Flowborn forms)
        base_slug = slugify(name)
        url_slug = href.rstrip("/").split("/")[-1] if href else base_slug
        if base_slug in seen_slugs:
            seen_slugs[base_slug] += 1
            role_suffix = slugify(roles[0]) if roles else str(seen_slugs[base_slug])
            slug = f"{base_slug}-{role_suffix}"
        else:
            seen_slugs[base_slug] = 1
            slug = base_slug

        raw_heroes.append(
            {
                "slug": slug,
                "url_slug": url_slug,
                "name": name,
                "roles": roles,
                "url": href,
                "avatar_source_url": avatar_url,
            }
        )

    def process_hero(h: dict[str, Any]) -> dict[str, Any]:
        slug = h["slug"]
        avatar_rel = f"heroes/avatars/{slug}.webp"
        splash_rel = f"heroes/splashes/{slug}.webp"

        # Download avatar
        avatar_ok = False
        try:
            avatar_ok = download_webp(
                session, h["avatar_source_url"], ROOT_DIR / avatar_rel
            )
        except Exception as exc:
            print(f"      [WARN] Avatar failed for {slug}: {exc}")

        # Fetch detail page for splash, skins, skills
        skins: list[dict[str, str]] = []
        skills: list[dict[str, str]] = []
        splash_url = ""
        splash_ok = False
        try:
            dsoup = fetch_soup(session, h["url"])
            for sk in dsoup.select(".hero__skins--detail"):
                sk_name_el = sk.select_one("h3")
                sk_img_el = sk.select_one("img")
                sk_name = clean_text(sk_name_el.get_text()) if sk_name_el else ""
                sk_src = sk_img_el.get("src", "").strip() if sk_img_el else ""
                if sk_src:
                    skins.append({"name": sk_name, "image_url": sk_src})

            if skins:
                splash_url = skins[0]["image_url"]
                try:
                    splash_ok = download_webp(
                        session, splash_url, ROOT_DIR / splash_rel
                    )
                except Exception as exc:
                    print(f"      [WARN] Splash failed for {slug}: {exc}")

            skill_imgs = [
                img.get("src", "").strip()
                for img in dsoup.select("[class*='skills'] img")
                if img.get("src")
            ]
            for idx, skl in enumerate(dsoup.select(".hero__skills--detail")):
                skl_name_el = skl.select_one("h3")
                skl_desc_el = skl.select_one("article")
                skills.append(
                    {
                        "name": clean_text(skl_name_el.get_text())
                        if skl_name_el
                        else "",
                        "description": clean_text(skl_desc_el.get_text(" "))
                        if skl_desc_el
                        else "",
                        "icon_url": skill_imgs[idx] if idx < len(skill_imgs) else "",
                    }
                )
        except Exception as exc:
            print(f"      [WARN] Detail page failed for {slug}: {exc}")

        return {
            "slug": slug,
            "name": h["name"],
            "roles": h["roles"],
            "url": h["url"],
            "avatar": avatar_rel if avatar_ok else None,
            "splash": splash_rel if splash_ok else None,
            "skins_count": len(skins),
            "skins": skins,
            "skills": skills,
        }

    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(process_hero, h): h["slug"] for h in raw_heroes}
        done = 0
        for fut in as_completed(futures):
            results.append(fut.result())
            done += 1
            if done % 25 == 0 or done == len(raw_heroes):
                print(f"      Heroes progress: {done}/{len(raw_heroes)}")

    results.sort(key=lambda x: x["slug"])
    return results


def sync_equipments(session: requests.Session, workers: int) -> list[dict[str, Any]]:
    print("[2/5] Fetching equipments...")
    soup = fetch_soup(session, URLS["equipments"])
    items = soup.select(".st-items__item")
    print(f"      Found {len(items)} equipments.")

    parsed = []
    seen: dict[str, int] = {}
    for el in items:
        name = clean_text(el.select_one(".st-items__item--name").get_text())
        base_slug = slugify(name)
        seen[base_slug] = seen.get(base_slug, 0) + 1
        slug = base_slug if seen[base_slug] == 1 else f"{base_slug}-{seen[base_slug]}"

        img_el = el.select_one(".st-items__item--img img")
        img_url = img_el.get("src", "").strip() if img_el else ""

        content = el.select_one(".st-items__item--content")
        price = None
        effects: list[str] = []
        if content:
            price_p = content.find("p")
            if price_p:
                m = re.search(r"\d+", price_p.get_text())
                if m:
                    price = int(m.group(0))
            article = content.find("article")
            if article:
                effects = [
                    clean_text(p.get_text(" "))
                    for p in article.find_all("p")
                    if clean_text(p.get_text(" "))
                ]

        parsed.append(
            {
                "slug": slug,
                "name": name,
                "category": EQUIP_TYPE_MAP.get(el.get("data-type", ""), ""),
                "level": EQUIP_LEVEL_MAP.get(el.get("data-level", ""), ""),
                "price": price,
                "effects": effects,
                "icon_source_url": img_url,
            }
        )

    def process_item(it: dict[str, Any]) -> dict[str, Any]:
        icon_rel = f"equipments/{it['slug']}.webp"
        ok = False
        try:
            ok = download_webp(session, it["icon_source_url"], ROOT_DIR / icon_rel)
        except Exception as exc:
            print(f"      [WARN] Equipment icon failed for {it['slug']}: {exc}")
        return {
            "slug": it["slug"],
            "name": it["name"],
            "category": it["category"],
            "level": it["level"],
            "price": it["price"],
            "effects": it["effects"],
            "icon": icon_rel if ok else None,
        }

    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for res in pool.map(process_item, parsed):
            results.append(res)

    # Merge custom / patched equipments (e.g. new in-game items not yet on Garena website)
    custom_path = DATA_DIR / "equipments_custom.json"
    if custom_path.exists():
        custom_items = json.loads(custom_path.read_text(encoding="utf-8"))
        by_slug = {x["slug"]: x for x in results}
        for c in custom_items:
            slug = c["slug"]
            if slug in by_slug:
                by_slug[slug].update(c)
            else:
                by_slug[slug] = c
        results = list(by_slug.values())
        print(f"      Merged {len(custom_items)} custom equipment(s) from equipments_custom.json.")

    results.sort(key=lambda x: x["slug"])
    return results


def sync_arcanas(session: requests.Session, workers: int) -> list[dict[str, Any]]:
    print("[3/5] Fetching arcanas (bảng ngọc)...")
    soup = fetch_soup(session, URLS["arcanas"])
    items = soup.select(".st-runes__item")
    print(f"      Found {len(items)} arcanas.")

    parsed = []
    seen: dict[str, int] = {}
    for el in items:
        name = clean_text(el.select_one(".st-runes__item--name").get_text())
        base_slug = slugify(name)
        seen[base_slug] = seen.get(base_slug, 0) + 1
        slug = base_slug if seen[base_slug] == 1 else f"{base_slug}-{seen[base_slug]}"

        img_el = el.select_one(".st-runes__item--img img")
        img_url = img_el.get("src", "").strip() if img_el else ""

        stats: list[str] = []
        article = el.select_one(".st-runes__item--content article")
        if article:
            stats = [
                clean_text(p.get_text(" "))
                for p in article.find_all("p")
                if clean_text(p.get_text(" "))
            ]

        parsed.append(
            {
                "slug": slug,
                "name": name,
                "color": ARCANA_TYPE_MAP.get(el.get("data-type", ""), ""),
                "level": ARCANA_LEVEL_MAP.get(el.get("data-level", ""), ""),
                "stats": stats,
                "icon_source_url": img_url,
            }
        )

    def process_arcana(it: dict[str, Any]) -> dict[str, Any]:
        icon_rel = f"arcanas/{it['slug']}.webp"
        ok = False
        try:
            ok = download_webp(session, it["icon_source_url"], ROOT_DIR / icon_rel)
        except Exception as exc:
            print(f"      [WARN] Arcana icon failed for {it['slug']}: {exc}")
        return {
            "slug": it["slug"],
            "name": it["name"],
            "color": it["color"],
            "level": it["level"],
            "stats": it["stats"],
            "icon": icon_rel if ok else None,
        }

    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for res in pool.map(process_arcana, parsed):
            results.append(res)

    results.sort(key=lambda x: x["slug"])
    return results


def sync_enchantments(session: requests.Session, workers: int) -> list[dict[str, Any]]:
    print("[4/5] Fetching enchantments (phù hiệu)...")
    soup = fetch_soup(session, URLS["enchantments"])
    skills = soup.select(".st-badges__skill")
    print(f"      Found {len(skills)} enchantments.")

    parsed = []
    seen: dict[str, int] = {}
    for el in skills:
        skill_id = el.get("id", "")
        tier_match = re.search(r"group(\d+)", skill_id)
        tier = int(tier_match.group(1)) if tier_match else None

        head = el.select_one(".st-badges__skill--head")
        img_el = head.select_one("img") if head else None
        img_url = img_el.get("src", "").strip() if img_el else ""
        trigger_type = clean_text(head.select_one("h3").get_text()) if head and head.select_one("h3") else ""
        faction = clean_text(head.select_one("p").get_text()) if head and head.select_one("p") else ""

        title_el = el.select_one(".st-badges__skill--title")
        name = clean_text(title_el.get_text()) if title_el else skill_id
        desc_el = el.select_one(".st-badges__skill--content")
        description = clean_text(desc_el.get_text(" ")) if desc_el else ""

        base_slug = slugify(name)
        seen[base_slug] = seen.get(base_slug, 0) + 1
        slug = base_slug if seen[base_slug] == 1 else f"{base_slug}-{seen[base_slug]}"

        parsed.append(
            {
                "slug": slug,
                "name": name,
                "faction": faction,
                "tier": tier,
                "type": trigger_type,
                "description": description,
                "icon_source_url": img_url,
            }
        )

    def process_ench(it: dict[str, Any]) -> dict[str, Any]:
        icon_rel = f"enchantments/{it['slug']}.webp"
        ok = False
        try:
            ok = download_webp(session, it["icon_source_url"], ROOT_DIR / icon_rel)
        except Exception as exc:
            print(f"      [WARN] Enchantment icon failed for {it['slug']}: {exc}")
        return {
            "slug": it["slug"],
            "name": it["name"],
            "faction": it["faction"],
            "tier": it["tier"],
            "type": it["type"],
            "description": it["description"],
            "icon": icon_rel if ok else None,
        }

    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for res in pool.map(process_ench, parsed):
            results.append(res)

    results.sort(key=lambda x: x["slug"])
    return results


def sync_talents(session: requests.Session, workers: int) -> list[dict[str, Any]]:
    print("[5/5] Fetching talents (phép bổ trợ)...")
    soup = fetch_soup(session, URLS["talents"])
    items = soup.select(".st-extra-skills__item")
    print(f"      Found {len(items)} talents.")

    parsed = []
    for el in items:
        name = clean_text(el.select_one(".st-extra-skills__item--name").get_text())
        slug = slugify(name)
        img_el = el.select_one(".st-extra-skills__item--img img")
        img_url = img_el.get("src", "").strip() if img_el else ""
        desc_el = el.select_one(".st-extra-skills__item--content")
        description = clean_text(desc_el.get_text(" ")) if desc_el else ""
        parsed.append(
            {
                "slug": slug,
                "name": name,
                "description": description,
                "icon_source_url": img_url,
            }
        )

    def process_talent(it: dict[str, Any]) -> dict[str, Any]:
        icon_rel = f"talents/{it['slug']}.webp"
        ok = False
        try:
            ok = download_webp(session, it["icon_source_url"], ROOT_DIR / icon_rel)
        except Exception as exc:
            print(f"      [WARN] Talent icon failed for {it['slug']}: {exc}")
        return {
            "slug": it["slug"],
            "name": it["name"],
            "description": it["description"],
            "icon": icon_rel if ok else None,
        }

    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for res in pool.map(process_talent, parsed):
            results.append(res)

    results.sort(key=lambda x: x["slug"])
    return results


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Sync Liên Quân Mobile (Garena AoV VN) assets & JSON data."
    )
    parser.add_argument("--version", default="0.1.0", help="Release version in manifest.yaml")
    parser.add_argument("--workers", type=int, default=10, help="Concurrent download workers")
    parser.add_argument(
        "--sync-arcanas",
        action="store_true",
        help="Re-crawl arcanas from Garena (disabled by default to preserve curated static data/arcanas.json)",
    )
    parser.add_argument(
        "--sync-enchantments",
        action="store_true",
        help="Re-crawl enchantments from Garena (disabled by default to preserve curated static data/enchantments.json)",
    )
    parser.add_argument(
        "--sync-talents",
        action="store_true",
        help="Re-crawl talents from Garena (disabled by default to preserve curated static data/talents.json)",
    )
    args = parser.parse_args()

    session = make_session()
    data_dir = ROOT_DIR / "data"
    heroes = sync_heroes(session, args.workers)
    equipments = sync_equipments(session, args.workers)
    arcanas_path = data_dir / "arcanas.json"
    if args.sync_arcanas or not arcanas_path.exists():
        arcanas = sync_arcanas(session, args.workers)
        write_json(arcanas_path, arcanas)
    else:
        print("[3/5] Skipping arcanas crawl — preserving static database data/arcanas.json.")
        arcanas = json.loads(arcanas_path.read_text(encoding="utf-8"))
    ench_path = data_dir / "enchantments.json"
    if args.sync_enchantments or not ench_path.exists():
        enchantments = sync_enchantments(session, args.workers)
        write_json(ench_path, enchantments)
    else:
        print("[4/5] Skipping enchantments crawl — preserving static database data/enchantments.json.")
        enchantments = json.loads(ench_path.read_text(encoding="utf-8"))
    talents_path = data_dir / "talents.json"
    if args.sync_talents or not talents_path.exists():
        talents = sync_talents(session, args.workers)
        write_json(talents_path, talents)
    else:
        print("[5/5] Skipping talents crawl — preserving static database data/talents.json.")
        talents = json.loads(talents_path.read_text(encoding="utf-8"))

    write_json(data_dir / "heroes.json", heroes)
    write_json(data_dir / "equipments.json", equipments)

    now = datetime.now(timezone.utc)
    manifest = {
        "name": "ATG-Repository",
        "version": args.version,
        "release": {
            "date": now.strftime("%Y-%m-%d"),
            "time": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "content": {
            "source": "Garena Liên Quân Mobile Vietnam Official Server",
            "reference": "https://lienquan.garena.vn/hoc-vien/",
            "counts": {
                "heroes": len(heroes),
                "heroes_avatars": sum(1 for h in heroes if h["avatar"]),
                "heroes_splashes": sum(1 for h in heroes if h["splash"]),
                "equipments": len(equipments),
                "arcanas": len(arcanas),
                "enchantments": len(enchantments),
                "talents": len(talents),
            },
        },
    }
    (ROOT_DIR / "manifest.yaml").write_text(
        yaml.safe_dump(manifest, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )

    print("\n=== SYNC COMPLETE ===")
    print(yaml.safe_dump(manifest["content"]["counts"], sort_keys=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
