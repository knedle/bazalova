"""Uloží text ze schránky (Windows, přes PowerShell) jako rozbor do data/rozbory/<id>-<ai>.md.

Použití: python tools/save.py <id> <gemini|chatgpt|grok> <očekávaná délka>
  délka >= 0  … počet znaků bez \\n (kontrola ±2)
  délka < -1  … minus počet znaků bez jakýchkoli mezer
  -1          … bez kontroly délky (např. když odpověď rozbila blok kódu)
"""
import datetime, subprocess, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent / "data" / "rozbory"
pid, ai, expect = sys.argv[1], sys.argv[2], int(sys.argv[3])  # délka bez \n
MODEL = {
    "gemini": ("Gemini (výběr modelu „Automaticky“)", "https://gemini.google.com/"),
    "chatgpt": ("ChatGPT (výchozí model, bezplatný účet)", "https://chatgpt.com/"),
    "grok": ("Grok (režim Fast, bez Premium)", "https://x.com/i/grok"),
}
raw = subprocess.run(
    ["powershell", "-NoProfile", "-Command",
     "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw"],
    capture_output=True).stdout.decode("utf-8")
text = raw.replace("\r\n", "\n").strip("\n")
if len(text) < 500:
    sys.exit("schránka je prázdná / krátká – neukládám")
import re
FENCE = re.compile(r"^`{3,4}(markdown)?[ \t]*$", re.M)
mm = FENCE.search(text)
if mm:  # zahoď úvod před prvním blokem a všechny řádky s ohradami bloku
    text = text[mm.start():]
    text = "\n".join(l for l in text.split("\n") if not FENCE.fullmatch(l)).strip("\n")
    text = re.sub(r"\n{3,}", "\n\n", text)
    if text.startswith("markdown\n"):  # jazyk bloku na samostatném řádku
        text = text[len("markdown\n"):]
if expect < -1:  # záporné číslo = očekávaný počet znaků bez jakýchkoli mezer
    n = len(re.sub(r"\s", "", text)); expect = -expect
else:
    n = len(text.replace("\n", ""))
print("znaků bez \\n", n, "očekávaná", expect)
if expect >= 0 and abs(n - expect) > 2:
    sys.exit("NESEDÍ – neukládám")
for other in R.glob(f"{pid}-*.md"):
    if other.name != f"{pid}-{ai}.md" and text in other.read_text(encoding="utf-8"):
        sys.exit(f"stejný text už je v {other.name} – neukládám")
m, src = MODEL[ai]
out = R / f"{pid}-{ai}.md"
with open(out, "w", encoding="utf-8", newline="\n") as f:
    f.write(f"---\nmodel: {m}\ndate: {datetime.date.today().isoformat()}\nsource: {src}\n---\n\n{text}\n")
print("uloženo", out)
# vyprázdni schránku, ať se příště neuloží starý obsah
subprocess.run(["powershell", "-NoProfile", "-Command", "Set-Clipboard -Value 'PRAZDNO'"])
