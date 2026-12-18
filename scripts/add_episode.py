#!/usr/bin/env python3
"""Voeg een aflevering toe aan de site, of bouw de feed opnieuw.

Gebruik:
  python3 scripts/add_episode.py BRON.mp3 META.json
  python3 scripts/add_episode.py --rebuild

META.json:
  {
    "date": "2026-12-18",
    "title": "SAP neemt het Gentse TechWolf over",
    "stories": [{"t": "Kop van het verhaal", "src": "Bron"}, ...]
  }

Wat het script doet:
  1. verkleint de mp3 met ffmpeg (mono, lage bitrate) naar episodes/<datum>.mp3
  2. zet de aflevering in episodes.json (een aflevering met dezelfde datum wordt vervangen)
  3. houdt enkel de recentste afleveringen (keep_episodes in site.json) en wist oudere mp3's
  4. schrijft feed.xml opnieuw

Alleen de Python-standaardbibliotheek, ffmpeg en ffprobe zijn nodig.
"""

import datetime as dt
import email.utils
import json
import pathlib
import re
import subprocess
import sys
from xml.sax.saxutils import escape

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = json.loads((ROOT / "site.json").read_text(encoding="utf-8"))
EPISODES_JSON = ROOT / "episodes.json"
EPISODES_DIR = ROOT / "episodes"
FEED = ROOT / "feed.xml"

DAYS = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"]
MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli",
          "augustus", "september", "oktober", "november", "december"]


def fail(msg):
    sys.exit(f"Fout: {msg}")


def load_episodes():
    if EPISODES_JSON.exists():
        return json.loads(EPISODES_JSON.read_text(encoding="utf-8"))["episodes"]
    return []


def save_episodes(eps):
    eps.sort(key=lambda e: e["date"], reverse=True)
    EPISODES_JSON.write_text(
        json.dumps({"episodes": eps}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def duration_seconds(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(path)],
        check=True, capture_output=True, text=True).stdout.strip()
    return int(round(float(out)))


def compress(src, dest, meta):
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(src),
        "-map", "0:a:0", "-map_metadata", "-1",
        "-ac", "1", "-ar", str(SITE["audio_samplerate"]),
        "-codec:a", "libmp3lame", "-b:a", SITE["audio_bitrate"],
        "-id3v2_version", "3",
        "-metadata", f"title={meta['title']}",
        "-metadata", f"artist={SITE['title']}",
        "-metadata", f"album={SITE['title']}",
        "-metadata", f"date={meta['date'][:4]}",
        "-metadata", "genre=Podcast",
        str(dest),
    ]
    subprocess.run(cmd, check=True)


def prune(eps):
    keep = int(SITE["keep_episodes"])
    eps.sort(key=lambda e: e["date"], reverse=True)
    kept, dropped = eps[:keep], eps[keep:]
    for e in dropped:
        f = ROOT / e["file"]
        if f.exists():
            f.unlink()
            print(f"Verwijderd (te oud): {e['file']}")
    # Ruim ook mp3's op die nergens meer in episodes.json staan.
    wanted = {e["file"] for e in kept}
    for f in EPISODES_DIR.glob("*.mp3"):
        if f"episodes/{f.name}" not in wanted:
            f.unlink()
            print(f"Verwijderd (niet in lijst): episodes/{f.name}")
    return kept


def nice_date(d):
    return f"{DAYS[d.weekday()]} {d.day} {MONTHS[d.month - 1]} {d.year}"


def hms(sec):
    h, rest = divmod(sec, 3600)
    m, s = divmod(rest, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


def build_feed(eps):
    base = SITE["base_url"].rstrip("/") + "/"
    now = email.utils.format_datetime(dt.datetime.now(dt.timezone.utc))
    items = []
    for e in sorted(eps, key=lambda e: e["date"], reverse=True):
        d = dt.date.fromisoformat(e["date"])
        # Publicatie om 07:30 Brusselse tijd (ongeveer; 06:30 UTC in de winter).
        pub = dt.datetime(d.year, d.month, d.day, 6, 30, tzinfo=dt.timezone.utc)
        stories = "\n".join(f"<li>{escape(s['t'])} ({escape(s['src'])})</li>" for s in e["stories"])
        desc_html = f"<p>{escape(nice_date(d))}</p><ul>{stories}</ul>"
        desc_text = " · ".join(f"{s['t']} ({s['src']})" for s in e["stories"])
        url = base + e["file"]
        items.append(f"""    <item>
      <title>{escape(e['title'])}</title>
      <description><![CDATA[{desc_html}]]></description>
      <itunes:summary>{escape(desc_text)}</itunes:summary>
      <pubDate>{email.utils.format_datetime(pub)}</pubDate>
      <guid isPermaLink="false">ai-op-de-jobmarkt-{e['date']}</guid>
      <link>{escape(base)}#{e['date']}</link>
      <enclosure url="{escape(url)}" length="{e['bytes']}" type="audio/mpeg"/>
      <itunes:duration>{hms(e['duration'])}</itunes:duration>
      <itunes:episodeType>full</itunes:episodeType>
      <itunes:explicit>false</itunes:explicit>
    </item>""")
    feed = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>{escape(SITE['title'])}</title>
    <link>{escape(base)}</link>
    <atom:link href="{escape(base)}feed.xml" rel="self" type="application/rss+xml"/>
    <description>{escape(SITE['description'])}</description>
    <language>{SITE['language']}</language>
    <lastBuildDate>{now}</lastBuildDate>
    <itunes:author>{escape(SITE['author'])}</itunes:author>
    <itunes:summary>{escape(SITE['description'])}</itunes:summary>
    <itunes:image href="{escape(base + SITE['cover'])}"/>
    <image>
      <url>{escape(base + SITE['cover'])}</url>
      <title>{escape(SITE['title'])}</title>
      <link>{escape(base)}</link>
    </image>
    <itunes:category text="{escape(SITE['category'])}"/>
    <itunes:explicit>false</itunes:explicit>
    <itunes:type>episodic</itunes:type>
{chr(10).join(items)}
  </channel>
</rss>
"""
    FEED.write_text(feed, encoding="utf-8")


def add(src, meta_path):
    src = pathlib.Path(src)
    if not src.exists():
        fail(f"{src} bestaat niet")
    meta = json.loads(pathlib.Path(meta_path).read_text(encoding="utf-8"))
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", meta.get("date", "")):
        fail("date moet de vorm JJJJ-MM-DD hebben")
    dt.date.fromisoformat(meta["date"])
    if not meta.get("title"):
        fail("title ontbreekt")
    stories = meta.get("stories") or []
    if not all(isinstance(s, dict) and s.get("t") and s.get("src") for s in stories):
        fail("elk verhaal in stories heeft een t (kop) en src (bron) nodig")

    dest = EPISODES_DIR / f"{meta['date']}.mp3"
    compress(src, dest, meta)
    ep = {
        "date": meta["date"],
        "title": meta["title"],
        "stories": [{"t": s["t"], "src": s["src"]} for s in stories],
        "file": f"episodes/{dest.name}",
        "duration": duration_seconds(dest),
        "bytes": dest.stat().st_size,
    }
    eps = [e for e in load_episodes() if e["date"] != ep["date"]] + [ep]
    eps = prune(eps)
    save_episodes(eps)
    build_feed(eps)
    print(f"Toegevoegd: {ep['file']} ({ep['bytes'] / 1e6:.1f} MB, {ep['duration'] // 60}:{ep['duration'] % 60:02d})")
    total = sum((ROOT / e["file"]).stat().st_size for e in eps)
    print(f"Online: {len(eps)} afleveringen, {total / 1e6:.0f} MB audio")


def main(argv):
    if argv == ["--rebuild"]:
        eps = prune(load_episodes())
        save_episodes(eps)
        build_feed(eps)
        print("feed.xml opnieuw gebouwd")
    elif len(argv) == 2:
        add(*argv)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
