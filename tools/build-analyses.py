"""Sestaví data/analyses.json z MD souborů v data/rozbory/.

Název souboru: <id tweetu>-<ai>.md, kde ai je gemini, chatgpt nebo grok.
Na začátku souboru může být hlavička:

    ---
    model: Grok (režim Fast)
    date: 2026-12-17
    source: https://x.com/i/grok
    ---

Použití (z adresáře bazalova/):
    python -I tools/build-analyses.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "rozbory"
OUT = ROOT / "data" / "analyses.json"
AIS = ("gemini", "chatgpt", "grok")


def parse(path: Path) -> dict:
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    meta = {}
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if m:
        for line in m.group(1).splitlines():
            k, _, v = line.partition(":")
            if k.strip():
                meta[k.strip()] = v.strip()
        text = text[m.end():]
    meta["text"] = text.strip()
    return meta


def main():
    out = {}
    for f in sorted(SRC.glob("*.md")):
        m = re.fullmatch(r"(\d+)-(\w+)\.md", f.name)
        if not m or m.group(2) not in AIS:
            print(f"přeskakuji {f.name} (čekám <id>-<{'|'.join(AIS)}>.md)")
            continue
        out.setdefault(m.group(1), {})[m.group(2)] = parse(f)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    n = sum(len(v) for v in out.values())
    print(f"{n} rozborů u {len(out)} postů -> {OUT}")


if __name__ == "__main__":
    main()
