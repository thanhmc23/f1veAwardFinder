/* F1VE Award 2026 Explorer — Pure Vanilla JS (Zero Build, 100% Offline, XSS-Safe) */
(() => {
  "use strict";

  const DATA = window.F1VE_DATA;
  if (!DATA) {
    document.body.textContent = "Không tìm thấy data.js. Vui lòng chạy build_data.py trước.";
    return;
  }

  const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
  const fmtInt = (n) => new Intl.NumberFormat("vi-VN").format(n);
  const fmtDec = (n, d = 1) =>
    new Intl.NumberFormat("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);

  const norm = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .trim();

  const el = (tag, props = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("data-")) node.setAttribute(k, v);
      else if (k.startsWith("aria-")) node.setAttribute(k, v);
      else if (k === "on") {
        for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
      } else {
        node.setAttribute(k, v === true ? "" : String(v));
      }
    }
    for (const child of children) {
      if (child !== null && child !== undefined && child !== false) {
        node.append(child instanceof Node ? child : document.createTextNode(String(child)));
      }
    }
    return node;
  };

  const svgEl = (tag, attrs = {}, children = []) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    for (const c of children) node.append(c);
    return node;
  };

  const liveStatus = document.getElementById("live-status");
  const announce = (msg) => {
    liveStatus.textContent = "";
    requestAnimationFrame(() => {
      liveStatus.textContent = msg;
    });
  };

  const catById = new Map(DATA.categories.map((c) => [c.id, c]));

  const shortChoice = (s, n = 34) => {
    const str = String(s ?? "");
    return str.length <= n ? str : str.slice(0, n - 1).trimEnd() + "…";
  };

  const FLAG_LABELS = {
    self_admin: { text: "Tự bầu Admin/Mod", cls: "tag-warn" },
    self_comm: { text: "Tự bầu BLV", cls: "tag-warn" },
    intersect: { text: "Giao cắt Best/Worst", cls: "tag-warn" },
    dup_name: { text: "Trùng tên hiển thị", cls: "tag-info" },
    wave_20_15h: { text: "Đỉnh sóng 20/12 15h", cls: "tag-info" },
    community: { text: "Bầu giải cộng đồng", cls: "tag-ok" },
  };

  // =========================================================
  // THEME TOGGLE (Modern Web Guidance 2-state pattern)
  // =========================================================
  const colorMeta = document.querySelector('meta[name="color-scheme"]');
  const mqlDark = window.matchMedia("(prefers-color-scheme: dark)");
  const themeBtn = document.getElementById("theme-toggle");

  const getRenderedScheme = () => {
    if (colorMeta.content === "dark" || colorMeta.content === "light") return colorMeta.content;
    return mqlDark.matches ? "dark" : "light";
  };

  themeBtn.addEventListener("click", () => {
    const current = getRenderedScheme();
    const target = current === "dark" ? "light" : "dark";
    const sys = mqlDark.matches ? "dark" : "light";
    if (target === sys) {
      try { localStorage.removeItem("color-scheme"); } catch (_) {}
      colorMeta.content = "light dark";
    } else {
      try { localStorage.setItem("color-scheme", target); } catch (_) {}
      colorMeta.content = target;
    }
  });

  window.addEventListener("storage", (e) => {
    if (e.key === "color-scheme") {
      colorMeta.content = e.newValue === "light" || e.newValue === "dark" ? e.newValue : "light dark";
    }
  });

  // =========================================================
  // TABS (ARIA Tablist + hidden="until-found" + beforematch)
  // =========================================================
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];

  const activateTab = (tab, moveFocus = false) => {
    const targetPanelId = tab.dataset.panel;
    for (const t of tabs) {
      const sel = t === tab;
      t.setAttribute("aria-selected", String(sel));
      t.tabIndex = sel ? 0 : -1;
    }
    for (const p of panels) {
      if (p.id === targetPanelId) {
        p.removeAttribute("hidden");
        p.tabIndex = 0;
      } else {
        p.setAttribute("hidden", "until-found");
        p.removeAttribute("tabindex");
      }
    }
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (moveFocus) tab.focus();
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () => activateTab(tab, false));
    tab.addEventListener("keydown", (e) => {
      const i = tabs.indexOf(tab);
      let next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        activateTab(next, true);
      }
    });
  }

  for (const p of panels) {
    p.addEventListener("beforematch", () => {
      const ownerTab = tabs.find((t) => t.dataset.panel === p.id);
      if (ownerTab) activateTab(ownerTab, false);
    });
  }

  // =========================================================
  // SORTABLE TABLE ENGINE (Invoker Commands + Fallback)
  // =========================================================
  const wireSortableTable = (table, captionName) => {
    const tbody = table.tBodies[0];
    const sortBy = (button) => {
      const th = button.closest("th");
      const dir = th.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending";
      for (const h of table.tHead.rows[0].cells) h.removeAttribute("aria-sort");
      th.setAttribute("aria-sort", dir);

      const idx = th.cellIndex;
      const type = th.dataset.type || "text";
      const factor = dir === "ascending" ? 1 : -1;
      const rows = [...tbody.rows];
      const keyed = rows.map((row) => {
        const cell = row.cells[idx];
        const raw = cell.dataset.value ?? cell.textContent.trim();
        return { row, val: type === "number" ? Number(raw) : raw };
      });
      keyed.sort((a, b) =>
        factor * (type === "number" ? a.val - b.val : collator.compare(a.val, b.val))
      );
      const canMoveBefore = typeof tbody.moveBefore === "function";
      for (const item of keyed) {
        if (canMoveBefore) tbody.moveBefore(item.row, null);
        else tbody.appendChild(item.row);
      }
      announce(`Đã sắp xếp ${captionName} theo ${button.textContent.trim()}, ${dir === "ascending" ? "tăng dần" : "giảm dần"}, ${rows.length} dòng.`);
    };

    table.addEventListener("command", (e) => {
      if (e.command === "--sort" && e.source) sortBy(e.source);
    });
    if (!("commandForElement" in HTMLButtonElement.prototype)) {
      for (const btn of table.tHead.querySelectorAll('button[command="--sort"]')) {
        btn.addEventListener("click", () => sortBy(btn));
      }
    }
  };

  // =========================================================
  // CSV EXPORT HELPER (UTF-8 BOM for Excel Vietnamese support)
  // =========================================================
  const downloadCSV = (filename, headers, rows) => {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [headers.map(q).join(","), ...rows.map((r) => r.map(q).join(","))];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = el("a", { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // =========================================================
  // TAB 1: OVERVIEW (KPIs, Participation SVG Chart, Podium Grid)
  // =========================================================
  let ovFilter = "all";
  let globalQuery = "";

  const renderMeta = () => {
    const m = DATA.meta;
    document.getElementById("header-meta").textContent =
      `Vòng 2 • Bình chọn chính thức — ${fmtInt(m.totalBallots)} phiếu • ${fmtInt(m.totalVotes)} lượt bầu`;
    document.getElementById("kpi-ballots").textContent = fmtInt(m.totalBallots);
    document.getElementById("kpi-votes").textContent = fmtInt(m.totalVotes);
    document.getElementById("kpi-fill-rate").textContent =
      `Điền ma trận ${fmtDec(m.fillRatePct)}% • TB ${fmtDec(m.avgCategories, 2)} HM`;
    document.getElementById("kpi-cats").textContent = `${m.numCategories} / ${m.totalNominees}`;
    document.getElementById("kpi-hours").textContent = `${fmtDec(m.durationHours)}h`;
    document.getElementById("footer-source").textContent = `Nguồn: ${m.sourceFile}`;
    const avgP = DATA.categories.reduce((s, c) => s + c.participationPct, 0) / DATA.categories.length;
    document.getElementById("ov-avg-pill").textContent = `Trung bình: ${fmtDec(avgP)}%`;
  };

  const renderOverviewChart = () => {
    const wrap = document.getElementById("overview-chart");
    const W = 1220, H = 250;
    const ml = 42, mr = 16, mt = 24, mb = 58;
    const pw = W - ml - mr, ph = H - mt - mb;
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Biểu đồ cột tỷ lệ tham gia của 16 hạng mục" });

    for (const gv of [0, 25, 50, 75, 100]) {
      const gy = mt + ph - (gv / 100) * ph;
      svg.append(svgEl("line", {
        x1: ml, y1: gy, x2: W - mr, y2: gy,
        stroke: "var(--border)", "stroke-width": gv === 0 ? 1.4 : 0.8,
        "stroke-dasharray": gv === 0 ? "none" : "4,4",
      }));
      const t = svgEl("text", { x: ml - 8, y: gy + 4, "text-anchor": "end", "font-size": 11, fill: "var(--muted)" });
      t.textContent = `${gv}%`;
      svg.append(t);
    }

    const avgP = DATA.categories.reduce((s, c) => s + c.participationPct, 0) / DATA.categories.length;
    const ay = mt + ph - (avgP / 100) * ph;
    svg.append(svgEl("line", { x1: ml, y1: ay, x2: W - mr, y2: ay, stroke: "var(--accent-strong)", "stroke-width": 1.4, "stroke-dasharray": "6,4" }));

    const short16 = ["DOTY", "Worst Drv", "Underrated", "Team", "Worst Tm", "Race", "Boring", "Win", "Pole", "Overtake", "Radio", "Upgrade", "Strategy", "Drama", "Admin", "Comment."];
    const slot = pw / DATA.categories.length;
    const bw = slot * 0.62;

    DATA.categories.forEach((c, i) => {
      const cx = ml + i * slot + slot / 2;
      const bh = (c.participationPct / 100) * ph;
      const y = mt + ph - bh;
      const g = svgEl("g", {
        class: "bar-hit",
        tabindex: "0",
        role: "button",
        "aria-label": `${c.title}: ${c.totalVotes} phiếu (${fmtDec(c.participationPct)}%). Nhấp để mở bảng xếp hạng.`,
      });
      g.append(svgEl("rect", {
        x: cx - bw / 2, y, width: bw, height: bh, rx: 4,
        fill: i === 0 ? "#8e0400" : i === 5 || i === 15 ? "#c81e00" : "#ea580c",
      }));
      const tv = svgEl("text", {
        x: cx, y: y - 6, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "var(--ink)",
        style: "paint-order:stroke;stroke:var(--surface);stroke-width:3.5px;stroke-linejoin:round;",
      });
      tv.textContent = `${Math.round(c.participationPct)}%`;
      g.append(tv);
      const t1 = svgEl("text", { x: cx, y: mt + ph + 18, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "var(--ink)" });
      t1.textContent = `#${String(c.order).padStart(2, "0")}`;
      g.append(t1);
      const t2 = svgEl("text", { x: cx, y: mt + ph + 34, "text-anchor": "middle", "font-size": 10.5, fill: "var(--muted)" });
      t2.textContent = short16[i];
      g.append(t2);
      const openCat = () => jumpToCategory(c.id);
      g.addEventListener("click", openCat);
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCat(); }
      });
      svg.append(g);
    });

    wrap.replaceChildren(svg);
  };

  const renderPodiumGrid = () => {
    const q = norm(globalQuery);
    const grid = document.getElementById("podium-grid");
    const list = DATA.categories.filter((c) => {
      if (ovFilter === "majority" && c.items[0].pct1 < 50) return false;
      else if (ovFilter === "close" && c.marginPp >= 15) return false;
      else if (ovFilter !== "all" && ovFilter !== "majority" && ovFilter !== "close" && c.group !== ovFilter) return false;

      if (q) {
        const hay = norm(`${c.title} ${c.subtitle} ${c.items.map((x) => x.choice).join(" ")}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("podium-count").textContent = `Hiển thị ${list.length} / ${DATA.categories.length} hạng mục`;
    const cards = list.map((c) => {
      const p1 = c.items[0], p2 = c.items[1], p3 = c.items[2];
      const bar = el("div", { class: "pc-bar", "aria-hidden": "true" }, [
        el("span", { class: "pc-bar-p1", style: `inline-size:${p1.pct}%` }),
        p2 ? el("span", { class: "pc-bar-p2", style: `inline-size:${p2.pct}%` }) : null,
      ]);
      return el("article", { class: "podium-card" }, [
        el("div", { class: "pc-head" }, [
          el("div", {}, [
            el("h3", { class: "pc-title" }, [
              el("span", { class: "pc-num", text: String(c.order).padStart(2, "0") }),
              c.title,
            ]),
            el("div", { class: "pc-sub", text: c.subtitle }),
          ]),
          el("div", { class: "pc-part" }, [
            el("strong", { text: `${c.totalVotes}` }),
            el("br"),
            `${fmtDec(c.participationPct, 0)}%`,
          ]),
        ]),
        el("div", { class: "pc-winner" }, [
          el("div", { class: "pc-win-lbl", text: `P1 • Quán quân (Gap +${c.marginVotes} / +${fmtDec(c.marginPp)}pp)` }),
          el("div", { class: "pc-win-name", text: p1.choice }),
          el("div", { class: "pc-win-meta" }, [
            el("strong", { text: `${p1.votes} phiếu (${fmtDec(p1.pct1)}%)` }),
            ` trên ${c.totalVotes} phiếu hợp lệ`,
          ]),
        ]),
        bar,
        el("div", { class: "pc-runners" }, [
          p2 ? el("div", { class: "pc-runner-line" }, [
            el("span", { text: `P${p2.posLabel} ${shortChoice(p2.choice, 30)}` }),
            el("strong", { text: `${p2.votes} (${fmtDec(p2.pct1)}%)` }),
          ]) : null,
          p3 ? el("div", { class: "pc-runner-line" }, [
            el("span", { text: `P${p3.posLabel} ${shortChoice(p3.choice, 30)}` }),
            el("strong", { text: `${p3.votes} (${fmtDec(p3.pct1)}%)` }),
          ]) : null,
        ]),
        el("div", { class: "pc-foot" }, [
          el("span", { text: `K=${c.numChoices} • HHI ${fmtDec(c.hhi, 3)}` }),
          el("button", {
            type: "button",
            class: "btn-link",
            text: "Xem đầy đủ →",
            on: { click: () => jumpToCategory(c.id) },
          }),
        ]),
      ]);
    });

    if (cards.length === 0) {
      grid.replaceChildren(el("div", { class: "empty-state", text: "Không có hạng mục nào khớp từ khóa." }));
    } else {
      grid.replaceChildren(...cards);
    }
  };

  for (const chip of document.querySelectorAll("[data-ov-filter]")) {
    chip.addEventListener("click", () => {
      for (const x of document.querySelectorAll("[data-ov-filter]")) x.classList.remove("active");
      chip.classList.add("active");
      ovFilter = chip.dataset.ovFilter;
      renderPodiumGrid();
    });
  }

  // =========================================================
  // TAB 2: FINAL CLASSIFICATION (ALL 167 NOMINEES + LIVE RE-RANK)
  // =========================================================
  const clsCatSel = document.getElementById("cls-category");
  const clsGrpSel = document.getElementById("cls-group");
  const clsSearch = document.getElementById("cls-search");
  const clsMinV = document.getElementById("cls-min-votes");
  const clsTieOnly = document.getElementById("cls-tie-only");
  const clsExclSelf = document.getElementById("cls-excl-self");
  const clsTbody = document.getElementById("cls-tbody");
  const clsSummary = document.getElementById("cls-single-summary");
  let lastClsRows = [];

  const getEffectiveCategory = (catObj, exclSelf) => {
    if (!exclSelf || catObj.selfVoteTotal === 0) return catObj;
    const raw = catObj.items
      .map((it) => ({ ...it, votes: Math.max(0, it.votes - (it.selfVotes || 0)) }))
      .sort((a, b) => b.votes - a.votes || collator.compare(a.choice, b.choice));
    const tot = raw.reduce((s, x) => s + x.votes, 0) || 1;
    const freq = {};
    for (const r of raw) freq[r.votes] = (freq[r.votes] || 0) + 1;
    const p1v = raw[0].votes;
    const p1p = (p1v / tot) * 100;
    let prev = null, curRank = 0, cum = 0;
    const items = raw.map((r, i) => {
      if (r.votes !== prev) curRank = i + 1;
      const pct = (r.votes / tot) * 100;
      cum += r.votes;
      const out = {
        ...r,
        pos: curRank,
        posLabel: freq[r.votes] > 1 ? `${curRank}=` : String(curRank),
        isTie: freq[r.votes] > 1,
        pct: Math.round(pct * 100) / 100,
        pct1: Math.round(pct * 10) / 10,
        gapVotes: r.votes - p1v,
        gapPp: Math.round((pct - p1p) * 10) / 10,
        interval: i === 0 ? 0 : r.votes - prev,
        cumPct: Math.round((cum / tot) * 1000) / 10,
      };
      prev = r.votes;
      return out;
    });
    const hhi = items.reduce((s, x) => s + (x.votes / tot) ** 2, 0);
    return {
      ...catObj,
      totalVotes: tot,
      marginVotes: items[0].votes - (items[1]?.votes ?? 0),
      marginPp: Math.round((items[0].pct1 - (items[1]?.pct1 ?? 0)) * 10) / 10,
      hhi: Math.round(hhi * 10000) / 10000,
      effChoices: Math.round((1 / (hhi || 1)) * 100) / 100,
      items,
    };
  };

  const renderSingleCatSummary = (catObj, exclSelf) => {
    const p1 = catObj.items[0];
    const shown = catObj.items.slice(0, 10);
    const rest = catObj.items.slice(10);
    const chartItems = rest.length
      ? [...shown.map((x) => ({ lbl: shortChoice(x.choice, 28), v: x.votes, pct: x.pct1, pos: x.pos })), { lbl: `Khác (${rest.length} ĐC)`, v: rest.reduce((s, x) => s + x.votes, 0), pct: rest.reduce((s, x) => s + x.pct, 0), pos: 99 }]
      : shown.map((x) => ({ lbl: shortChoice(x.choice, 28), v: x.votes, pct: x.pct1, pos: x.pos }));

    const W = 620, H = Math.max(190, chartItems.length * 28 + 38);
    const ml = 195, mr = 86, mt = 18, mb = 22;
    const pw = W - ml - mr, ph = H - mt - mb;
    const mx = Math.max(...chartItems.map((x) => x.v), 1) * 1.12;
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Biểu đồ phân bố phiếu ${catObj.title}` });
    const rh = ph / chartItems.length;
    const bh = Math.min(rh * 0.65, 20);
    chartItems.forEach((it, i) => {
      const cy = mt + i * rh + (rh - bh) / 2;
      const bw = Math.max((it.v / mx) * pw, it.v === 0 ? 0 : 3);
      const col = it.pos === 1 ? "#b81d00" : it.pos === 2 ? "#f97316" : it.pos === 3 ? "#fdba74" : it.pos === 99 ? "#94a3b8" : "#d6b8aa";
      const tl = svgEl("text", { x: ml - 8, y: cy + bh * 0.72, "text-anchor": "end", "font-size": 11.2, "font-weight": it.pos === 1 ? 700 : 500, fill: "var(--ink)" });
      tl.textContent = it.lbl;
      svg.append(tl);
      svg.append(svgEl("rect", { x: ml, y: cy, width: bw, height: bh, rx: 3, fill: col }));
      const tv = svgEl("text", { x: ml + bw + 6, y: cy + bh * 0.72, "font-size": 11, "font-weight": 700, fill: "var(--ink)" });
      tv.textContent = `${it.v} (${fmtDec(it.pct)}%)`;
      svg.append(tv);
    });

    const noteSelf = exclSelf && catObj.selfVoteTotal > 0 ? " • Đã trừ 7 phiếu tự bầu" : "";
    const meta = el("div", { class: "sc-meta" }, [
      el("span", { class: "pill", text: `Hạng mục #${String(catObj.order).padStart(2, "0")} • ${catObj.groupLabel}${noteSelf}` }),
      el("h2", { text: catObj.title }),
      el("p", { class: "muted-sm", text: catObj.subtitle }),
      el("div", { class: "sc-winner" }, [
        el("div", { class: "pc-win-lbl", text: "Quán quân (P1)" }),
        el("div", { class: "pc-win-name", text: p1.choice }),
        el("div", { class: "pc-win-meta" }, [
          el("strong", { text: `${p1.votes} / ${catObj.totalVotes} phiếu (${fmtDec(p1.pct1)}%)` }),
          ` • Cách P2 +${catObj.marginVotes} (+${fmtDec(catObj.marginPp)}pp)`,
        ]),
      ]),
      el("div", { class: "sc-stats" }, [
        el("div", { class: "sc-stat" }, [el("small", { text: "Tổng phiếu" }), el("strong", { text: `${catObj.totalVotes} (${fmtDec(catObj.participationPct)}%)` })]),
        el("div", { class: "sc-stat" }, [el("small", { text: "Số đề cử (K)" }), el("strong", { text: String(catObj.numChoices) })]),
        el("div", { class: "sc-stat" }, [el("small", { text: "Chỉ số HHI" }), el("strong", { text: fmtDec(catObj.hhi, 3) })]),
        el("div", { class: "sc-stat" }, [el("small", { text: "Lựa chọn hiệu dụng" }), el("strong", { text: fmtDec(catObj.effChoices, 2) })]),
      ]),
    ]);

    clsSummary.replaceChildren(meta, el("div", { class: "svg-chart-wrap" }, [svg]));
    clsSummary.hidden = false;
  };

  const renderClassification = () => {
    const catId = clsCatSel.value;
    const grp = clsGrpSel.value;
    const q = norm(clsSearch.value || globalQuery);
    const minV = Number(clsMinV.value) || 0;
    const tieOnly = clsTieOnly.checked;
    const exclSelf = clsExclSelf.checked;

    const effCats = DATA.categories
      .filter((c) => (catId === "all" || c.id === catId) && (grp === "all" || c.group === grp))
      .map((c) => getEffectiveCategory(c, exclSelf));

    if (catId !== "all" && effCats.length === 1) {
      renderSingleCatSummary(effCats[0], exclSelf);
    } else {
      clsSummary.hidden = true;
    }

    const rows = [];
    for (const c of effCats) {
      const p1Votes = c.items[0]?.votes || 1;
      for (const it of c.items) {
        if (it.votes < minV) continue;
        if (tieOnly && !it.isTie) continue;
        if (q && !norm(`${c.title} ${c.subtitle} ${it.choice}`).includes(q)) continue;
        rows.push({ cat: c, item: it, p1Votes });
      }
    }
    lastClsRows = rows;

    const trs = rows.map(({ cat, item, p1Votes }) => {
      const pcls = item.pos === 1 ? "p1" : item.pos === 2 ? "p2" : item.pos === 3 ? "p3" : "";
      const tags = [];
      if (cat.id === "Admin/Mod of the Year" && item.selfVotes > 0 && !exclSelf) {
        tags.push(el("span", { class: "tag tag-warn", text: `gồm ${item.selfVotes} tự bầu` }));
      }
      if (cat.id === "Admin/Mod of the Year" && item.selfVotes === 0) {
        tags.push(el("span", { class: "tag tag-ok", text: "0 tự bầu" }));
      }
      const goVoters = () => filterBallotsByChoice(cat.id, item.choice);
      const tr = el("tr", { class: item.pos === 1 ? "row-p1" : "", on: { click: goVoters } }, [
        el("th", { class: "col-pos", "data-value": item.pos, scope: "row" }, [
          el("span", { class: `pos-badge ${pcls}`, text: item.posLabel }),
        ]),
        el("td", { "data-label": "Hạng mục", "data-value": cat.title, text: cat.title }),
        el("td", { "data-label": "Đề cử", "data-value": item.choice }, [item.choice, ...tags]),
        el("td", { class: "col-bar", "data-label": "Biểu đồ" }, [
          el("div", { class: "inline-bar", "aria-hidden": "true" }, [
            el("span", { style: `inline-size:${Math.max((item.votes / p1Votes) * 100, item.votes ? 2 : 0)}%` }),
          ]),
        ]),
        el("td", { class: "col-num", "data-label": "Phiếu", "data-value": item.votes }, [el("strong", { text: String(item.votes) })]),
        el("td", { class: "col-num", "data-label": "Tỷ lệ", "data-value": item.pct, text: `${fmtDec(item.pct1)}%` }),
        el("td", { class: "col-num", "data-label": "GAP (P1)", "data-value": item.gapVotes, text: item.gapVotes === 0 ? "WINNER" : `${item.gapVotes} (${fmtDec(item.gapPp)}pp)` }),
        el("td", { class: "col-num", "data-label": "INT", "data-value": item.interval, text: item.interval === 0 && item.pos === 1 ? "—" : String(item.interval) }),
        el("td", { class: "col-act", "data-label": "Cử tri" }, [
          el("button", { type: "button", class: "btn-tiny", text: "Xem", on: { click: (e) => { e.stopPropagation(); goVoters(); } } }),
        ]),
      ]);
      return tr;
    });

    clsTbody.replaceChildren(...trs);
    document.getElementById("cls-empty").hidden = trs.length > 0;
    const poolTotal = effCats.reduce((s, c) => s + c.items.length, 0);
    const exclNote = exclSelf ? " (đã loại 7 phiếu tự bầu Admin/Mod)" : "";
    const minNote = minV > 0 && trs.length < poolTotal && !q && !tieOnly ? ` • đang lọc ≥ ${minV} phiếu` : "";
    document.getElementById("cls-result-count").textContent =
      `Hiển thị ${trs.length} / ${poolTotal} đề cử${exclNote}${minNote}`;
    for (const h of document.querySelectorAll("#cls-table thead th")) h.removeAttribute("aria-sort");
  };

  // =========================================================
  // TAB 3: BALLOT EXPLORER (243 BALLOTS + MULTI-FILTER + DIALOG)
  // =========================================================
  const balSearch = document.getElementById("bal-search");
  const balTier = document.getElementById("bal-tier");
  const balDate = document.getElementById("bal-date");
  const balFlag = document.getElementById("bal-flag");
  const balCat1 = document.getElementById("bal-cat-1");
  const balCh1 = document.getElementById("bal-choice-1");
  const balCat2 = document.getElementById("bal-cat-2");
  const balCh2 = document.getElementById("bal-choice-2");
  const balTbody = document.getElementById("bal-tbody");
  let lastBallots = [];

  const populateChoiceSelect = (catSel, chSel) => {
    const cid = catSel.value;
    if (!cid) {
      chSel.replaceChildren(el("option", { value: "", text: "— Chọn hạng mục trước —" }));
      chSel.disabled = true;
      return;
    }
    const c = catById.get(cid);
    chSel.replaceChildren(
      el("option", { value: "", text: `— Mọi lựa chọn (${c.numChoices}) —` }),
      ...c.items.map((it) => el("option", { value: it.choice, text: `${it.choice} (${it.votes})` }))
    );
    chSel.disabled = false;
  };

  const renderBallots = () => {
    const q = norm(balSearch.value || globalQuery);
    const tier = balTier.value;
    const dateVal = balDate.value;
    const flag = balFlag.value;
    const c1 = balCat1.value, v1 = balCh1.value;
    const c2 = balCat2.value, v2 = balCh2.value;

    const filtered = DATA.ballots.filter((b) => {
      if (tier === "only1" && b.nVoted !== 1) return false;
      if (tier === "full16" && b.nVoted !== 16) return false;
      if ((tier === "casual" || tier === "mid" || tier === "core") && b.tier !== tier) return false;
      if (dateVal === "wave_20_15h" && !b.flags.includes("wave_20_15h")) return false;
      if (dateVal !== "all" && dateVal !== "wave_20_15h" && b.date !== dateVal) return false;
      if (flag !== "all" && !b.flags.includes(flag)) return false;
      if (c1 && !b.answers[c1]) return false;
      if (c1 && v1 && b.answers[c1] !== v1) return false;
      if (c2 && !b.answers[c2]) return false;
      if (c2 && v2 && b.answers[c2] !== v2) return false;
      if (q) {
        const hay = norm(`${b.name} ${b.userId} ${Object.values(b.answers).join(" ")}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    lastBallots = filtered;
    const trs = filtered.map((b) => {
      const ftags = [];
      if (b.flags.includes("self_admin")) ftags.push(el("span", { class: "tag tag-warn", text: "tự bầu" }));
      if (b.flags.includes("intersect")) ftags.push(el("span", { class: "tag tag-warn", text: "giao cắt" }));
      if (b.flags.includes("dup_name")) ftags.push(el("span", { class: "tag tag-info", text: "trùng tên" }));
      const openDlg = () => openBallotDialog(b);
      return el("tr", { on: { click: openDlg } }, [
        el("th", { class: "col-stt", "data-value": b.stt, scope: "row", text: String(b.stt) }),
        el("td", { "data-label": "Tên hiển thị", "data-value": b.name }, [b.name, ...ftags]),
        el("td", { class: "col-num", "data-label": "Số HM", "data-value": b.nVoted }, [el("strong", { text: `${b.nVoted}/16` })]),
        el("td", { "data-label": "DOTY", "data-value": b.answers["Driver Of The Year"] || "", text: b.answers["Driver Of The Year"] || "—" }),
        el("td", { "data-label": "Team", "data-value": b.answers["Team of the Year"] || "", text: b.answers["Team of the Year"] || "—" }),
        el("td", { "data-label": "Race", "data-value": b.answers["Race Of The Year"] || "", text: shortChoice(b.answers["Race Of The Year"] || "—", 28) }),
        el("td", { class: "col-time", "data-label": "Cập nhật", "data-value": b.ts, text: b.ts }),
        el("td", { class: "col-act", "data-label": "Mở" }, [
          el("button", { type: "button", class: "btn-tiny", text: "Chi tiết", on: { click: (e) => { e.stopPropagation(); openDlg(); } } }),
        ]),
      ]);
    });

    balTbody.replaceChildren(...trs);
    document.getElementById("bal-empty").hidden = trs.length > 0;
    document.getElementById("bal-result-count").textContent =
      `Hiển thị ${filtered.length} / ${DATA.meta.totalBallots} lá phiếu (${fmtDec((filtered.length / DATA.meta.totalBallots) * 100)}%)`;

    // Live subset analytics
    const avg = filtered.length ? filtered.reduce((s, b) => s + b.nVoted, 0) / filtered.length : 0;
    const dotyMax = filtered.filter((b) => b.answers["Driver Of The Year"] === "Max Verstappen").length;
    const dotyKimi = filtered.filter((b) => b.answers["Driver Of The Year"] === "Andrea Kimi Antonelli").length;
    document.getElementById("bal-subset-summary").replaceChildren(
      el("span", {}, ["TB hoàn thành: ", el("strong", { text: `${fmtDec(avg, 2)} HM` })]),
      el("span", {}, ["•"]),
      el("span", {}, ["DOTY trong nhóm lọc — Max: ", el("strong", { text: String(dotyMax) }), " vs Kimi: ", el("strong", { text: String(dotyKimi) })])
    );
    for (const h of document.querySelectorAll("#bal-table thead th")) h.removeAttribute("aria-sort");
  };

  // Native <dialog closedby="any"> Ballot Inspector
  const ballotDlg = document.getElementById("ballot-dialog");
  ballotDlg.addEventListener("close", () => { ballotDlg.returnValue = ""; });
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    let pressedOutside = false;
    const isOutside = (e) => {
      const r = ballotDlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    ballotDlg.addEventListener("pointerdown", (e) => { pressedOutside = isOutside(e); });
    ballotDlg.addEventListener("pointerup", (e) => { if (pressedOutside && isOutside(e)) ballotDlg.close(); });
  }

  const openBallotDialog = (b) => {
    document.getElementById("ballot-dialog-title").textContent = `#${b.stt} — ${b.name}`;
    document.getElementById("ballot-dialog-meta").textContent =
      `User ID: ${b.userId} • ${b.nVoted}/16 hạng mục • Cập nhật: ${b.ts} (GMT+7)`;

    const flagRow = document.getElementById("ballot-dialog-flags");
    flagRow.replaceChildren(
      ...b.flags
        .filter((f) => FLAG_LABELS[f])
        .map((f) => el("span", { class: `tag ${FLAG_LABELS[f].cls}`, text: FLAG_LABELS[f].text }))
    );

    const items = DATA.categories.map((c) => {
      const ans = b.answers[c.id];
      return el("div", { class: `ans-item ${ans ? "" : "empty"}` }, [
        el("div", { class: "ans-cat", text: `#${String(c.order).padStart(2, "0")} ${c.title}` }),
        el("div", { class: "ans-val", text: ans || "(Không bầu)" }),
      ]);
    });
    document.getElementById("ballot-dialog-body").replaceChildren(...items);
    ballotDlg.showModal();
  };

  // =========================================================
  // TAB 4: CROSS-TAB & COHORT ANALYZER
  // =========================================================
  const ctRowSel = document.getElementById("ct-row-cat");
  const ctColSel = document.getElementById("ct-col-cat");
  const ctModeSel = document.getElementById("ct-mode");
  const ctLimitSel = document.getElementById("ct-limit");
  const cohortSel = document.getElementById("cohort-cat");

  const renderCrossTab = () => {
    const rCat = ctRowSel.value;
    const cCat = ctColSel.value;
    const mode = ctModeSel.value;
    const lim = Number(ctLimitSel.value);

    const rowChoices = catById.get(rCat).items.slice(0, lim).map((x) => x.choice);
    const colChoices = catById.get(cCat).items.slice(0, lim).map((x) => x.choice);
    const both = DATA.ballots.filter((b) => b.answers[rCat] && b.answers[cCat]);

    const counts = new Map();
    const rowTot = new Map();
    let maxVal = 0;
    for (const r of rowChoices) {
      rowTot.set(r, 0);
      for (const c of colChoices) counts.set(`${r}\t${c}`, 0);
    }
    for (const b of both) {
      const rv = b.answers[rCat], cv = b.answers[cCat];
      if (rowTot.has(rv)) rowTot.set(rv, rowTot.get(rv) + 1);
      const key = `${rv}\t${cv}`;
      if (counts.has(key)) {
        const nv = counts.get(key) + 1;
        counts.set(key, nv);
        if (nv > maxVal) maxVal = nv;
      }
    }

    const theadRow = el("tr", {}, [
      el("th", { scope: "col", text: `${shortChoice(rCat, 22)} ↓  /  ${shortChoice(cCat, 22)} →` }),
      ...colChoices.map((cv) => el("th", { scope: "col", text: shortChoice(cv, 24), title: cv })),
      el("th", { scope: "col", text: "Tổng hàng" }),
    ]);

    const tbodyRows = rowChoices.map((rv) => {
      const rt = rowTot.get(rv) || 0;
      return el("tr", {}, [
        el("th", { scope: "row", text: shortChoice(rv, 30), title: rv }),
        ...colChoices.map((cv) => {
          const n = counts.get(`${rv}\t${cv}`) || 0;
          const pct = rt ? (n / rt) * 100 : 0;
          const intensity = mode === "count" ? (maxVal ? n / maxVal : 0) : pct / 100;
          const alpha = n === 0 ? 0 : 0.12 + intensity * 0.65;
          const txt = n === 0 ? "·" : mode === "count" ? String(n) : `${fmtDec(pct, 0)}%`;
          return el("td", { class: "ct-cell" }, [
            el("button", {
              type: "button",
              class: "ct-btn",
              style: n ? `background: rgba(200, 30, 0, ${alpha.toFixed(2)}); color: ${intensity > 0.56 ? "#fff" : "var(--ink)"};` : "",
              title: `${rv} × ${cv}: ${n} phiếu (${fmtDec(pct)}%)`,
              text: txt,
              on: {
                click: () => {
                  balCat1.value = rCat;
                  populateChoiceSelect(balCat1, balCh1);
                  balCh1.value = rv;
                  balCat2.value = cCat;
                  populateChoiceSelect(balCat2, balCh2);
                  balCh2.value = cv;
                  balSearch.value = "";
                  renderBallots();
                  activateTab(document.getElementById("tab-ballots"), true);
                },
              },
            }),
          ]);
        }),
        el("td", { class: "col-num", text: String(rt) }),
      ]);
    });

    document.getElementById("ct-wrapper").replaceChildren(
      el("table", { class: "ct-table" }, [
        el("caption", { class: "visually-hidden", text: `Ma trận đối chiếu ${rCat} và ${cCat}` }),
        el("thead", {}, [theadRow]),
        el("tbody", {}, tbodyRows),
      ])
    );
    document.getElementById("ct-caption").textContent = `${rCat} × ${cCat}`;
    document.getElementById("ct-stats").textContent = `${both.length} phiếu trả lời đồng thời cả 2 hạng mục (hiển thị Top ${lim} × ${lim})`;
  };

  const renderCohort = () => {
    const cid = cohortSel.value;
    const c = catById.get(cid);
    const tiers = [
      { key: "casual", label: "Phổ thông (1–3 HM)" },
      { key: "mid", label: "Trung bình (4–11 HM)" },
      { key: "core", label: "Cốt lõi (12–16 HM)" },
    ];
    const totals = tiers.map((t) => DATA.ballots.filter((b) => b.tier === t.key && b.answers[cid]).length);
    const top6 = c.items.slice(0, 6).map((x) => x.choice);

    const tbodyRows = top6.map((choice) =>
      el("tr", {}, [
        el("th", { scope: "row", text: shortChoice(choice, 36), title: choice }),
        ...tiers.map((t, i) => {
          const n = DATA.ballots.filter((b) => b.tier === t.key && b.answers[cid] === choice).length;
          const pct = totals[i] ? (n / totals[i]) * 100 : 0;
          return el("td", { class: "col-num", text: `${n} (${fmtDec(pct)}%)` });
        }),
      ])
    );

    document.getElementById("cohort-wrapper").replaceChildren(
      el("table", { class: "ct-table" }, [
        el("thead", {}, [
          el("tr", {}, [
            el("th", { scope: "col", text: "Top 6 lựa chọn" }),
            ...tiers.map((t, i) => el("th", { scope: "col", text: `${t.label} [n=${totals[i]}]` })),
          ]),
        ]),
        el("tbody", {}, tbodyRows),
      ])
    );
  };

  // =========================================================
  // CROSS-TAB NAVIGATION HELPERS
  // =========================================================
  const jumpToCategory = (catId) => {
    clsCatSel.value = catId;
    clsGrpSel.value = "all";
    clsSearch.value = "";
    clsMinV.value = "1";
    clsTieOnly.checked = false;
    renderClassification();
    activateTab(document.getElementById("tab-class"), true);
  };

  const filterBallotsByChoice = (catId, choice) => {
    balCat1.value = catId;
    populateChoiceSelect(balCat1, balCh1);
    balCh1.value = choice;
    balCat2.value = "";
    populateChoiceSelect(balCat2, balCh2);
    balSearch.value = "";
    balTier.value = "all";
    balDate.value = "all";
    balFlag.value = "all";
    renderBallots();
    activateTab(document.getElementById("tab-ballots"), true);
  };

  // =========================================================
  // INIT SELECTS, EVENTS & FIRST RENDER
  // =========================================================
  const initSelects = () => {
    clsCatSel.replaceChildren(
      el("option", { value: "all", text: "Tất cả 16 hạng mục (167 đề cử)" }),
      ...DATA.categories.map((c) => el("option", { value: c.id, text: `#${String(c.order).padStart(2, "0")} ${c.title} (${c.totalVotes})` }))
    );
    const optCats = [el("option", { value: "", text: "— Không lọc —" }), ...DATA.categories.map((c) => el("option", { value: c.id, text: c.title }))];
    balCat1.replaceChildren(...optCats.map((n) => n.cloneNode(true)));
    balCat2.replaceChildren(...optCats.map((n) => n.cloneNode(true)));

    const dateOpts = [
      el("option", { value: "all", text: "Toàn bộ (16/12–22/12)" }),
      el("option", { value: "wave_20_15h", text: "Đỉnh sóng 20/12 (15:00–15:59, 62 phiếu)" }),
      ...DATA.meta.dates.map((d) => {
        const cnt = DATA.ballots.filter((b) => b.date === d).length;
        const [y, m, dd] = d.split("-");
        return el("option", { value: d, text: `${dd}/${m}/${y} (${cnt} phiếu)` });
      }),
    ];
    balDate.replaceChildren(...dateOpts);

    for (const sel of [ctRowSel, ctColSel, cohortSel]) {
      sel.replaceChildren(...DATA.categories.map((c) => el("option", { value: c.id, text: c.title })));
    }
    ctRowSel.value = "Driver Of The Year";
    ctColSel.value = "Team of the Year";
    cohortSel.value = "Driver Of The Year";
  };

  // Global search sync
  document.getElementById("global-search").addEventListener("input", (e) => {
    globalQuery = e.target.value;
    clsSearch.value = globalQuery;
    balSearch.value = globalQuery;
    renderPodiumGrid();
    renderClassification();
    renderBallots();
  });

  // Tab 2 events
  for (const ctrl of [clsCatSel, clsGrpSel, clsSearch, clsMinV, clsTieOnly, clsExclSelf]) {
    ctrl.addEventListener("input", renderClassification);
    ctrl.addEventListener("change", renderClassification);
  }
  document.getElementById("cls-reset").addEventListener("click", () => {
    clsCatSel.value = "all"; clsGrpSel.value = "all"; clsSearch.value = "";
    clsMinV.value = "1"; clsTieOnly.checked = false; clsExclSelf.checked = false;
    globalQuery = ""; document.getElementById("global-search").value = "";
    renderClassification(); renderPodiumGrid();
  });
  document.getElementById("cls-export").addEventListener("click", () => {
    downloadCSV(
      "F1VE_Award_2026_Classification_Filtered.csv",
      ["POS", "Hạng mục", "Đề cử", "Phiếu", "Tỷ lệ (%)", "GAP (Phiếu)", "GAP (pp)", "INT"],
      lastClsRows.map(({ cat, item }) => [item.posLabel, cat.title, item.choice, item.votes, item.pct1, item.gapVotes, item.gapPp, item.interval])
    );
  });

  // Tab 3 events
  balCat1.addEventListener("change", () => { populateChoiceSelect(balCat1, balCh1); renderBallots(); });
  balCat2.addEventListener("change", () => { populateChoiceSelect(balCat2, balCh2); renderBallots(); });
  for (const ctrl of [balSearch, balTier, balDate, balFlag, balCh1, balCh2]) {
    ctrl.addEventListener("input", renderBallots);
    ctrl.addEventListener("change", renderBallots);
  }
  document.getElementById("bal-reset").addEventListener("click", () => {
    balSearch.value = ""; balTier.value = "all"; balDate.value = "all"; balFlag.value = "all";
    balCat1.value = ""; populateChoiceSelect(balCat1, balCh1);
    balCat2.value = ""; populateChoiceSelect(balCat2, balCh2);
    globalQuery = ""; document.getElementById("global-search").value = "";
    renderBallots(); renderPodiumGrid();
  });
  document.getElementById("bal-export").addEventListener("click", () => {
    downloadCSV(
      "F1VE_Award_2026_Ballots_Filtered.csv",
      ["STT", "User ID", "Tên Hiển Thị", "Số HM", "Tầng", "Cập nhật (GMT+7)", ...DATA.categories.map((c) => c.title)],
      lastBallots.map((b) => [b.stt, b.userId, b.name, b.nVoted, b.tier, b.ts, ...DATA.categories.map((c) => b.answers[c.id] || "")])
    );
  });

  // Tab 4 events
  for (const ctrl of [ctRowSel, ctColSel, ctModeSel, ctLimitSel]) {
    ctrl.addEventListener("change", renderCrossTab);
  }
  for (const btn of document.querySelectorAll("[data-ct-preset]")) {
    btn.addEventListener("click", () => {
      const [r, c] = btn.dataset.ctPreset.split("|");
      ctRowSel.value = r; ctColSel.value = c;
      renderCrossTab();
    });
  }
  cohortSel.addEventListener("change", renderCohort);

  // Wire sortable tables
  wireSortableTable(document.getElementById("cls-table"), "Bảng xếp hạng");
  wireSortableTable(document.getElementById("bal-table"), "Danh sách phiếu bầu");

  // Initial render
  initSelects();
  renderMeta();
  renderOverviewChart();
  renderPodiumGrid();
  renderClassification();
  renderBallots();
  renderCrossTab();
  renderCohort();
})();
