(() => {
  const AIS = [
    { key: "gemini", name: "Gemini" },
    { key: "chatgpt", name: "ChatGPT" },
    { key: "grok", name: "Grok" },
  ];
  const MONTHS = ["leden", "únor", "březen", "duben", "květen", "červen",
    "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];

  const $ = (id) => document.getElementById(id);
  const KINDS = {
    investigativa: "tváří se jako investigativa",
    hranicni: "hraniční: komentář s fakty",
    komentar: "komentář / dojem",
    pretisk: "přetisk cizího článku – vyřazeno",
  };
  const state = { posts: [], analyses: {}, cls: {}, prompt: "", current: null,
    ai: localStorage.getItem("bazalova.ai") || "gemini",
    kind: localStorage.getItem("bazalova.kind") || "investigativa" };
  const kindOf = (p) => state.cls[p.id]?.kind || "neurceno";
  const titleOf = (p) => state.cls[p.id]?.topic || p.title;
  const kindOk = (p) => state.kind === "vse" ||
    kindOf(p) === "investigativa" || (state.kind === "hranicni" && kindOf(p) === "hranicni");

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const fmtDate = (iso) => {
    const d = new Date(iso + "Z");
    return d.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" });
  };
  const fmtNum = (n) => (n == null ? "–" : n.toLocaleString("cs-CZ"));

  // URL a @zmínky jako odkazy, odstavce podle prázdných řádků
  const linkify = (s) => esc(s)
    .replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`)
    .replace(/(^|[\s(])@(\w{1,15})/g, '$1<a href="https://x.com/$2" target="_blank" rel="noopener">@$2</a>');

  const paragraphs = (text) => text.trim().split(/\n\s*\n/)
    .map((p) => `<p>${linkify(p).replace(/\n/g, "<br>")}</p>`).join("");

  // Jednoduchý markdown pro rozbory: nadpisy, tučné, kurzíva, odkazy, kód,
  // seznamy (i s pokračovacími řádky odsazenými mezerami), citace, tabulky, čára
  const md = (src) => {
    const inline = (s) => esc(s.replace(/\\$/, "")) // „\“ na konci řádku = zalomení
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|\s)(https?:\/\/[^\s<]+?)([.,;:)]?)(?=\s|$)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>$3');
    const out = [];
    let list = null, para = [], quote = [], table = [];
    const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    const flush = () => {
      if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; }
      if (quote.length) { out.push(`<blockquote>${quote.map(inline).join("<br>")}</blockquote>`); quote = []; }
      if (table.length) {
        const rows = table.filter((r) => !/^\|[\s:|-]+\|$/.test(r))
          .map((r) => r.replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim())));
        out.push(`<div class="tbl"><table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>` +
          rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") + "</tbody></table></div>");
        table = [];
      }
    };
    for (const line of src.replace(/\r/g, "").split("\n")) {
      let m;
      if (!line.trim()) { flush(); closeList(); continue; }
      if (list && /^\s{2,}\S/.test(line) && !/^\s*([-*•]|\d+[.)])\s/.test(line)) {
        out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, `<br>${inline(line.trim())}</li>`);
      } else if ((m = line.match(/^(#{1,5})\s+(.*)/))) {
        flush(); closeList();
        const lvl = Math.min(m[1].length + 1, 6);
        out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
      } else if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
        flush(); closeList(); out.push("<hr>");
      } else if (line.startsWith("|")) {
        closeList(); if (para.length || quote.length) flush(); table.push(line.trim());
      } else if ((m = line.match(/^>\s?(.*)/))) {
        closeList(); if (para.length || table.length) flush(); quote.push(m[1]);
      } else if ((m = line.match(/^\s*[-*•]\s+(.*)/)) || (m = line.match(/^\s*(\d+)[.)]\s+(.*)/))) {
        flush();
        const type = m.length === 3 ? "ol" : "ul";
        if (list !== type) { closeList(); out.push(type === "ol" ? `<ol start="${m[1]}">` : "<ul>"); list = type; }
        out.push(`<li>${inline(m[m.length - 1])}</li>`);
      } else {
        closeList(); if (quote.length || table.length) flush();
        para.push(line);
      }
    }
    flush(); closeList();
    return out.join("");
  };

  const analyzedCount = (id) => {
    const a = state.analyses[id];
    return a ? AIS.filter((x) => a[x.key] && a[x.key].text).length : 0;
  };

  // ---------- levý sloupec ----------
  function renderList() {
    const q = $("q").value.trim().toLowerCase();
    const only = $("onlyAnalyzed").checked;
    const items = state.posts.filter((p) => kindOk(p) &&
      (!only || analyzedCount(p.id) > 0) &&
      (!q || p.text.toLowerCase().includes(q) || p.title.toLowerCase().includes(q)));

    $("count").textContent = `${items.length} z ${state.posts.length} dlouhých postů`;
    document.querySelectorAll("[data-kind]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.kind === state.kind));

    let html = "", lastMonth = "";
    for (const p of items) {
      const d = new Date(p.date + "Z");
      const month = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
      if (month !== lastMonth) { html += `<h3 class="month">${month}</h3>`; lastMonth = month; }
      const n = analyzedCount(p.id);
      const dots = AIS.map((a) => `<i class="dot ${a.key} ${state.analyses[p.id]?.[a.key]?.text ? "on" : ""}" title="${a.name}"></i>`).join("");
      html += `<a href="#${p.id}" class="item k-${kindOf(p)} ${p.id === state.current?.id ? "active" : ""}" data-id="${p.id}">
        <span class="meta"><time>${fmtDate(p.date)}</time><span class="dots" aria-label="${n} ze 3 rozborů">${dots}</span></span>
        <span class="title">${esc(titleOf(p))}</span>
      </a>`;
    }
    $("list").innerHTML = html || `<p class="empty">Nic nenalezeno.</p>`;
  }

  // ---------- prostřední sloupec ----------
  function renderPost() {
    const p = state.current;
    if (!p) { $("post").innerHTML = `<p class="empty">Vyber téma vlevo.</p>`; return; }
    const photos = p.photos.map((u) =>
      `<a href="${esc(u)}?name=large" target="_blank" rel="noopener"><img src="${esc(u)}?name=small" alt="Obrázek z příspěvku" loading="lazy"></a>`).join("");
    const quoted = p.quoted ? `<blockquote class="quoted">
        <div class="qhead">Cituje <a href="${esc(p.quoted.url)}" target="_blank" rel="noopener">@${esc(p.quoted.user)}</a></div>
        ${paragraphs(p.quoted.text)}</blockquote>` : "";
    $("post").innerHTML = `
      <header class="post-head">
        <time>${new Date(p.date + "Z").toLocaleString("cs-CZ", { dateStyle: "long", timeStyle: "short" })}</time>
        <h2>${esc(titleOf(p))}</h2>
        ${state.cls[p.id] && kindOf(p) !== "investigativa" ? `<div class="kind k-${kindOf(p)}" title="${esc(state.cls[p.id].reason || "")}">${KINDS[kindOf(p)] || kindOf(p)}</div>` : ""}
        <div class="src">
          Zdroj: <a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url.replace("https://", ""))}</a>
          ${p.reply ? `<span class="tag">odpověď @${esc(p.replyTo || "?")}</span>` : ""}
          ${p.video ? `<span class="tag">obsahuje video</span>` : ""}
        </div>
        <div class="stats">
          <span title="Zobrazení">👁 ${fmtNum(p.stats.views)}</span>
          <span title="Líbí se">♥ ${fmtNum(p.stats.likes)}</span>
          <span title="Reposty">⟲ ${fmtNum(p.stats.retweets)}</span>
          <span title="Odpovědi">💬 ${fmtNum(p.stats.replies)}</span>
          <span title="Délka textu">${fmtNum(p.chars)} znaků</span>
        </div>
      </header>
      <div class="post-text">${paragraphs(p.text)}</div>
      ${photos ? `<div class="photos">${photos}</div>` : ""}
      ${quoted}`;
    $("post").parentElement.scrollTop = 0;
  }

  // ---------- pravý sloupec ----------
  const promptFor = (p) => state.prompt
    .replace("{{DATUM}}", fmtDate(p.date))
    .replace("{{TEXT}}", p.text.trim());

  function renderAI() {
    const p = state.current;
    const a = p ? state.analyses[p.id] || {} : {};
    $("tabs").innerHTML = AIS.map((x) => `<button role="tab" class="tab ${x.key}"
        aria-selected="${x.key === state.ai}" data-ai="${x.key}">${x.name}${a[x.key]?.text ? "" : ' <span class="none">–</span>'}</button>`).join("");

    if (!p) { $("analysis").innerHTML = ""; return; }
    const r = a[state.ai];
    const ai = AIS.find((x) => x.key === state.ai);
    if (r && r.text) {
      $("analysis").innerHTML = `<div class="ai-meta">${esc(r.model || ai.name)}${r.date ? " · " + esc(fmtDate(r.date)) : ""}</div>
        <div class="ai-text">${md(r.text)}</div>`;
    } else {
      $("analysis").innerHTML = `<div class="ai-empty">
        <p>Rozbor od <strong>${ai.name}</strong> k tomuto příspěvku zatím chybí.</p>
        <button type="button" id="copyPrompt">Zkopírovat prompt s textem</button>
        <p class="hint">Vlož do ${ai.name}, odpověď ulož do <code>data/analyses.json</code> pod id <code>${p.id}</code>.</p>
      </div>`;
      $("copyPrompt").onclick = async (e) => {
        await navigator.clipboard.writeText(promptFor(p));
        e.target.textContent = "Zkopírováno ✓";
      };
    }
  }

  // ---------- routing ----------
  function select(id) {
    state.current = state.posts.find((p) => p.id === id) || null;
    document.body.classList.toggle("has-post", !!state.current);
    renderList(); renderPost(); renderAI();
    const el = document.querySelector(`.item[data-id="${id}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
  }

  $("tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ai]");
    if (!b) return;
    state.ai = b.dataset.ai;
    localStorage.setItem("bazalova.ai", state.ai);
    renderAI();
  });
  $("q").addEventListener("input", renderList);
  $("onlyAnalyzed").addEventListener("change", renderList);
  document.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => {
    state.kind = b.dataset.kind;
    localStorage.setItem("bazalova.kind", state.kind);
    renderList();
  }));
  // About / Prompt v dialogu
  const PAGES = {
    about: () => fetch("about.md", { cache: "no-cache" }).then((r) => r.text()).then(md),
    prompt: () => Promise.resolve(
      `<h2>Prompt</h2><p>Stejný text dostávají všechny tři AI. Na místo <code>{{DATUM}}</code> a <code>{{TEXT}}</code> se dosadí datum a plné znění postu.</p><pre class="prompt-src">${esc(state.prompt)}</pre>`),
  };
  document.querySelectorAll("[data-page]").forEach((b) => b.addEventListener("click", async () => {
    $("pageBody").innerHTML = await PAGES[b.dataset.page]();
    $("page").showModal();
  }));
  $("page").querySelector(".close").onclick = () => $("page").close();
  $("page").addEventListener("click", (e) => { if (e.target === $("page")) $("page").close(); });

  window.addEventListener("hashchange", () => select(location.hash.slice(1)));

  Promise.all([
    fetch("data/posts.json", { cache: "no-cache" }).then((r) => r.json()),
    fetch("data/analyses.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({})),
    fetch("prompt.md", { cache: "no-cache" }).then((r) => r.text()).catch(() => ""),
    fetch("data/classification.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({})),
  ]).then(([posts, analyses, prompt, cls]) => {
    state.posts = posts; state.analyses = analyses; state.prompt = prompt; state.cls = cls;
    select(location.hash.slice(1) || posts.find(kindOk)?.id || posts[0]?.id);
  });
})();
