# Angelika Bazalová – investigativec, nebo fanatik?

Jednostránkový web: dlouhé posty z účtu [@GeGvendy](https://x.com/GeGvendy) a jejich rozbory od tří AI (Gemini, ChatGPT, Grok) se stejným promptem.

https://knedle.github.io/bazalova/

## Rozložení

- **vlevo**: seznam témat (datum + titulek z první věty), hledání v textu, filtr „jen s rozborem“, tečky ukazují, které AI už rozbor mají
- **uprostřed**: plný text postu, odkaz na zdroj na X, statistiky, obrázky, citovaný tweet
- **vpravo**: záložky Gemini / ChatGPT / Grok s rozborem; když chybí, tlačítko zkopíruje prompt i s textem

Odkaz na konkrétní post: `#<id tweetu>`.

## Data

- `data/posts.json` – generuje `tools/extract.py` z exportu twitter-downloaderu (vlastní posty, ne retweety, aspoň 1500 znaků):
  ```
  python -I tools/extract.py "E:/docker/twitter downloader/out/GeGvendy/GeGvendy.jsonl"
  ```
  Ručně upravený titulek přežije další běh, když u postu nastavíš `"titleManual": true`.
- `data/classification.json` – ruční/AI zařazení každého postu (klíč = id tweetu): `kind` = `investigativa` (tváří se jako investigativa / novinářský článek), `hranicni` (komentář s podstatnou faktickou částí), `komentar` (dojmy z TV, reakce, polemika) nebo `pretisk` (cizí článek, vyřazeno – vidět jen ve filtru „Vše“), dál `topic` (věcný titulek místo první věty) a `reason`. Levý sloupec podle toho filtruje (výchozí: jen investigativa). Nové posty bez záznamu se ukážou jen ve filtru „Vše“.
- `data/rozbory/<id>-<ai>.md` – **zdroj rozborů**, jeden MD soubor na post a AI (`gemini`, `chatgpt`, `grok`). Odpověď AI se ukládá doslovně, jen s hlavičkou:
  ```
  ---
  model: Grok (režim Fast, bez Premium)
  date: 2026-12-17
  source: https://x.com/i/grok
  ---
  ```
  Pak `python -I tools/build-analyses.py` z nich sestaví `data/analyses.json`, který čte stránka. Vykresluje se jednoduchý markdown: nadpisy, tučné/kurzíva, odkazy, seznamy, citace `>`, tabulky.
- `prompt.md` – pevný prompt; `{{DATUM}}` a `{{TEXT}}` se nahradí daty postu.
- Pomocné skripty pro ruční sběr rozborů (Windows, pracují se schránkou):
  - `python tools/next.py` – najde nejnovější investigativní post bez rozboru, sestaví prompt a dá ho do schránky.
  - `python tools/save.py <id> <gemini|chatgpt|grok> <délka>` – uloží odpověď ze schránky do `data/rozbory/`: odstraní ohrady bloku kódu, zkontroluje délku a duplicitu s jiným AI, doplní hlavičku s dnešním datem. Délka `-1` = bez kontroly.

## Lokálně

```
python -m http.server 8000 --directory bazalova
```
