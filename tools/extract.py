"""Vytáhne dlouhé vlastní posty @GeGvendy z exportu twitter-downloaderu do data/posts.json.

Použití (z adresáře bazalova/):
    python -I tools/extract.py "E:/docker/twitter downloader/out/GeGvendy/GeGvendy.jsonl"

Volby:
    --min N   minimální délka textu ve znacích (výchozí 1500)

Existující ručně upravené titulky (pole "title" v data/posts.json) se při
opětovném spuštění zachovají, pokud mají "titleManual": true.
"""
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "posts.json"
USER = "GeGvendy"


def make_title(text: str, limit: int = 90) -> str:
    text = re.sub(r"https?://\S+", "", text)
    first = next((ln.strip() for ln in text.splitlines() if ln.strip()), "")
    m = re.match(r"(.+?[.!?…])(\s|$)", first)
    title = m.group(1) if m and len(m.group(1)) >= 25 else first
    title = re.sub(r"\s+", " ", title).strip()
    if len(title) > limit:
        cut = title[:limit].rsplit(" ", 1)[0]
        title = cut.rstrip(",;:–- ") + "…"
    return title


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("jsonl")
    ap.add_argument("--min", type=int, default=1500)
    args = ap.parse_args()

    old = {}
    if OUT.exists():
        for p in json.loads(OUT.read_text(encoding="utf-8")):
            old[p["id"]] = p

    posts = []
    with open(args.jsonl, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            if r.get("retweetedTweet") or r["user"]["username"] != USER:
                continue
            text = r["rawContent"]
            if len(text) < args.min:
                continue
            media = r.get("media") or {}
            q = r.get("quotedTweet")
            p = {
                "id": r["id_str"],
                "date": r["date"][:16].replace(" ", "T"),
                "url": r["url"],
                "title": make_title(text),
                "text": text,
                "chars": len(text),
                "reply": bool(r.get("inReplyToTweetId")),
                "replyTo": r.get("inReplyToScreenName"),
                "photos": [ph["url"] for ph in media.get("photos", [])],
                "video": bool(media.get("videos") or media.get("animated")),
                "links": [l.get("url") for l in (r.get("links") or []) if l.get("url")],
                "quoted": {
                    "user": q["user"]["username"],
                    "url": q["url"],
                    "text": q["rawContent"],
                } if q else None,
                "stats": {
                    "views": r.get("viewCount"),
                    "likes": r.get("likeCount"),
                    "retweets": r.get("retweetCount"),
                    "replies": r.get("replyCount"),
                },
            }
            prev = old.get(p["id"])
            if prev and prev.get("titleManual"):
                p["title"] = prev["title"]
                p["titleManual"] = True
            posts.append(p)

    posts.sort(key=lambda p: p["date"], reverse=True)
    OUT.write_text(json.dumps(posts, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(posts)} postů -> {OUT}")


if __name__ == "__main__":
    main()
