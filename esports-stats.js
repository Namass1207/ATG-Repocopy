/* ==================== ATG ESPORTS DEEP ANALYTICS MODULE ====================
 * Powers:
 *  - Stat theo Đội (team-stat): 9 KPIs, 6-axis SVG Spider Radar Chart,
 *    Head-to-Head opponent analysis, tournament/side/lane/pick/ban/target-ban tables.
 *  - Stat theo Tướng (hero-stat): 5 adaptive KPIs, Lane breakdown,
 *    Opponent Hero Matchup + Recommended Matches, Synergy/Counter/Team tables,
 *    and Same-Lane Matchups.
 *  - Full-table "Xem tất cả (N)" sortable modal for every preview table.
 */
(function () {
  const LANE_KEYS = ["DSL", "Rừng", "Mid", "AD", "SP"];
  const LANE_LABELS_VI = ["Đường Tà Thần (DSL)", "Rừng", "Đường Giữa (Mid)", "Xạ Thủ (AD)", "Trợ Thủ (SP)"];
  const LANE_LABELS_EN = ["Dark Slayer (DSL)", "Jungle", "Mid Lane", "Abyssal Dragon (AD)", "Support (SP)"];

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const fmtDur = (sec) => {
    if (!sec || !isFinite(sec)) return "—";
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  };
  const pct = (num, den, dec = 1) => (den ? ((num / den) * 100).toFixed(dec) + "%" : "—");
  const wrCls = (wr) => (wr >= 55 ? "wr-hi" : wr >= 47 ? "wr-mid" : "wr-lo");
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const normText = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase();

  /* ---------- Reusable Searchable Combobox (Hero / Team) ---------- */
  function mountSearchCombo(container, opts) {
    const { items, value, placeholder, allowClear, clearLabel, isActive, onSelect, emptyText } = opts;
    const selected = items.find((it) => String(it.value) === String(value));
    const displayVal = selected ? selected.label : "";

    container.innerHTML = `
      <div class="es-combo">
        <div class="es-combo__box">
          <span class="es-combo__ico" aria-hidden="true">🔍</span>
          <input type="text" class="es-combo__inp${isActive ? " is-active" : ""}" value="${esc(displayVal)}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false">
          ${allowClear && value !== "ALL" ? `<button type="button" class="es-combo__clr" title="${esc(clearLabel || "Clear")}">✕</button>` : ""}
        </div>
        <div class="es-combo__menu hidden"></div>
      </div>
    `;

    const inp = container.querySelector(".es-combo__inp");
    const menu = container.querySelector(".es-combo__menu");
    const clr = container.querySelector(".es-combo__clr");
    let hlIdx = -1;
    let currentList = [];

    function renderMenu(query) {
      const nq = normText(query.trim());
      currentList = nq
        ? items.filter((it) => normText(it.search || it.label).includes(nq))
        : items;
      if (allowClear && (!nq || normText(clearLabel).includes(nq))) {
        currentList = [{ value: "ALL", label: clearLabel, sub: "", iconHtml: "" }, ...currentList];
      }
      hlIdx = currentList.length ? 0 : -1;

      if (!currentList.length) {
        menu.innerHTML = `<div class="es-combo__empty">${esc(emptyText || "Không tìm thấy kết quả")}</div>`;
      } else {
        menu.innerHTML = currentList
          .slice(0, 40)
          .map(
            (it, idx) => `
            <div class="es-combo__opt${String(it.value) === String(value) ? " is-sel" : ""}${idx === hlIdx ? " is-hl" : ""}" data-cidx="${idx}">
              <div class="es-combo__opt-l">${it.iconHtml || ""}<span>${esc(it.label)}</span></div>
              ${it.sub ? `<span class="es-combo__opt-r">${esc(it.sub)}</span>` : ""}
            </div>`
          )
          .join("");
      }
      menu.classList.remove("hidden");
    }

    function pick(it) {
      if (!it) return;
      menu.classList.add("hidden");
      onSelect(it.value);
    }

    inp.addEventListener("focus", () => {
      inp.select();
      renderMenu("");
    });
    inp.addEventListener("input", () => renderMenu(inp.value));
    inp.addEventListener("keydown", (e) => {
      if (menu.classList.contains("hidden")) return;
      const max = Math.min(currentList.length, 40) - 1;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        hlIdx = hlIdx < max ? hlIdx + 1 : 0;
        updateHl();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        hlIdx = hlIdx > 0 ? hlIdx - 1 : max;
        updateHl();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (hlIdx >= 0 && currentList[hlIdx]) pick(currentList[hlIdx]);
      } else if (e.key === "Escape") {
        menu.classList.add("hidden");
        inp.value = displayVal;
        inp.blur();
      }
    });
    inp.addEventListener("blur", () => {
      setTimeout(() => {
        menu.classList.add("hidden");
        inp.value = displayVal;
      }, 140);
    });

    function updateHl() {
      menu.querySelectorAll(".es-combo__opt").forEach((el, idx) => {
        el.classList.toggle("is-hl", idx === hlIdx);
        if (idx === hlIdx) el.scrollIntoView({ block: "nearest" });
      });
    }

    menu.addEventListener("mousedown", (e) => {
      const optEl = e.target.closest(".es-combo__opt");
      if (!optEl) return;
      e.preventDefault();
      pick(currentList[Number(optEl.dataset.cidx)]);
    });

    if (clr) {
      clr.addEventListener("mousedown", (e) => {
        e.preventDefault();
        onSelect("ALL");
      });
    }
  }

  /* ---------- Full-table Sortable Modal ("Xem tất cả (N)") ---------- */
  function openFullTableModal(title, columns, rows, defaultSortIdx = 1, defaultDir = "desc") {
    const modal = document.getElementById("esModal");
    document.getElementById("esModalTitle").textContent = title;
    const body = document.getElementById("esModalBody");
    let sortIdx = defaultSortIdx;
    let sortDir = defaultDir;
    let q = "";

    function draw() {
      const filtered = q
        ? rows.filter((r) => (r._search || "").toLowerCase().includes(q.toLowerCase()))
        : rows;
      const sorted = [...filtered].sort((a, b) => {
        const va = a.sortVals[sortIdx] ?? 0;
        const vb = b.sortVals[sortIdx] ?? 0;
        if (typeof va === "string" || typeof vb === "string") {
          return sortDir === "asc" ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
        }
        return sortDir === "asc" ? va - vb : vb - va;
      });

      body.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap">
          <input id="esFullTblQ" class="search" style="max-width:280px;margin:0" type="search" value="${esc(q)}" placeholder="Lọc nhanh...">
          <span style="font-size:12px;color:var(--muted);font-weight:700">${sorted.length} / ${rows.length} dòng</span>
        </div>
        <div class="es-table-wrap" style="max-height:62vh;overflow-y:auto">
          <table class="es-table es-stat-tbl">
            <thead>
              <tr>
                ${columns
                  .map(
                    (c, i) =>
                      `<th class="sortable${i === sortIdx ? " is-sorted" : ""}" data-sidx="${i}">${esc(c)}${
                        i === sortIdx ? (sortDir === "desc" ? " ↓" : " ↑") : ""
                      }</th>`
                  )
                  .join("")}
              </tr>
            </thead>
            <tbody>
              ${sorted.map((r) => `<tr>${r.cells.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}
            </tbody>
          </table>
        </div>
      `;

      const inp = document.getElementById("esFullTblQ");
      inp.focus();
      inp.setSelectionRange(q.length, q.length);
      inp.addEventListener("input", (e) => {
        q = e.target.value;
        draw();
      });
      body.querySelectorAll("th.sortable").forEach((th) =>
        th.addEventListener("click", () => {
          const idx = Number(th.dataset.sidx);
          if (sortIdx === idx) sortDir = sortDir === "desc" ? "asc" : "desc";
          else {
            sortIdx = idx;
            sortDir = "desc";
          }
          draw();
        })
      );
    }

    draw();
    modal.classList.remove("hidden");
  }

  /* ---------- Preview Table Box Builder ---------- */
  function buildTableBox(id, title, columns, rows, en, emptyText) {
    const preview = rows.slice(0, 5);
    const hasMore = rows.length > 5;
    return `
      <div class="es-stat-box" data-boxid="${esc(id)}">
        <div class="es-stat-box__head">
          <h4>${esc(title)}</h4>
          ${
            hasMore
              ? `<button type="button" class="es-act-btn es-see-all" data-boxid="${esc(id)}">${
                  en ? `View all (${rows.length})` : `Xem tất cả (${rows.length})`
                }</button>`
              : `<span class="es-stat-box__cnt">${rows.length}</span>`
          }
        </div>
        ${
          preview.length
            ? `<div class="es-table-wrap">
                <table class="es-table es-stat-tbl">
                  <thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
                  <tbody>${preview.map((r) => `<tr>${r.cells.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>
                </table>
              </div>`
            : `<div class="es-empty-mini">${esc(emptyText || (en ? "No data in current scope." : "Chưa có dữ liệu trong phạm vi lọc."))}</div>`
        }
      </div>
    `;
  }

  /* ---------- 6-Axis Radar Chart (Team Power Profile) ---------- */
  function computeAllTeamProfiles(ctx, fGames) {
    const { esports, eloResult } = ctx;
    // Top 40 meta heroes by Presence in fGames
    const heroPres = new Map();
    for (const g of fGames) {
      const seen = new Set([...(g.bp || []), ...(g.rp || []), ...(g.bb || []), ...(g.rb || [])]);
      seen.forEach((h) => {
        if (h) heroPres.set(h, (heroPres.get(h) || 0) + 1);
      });
    }
    const top40 = new Set(
      [...heroPres.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 40)
        .map(([h]) => h)
    );

    const rawByTeam = new Map();
    for (const tm of esports.teams) {
      rawByTeam.set(tm.id, {
        team: tm,
        games: 0,
        wins: 0,
        blueG: 0,
        blueW: 0,
        redG: 0,
        redW: 0,
        winDurSum: 0,
        winDurCnt: 0,
        heroCounts: {},
        metaPicks: 0,
        totalPicks: 0,
        elo: eloResult?.scores?.[tm.code] ?? 1200,
      });
    }

    for (const g of fGames) {
      const b = rawByTeam.get(g.bt);
      if (b) {
        const w = g.wt === g.bt;
        b.games++;
        b.blueG++;
        if (w) {
          b.wins++;
          b.blueW++;
          if (g.dur > 0) {
            b.winDurSum += g.dur;
            b.winDurCnt++;
          }
        }
        (g.bp || []).forEach((h) => {
          if (!h) return;
          b.heroCounts[h] = (b.heroCounts[h] || 0) + 1;
          b.totalPicks++;
          if (top40.has(h)) b.metaPicks++;
        });
      }
      const r = rawByTeam.get(g.rt);
      if (r) {
        const w = g.wt === g.rt;
        r.games++;
        r.redG++;
        if (w) {
          r.wins++;
          r.redW++;
          if (g.dur > 0) {
            r.winDurSum += g.dur;
            r.winDurCnt++;
          }
        }
        (g.rp || []).forEach((h) => {
          if (!h) return;
          r.heroCounts[h] = (r.heroCounts[h] || 0) + 1;
          r.totalPicks++;
          if (top40.has(h)) r.metaPicks++;
        });
      }
    }

    const active = [...rawByTeam.values()].filter((x) => x.games > 0);
    if (!active.length) return { byId: new Map(), avg: null };

    // Extract raw 6 metrics
    const metrics = active.map((x) => {
      const wr = (x.wins / x.games) * 100;
      const thresh = Math.max(3, Math.ceil(x.games * 0.05));
      const pool = Object.values(x.heroCounts).filter((c) => c >= thresh).length;
      const bWr = x.blueG ? (x.blueW / x.blueG) * 100 : wr;
      const rWr = x.redG ? (x.redW / x.redG) * 100 : wr;
      const sideGap = Math.abs(bWr - rWr); // lower is better
      const metaPct = x.totalPicks ? (x.metaPicks / x.totalPicks) * 100 : 0;
      const winDur = x.winDurCnt ? x.winDurSum / x.winDurCnt : 960; // lower is better
      return { id: x.team.id, elo: x.elo, wr, pool, sideGap, metaPct, winDur, bWr, rWr, thresh };
    });

    const minMax = (arr) => [Math.min(...arr), Math.max(...arr)];
    const norm = (val, lo, hi, invert = false) => {
      if (hi - lo < 1e-6) return 50;
      const t = (val - lo) / (hi - lo);
      return clamp((invert ? 1 - t : t) * 80 + 20, 15, 100);
    };

    const [eloLo, eloHi] = minMax(metrics.map((m) => m.elo));
    const [wrLo, wrHi] = minMax(metrics.map((m) => m.wr));
    const [poolLo, poolHi] = minMax(metrics.map((m) => m.pool));
    const [gapLo, gapHi] = minMax(metrics.map((m) => m.sideGap));
    const [metaLo, metaHi] = minMax(metrics.map((m) => m.metaPct));
    const [durLo, durHi] = minMax(metrics.map((m) => m.winDur));

    const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
    const avgRaw = {
      elo: mean(metrics.map((m) => m.elo)),
      wr: mean(metrics.map((m) => m.wr)),
      pool: mean(metrics.map((m) => m.pool)),
      sideGap: mean(metrics.map((m) => m.sideGap)),
      metaPct: mean(metrics.map((m) => m.metaPct)),
      winDur: mean(metrics.map((m) => m.winDur)),
    };
    const avgScores = [
      norm(avgRaw.elo, eloLo, eloHi),
      norm(avgRaw.wr, wrLo, wrHi),
      norm(avgRaw.pool, poolLo, poolHi),
      norm(avgRaw.sideGap, gapLo, gapHi, true),
      norm(avgRaw.metaPct, metaLo, metaHi),
      norm(avgRaw.winDur, durLo, durHi, true),
    ];

    const byId = new Map();
    for (const m of metrics) {
      const scores = [
        norm(m.elo, eloLo, eloHi),
        norm(m.wr, wrLo, wrHi),
        norm(m.pool, poolLo, poolHi),
        norm(m.sideGap, gapLo, gapHi, true),
        norm(m.metaPct, metaLo, metaHi),
        norm(m.winDur, durLo, durHi, true),
      ];
      byId.set(m.id, {
        raw: m,
        scores,
        avgStat: mean(scores),
      });
    }
    return { byId, avg: { raw: avgRaw, scores: avgScores, avgStat: mean(avgScores) }, count: active.length };
  }

  function renderRadarSvg(teamScores, avgScores, labels, focusIdx) {
    const cx = 165, cy = 152, R = 104;
    const angleOf = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / 6;
    const pt = (i, frac) => [cx + R * frac * Math.cos(angleOf(i)), cy + R * frac * Math.sin(angleOf(i))];
    const polyPts = (scores) =>
      scores.map((s, i) => pt(i, clamp(s / 100, 0.08, 1)).map((n) => n.toFixed(1)).join(",")).join(" ");

    const rings = [0.25, 0.5, 0.75, 1].map(
      (f) => `<polygon points="${[0, 1, 2, 3, 4, 5].map((i) => pt(i, f).map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="#2d2d2d" stroke-width="1"/>`
    );
    const axes = [0, 1, 2, 3, 4, 5].map((i) => {
      const [x, y] = pt(i, 1);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#2d2d2d" stroke-width="1"/>`;
    });
    const labelEls = labels.map((lbl, i) => {
      const [x, y] = pt(i, 1.24);
      const anchor = Math.abs(x - cx) < 12 ? "middle" : x > cx ? "start" : "end";
      const isF = i === focusIdx;
      return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}" fill="${
        isF ? "#FFE15A" : "#D8C7A0"
      }" font-size="${isF ? "11.5" : "10.5"}" font-weight="${isF ? "900" : "700"}">${esc(lbl)}</text>`;
    });
    const dots = teamScores.map((s, i) => {
      const [x, y] = pt(i, clamp(s / 100, 0.08, 1));
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === focusIdx ? 5 : 3.5}" fill="#FFE15A" stroke="#151515" stroke-width="1.5"/>`;
    });

    return `
      <svg viewBox="0 0 330 304" class="es-radar-svg" role="img" aria-label="Team Power Radar">
        ${rings.join("")}
        ${axes.join("")}
        <polygon points="${polyPts(avgScores)}" fill="rgba(216,199,160,0.10)" stroke="#D8C7A0" stroke-width="1.5" stroke-dasharray="4 3"/>
        <polygon points="${polyPts(teamScores)}" fill="rgba(255,225,90,0.22)" stroke="#FFE15A" stroke-width="2.2"/>
        ${dots.join("")}
        ${labelEls.join("")}
      </svg>
    `;
  }

  /* ==================== 1. TEAM STAT VIEW ==================== */
  function renderTeamStatView(ctx, fMatches, fGames) {
    const { esports, eloResult, state, isEn, hName, hImg, teamLogoHtml, leagueLogoHtml, onJumpHeroStat } = ctx;
    const en = isEn();
    const main = document.getElementById("esMain");

    // Teams sorted by games desc then Elo desc
    const teamGamesCnt = {};
    for (const g of fGames) {
      teamGamesCnt[g.bt] = (teamGamesCnt[g.bt] || 0) + 1;
      teamGamesCnt[g.rt] = (teamGamesCnt[g.rt] || 0) + 1;
    }
    const teamsSorted = [...esports.teams]
      .filter((t) => (teamGamesCnt[t.id] || 0) > 0)
      .sort((a, b) => (eloResult?.scores?.[b.code] ?? 1200) - (eloResult?.scores?.[a.code] ?? 1200));

    if (!teamsSorted.length) {
      main.innerHTML = `<div class="es-empty-mini">${en ? "No team data in current tournament filter." : "Không có dữ liệu đội tuyển trong bộ lọc giải đấu hiện tại."}</div>`;
      return;
    }

    if (!state.statTeamId || !teamsSorted.some((t) => t.id === state.statTeamId)) {
      state.statTeamId = teamsSorted[0].id;
    }
    if (state.statOppTeamId && (state.statOppTeamId === state.statTeamId || !teamsSorted.some((t) => t.id === state.statOppTeamId))) {
      state.statOppTeamId = "ALL";
    }
    if (state.statTeamLane === undefined) state.statTeamLane = "ALL";
    if (state.radarFocus === undefined) state.radarFocus = 0;

    const team = teamsSorted.find((t) => t.id === state.statTeamId);
    const oppTeam = state.statOppTeamId !== "ALL" ? teamsSorted.find((t) => t.id === state.statOppTeamId) : null;
    const matchMap = Object.fromEntries(esports.matches.map((m) => [m.id, m]));
    const tournMap = Object.fromEntries(esports.tournaments.map((t) => [t.id, t]));

    // Filter games involving this team
    const tGames = fGames.filter((g) => g.bt === team.id || g.rt === team.id);
    const tMatches = fMatches.filter((m) => m.t1 === team.code || m.t2 === team.code);
    let mW = 0, mL = 0;
    for (const m of tMatches) {
      if (m.t1 === team.code) {
        if (m.s1 > m.s2) mW++;
        else if (m.s2 > m.s1) mL++;
      } else {
        if (m.s2 > m.s1) mW++;
        else if (m.s1 > m.s2) mL++;
      }
    }

    let wins = 0, blueG = 0, blueW = 0, redG = 0, redW = 0, durSum = 0, durCnt = 0;
    const byTourn = {};
    const teamPicks = {}; // hero -> {p, w, durSum, durCnt, lanes:[5]}
    const teamBans = {};  // hero -> {b, blue, red}
    const targetBans = {}; // hero -> {b, teamW}
    const oppPicks = {}; // hero -> {p, teamW}

    for (const g of tGames) {
      const isBlue = g.bt === team.id;
      const won = g.wt === team.id;
      if (won) wins++;
      if (isBlue) {
        blueG++;
        if (won) blueW++;
      } else {
        redG++;
        if (won) redW++;
      }
      if (g.dur > 0) {
        durSum += g.dur;
        durCnt++;
      }

      const m = matchMap[g.mid];
      const tid = m?.tid;
      if (tid) {
        if (!byTourn[tid]) byTourn[tid] = { tid, g: 0, w: 0, durSum: 0, durCnt: 0 };
        byTourn[tid].g++;
        if (won) byTourn[tid].w++;
        if (g.dur > 0) {
          byTourn[tid].durSum += g.dur;
          byTourn[tid].durCnt++;
        }
      }

      const myP = isBlue ? g.bp || [] : g.rp || [];
      const enP = isBlue ? g.rp || [] : g.bp || [];
      const myB = isBlue ? g.bb || [] : g.rb || [];
      const enB = isBlue ? g.rb || [] : g.bb || [];

      myP.forEach((h, idx) => {
        if (!h) return;
        if (!teamPicks[h]) teamPicks[h] = { p: 0, w: 0, durSum: 0, durCnt: 0, lanes: [0, 0, 0, 0, 0], laneW: [0, 0, 0, 0, 0] };
        teamPicks[h].p++;
        if (won) teamPicks[h].w++;
        if (idx >= 0 && idx < 5) {
          teamPicks[h].lanes[idx]++;
          if (won) teamPicks[h].laneW[idx]++;
        }
        if (g.dur > 0) {
          teamPicks[h].durSum += g.dur;
          teamPicks[h].durCnt++;
        }
      });

      new Set(myB.filter(Boolean)).forEach((h) => {
        if (!teamBans[h]) teamBans[h] = { b: 0, blue: 0, red: 0 };
        teamBans[h].b++;
        if (isBlue) teamBans[h].blue++;
        else teamBans[h].red++;
      });

      new Set(enB.filter(Boolean)).forEach((h) => {
        if (!targetBans[h]) targetBans[h] = { b: 0, w: 0 };
        targetBans[h].b++;
        if (won) targetBans[h].w++;
      });

      enP.forEach((h) => {
        if (!h) return;
        if (!oppPicks[h]) oppPicks[h] = { p: 0, w: 0 };
        oppPicks[h].p++;
        if (won) oppPicks[h].w++;
      });
    }

    const totalG = tGames.length;
    const losses = totalG - wins;
    const wrVal = totalG ? (wins / totalG) * 100 : 0;
    const eloScore = eloResult?.scores?.[team.code] ?? 1200;
    const eloDelta = eloResult?.lastDelta?.[team.code] ?? 0;

    // 6-Axis Radar Profile
    const profiles = computeAllTeamProfiles(ctx, fGames);
    const tProf = profiles.byId.get(team.id);
    const avgProf = profiles.avg;
    const radarLabels = en
      ? ["Elo", "Winrate", "Hero Pool", "Side Balance", "Meta Sync", "Closing Speed"]
      : ["Elo", "Tỷ lệ thắng", "Bể tướng", "Cân bằng Side", "Bám Meta", "Kết liễu"];

    const metricCards = tProf && avgProf
      ? [
          {
            label: radarLabels[0],
            score: tProf.scores[0],
            avgScore: avgProf.scores[0],
            rawTxt: eloScore.toFixed(2),
            avgTxt: avgProf.raw.elo.toFixed(1),
            diffTxt: `${eloScore - avgProf.raw.elo >= 0 ? "+" : ""}${(eloScore - avgProf.raw.elo).toFixed(1)}`,
          },
          {
            label: radarLabels[1],
            score: tProf.scores[1],
            avgScore: avgProf.scores[1],
            rawTxt: `${tProf.raw.wr.toFixed(1)}%`,
            avgTxt: `${avgProf.raw.wr.toFixed(1)}%`,
            diffTxt: `${tProf.raw.wr - avgProf.raw.wr >= 0 ? "+" : ""}${(tProf.raw.wr - avgProf.raw.wr).toFixed(1)}pp`,
          },
          {
            label: radarLabels[2],
            score: tProf.scores[2],
            avgScore: avgProf.scores[2],
            rawTxt: `${tProf.raw.pool} ${en ? "heroes" : "tướng"}`,
            avgTxt: `${avgProf.raw.pool.toFixed(1)}`,
            diffTxt: `>= ${tProf.raw.thresh} ${en ? "G" : "ván"}`,
          },
          {
            label: radarLabels[3],
            score: tProf.scores[3],
            avgScore: avgProf.scores[3],
            rawTxt: `Δ ${tProf.raw.sideGap.toFixed(1)}pp`,
            avgTxt: `Δ ${avgProf.raw.sideGap.toFixed(1)}pp`,
            diffTxt: `${tProf.raw.bWr.toFixed(0)}% / ${tProf.raw.rWr.toFixed(0)}%`,
          },
          {
            label: radarLabels[4],
            score: tProf.scores[4],
            avgScore: avgProf.scores[4],
            rawTxt: `${tProf.raw.metaPct.toFixed(1)}%`,
            avgTxt: `${avgProf.raw.metaPct.toFixed(1)}%`,
            diffTxt: `Top 40 Meta`,
          },
          {
            label: radarLabels[5],
            score: tProf.scores[5],
            avgScore: avgProf.scores[5],
            rawTxt: fmtDur(tProf.raw.winDur),
            avgTxt: fmtDur(avgProf.raw.winDur),
            diffTxt: en ? "Avg Win Dur" : "TB ván thắng",
          },
        ]
      : [];

    const heroCell = (slug) =>
      `<div class="es-mini-left es-jump-hero" data-hslug="${esc(slug)}" style="cursor:pointer" title="${en ? "Open Hero Stat" : "Xem Stat tướng này"}"><img src="${hImg(slug)}" alt=""><span>${esc(hName(slug))}</span></div>`;

    // Store all full tables for modal lookup
    const modalRegistry = {};

    // 1. Tournament Breakdown
    const tournRows = Object.values(byTourn)
      .sort((a, b) => b.g - a.g)
      .map((x) => {
        const trObj = tournMap[x.tid];
        const tn = trObj?.name || `#${x.tid}`;
        const wr = x.g ? (x.w / x.g) * 100 : 0;
        const ad = x.durCnt ? x.durSum / x.durCnt : 0;
        return {
          _search: tn,
          sortVals: [tn, x.g, x.w, wr, ad],
          cells: [
            `<span style="display:inline-flex;align-items:center;gap:6px">${leagueLogoHtml(trObj)}<b>${esc(tn)}</b></span>`,
            x.g,
            `${x.w}W - ${x.g - x.w}L`,
            `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`,
            fmtDur(ad),
          ],
        };
      });
    modalRegistry["tourn"] = {
      title: `${team.name} — ${en ? "By Tournament" : "Hiệu suất theo giải đấu"}`,
      cols: [en ? "Tournament" : "Giải đấu", en ? "Games" : "Số ván", "W / L", "WR", en ? "Avg Dur" : "TG TB"],
      rows: tournRows,
    };

    // 2. Side Breakdown
    const bDur = tGames.filter((g) => g.bt === team.id && g.dur > 0);
    const rDur = tGames.filter((g) => g.rt === team.id && g.dur > 0);
    const bAvgD = bDur.length ? bDur.reduce((s, g) => s + g.dur, 0) / bDur.length : 0;
    const rAvgD = rDur.length ? rDur.reduce((s, g) => s + g.dur, 0) / rDur.length : 0;
    const bWr = blueG ? (blueW / blueG) * 100 : 0;
    const rWr = redG ? (redW / redG) * 100 : 0;
    const sideRows = [
      {
        _search: "blue xanh",
        sortVals: ["Blue", blueG, blueW, bWr, bAvgD],
        cells: [`<span class="side-blue">${en ? "Blue Side" : "Bên Xanh"}</span>`, blueG, `${blueW}W - ${blueG - blueW}L`, `<span class="${wrCls(bWr)}">${bWr.toFixed(1)}%</span>`, fmtDur(bAvgD)],
      },
      {
        _search: "red do",
        sortVals: ["Red", redG, redW, rWr, rAvgD],
        cells: [`<span class="side-red">${en ? "Red Side" : "Bên Đỏ"}</span>`, redG, `${redW}W - ${redG - redW}L`, `<span class="${wrCls(rWr)}">${rWr.toFixed(1)}%</span>`, fmtDur(rAvgD)],
      },
    ];

    // 3. Most Picked Heroes (with Lane filter!)
    const laneIdxFilter = state.statTeamLane === "ALL" ? -1 : LANE_KEYS.indexOf(state.statTeamLane);
    const pickRows = Object.entries(teamPicks)
      .map(([slug, v]) => {
        const p = laneIdxFilter >= 0 ? v.lanes[laneIdxFilter] : v.p;
        const w = laneIdxFilter >= 0 ? v.laneW[laneIdxFilter] : v.w;
        return { slug, p, w, ad: v.durCnt ? v.durSum / v.durCnt : 0 };
      })
      .filter((x) => x.p > 0)
      .sort((a, b) => b.p - a.p || b.w - a.w)
      .map((x) => {
        const wr = (x.w / x.p) * 100;
        const pr = totalG ? (x.p / totalG) * 100 : 0;
        return {
          _search: hName(x.slug),
          sortVals: [hName(x.slug), x.p, x.w, wr, pr, x.ad],
          cells: [heroCell(x.slug), `<b>${x.p}</b>`, `${x.w}W-${x.p - x.w}L`, `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`, `${pr.toFixed(1)}%`, fmtDur(x.ad)],
        };
      });
    modalRegistry["picks"] = {
      title: `${team.name} — ${en ? "Most Picked Heroes" : "Tướng đội chọn nhiều nhất"}${state.statTeamLane !== "ALL" ? ` (${state.statTeamLane})` : ""}`,
      cols: [en ? "Hero" : "Tướng", en ? "Picks" : "Chọn", "W / L", "WR", "Pick %", en ? "Avg Dur" : "TG TB"],
      rows: pickRows,
    };

    // 4. Most Banned by Team
    const banRows = Object.entries(teamBans)
      .sort((a, b) => b[1].b - a[1].b)
      .map(([slug, v]) => {
        const br = totalG ? (v.b / totalG) * 100 : 0;
        return {
          _search: hName(slug),
          sortVals: [hName(slug), v.b, br, v.blue, v.red],
          cells: [heroCell(slug), `<b>${v.b}</b>`, `${br.toFixed(1)}%`, `<span class="side-blue">${v.blue}</span>`, `<span class="side-red">${v.red}</span>`],
        };
      });
    modalRegistry["bans"] = {
      title: `${team.name} — ${en ? "Most Banned Heroes" : "Tướng đội cấm nhiều nhất"}`,
      cols: [en ? "Hero" : "Tướng", en ? "Bans" : "Cấm", "Ban %", en ? "Blue" : "Xanh", en ? "Red" : "Đỏ"],
      rows: banRows,
    };

    // 5. Target Banned Against Team
    const tbanRows = Object.entries(targetBans)
      .sort((a, b) => b[1].b - a[1].b)
      .map(([slug, v]) => {
        const br = totalG ? (v.b / totalG) * 100 : 0;
        const wr = (v.w / v.b) * 100;
        return {
          _search: hName(slug),
          sortVals: [hName(slug), v.b, br, wr],
          cells: [heroCell(slug), `<b>${v.b}</b>`, `${br.toFixed(1)}%`, `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`],
        };
      });
    modalRegistry["tbans"] = {
      title: `${team.name} — ${en ? "Most Target-Banned Against" : "Tướng bị đối thủ cấm nhiều nhất"}`,
      cols: [en ? "Hero" : "Tướng", en ? "Banned" : "Bị cấm", "Target %", en ? "Team WR" : "WR khi bị cấm"],
      rows: tbanRows,
    };

    // 6. Opponents' Most Picked Against Team
    const oppPickRows = Object.entries(oppPicks)
      .sort((a, b) => b[1].p - a[1].p)
      .map(([slug, v]) => {
        const fr = totalG ? (v.p / totalG) * 100 : 0;
        const wr = (v.w / v.p) * 100;
        return {
          _search: hName(slug),
          sortVals: [hName(slug), v.p, fr, wr],
          cells: [heroCell(slug), `<b>${v.p}</b>`, `${fr.toFixed(1)}%`, `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`],
        };
      });
    modalRegistry["opppicks"] = {
      title: `${team.name} — ${en ? "Opponent Most Picked Against" : "Tướng đối thủ pick nhiều nhất khi gặp"}`,
      cols: [en ? "Hero" : "Tướng", en ? "Faced" : "Gặp", en ? "Rate" : "Tần suất", en ? "Team WR" : "WR đội khi gặp"],
      rows: oppPickRows,
    };

    // Conditional Head-to-Head Section
    let h2hHtml = "";
    if (oppTeam) {
      const hGames = tGames.filter((g) => g.bt === oppTeam.id || g.rt === oppTeam.id);
      let hW = 0, hBG = 0, hBW = 0, hRG = 0, hRW = 0, hDS = 0, hDC = 0;
      const hMyP = {}, hEnP = {}, hMyB = {}, hEnB = {};
      for (const g of hGames) {
        const isBlue = g.bt === team.id;
        const won = g.wt === team.id;
        if (won) hW++;
        if (isBlue) { hBG++; if (won) hBW++; } else { hRG++; if (won) hRW++; }
        if (g.dur > 0) { hDS += g.dur; hDC++; }
        (isBlue ? g.bp || [] : g.rp || []).forEach((h) => {
          if (!h) return;
          if (!hMyP[h]) hMyP[h] = { p: 0, w: 0 };
          hMyP[h].p++; if (won) hMyP[h].w++;
        });
        (isBlue ? g.rp || [] : g.bp || []).forEach((h) => {
          if (!h) return;
          if (!hEnP[h]) hEnP[h] = { p: 0, w: 0 };
          hEnP[h].p++; if (won) hEnP[h].w++;
        });
        new Set((isBlue ? g.bb || [] : g.rb || []).filter(Boolean)).forEach((h) => {
          hMyB[h] = (hMyB[h] || 0) + 1;
        });
        new Set((isBlue ? g.rb || [] : g.bb || []).filter(Boolean)).forEach((h) => {
          if (!hEnB[h]) hEnB[h] = { b: 0, w: 0 };
          hEnB[h].b++; if (won) hEnB[h].w++;
        });
      }
      const hN = hGames.length;
      const hWr = hN ? (hW / hN) * 100 : 0;

      const hMyPRows = Object.entries(hMyP).sort((a, b) => b[1].p - a[1].p).map(([sl, v]) => {
        const w = (v.w / v.p) * 100;
        return { _search: hName(sl), sortVals: [hName(sl), v.p, w], cells: [heroCell(sl), `<b>${v.p}</b>`, `${v.w}W-${v.p - v.w}L`, `<span class="${wrCls(w)}">${w.toFixed(1)}%</span>`] };
      });
      const hEnPRows = Object.entries(hEnP).sort((a, b) => b[1].p - a[1].p).map(([sl, v]) => {
        const w = (v.w / v.p) * 100;
        return { _search: hName(sl), sortVals: [hName(sl), v.p, w], cells: [heroCell(sl), `<b>${v.p}</b>`, pct(v.p, hN), `<span class="${wrCls(w)}">${w.toFixed(1)}%</span>`] };
      });
      const hMyBRows = Object.entries(hMyB).sort((a, b) => b[1] - a[1]).map(([sl, b]) => ({
        _search: hName(sl), sortVals: [hName(sl), b], cells: [heroCell(sl), `<b>${b}</b>`, pct(b, hN)],
      }));
      const hEnBRows = Object.entries(hEnB).sort((a, b) => b[1].b - a[1].b).map(([sl, v]) => {
        const w = (v.w / v.b) * 100;
        return { _search: hName(sl), sortVals: [hName(sl), v.b, w], cells: [heroCell(sl), `<b>${v.b}</b>`, pct(v.b, hN), `<span class="${wrCls(w)}">${w.toFixed(1)}%</span>`] };
      });

      modalRegistry["h2hMyP"] = { title: `${team.code} vs ${oppTeam.code} — ${en ? `${team.code} Picks` : `Tướng ${team.code} chọn`}`, cols: [en ? "Hero" : "Tướng", en ? "Picks" : "Chọn", "W / L", "WR"], rows: hMyPRows };
      modalRegistry["h2hEnP"] = { title: `${team.code} vs ${oppTeam.code} — ${en ? `${oppTeam.code} Picks` : `Tướng ${oppTeam.code} chọn`}`, cols: [en ? "Hero" : "Tướng", en ? "Picks" : "Chọn", en ? "Rate" : "Tần suất", `WR ${team.code}`], rows: hEnPRows };
      modalRegistry["h2hMyB"] = { title: `${team.code} vs ${oppTeam.code} — ${en ? `${team.code} Bans` : `${team.code} cấm`}`, cols: [en ? "Hero" : "Tướng", en ? "Bans" : "Cấm", "Ban %"], rows: hMyBRows };
      modalRegistry["h2hEnB"] = { title: `${team.code} vs ${oppTeam.code} — ${en ? `Banned by ${oppTeam.code}` : `Bị ${oppTeam.code} cấm`}`, cols: [en ? "Hero" : "Tướng", en ? "Bans" : "Bị cấm", "Target %", `WR ${team.code}`], rows: hEnBRows };

      h2hHtml = `
        <div class="es-stat-section">
          <div class="es-stat-sec-head">
            <h3 style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">⚔️ ${en ? "Head-to-Head Analysis" : "Phân tích đối đầu"}: ${teamLogoHtml(team, "sm")}<span style="color:var(--yellow)">${esc(team.name)}</span> vs ${teamLogoHtml(oppTeam, "sm")}<span style="color:#f87171">${esc(oppTeam.name)}</span></h3>
            <span class="es-stat-badge">${hN} ${en ? "games" : "ván"}</span>
          </div>
          ${
            hN === 0
              ? `<div class="es-empty-mini">${en ? "These two teams have not faced each other in the selected tournament scope." : "Hai đội chưa gặp nhau trong phạm vi giải đấu đang chọn."}</div>`
              : `
                <div class="es-mini-kpis es-mini-kpis--6">
                  <div class="es-mkpi"><small>${en ? "H2H Games" : "Số ván"}</small><b>${hN}</b></div>
                  <div class="es-mkpi"><small>W / L</small><b>${hW}W - ${hN - hW}L</b></div>
                  <div class="es-mkpi"><small>WR ${esc(team.code)}</small><b class="${wrCls(hWr)}">${hWr.toFixed(1)}%</b></div>
                  <div class="es-mkpi"><small>${en ? "Avg Dur" : "TG TB"}</small><b>${fmtDur(hDC ? hDS / hDC : 0)}</b></div>
                  <div class="es-mkpi"><small>${esc(team.code)} ${en ? "Blue" : "Xanh"}</small><b class="side-blue">${hBG}G (${pct(hBW, hBG, 0)})</b></div>
                  <div class="es-mkpi"><small>${esc(team.code)} ${en ? "Red" : "Đỏ"}</small><b class="side-red">${hRG}G (${pct(hRW, hRG, 0)})</b></div>
                </div>
                <div class="es-stat-grid-2" style="margin-top:12px">
                  ${buildTableBox("h2hMyP", en ? `${team.code} Most Picked` : `Tướng ${team.code} chọn nhiều nhất`, modalRegistry.h2hMyP.cols, hMyPRows, en)}
                  ${buildTableBox("h2hEnP", en ? `${oppTeam.code} Most Picked` : `Tướng ${oppTeam.code} chọn nhiều nhất`, modalRegistry.h2hEnP.cols, hEnPRows, en)}
                  ${buildTableBox("h2hMyB", en ? `${team.code} Most Banned` : `${team.code} cấm nhiều nhất`, modalRegistry.h2hMyB.cols, hMyBRows, en)}
                  ${buildTableBox("h2hEnB", en ? `Target-Banned by ${oppTeam.code}` : `Bị ${oppTeam.code} cấm nhiều nhất`, modalRegistry.h2hEnB.cols, hEnBRows, en)}
                </div>
              `
          }
        </div>
      `;
    }

    main.innerHTML = `
      <!-- Selector Bar -->
      <div class="es-stat-selector">
        <div class="es-dd">
          <label class="es-dd__label">${en ? "Search Team" : "Tìm & Chọn đội tuyển"}</label>
          <div id="cbStatTeam"></div>
        </div>
        <div class="es-dd">
          <label class="es-dd__label">${en ? "Opponent (Head-to-Head)" : "Tìm đội đối thủ (Đối đầu)"}</label>
          <div id="cbStatOpp"></div>
        </div>
      </div>

      <!-- Team Overview Banner + 8 KPIs -->
      <div class="es-stat-hero-head">
        ${teamLogoHtml(team, "lg")}
        <div>
          <div style="font-size:20px;font-weight:900;color:var(--yellow)">${esc(team.name)}</div>
          <div style="font-size:12px;color:var(--muted);font-weight:700">${esc(team.region)} · ${esc(team.code)} · ${totalG} ${en ? "games in current scope" : "ván đấu trong phạm vi đang xem"}</div>
        </div>
      </div>

      <div class="es-mini-kpis es-mini-kpis--8">
        <div class="es-mkpi"><small>${en ? "Games" : "Số ván"}</small><b>${totalG}</b></div>
        <div class="es-mkpi"><small>${en ? "Game W / L" : "Thắng / Thua"}</small><b>${wins}W - ${losses}L</b></div>
        <div class="es-mkpi"><small>Winrate</small><b class="${wrCls(wrVal)}">${wrVal.toFixed(1)}%</b></div>
        <div class="es-mkpi"><small>Elo AER</small><b>${eloScore.toFixed(2)} <span class="es-elo-delta ${eloDelta >= 0 ? "es-elo-delta--pos" : "es-elo-delta--neg"}">${eloDelta >= 0 ? "+" : ""}${eloDelta.toFixed(1)}</span></b></div>
        <div class="es-mkpi"><small>${en ? "Series W / L" : "Trận (BO)"}</small><b>${mW}W - ${mL}L</b></div>
        <div class="es-mkpi"><small>${en ? "Avg Duration" : "TG kết thúc TB"}</small><b>${fmtDur(durCnt ? durSum / durCnt : 0)}</b></div>
        <div class="es-mkpi"><small>${en ? "Blue Side" : "Bên Xanh"}</small><b class="side-blue">${blueG}G · ${bWr.toFixed(1)}%</b></div>
        <div class="es-mkpi"><small>${en ? "Red Side" : "Bên Đỏ"}</small><b class="side-red">${redG}G · ${rWr.toFixed(1)}%</b></div>
      </div>

      <!-- 6-Axis Power Profile Radar -->
      ${
        tProf && avgProf
          ? `
        <div class="es-stat-section">
          <div class="es-stat-sec-head">
            <h3>🕸️ ${en ? "Team Power Profile (6 Axes)" : "Hồ sơ sức mạnh đội tuyển (6 chỉ số)"}</h3>
            <div style="display:flex;gap:10px;align-items:center;font-size:12px;font-weight:700;flex-wrap:wrap">
              <span style="color:var(--yellow)">● ${esc(team.code)}: <b>${tProf.avgStat.toFixed(1)}/100</b></span>
              <span style="color:var(--gold)">--- ${en ? `League Avg (${profiles.count} teams)` : `Mặt bằng (${profiles.count} đội)`}: <b>${avgProf.avgStat.toFixed(1)}/100</b></span>
            </div>
          </div>
          <div class="es-radar-layout">
            <div class="es-radar-wrap" id="esRadarWrap">
              ${renderRadarSvg(tProf.scores, avgProf.scores, radarLabels, state.radarFocus)}
            </div>
            <div class="es-radar-cards">
              ${metricCards
                .map(
                  (mc, idx) => `
                  <button type="button" class="es-rcard${idx === state.radarFocus ? " active" : ""}" data-ridx="${idx}">
                    <div class="es-rcard__top">
                      <span>${esc(mc.label)}</span>
                      <b class="${mc.score >= mc.avgScore ? "wr-hi" : "wr-lo"}">${mc.score.toFixed(0)}<small>/100</small></b>
                    </div>
                    <div class="es-rcard__val">${esc(mc.rawTxt)}</div>
                    <div class="es-rcard__sub">${en ? "Avg" : "TB"}: ${esc(mc.avgTxt)} · ${esc(mc.diffTxt)}</div>
                  </button>`
                )
                .join("")}
            </div>
          </div>
        </div>`
          : ""
      }

      ${h2hHtml}

      <!-- Core Breakdown Tables -->
      <div class="es-stat-grid-2" style="margin-top:14px">
        ${buildTableBox("tourn", en ? "Performance by Tournament" : "Hiệu suất theo giải đấu", modalRegistry.tourn.cols, tournRows, en)}
        ${buildTableBox("side", en ? "Performance by Blue / Red Side" : "Hiệu suất theo bên Xanh / Đỏ", [en ? "Side" : "Bên", en ? "Games" : "Số ván", "W / L", "WR", en ? "Avg Dur" : "TG TB"], sideRows, en)}
      </div>

      <!-- Most Picked with Lane Tabs -->
      <div class="es-stat-section">
        <div class="es-stat-sec-head">
          <h3>⚔️ ${en ? "Most Picked Heroes by Lane" : "Tướng đội chọn nhiều nhất theo đường"}</h3>
          <div class="es-pills" id="esTeamLanePills">
            ${["ALL", ...LANE_KEYS]
              .map(
                (l) =>
                  `<button type="button" class="es-pill${state.statTeamLane === l ? " active" : ""}" data-tlane="${l}" style="padding:4px 10px;font-size:11.5px">${
                    l === "ALL" ? (en ? "All Lanes" : "Tất cả") : l
                  }</button>`
              )
              .join("")}
          </div>
        </div>
        ${buildTableBox("picks", en ? `Picked Heroes (${pickRows.length})` : `Danh sách tướng đã chọn (${pickRows.length})`, modalRegistry.picks.cols, pickRows, en)}
      </div>

      <!-- Bans, Target Bans, Opponent Picks -->
      <div class="es-stat-grid-3" style="margin-top:14px">
        ${buildTableBox("bans", en ? "Most Banned by Team" : "Tướng đội cấm nhiều nhất", modalRegistry.bans.cols, banRows, en)}
        ${buildTableBox("tbans", en ? "Most Target-Banned Against" : "Tướng bị đối thủ cấm nhiều nhất", modalRegistry.tbans.cols, tbanRows, en)}
        ${buildTableBox("opppicks", en ? "Opponent Most Picked Against" : "Tướng đối thủ pick nhiều nhất khi gặp", modalRegistry.opppicks.cols, oppPickRows, en)}
      </div>
    `;

    // Wire searchable team comboboxes & events
    const teamComboItems = teamsSorted.map((t) => ({
      value: t.id,
      label: `${t.code} · ${t.name}`,
      sub: `${t.region} · ${teamGamesCnt[t.id]}G`,
      search: `${t.code} ${t.name} ${t.region}`,
      iconHtml: teamLogoHtml(t, "sm"),
    }));
    mountSearchCombo(document.getElementById("cbStatTeam"), {
      items: teamComboItems,
      value: team.id,
      placeholder: en ? "Search team name or code..." : "Gõ tên hoặc mã đội (VD: SGP, BAC)...",
      allowClear: false,
      isActive: true,
      emptyText: en ? "No matching team" : "Không tìm thấy đội tuyển",
      onSelect: (val) => {
        state.statTeamId = Number(val);
        state.statOppTeamId = "ALL";
        renderTeamStatView(ctx, fMatches, fGames);
      },
    });
    mountSearchCombo(document.getElementById("cbStatOpp"), {
      items: teamComboItems.filter((it) => it.value !== team.id),
      value: oppTeam ? oppTeam.id : "ALL",
      placeholder: en ? "All Opponents (type to search)..." : "Tất cả đối thủ (gõ để tìm)...",
      allowClear: true,
      clearLabel: en ? "All Opponents" : "Tất cả đối thủ",
      isActive: Boolean(oppTeam),
      emptyText: en ? "No matching opponent" : "Không tìm thấy đội đối thủ",
      onSelect: (val) => {
        state.statOppTeamId = val === "ALL" ? "ALL" : Number(val);
        renderTeamStatView(ctx, fMatches, fGames);
      },
    });
    main.querySelectorAll(".es-rcard").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.radarFocus = Number(btn.dataset.ridx);
        main.querySelectorAll(".es-rcard").forEach((b, i) => b.classList.toggle("active", i === state.radarFocus));
        const rw = document.getElementById("esRadarWrap");
        if (rw && tProf && avgProf) rw.innerHTML = renderRadarSvg(tProf.scores, avgProf.scores, radarLabels, state.radarFocus);
      })
    );
    main.querySelectorAll("#esTeamLanePills button").forEach((b) =>
      b.addEventListener("click", () => {
        state.statTeamLane = b.dataset.tlane;
        renderTeamStatView(ctx, fMatches, fGames);
      })
    );
    main.querySelectorAll(".es-see-all").forEach((btn) =>
      btn.addEventListener("click", () => {
        const reg = modalRegistry[btn.dataset.boxid];
        if (reg) openFullTableModal(reg.title, reg.cols, reg.rows, 1, "desc");
      })
    );
    main.querySelectorAll(".es-jump-hero").forEach((el) =>
      el.addEventListener("click", () => onJumpHeroStat(el.dataset.hslug))
    );
  }

  /* ==================== 2. HERO STAT VIEW ==================== */
  function renderHeroStatView(ctx, fMatches, fGames) {
    const { esports, state, isEn, hName, hImg, teamLogoHtml, leagueLogoHtml, computeHeroStats, openHeroDetail, onJumpTeamStat } = ctx;
    const en = isEn();
    const main = document.getElementById("esMain");

    const allHeroStats = computeHeroStats(fGames).sort((a, b) => b.presence - a.presence || b.picks - a.picks);
    if (!allHeroStats.length) {
      main.innerHTML = `<div class="es-empty-mini">${en ? "No hero data in current scope." : "Không có dữ liệu tướng trong bộ lọc hiện tại."}</div>`;
      return;
    }

    if (!state.statHeroSlug || !allHeroStats.some((h) => h.slug === state.statHeroSlug)) {
      state.statHeroSlug = allHeroStats[0].slug;
    }
    if (state.statHeroLane === undefined) state.statHeroLane = "ALL";
    if (state.statOppHeroSlug === undefined) state.statOppHeroSlug = "ALL";
    if (state.statOppHeroSlug === state.statHeroSlug) state.statOppHeroSlug = "ALL";
    if (state.expandMatchupGames === undefined) state.expandMatchupGames = false;

    const heroSt = allHeroStats.find((h) => h.slug === state.statHeroSlug);
    const laneIdxFilter = state.statHeroLane === "ALL" ? -1 : LANE_KEYS.indexOf(state.statHeroLane);
    const totalScopeG = fGames.length || 1;
    const teamMap = Object.fromEntries(esports.teams.map((t) => [t.id, t]));
    const matchMap = Object.fromEntries(esports.matches.map((m) => [m.id, m]));
    const tournMap = Object.fromEntries(esports.tournaments.map((t) => [t.id, t]));

    // Aggregate detailed stats for this hero
    const laneStats = LANE_KEYS.map((_, i) => ({ idx: i, g: 0, w: 0, durSum: 0, durCnt: 0 }));
    let fPicks = 0, fWins = 0, fDurSum = 0, fDurCnt = 0;
    const allies = {}, enemies = {}, sameLaneEnm = {}, pickTeams = {}, banTeams = {};
    const matchupGames = [];

    for (const g of fGames) {
      const bIdx = (g.bp || []).indexOf(heroSt.slug);
      const rIdx = (g.rp || []).indexOf(heroSt.slug);
      const inBB = (g.bb || []).includes(heroSt.slug);
      const inRB = (g.rb || []).includes(heroSt.slug);

      if (inBB && g.bt) banTeams[g.bt] = (banTeams[g.bt] || 0) + 1;
      if (inRB && g.rt) banTeams[g.rt] = (banTeams[g.rt] || 0) + 1;

      if (bIdx < 0 && rIdx < 0) continue;
      const isBlue = bIdx >= 0;
      const lIdx = isBlue ? bIdx : rIdx;
      const won = g.wt ? g.wt === (isBlue ? g.bt : g.rt) : false;

      if (lIdx >= 0 && lIdx < 5) {
        laneStats[lIdx].g++;
        if (won) laneStats[lIdx].w++;
        if (g.dur > 0) {
          laneStats[lIdx].durSum += g.dur;
          laneStats[lIdx].durCnt++;
        }
      }

      if (laneIdxFilter >= 0 && lIdx !== laneIdxFilter) continue;

      fPicks++;
      if (won) fWins++;
      if (g.dur > 0) {
        fDurSum += g.dur;
        fDurCnt++;
      }

      const myTeamId = isBlue ? g.bt : g.rt;
      if (myTeamId) {
        if (!pickTeams[myTeamId]) pickTeams[myTeamId] = { p: 0, w: 0 };
        pickTeams[myTeamId].p++;
        if (won) pickTeams[myTeamId].w++;
      }

      const myP = isBlue ? g.bp || [] : g.rp || [];
      const enP = isBlue ? g.rp || [] : g.bp || [];

      myP.forEach((a) => {
        if (a && a !== heroSt.slug) {
          if (!allies[a]) allies[a] = { p: 0, w: 0 };
          allies[a].p++;
          if (won) allies[a].w++;
        }
      });

      enP.forEach((e, eIdx) => {
        if (!e) return;
        if (!enemies[e]) enemies[e] = { p: 0, w: 0 };
        enemies[e].p++;
        if (won) enemies[e].w++;
        if (eIdx === lIdx) {
          if (!sameLaneEnm[e]) sameLaneEnm[e] = { p: 0, w: 0 };
          sameLaneEnm[e].p++;
          if (won) sameLaneEnm[e].w++;
        }
      });

      if (state.statOppHeroSlug !== "ALL" && enP.includes(state.statOppHeroSlug)) {
        matchupGames.push({ g, m: matchMap[g.mid] || {}, t: tournMap[matchMap[g.mid]?.tid] || {}, isBlue, won });
      }
    }

    const overallWr = heroSt.picks ? (heroSt.wins / heroSt.picks) * 100 : 0;
    const fWr = fPicks ? (fWins / fPicks) * 100 : 0;
    const roleShare = heroSt.picks ? (fPicks / heroSt.picks) * 100 : 0;
    const heroMeta = ctx.heroes[heroSt.slug] || {};
    const modalRegistry = {};

    const heroCell = (slug) =>
      `<div class="es-mini-left es-jump-hero" data-hslug="${esc(slug)}" style="cursor:pointer"><img src="${hImg(slug)}" alt=""><span>${esc(hName(slug))}</span></div>`;
    const teamCell = (tid) => {
      const tm = teamMap[tid];
      if (!tm) return `#${tid}`;
      return `<div class="es-mini-left es-jump-team" data-tmid="${tid}" style="cursor:pointer">${teamLogoHtml(tm, "sm")}<span>${esc(tm.name)}</span></div>`;
    };

    // Lane breakdown rows
    const laneLabels = en ? LANE_LABELS_EN : LANE_LABELS_VI;
    const laneRows = laneStats
      .filter((l) => l.g > 0)
      .sort((a, b) => b.g - a.g)
      .map((l) => {
        const wr = (l.w / l.g) * 100;
        const sh = heroSt.picks ? (l.g / heroSt.picks) * 100 : 0;
        return {
          _search: laneLabels[l.idx],
          sortVals: [laneLabels[l.idx], l.g, l.w, wr, sh, l.durCnt ? l.durSum / l.durCnt : 0],
          cells: [`<b>${esc(laneLabels[l.idx])}</b>`, l.g, `${l.w}W - ${l.g - l.w}L`, `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`, `${sh.toFixed(1)}%`, fmtDur(l.durCnt ? l.durSum / l.durCnt : 0)],
        };
      });

    // Synergy, Matchups, Pick Teams, Ban Teams, Same-Lane Matchups
    const synRows = Object.entries(allies).sort((a, b) => b[1].p - a[1].p || b[1].w - a[1].w).map(([sl, v]) => {
      const wr = (v.w / v.p) * 100;
      return { _search: hName(sl), sortVals: [hName(sl), v.p, v.p / (fPicks || 1), wr], cells: [heroCell(sl), `<b>${v.p}</b>`, pct(v.p, fPicks), `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`] };
    });
    const enmRows = Object.entries(enemies).sort((a, b) => b[1].p - a[1].p).map(([sl, v]) => {
      const wr = (v.w / v.p) * 100;
      return { _search: hName(sl), sortVals: [hName(sl), v.p, v.p / (fPicks || 1), wr], cells: [heroCell(sl), `<b>${v.p}</b>`, pct(v.p, fPicks), `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`] };
    });
    const pTeamRows = Object.entries(pickTeams).sort((a, b) => b[1].p - a[1].p).map(([tid, v]) => {
      const wr = (v.w / v.p) * 100;
      const tm = teamMap[tid];
      return { _search: tm ? `${tm.code} ${tm.name}` : tid, sortVals: [tm?.name || "", v.p, wr, v.p / (fPicks || 1)], cells: [teamCell(Number(tid)), `<b>${v.p}</b>`, `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`, pct(v.p, fPicks)] };
    });
    const bTeamRows = Object.entries(banTeams).sort((a, b) => b[1] - a[1]).map(([tid, b]) => {
      const tm = teamMap[tid];
      return { _search: tm ? `${tm.code} ${tm.name}` : tid, sortVals: [tm?.name || "", b, b / (heroSt.bans || 1)], cells: [teamCell(Number(tid)), `<b>${b}</b>`, pct(b, heroSt.bans)] };
    });
    const sameLaneRows = Object.entries(sameLaneEnm).sort((a, b) => b[1].p - a[1].p).map(([sl, v]) => {
      const wr = (v.w / v.p) * 100;
      return { _search: hName(sl), sortVals: [hName(sl), v.p, v.p / (fPicks || 1), wr], cells: [heroCell(sl), `<b>${v.p}</b>`, pct(v.p, fPicks), `<span class="${wrCls(wr)}">${wr.toFixed(1)}%</span>`] };
    });

    modalRegistry["syn"] = { title: `${hName(heroSt.slug)} — ${en ? "Best Synergies" : "Tướng phối hợp nhiều nhất"}`, cols: [en ? "Hero" : "Tướng", en ? "Together" : "Cùng đội", en ? "Rate" : "Tần suất", "WR"], rows: synRows };
    modalRegistry["enm"] = { title: `${hName(heroSt.slug)} — ${en ? "Most Faced Opponents" : "Tướng đối đầu nhiều nhất"}`, cols: [en ? "Hero" : "Tướng", en ? "Faced" : "Đối đầu", en ? "Rate" : "Tần suất", en ? "WR vs" : "WR khi gặp"], rows: enmRows };
    modalRegistry["pteam"] = { title: `${hName(heroSt.slug)} — ${en ? "Teams Picking Most" : "Đội chọn tướng này nhiều nhất"}`, cols: [en ? "Team" : "Đội", en ? "Picks" : "Số ván", "WR", en ? "Share" : "Tỉ lệ"], rows: pTeamRows };
    modalRegistry["bteam"] = { title: `${hName(heroSt.slug)} — ${en ? "Teams Banning Most" : "Đội cấm tướng này nhiều nhất"}`, cols: [en ? "Team" : "Đội", en ? "Bans" : "Số lần cấm", en ? "Share" : "Tỉ lệ cấm"], rows: bTeamRows };
    modalRegistry["samelane"] = { title: `${hName(heroSt.slug)} (${state.statHeroLane}) — ${en ? "Same-Lane Matchups" : "Tướng đối đầu cùng đường"}`, cols: [en ? "Opponent" : "Tướng đối đầu", en ? "Games" : "Cùng đường", en ? "Rate" : "Tần suất", en ? "WR vs" : "WR khi gặp"], rows: sameLaneRows };

    // Matchup Analysis + Recommended Games
    matchupGames.sort((a, b) => (b.m.date || "").localeCompare(a.m.date || "") || b.g.mid - a.g.mid);
    let matchupHtml = "";
    if (state.statOppHeroSlug === "ALL") {
      matchupHtml = `<div class="es-empty-mini">${en ? "Select an Opponent Hero above to view Head-to-Head matchup stats and recommended VOD games." : "Chọn một Tướng đối thủ ở trên để xem chỉ số đối đầu và danh sách ván đấu đề xuất."}</div>`;
    } else {
      const mN = matchupGames.length;
      const mW = matchupGames.filter((x) => x.won).length;
      const mWr = mN ? (mW / mN) * 100 : 0;
      const mDur = matchupGames.filter((x) => x.g.dur > 0);
      const mAvgD = mDur.length ? mDur.reduce((s, x) => s + x.g.dur, 0) / mDur.length : 0;
      const diffPp = mWr - fWr;
      const visibleGames = state.expandMatchupGames ? matchupGames : matchupGames.slice(0, 4);

      matchupHtml = mN === 0
        ? `<div class="es-empty-mini">${en ? "No direct matchup games found in current scope." : "Chưa có ván đấu đối đầu trực tiếp trong phạm vi lọc."}</div>`
        : `
          <div class="es-mini-kpis es-mini-kpis--6">
            <div class="es-mkpi"><small>${en ? "Matchup Games" : "Số ván"}</small><b>${mN}</b></div>
            <div class="es-mkpi"><small>${en ? "WR vs Opp" : "WR khi gặp"}</small><b class="${wrCls(mWr)}">${mWr.toFixed(1)}%</b></div>
            <div class="es-mkpi"><small>W / L</small><b>${mW}W - ${mN - mW}L</b></div>
            <div class="es-mkpi"><small>${en ? "Encounter Rate" : "Tần suất gặp"}</small><b>${pct(mN, fPicks)}</b></div>
            <div class="es-mkpi"><small>${en ? "Avg Dur" : "TG TB"}</small><b>${fmtDur(mAvgD)}</b></div>
            <div class="es-mkpi"><small>${en ? "vs Overall WR" : "So với WR tổng"}</small><b class="${diffPp >= 0 ? "wr-hi" : "wr-lo"}">${diffPp >= 0 ? "+" : ""}${diffPp.toFixed(1)}pp</b></div>
          </div>
          <div style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
            <b style="font-size:12px;color:var(--gold);text-transform:uppercase">${en ? "Recommended Matches" : "Trận đấu đề xuất"} (${mN})</b>
            ${
              mN > 4
                ? `<button type="button" id="btnToggleMGames" class="es-act-btn">${
                    state.expandMatchupGames ? (en ? "Collapse" : "Thu gọn") : (en ? `Show all (${mN})` : `Xem tất cả (${mN})`)
                  }</button>`
                : ""
            }
          </div>
          <div class="es-rec-grid">
            ${visibleGames
              .map(({ g, m, t, isBlue, won }) => {
                const bt = teamMap[g.bt]?.code || "?";
                const rt = teamMap[g.rt]?.code || "?";
                const bWon = g.wt === g.bt;
                return `
                  <div class="es-rec-card ${won ? "es-hgame--win" : "es-hgame--lose"}">
                    <div class="es-rec-card__meta">
                      <b style="color:var(--gold);display:inline-flex;align-items:center;gap:5px">${leagueLogoHtml(t)}${esc(t.name || "")}</b>
                      <span>${esc(m.stage || "")} · ${esc(m.date || "")} · ${en ? `Game ${g.g}` : `Ván ${g.g}`}</span>
                    </div>
                    <div class="es-rec-card__teams">
                      <span class="side-blue" style="display:inline-flex;align-items:center;gap:5px">${teamLogoHtml(teamMap[g.bt], "sm")}${esc(bt)} ${bWon ? "🏆" : ""}</span>
                      <span style="color:var(--muted)">vs</span>
                      <span class="side-red" style="display:inline-flex;align-items:center;gap:5px">${teamLogoHtml(teamMap[g.rt], "sm")}${esc(rt)} ${!bWon ? "🏆" : ""}</span>
                    </div>
                    <div class="es-rec-card__heroes">
                      <span class="es-sig-chip"><img src="${hImg(heroSt.slug)}">${esc(hName(heroSt.slug))} (${isBlue ? (en ? "Blue" : "Xanh") : (en ? "Red" : "Đỏ")})</span>
                      <span style="color:var(--muted);font-size:11px;font-weight:900">vs</span>
                      <span class="es-sig-chip"><img src="${hImg(state.statOppHeroSlug)}">${esc(hName(state.statOppHeroSlug))}</span>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        `;
    }

    main.innerHTML = `
      <!-- Selector Bar -->
      <div class="es-stat-selector">
        <div class="es-dd">
          <label class="es-dd__label">${en ? "Search Hero" : "Tìm & Chọn tướng"}</label>
          <div id="cbStatHero"></div>
        </div>
        <div class="es-dd">
          <label class="es-dd__label" for="selStatHeroLane">${en ? "Role / Lane" : "Vai trò / Đường"}</label>
          <select id="selStatHeroLane" class="es-dd__sel${state.statHeroLane !== "ALL" ? " is-active" : ""}">
            <option value="ALL">${en ? "All Lanes" : "Tất cả đường"}</option>
            ${LANE_KEYS.map((l) => `<option value="${l}"${state.statHeroLane === l ? " selected" : ""}>${l}</option>`).join("")}
          </select>
        </div>
        <div class="es-dd">
          <label class="es-dd__label">${en ? "Opponent Hero" : "Tìm tướng đối thủ"}</label>
          <div id="cbStatOppHero"></div>
        </div>
        <div style="margin-left:auto;display:flex;gap:8px;align-items:flex-end;margin-top:12px">
          <button type="button" id="btnHeroAllGames" class="btn" style="padding:7px 12px;font-size:12px">📋 ${en ? "All Games" : "Tất cả ván đấu"}</button>
          <a class="btn primary" style="padding:7px 12px;font-size:12px" href="./index.html?hero=${encodeURIComponent(heroSt.slug)}" target="_blank" rel="noopener">⚔️ Build</a>
        </div>
      </div>

      <!-- Hero Identity Banner -->
      <div class="es-stat-hero-head">
        <img src="${hImg(heroSt.slug)}" style="width:56px;height:56px;border-radius:12px;border:2px solid var(--yellow);object-fit:cover">
        <div>
          <div style="font-size:20px;font-weight:900;color:var(--yellow)">${esc(hName(heroSt.slug))}</div>
          <div style="font-size:12px;color:var(--muted);font-weight:700;display:flex;gap:8px;flex-wrap:wrap;margin-top:2px">
            ${heroMeta.role ? `<span style="color:var(--gold)">${esc(heroMeta.role)}</span>` : ""}
            <span>${heroSt.picks} ${en ? "picks" : "lần chọn"}</span>
            <span>· ${heroSt.bans} ${en ? "bans" : "lần cấm"}</span>
            ${state.statHeroLane !== "ALL" ? `<span style="color:var(--yellow)">· ${en ? "Lane" : "Đang lọc"}: ${esc(state.statHeroLane)}</span>` : ""}
          </div>
        </div>
      </div>

      <!-- 5 Adaptive KPIs -->
      <div class="es-mini-kpis es-mini-kpis--5">
        <div class="es-mkpi">
          <small>${state.statHeroLane === "ALL" ? (en ? "Winrate" : "Tỷ lệ thắng") : `WR ${esc(state.statHeroLane)}`}</small>
          <b class="${wrCls(fWr)}">${fPicks ? fWr.toFixed(1) + "%" : "—"}</b>
          <span class="es-mkpi__sub">${fWins}W - ${fPicks - fWins}L</span>
        </div>
        <div class="es-mkpi">
          <small>${en ? "Pick Rate" : "Tỷ lệ chọn"}</small>
          <b>${((fPicks / totalScopeG) * 100).toFixed(1)}%</b>
          <span class="es-mkpi__sub">${fPicks} ${en ? "picks" : "ván"}</span>
        </div>
        ${
          state.statHeroLane === "ALL"
            ? `<div class="es-mkpi"><small>${en ? "Ban Rate" : "Tỷ lệ cấm"}</small><b style="color:#fca5a5">${((heroSt.bans / totalScopeG) * 100).toFixed(1)}%</b><span class="es-mkpi__sub">${heroSt.bans} ${en ? "bans" : "lần"}</span></div>
               <div class="es-mkpi"><small>Presence</small><b>${heroSt.presence.toFixed(1)}%</b><span class="es-mkpi__sub">${heroSt.picks + heroSt.bans} / ${totalScopeG}</span></div>`
            : `<div class="es-mkpi"><small>${en ? "Lane Share" : "Tỷ trọng đường"}</small><b>${roleShare.toFixed(1)}%</b><span class="es-mkpi__sub">${fPicks} / ${heroSt.picks} ${en ? "picks" : "chọn"}</span></div>
               <div class="es-mkpi"><small>${en ? "Ban Rate (All)" : "Tỷ lệ cấm (Tổng)"}</small><b style="color:#fca5a5">${((heroSt.bans / totalScopeG) * 100).toFixed(1)}%</b><span class="es-mkpi__sub">${heroSt.bans} ${en ? "bans" : "lần"}</span></div>`
        }
        <div class="es-mkpi">
          <small>${en ? "Avg Duration" : "TG kết thúc TB"}</small>
          <b>${fmtDur(fDurCnt ? fDurSum / fDurCnt : 0)}</b>
          <span class="es-mkpi__sub">${fDurCnt} ${en ? "timed" : "ván"}</span>
        </div>
      </div>

      <!-- Performance by Role -->
      <div class="es-stat-section">
        ${buildTableBox("lanes", en ? "Performance by Lane (Actual Lineup)" : "Hiệu suất theo vai trò / đường", [en ? "Lane" : "Đường", en ? "Games" : "Số ván", "W / L", "WR", en ? "Share" : "Tỷ trọng", en ? "Avg Dur" : "TG TB"], laneRows, en)}
      </div>

      <!-- Opponent Matchup & Recommended Games -->
      <div class="es-stat-section">
        <div class="es-stat-sec-head">
          <h3>⚔️ ${en ? "Matchup Analysis & Recommended Matches" : "Phân tích đối đầu & Trận đấu đề xuất"}${state.statOppHeroSlug !== "ALL" ? `: <span style="color:var(--yellow)">${esc(hName(heroSt.slug))}</span> vs <span style="color:#f87171">${esc(hName(state.statOppHeroSlug))}</span>` : ""}</h3>
        </div>
        ${matchupHtml}
      </div>

      <!-- 4 Core Hero Breakdown Tables -->
      <div class="es-stat-grid-2" style="margin-top:14px">
        ${buildTableBox("syn", en ? "Best Synergy Teammates" : "Tướng phối hợp nhiều nhất", modalRegistry.syn.cols, synRows, en)}
        ${buildTableBox("enm", en ? "Most Faced Opponents" : "Tướng đối đầu nhiều nhất", modalRegistry.enm.cols, enmRows, en)}
        ${buildTableBox("pteam", en ? "Teams Picking Most" : "Đội chọn tướng này nhiều nhất", modalRegistry.pteam.cols, pTeamRows, en)}
        ${buildTableBox("bteam", en ? "Teams Banning Most" : "Đội cấm tướng này nhiều nhất", modalRegistry.bteam.cols, bTeamRows, en)}
      </div>

      <!-- Same-Lane Matchups -->
      <div class="es-stat-section">
        ${
          state.statHeroLane === "ALL"
            ? `<div class="es-stat-box"><div class="es-stat-box__head"><h4>🛣️ ${en ? "Same-Lane Matchups" : "Tướng đối đầu cùng đường"}</h4></div><div class="es-empty-mini">${en ? "Select a specific Lane above (DSL / Jungle / Mid / AD / SP) to see direct lane matchups." : "Chọn một Đường cụ thể ở trên (DSL / Rừng / Mid / AD / SP) để xem kèo đối đầu cùng đường."}</div></div>`
            : buildTableBox("samelane", en ? `Same-Lane Matchups (${state.statHeroLane})` : `Tướng đối đầu cùng đường (${state.statHeroLane})`, modalRegistry.samelane.cols, sameLaneRows, en)
        }
      </div>
    `;

    // Wire searchable hero comboboxes & events
    const heroComboItems = allHeroStats.map((h) => {
      const hm = ctx.heroes[h.slug] || {};
      return {
        value: h.slug,
        label: hName(h.slug),
        sub: `${h.picks}P · ${h.bans}B`,
        search: `${hName(h.slug)} ${hm.name_vi || ""} ${hm.name_en || ""} ${h.slug}`,
        iconHtml: `<img src="${hImg(h.slug)}" alt="">`,
      };
    });
    mountSearchCombo(document.getElementById("cbStatHero"), {
      items: heroComboItems,
      value: heroSt.slug,
      placeholder: en ? "Type hero name..." : "Gõ tên tướng (VD: Rouie, Lauriel)...",
      allowClear: false,
      isActive: true,
      emptyText: en ? "No matching hero" : "Không tìm thấy tướng",
      onSelect: (val) => {
        state.statHeroSlug = val;
        state.statOppHeroSlug = "ALL";
        state.expandMatchupGames = false;
        renderHeroStatView(ctx, fMatches, fGames);
      },
    });
    mountSearchCombo(document.getElementById("cbStatOppHero"), {
      items: heroComboItems.filter((it) => it.value !== heroSt.slug),
      value: state.statOppHeroSlug,
      placeholder: en ? "All Opponents (type to search)..." : "Tất cả đối thủ (gõ để tìm)...",
      allowClear: true,
      clearLabel: en ? "All Opponents" : "Tất cả đối thủ",
      isActive: state.statOppHeroSlug !== "ALL",
      emptyText: en ? "No matching hero" : "Không tìm thấy tướng",
      onSelect: (val) => {
        state.statOppHeroSlug = val;
        state.expandMatchupGames = false;
        renderHeroStatView(ctx, fMatches, fGames);
      },
    });
    document.getElementById("selStatHeroLane").addEventListener("change", (e) => {
      state.statHeroLane = e.target.value;
      renderHeroStatView(ctx, fMatches, fGames);
    });
    document.getElementById("btnHeroAllGames").addEventListener("click", () => openHeroDetail(heroSt, fGames));
    const btnTog = document.getElementById("btnToggleMGames");
    if (btnTog) {
      btnTog.addEventListener("click", () => {
        state.expandMatchupGames = !state.expandMatchupGames;
        renderHeroStatView(ctx, fMatches, fGames);
      });
    }
    main.querySelectorAll(".es-see-all").forEach((btn) =>
      btn.addEventListener("click", () => {
        const reg = modalRegistry[btn.dataset.boxid];
        if (reg) openFullTableModal(reg.title, reg.cols, reg.rows, 1, "desc");
      })
    );
    main.querySelectorAll(".es-jump-hero").forEach((el) =>
      el.addEventListener("click", () => {
        state.statHeroSlug = el.dataset.hslug;
        state.statOppHeroSlug = "ALL";
        renderHeroStatView(ctx, fMatches, fGames);
      })
    );
    main.querySelectorAll(".es-jump-team").forEach((el) =>
      el.addEventListener("click", () => onJumpTeamStat(Number(el.dataset.tmid)))
    );
  }

  window.ATG_ESPORTS_STATS = {
    renderTeamStatView,
    renderHeroStatView,
  };
})();
