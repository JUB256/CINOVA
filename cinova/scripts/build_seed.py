#!/usr/bin/env python3
"""Build the CINOVA starter catalogue from verified, openly licensed sources.

Metadata: Cinemeta (ratings, poster, backdrop, cast) + Internet Archive item metadata.
Streams: public-domain films and Creative Commons open movies hosted by the Internet Archive.
Run: python3 scripts/build_seed.py
"""
import concurrent.futures
import html
import io
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = ROOT / "public" / "images" / "seed"
SUB_DIR = ROOT / "public" / "subtitles"
OUT = ROOT / "server" / "data" / "seed-movies.json"
UA = {"User-Agent": "CINOVA-build/1.0 (catalogue seeding)"}

# slug, IMDb id, release date (ISO or year), archive identifier, file, license, license URL, subtitle srt
FILMS = [
    ("his-girl-friday", "tt0032599", "1940-01-11", "HisGirlFriday-1940", "CaryGrant-1940-HisGirlFriday.mp4",
     "Public domain (CC0 1.0)", "https://creativecommons.org/publicdomain/zero/1.0/", None),
    ("night-of-the-living-dead", "tt0063350", "1968-10-01", "Night.Of.The.Living.Dead_1080p",
     "NightOfTheLivingDead_720p.mp4", "Public domain", "https://creativecommons.org/licenses/publicdomain/",
     "NightOfTheLivingDead_DVD5.asr.srt"),
    ("charade", "tt0056923", "1963-12-05", "charade-1963-cary-grant-audrey-hepburn-walter-matthau-1080p-reup",
     "Charade (1963) [720p Blu-Ray Rip].mp4", "Public domain (Public Domain Mark 1.0)",
     "https://creativecommons.org/publicdomain/mark/1.0/", None),
    ("the-general", "tt0017925", "1926-12-25", "The_General_Buster_Keaton", "The_General.mp4",
     "Public domain", "https://creativecommons.org/licenses/publicdomain/", None),
    ("nosferatu", "tt0013442", "1922-03-15", "Nosferatu_most_complete_version_93_mins.",
     "Nosferatu_1922_Symphony_of_Horror_512kb.mp4", "Public domain (Public Domain Mark 1.0)",
     "https://creativecommons.org/publicdomain/mark/1.0/", None),
    ("metropolis", "tt0017136", "1927-01-10", "Metropolis1927EnglishVersion", "Metropolis_1927_English_Version.mp4",
     "Public domain (Public Domain Mark 1.0)", "https://creativecommons.org/publicdomain/mark/1.0/", None),
    ("sherlock-jr", "tt0015324", "1924-04-17", "sherlockjr1924_201909",
     "Sherlock Jr. - Buster Keaton (1924) HD [720p].mp4", "Public domain (Public Domain Mark 1.0)",
     "https://creativecommons.org/publicdomain/mark/1.0/", None),
    ("the-gold-rush", "tt0015864", "1925-06-26", "the-gold-rush-1925-tmdb962", "The Gold Rush (1925).mp4",
     "Public domain (Public Domain Mark 1.0)", "https://creativecommons.org/publicdomain/mark/1.0/", None),
    ("the-phantom-of-the-opera", "tt0016220", "1925-11-15", "ThePhantomOfTheOpera_201612",
     "The Phantom of the Opera.mp4", "Public domain (Public Domain Mark 1.0)",
     "https://creativecommons.org/publicdomain/mark/1.0/", None),
    ("carnival-of-souls", "tt0055830", "1962-09-26", "CarnivalofSouls", "CarnivalOfSouls.mp4",
     "Public domain", "https://creativecommons.org/licenses/publicdomain/", "CarnivalOfSouls.asr.srt"),
    ("detour", "tt0037638", "1945-11-30", "Detour", "Detour.mp4", "Public domain",
     "https://creativecommons.org/licenses/publicdomain/", None),
    ("doa", "tt0042369", "1950", "doa_ipod", "doa.mp4", "Public domain",
     "https://creativecommons.org/licenses/publicdomain/", None),
    ("the-last-man-on-earth", "tt0058700", "1964-05-06", "TheLastManOnEarth_72", "the_last_man_on_earth.mp4",
     "Public domain (CC0 1.0)", "https://creativecommons.org/publicdomain/zero/1.0/", None),
    ("plan-9-from-outer-space", "tt0052077", "1959-07-22", "plan-9-from-outer-space", "plan-9-from-outer-space.mp4",
     "Public domain (CC0 1.0)", "https://creativecommons.org/publicdomain/zero/1.0/", None),
    ("the-little-shop-of-horrors", "tt0054033", "1960-08-05", "TheLittleShopOfHorrors1960_765",
     "TheLittleShopOfHorrors1960.mp4", "Public domain (Public Domain Mark 1.0)",
     "https://creativecommons.org/publicdomain/mark/1.0/", None),
    ("sintel", "tt1727587", "2010-09-27", "sintel.-2010.1080p", "Sintel.2010.1080p.mp4",
     "CC BY 3.0 (Blender Foundation)", "https://creativecommons.org/licenses/by/3.0/", None),
    ("tears-of-steel", "tt2285752", "2012-09-26", "Tears-of-Steel", "tears_of_steel_720p.mp4",
     "CC BY 3.0 (Blender Foundation)", "https://creativecommons.org/licenses/by/3.0/", None),
    ("sita-sings-the-blues", "tt1172203", "2008-02-11", "Sita_Sings_the_Blues", "SITA_SINGS_MOVIE_ONLY.mp4",
     "CC BY-SA 3.0 (Nina Paley)", "https://creativecommons.org/licenses/by-sa/3.0/",
     "SITA_SINGS_MOVIE_ONLY.asr.srt"),
]

# Order of insertion: first = oldest added. Last six appear in "Recently Added".
ORDER = [
    "the-general", "nosferatu", "metropolis", "the-gold-rush", "the-phantom-of-the-opera",
    "detour", "doa", "plan-9-from-outer-space", "the-little-shop-of-horrors",
    "the-last-man-on-earth", "charade", "his-girl-friday", "night-of-the-living-dead",
    "carnival-of-souls", "sherlock-jr", "sintel", "tears-of-steel", "sita-sings-the-blues",
]

FEATURED = ["his-girl-friday", "night-of-the-living-dead", "charade", "sita-sings-the-blues"]
TRENDING = ["his-girl-friday", "night-of-the-living-dead", "charade", "sita-sings-the-blues", "the-general",
            "nosferatu", "carnival-of-souls", "metropolis", "the-phantom-of-the-opera", "sherlock-jr",
            "sintel", "the-gold-rush"]
POPULAR = ["night-of-the-living-dead", "his-girl-friday", "charade", "metropolis", "nosferatu", "the-general",
           "the-gold-rush", "sherlock-jr", "sita-sings-the-blues", "carnival-of-souls",
           "the-phantom-of-the-opera", "sintel", "the-last-man-on-earth"]
TOP_RATED = ["metropolis", "the-general", "sherlock-jr", "the-gold-rush", "nosferatu", "his-girl-friday",
             "night-of-the-living-dead", "charade", "sita-sings-the-blues", "sintel", "the-phantom-of-the-opera"]


def get_json(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.load(r)


def get_bytes(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def download_image(url, dest, width, quality=82):
    if dest.exists():
        return
    data = get_bytes(url)
    im = Image.open(io.BytesIO(data)).convert("RGB")
    ratio = width / im.width
    if ratio < 1:
        im = im.resize((width, int(im.height * ratio)), Image.LANCZOS)
    im.save(dest, "JPEG", quality=quality, optimize=True, progressive=True)


def srt_to_vtt(srt):
    srt = srt.replace("\r\n", "\n").replace("\r", "\n")
    srt = re.sub(r"^\d+\n", "", srt, flags=re.M)
    srt = re.sub(r"(\d{2}:\d{2}:\d{2}),(\d{1,3})", lambda m: f"{m.group(1)}.{m.group(2).ljust(3, '0')[:3]}", srt)
    return "WEBVTT\n\n" + srt.strip() + "\n"


def build_one(entry):
    slug, imdb, release_date, archive_id, filename, lic, lic_url, subs = entry
    meta = get_json(f"https://v3-cinemeta.strem.io/meta/movie/{imdb}.json").get("meta") or {}
    if not meta.get("name"):
        raise RuntimeError(f"Cinemeta returned no metadata for {slug}")
    yt = (meta.get("trailerStreams") or [{}])[0].get("ytId")
    trailer = f"https://www.youtube.com/watch?v={yt}" if yt else None
    base = f"https://archive.org/download/{archive_id}/"
    video_url = base + urllib.parse.quote(filename)
    runtime = int(re.sub(r"[^0-9]", "", meta.get("runtime") or "0") or 0)
    cast = [{"name": html.unescape(c), "character": ""} for c in (meta.get("cast") or [])[:10]]
    directors = meta.get("director") or []
    m = {
        "slug": slug,
        "imdb_id": imdb,
        "tmdb_id": meta.get("moviedb_id") or None,
        "title": html.unescape(meta.get("name") or ""),
        "overview": html.unescape(meta.get("description") or ""),
        "release_date": release_date,
        "runtime": runtime,
        "genres": meta.get("genres") or [],
        "director": ", ".join(directors),
        "cast": cast,
        "rating": float(meta["imdbRating"]) if meta.get("imdbRating") else None,
        "vote_count": None,
        "poster_url": f"/images/seed/{slug}-poster.jpg",
        "backdrop_url": f"/images/seed/{slug}-backdrop.jpg",
        "trailer_url": trailer,
        "video_url": video_url,
        "video_type": "mp4",
        "subtitles": [],
        "language": "English",
        "certification": "",
        "source": "seed",
        "source_url": f"https://archive.org/details/{archive_id}",
        "license": lic,
        "license_url": lic_url,
        "attribution": "Internet Archive" if "archive.org" else "",
    }
    if subs:
        sub_name = f"{slug}-en.vtt"
        try:
            raw = get_bytes(base + urllib.parse.quote(subs)).decode("utf-8", "replace")
            (SUB_DIR / sub_name).write_text(srt_to_vtt(raw), encoding="utf-8")
            m["subtitles"] = [{"label": "English (auto-generated)", "lang": "en", "url": f"/subtitles/{sub_name}"}]
        except Exception as e:  # noqa: BLE001
            print(f"  subtitle failed for {slug}: {e}")
    return m


def main():
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    SUB_DIR.mkdir(parents=True, exist_ok=True)
    by_slug = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        for m in ex.map(build_one, FILMS):
            by_slug[m["slug"]] = m
            print("metadata:", m["slug"], "->", m["title"])
    # ratings: vote counts from the open IMDb ratings proxy
    ids = [by_slug[s]["imdb_id"] for s in by_slug]
    try:
        q = "&".join("id=" + i for i in ids)
        ratings = get_json("https://api.agregarr.org/api/ratings?" + q)
        rmap = {r["imdbId"]: r for r in ratings}
        for s, m in by_slug.items():
            r = rmap.get(m["imdb_id"])
            if r:
                m["vote_count"] = r.get("votes")
    except Exception as e:  # noqa: BLE001
        print("rating vote counts unavailable:", e)

    # local artwork
    def art(slug):
        m = by_slug[slug]
        imdb = m["imdb_id"]
        download_image(f"https://images.metahub.space/poster/medium/{imdb}/img", IMG_DIR / f"{slug}-poster.jpg", 500, 84)
        download_image(f"https://images.metahub.space/background/medium/{imdb}/img", IMG_DIR / f"{slug}-backdrop.jpg", 1600, 82)

    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        list(ex.map(art, list(by_slug)))
        print("artwork downloaded")

    # Flags
    for slug, m in by_slug.items():
        m["featured"] = slug in FEATURED
        m["featured_order"] = FEATURED.index(slug) + 1 if slug in FEATURED else 99
        m["is_trending"] = slug in TRENDING
        m["is_popular"] = slug in POPULAR
        m["is_top_rated"] = slug in TOP_RATED
        m.pop("attribution", None)

    ordered = [by_slug[s] for s in ORDER if s in by_slug]
    # append anything not in ORDER (e.g. sita) at the end
    for s, m in by_slug.items():
        if s not in ORDER:
            ordered.append(m)
    # uniqueness guard
    seen = set()
    ordered = [m for m in ordered if not (m["slug"] in seen or seen.add(m["slug"]))]
    OUT.write_text(json.dumps(ordered, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {len(ordered)} films to {OUT}")


if __name__ == "__main__":
    main()
