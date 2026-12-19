"""Najde další investigativní post bez rozborů, sestaví prompt a dá ho do schránky (Windows).

Použití: python tools/next.py"""
import json, subprocess, sys, tempfile
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8")
B = Path(__file__).resolve().parent.parent
P = json.load(open(B / "data/posts.json", encoding="utf-8"))
C = json.load(open(B / "data/classification.json", encoding="utf-8"))
done = {f.name.split("-")[0] for f in (B / "data/rozbory").glob("*.md")}
inv = [p for p in sorted(P, key=lambda p: p["date"], reverse=True)
       if C.get(p["id"], {}).get("kind") == "investigativa"]
todo = [p for p in inv if p["id"] not in done]
p = todo[0]
y, m, d = p["date"][:10].split("-")
prompt = (B / "prompt.md").read_text(encoding="utf-8") \
    .replace("{{DATUM}}", f"{int(d)}. {int(m)}. {y}").replace("{{TEXT}}", p["text"]).strip() + "\n"
f = Path(tempfile.gettempdir()) / "bazalova_prompt.txt"
f.write_text(prompt, encoding="utf-8")
subprocess.run(["powershell", "-NoProfile", "-Command",
                f"Set-Clipboard -Value ([IO.File]::ReadAllText('{f}', [Text.Encoding]::UTF8))"], check=True)
print(p["id"], p["date"][:10], C[p["id"]]["topic"], "| promptu:", len(prompt), "| zbývá:", len(todo))
