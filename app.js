/* ATG Build Studio — Liên Quân Mobile Preparation & Build Tool */

const STORAGE_KEY_PRESETS = "atg_aov_presets_v1";
const STORAGE_KEY_SAVED = "atg_aov_saved_builds_v1";

const FACTION_COLORS = {
  "Rừng nguyên sinh": "#22c55e",
  "Thành khởi nguyên": "#38bdf8",
  "Tháp quang minh": "#f59e0b",
  "Vực hỗn mang": "#ef4444",
};

const ROLE_ICONS = {
  "Đấu sĩ": "⚔",
  "Pháp sư": "✦",
  "Sát thủ": "🗡",
  "Xạ thủ": "🏹",
  "Đỡ đòn": "🛡",
  "Trợ thủ": "✚",
};

const ARCANA_COLORS = [
  { key: "Ngọc Đỏ", short: "Đỏ", ring: "#ef4444" },
  { key: "Ngọc Tím", short: "Tím", ring: "#a855f7" },
  { key: "Ngọc Xanh", short: "Xanh", ring: "#14b8a6" },
];

const ARCANA_LEVEL_NUM = {
  "Cấp I": 1,
  "Cấp II": 2,
  "Cấp III": 3,
};

const state = {
  data: {
    heroes: [],
    equipments: [],
    arcanas: [],
    enchantments: [],
    talents: [],
  },
  maps: {
    heroes: {},
    equipments: {},
    arcanas: {},
    enchantments: {},
    talents: {},
  },
  heroSlug: "trieu-van",
  activePresetIdx: 0, // 0..4
  presetsByHero: {}, // { [heroSlug]: [preset0..4] }
  savedBuilds: [], // [{ id, savedAt, heroSlug, presetName, build }]
};

/* ==================== HELPERS ==================== */
function makeEmptyPreset(index) {
  return {
    name: index === 0 ? "Mặc định" : `Phương án ${index + 1}`,
    equipments: [null, null, null, null, null, null],
    enchantments: {
      mainFaction: "Rừng nguyên sinh",
      main: [null, null, null], // tier 1, 2, 3
      subFaction: "Thành khởi nguyên",
      sub: [null, null], // tier 1, 2
    },
    arcanas: {}, // { [slug]: count }
    talent: null,
  };
}

function makeDefaultTrieuVanPreset() {
  const p = makeEmptyPreset(0);
  p.name = "Đi rừng";
  const findByName = (arr, kw) =>
    arr.find((x) => x.name.toLowerCase().includes(kw.toLowerCase()))?.slug || null;

  p.equipments = [
    findByName(state.data.equipments, "Kiếm truy hồn"),
    findByName(state.data.equipments, "Giày kiên cường"),
    findByName(state.data.equipments, "Thương xuyên phá"),
    findByName(state.data.equipments, "Phức hợp kiếm"),
    findByName(state.data.equipments, "Giáp hộ mệnh"),
    findByName(state.data.equipments, "Nanh Fenrir"),
  ];

  const mainFac = "Rừng nguyên sinh";
  const subFac = "Thành khởi nguyên";
  const pickEnch = (fac, tier, idx = 0) =>
    state.data.enchantments.filter((e) => e.faction === fac && e.tier === tier)[idx]?.slug || null;

  p.enchantments = {
    mainFaction: mainFac,
    main: [pickEnch(mainFac, 1, 0), pickEnch(mainFac, 2, 0), pickEnch(mainFac, 3, 0)],
    subFaction: subFac,
    sub: [pickEnch(subFac, 1, 0), pickEnch(subFac, 2, 0)],
  };

  // Pick 10 Red III, 10 Purple III, 10 Green III
  for (const c of ARCANA_COLORS) {
    const firstIII = state.data.arcanas.find((a) => a.color === c.key && a.level === "Cấp III");
    if (firstIII) p.arcanas[firstIII.slug] = 10;
  }

  p.talent = findByName(state.data.talents, "Trừng trị") || state.data.talents[0]?.slug || null;
  return p;
}

function getPresetsForHero(slug) {
  if (!state.presetsByHero[slug]) {
    state.presetsByHero[slug] = [0, 1, 2, 3, 4].map((i) => makeEmptyPreset(i));
    if (slug === "trieu-van") {
      state.presetsByHero[slug][0] = makeDefaultTrieuVanPreset();
    }
  }
  return state.presetsByHero[slug];
}

function getCurrentPreset() {
  return getPresetsForHero(state.heroSlug)[state.activePresetIdx];
}

function persistPresets() {
  try {
    localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(state.presetsByHero));
  } catch (e) {
    console.warn("Failed to save presets:", e);
  }
}

function persistSavedBuilds() {
  try {
    localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(state.savedBuilds));
  } catch (e) {
    console.warn("Failed to save builds:", e);
  }
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2600);
}

function showTooltip(e, title, lines) {
  const tt = document.getElementById("tooltip");
  tt.innerHTML = `<strong>${escapeHtml(title)}</strong>${lines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}`;
  tt.classList.remove("hidden");
  moveTooltip(e);
}

function moveTooltip(e) {
  const tt = document.getElementById("tooltip");
  if (tt.classList.contains("hidden")) return;
  const pad = 14;
  let x = e.clientX + pad;
  let y = e.clientY + pad;
  if (x + tt.offsetWidth > window.innerWidth - 10) x = e.clientX - tt.offsetWidth - pad;
  if (y + tt.offsetHeight > window.innerHeight - 10) y = e.clientY - tt.offsetHeight - pad;
  tt.style.left = `${Math.max(8, x)}px`;
  tt.style.top = `${Math.max(8, y)}px`;
}

function hideTooltip() {
  document.getElementById("tooltip").classList.add("hidden");
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ==================== ARCANA STATS SUMMARY ==================== */
function computeArcanaSummary(arcanasMap) {
  let totalLevel = 0;
  let totalCount = 0;
  const byColor = {};
  for (const c of ARCANA_COLORS) {
    byColor[c.key] = { count: 0, maxLevel: 0, sampleIcon: null, items: [] };
  }
  const statTotals = {};

  for (const [slug, count] of Object.entries(arcanasMap || {})) {
    if (!count || count <= 0) continue;
    const arc = state.maps.arcanas[slug];
    if (!arc) continue;
    const lvl = ARCANA_LEVEL_NUM[arc.level] || 3;
    totalLevel += lvl * count;
    totalCount += count;
    const bucket = byColor[arc.color];
    if (bucket) {
      bucket.count += count;
      bucket.maxLevel = Math.max(bucket.maxLevel, lvl);
      if (!bucket.sampleIcon) bucket.sampleIcon = arc.icon;
      bucket.items.push({ arc, count });
    }
    for (const line of arc.stats || []) {
      const m = line.match(/^(.+?)\s*\+([\d.]+)(%?)$/);
      if (m) {
        const key = m[1].trim() + (m[3] ? " (%)" : "");
        const val = parseFloat(m[2]) * count;
        statTotals[key] = (statTotals[key] || 0) + val;
      } else {
        statTotals[line] = (statTotals[line] || 0) + count;
      }
    }
  }
  return { totalLevel, totalCount, byColor, statTotals };
}

/* ==================== RENDERING ==================== */
function renderAll() {
  renderHeroRail();
  renderHeroStage();
  renderPresetTabs();
  renderEquipmentsCard();
  renderEnchantmentsCard();
  renderArcanasCard();
  renderTalentCard();
  document.getElementById("savedBadge").textContent = state.savedBuilds.length;
}

function renderHeroRail() {
  const list = document.getElementById("heroRailList");
  list.innerHTML = "";
  for (const hero of state.data.heroes) {
    const btn = document.createElement("button");
    btn.className = `hero-rail__avatar${hero.slug === state.heroSlug ? " active" : ""}`;
    btn.title = `${hero.name} (${hero.roles.join(", ")})`;
    btn.innerHTML = `<img src="./${hero.avatar}" alt="${escapeHtml(hero.name)}" loading="lazy" />`;
    btn.addEventListener("click", () => {
      state.heroSlug = hero.slug;
      state.activePresetIdx = 0;
      renderAll();
    });
    list.appendChild(btn);
  }
  const activeEl = list.querySelector(".active");
  if (activeEl) activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function renderHeroStage() {
  const hero = state.maps.heroes[state.heroSlug] || state.data.heroes[0];
  if (!hero) return;
  document.getElementById("heroSplashBg").src = `./${hero.splash}`;
  document.getElementById("heroSplashMain").src = `./${hero.splash}`;
  document.getElementById("heroNameDisplay").textContent = hero.name;
  document.getElementById("heroRoleDisplay").textContent = hero.roles.join(" / ") || "Tướng";
  document.getElementById("heroRoleIcon").textContent = ROLE_ICONS[hero.roles[0]] || "⚔";
}

function renderPresetTabs() {
  const container = document.getElementById("presetTabs");
  container.innerHTML = "";
  const presets = getPresetsForHero(state.heroSlug);
  presets.forEach((p, idx) => {
    const btn = document.createElement("button");
    btn.className = `preset-pill${idx === state.activePresetIdx ? " active" : ""}`;
    if (idx === state.activePresetIdx) {
      btn.innerHTML = `<span class="preset-check">✓</span><span>${idx + 1} ${escapeHtml(p.name)}</span>`;
    } else {
      btn.textContent = String(idx + 1);
      btn.title = `${idx + 1} — ${p.name}`;
    }
    btn.addEventListener("click", () => {
      state.activePresetIdx = idx;
      renderAll();
    });
    container.appendChild(btn);
  });
}

function renderEquipmentsCard() {
  const preset = getCurrentPreset();
  const slotsEl = document.getElementById("equipSlots");
  slotsEl.innerHTML = "";
  let totalGold = 0;

  preset.equipments.forEach((slug, idx) => {
    const item = slug ? state.maps.equipments[slug] : null;
    if (item?.price) totalGold += item.price;

    const slot = document.createElement("div");
    slot.className = `equip-slot${item ? "" : " equip-slot--empty"}`;
    if (item) {
      slot.innerHTML = `
        <img src="./${item.icon}" alt="${escapeHtml(item.name)}" />
        <button class="equip-slot__remove" title="Gỡ trang bị">✕</button>
      `;
      slot.querySelector(".equip-slot__remove").addEventListener("click", (e) => {
        e.stopPropagation();
        preset.equipments[idx] = null;
        persistPresets();
        hideTooltip();
        renderEquipmentsCard();
      });
      slot.addEventListener("mouseenter", (e) =>
        showTooltip(e, `${item.name} (${item.price || 0} vàng)`, item.effects || [])
      );
      slot.addEventListener("mousemove", moveTooltip);
      slot.addEventListener("mouseleave", hideTooltip);
    } else {
      slot.textContent = "+";
    }
    slot.addEventListener("click", () => openEquipmentModal(idx));
    slotsEl.appendChild(slot);
  });

  document.getElementById("equipTotalGold").textContent = `${totalGold.toLocaleString("vi-VN")} vàng`;
}

function renderEnchantmentsCard() {
  const preset = getCurrentPreset();
  const ench = preset.enchantments;
  const wrap = document.getElementById("enchPreview");
  wrap.innerHTML = "";

  const mainColor = FACTION_COLORS[ench.mainFaction] || "#22c55e";
  const subColor = FACTION_COLORS[ench.subFaction] || "#38bdf8";
  document.getElementById("enchFactionLabel").textContent = `${ench.mainFaction} + ${ench.subFaction}`;

  // Main group (3 nodes connected)
  const mainGroup = document.createElement("div");
  mainGroup.className = "ench-group";
  mainGroup.style.setProperty("--ench-color", mainColor);
  const romans = ["I", "II", "III"];

  ench.main.forEach((slug, idx) => {
    if (idx > 0) {
      const line = document.createElement("div");
      line.className = "ench-line";
      mainGroup.appendChild(line);
    }
    const item = slug ? state.maps.enchantments[slug] : null;
    const node = document.createElement("div");
    node.className = `ench-node${idx === 2 ? " ench-node--core" : ""}${item ? "" : " ench-node--empty"}`;
    if (item) {
      node.innerHTML = `<img src="./${item.icon}" alt="${escapeHtml(item.name)}" /><span class="ench-node__tier">${romans[idx]}</span>`;
      node.addEventListener("mouseenter", (e) =>
        showTooltip(e, `${item.name} (${item.faction} — Cấp ${item.tier})`, [item.description])
      );
      node.addEventListener("mousemove", moveTooltip);
      node.addEventListener("mouseleave", hideTooltip);
    } else {
      node.textContent = romans[idx];
    }
    mainGroup.appendChild(node);
  });

  // Sub group (2 nodes)
  const subGroup = document.createElement("div");
  subGroup.className = "ench-group";
  subGroup.style.setProperty("--ench-color", subColor);
  ench.sub.forEach((slug, idx) => {
    const item = slug ? state.maps.enchantments[slug] : null;
    const node = document.createElement("div");
    node.className = `ench-node ench-node--sub${item ? "" : " ench-node--empty"}`;
    if (item) {
      node.innerHTML = `<img src="./${item.icon}" alt="${escapeHtml(item.name)}" /><span class="ench-node__tier">${romans[idx]}</span>`;
      node.addEventListener("mouseenter", (e) =>
        showTooltip(e, `${item.name} (${item.faction} — Cấp ${item.tier})`, [item.description])
      );
      node.addEventListener("mousemove", moveTooltip);
      node.addEventListener("mouseleave", hideTooltip);
    } else {
      node.textContent = romans[idx];
    }
    subGroup.appendChild(node);
  });

  wrap.appendChild(mainGroup);
  wrap.appendChild(subGroup);
  wrap.onclick = () => openEnchantmentModal();
}

function renderArcanasCard() {
  const preset = getCurrentPreset();
  const summary = computeArcanaSummary(preset.arcanas);
  document.getElementById("arcanaCountLabel").textContent = `${summary.totalCount}/30 viên`;

  const wrap = document.getElementById("arcanaPreview");
  wrap.innerHTML = "";

  const badge = document.createElement("div");
  badge.className = "arcana-level-badge";
  badge.innerHTML = `<span class="arcana-level-badge__num">${summary.totalLevel}</span>`;
  wrap.appendChild(badge);

  const romans = { 1: "I", 2: "II", 3: "III" };
  for (const c of ARCANA_COLORS) {
    const b = summary.byColor[c.key];
    const pill = document.createElement("div");
    pill.className = "arcana-color-pill";
    pill.innerHTML = `
      <div class="arcana-color-circle" style="--ring-color: ${c.ring}">
        ${b.sampleIcon ? `<img src="./${b.sampleIcon}" alt="${c.short}" />` : `<span style="color:${c.ring};font-size:0.75rem">${c.short}</span>`}
      </div>
      <span class="arcana-color-count">${b.maxLevel ? romans[b.maxLevel] + " " : ""}x${b.count}</span>
    `;
    wrap.appendChild(pill);
  }
  wrap.onclick = () => openArcanaModal();
}

function renderTalentCard() {
  const preset = getCurrentPreset();
  const talent = preset.talent ? state.maps.talents[preset.talent] : null;
  document.getElementById("talentNameLabel").textContent = talent ? talent.name : "Chưa chọn";

  const wrap = document.getElementById("talentPreview");
  wrap.innerHTML = "";

  const circle = document.createElement("div");
  circle.className = "talent-circle";
  circle.innerHTML = talent
    ? `<img src="./${talent.icon}" alt="${escapeHtml(talent.name)}" />`
    : `<span style="color:#64748b">+</span>`;

  const desc = document.createElement("div");
  desc.className = "talent-desc";
  desc.textContent = talent ? talent.description : "Nhấn để chọn phép bổ trợ";

  wrap.appendChild(circle);
  wrap.appendChild(desc);
  wrap.onclick = () => openTalentModal();
}

/* ==================== MODAL SYSTEM ==================== */
function openModal(title, toolbarHtml, bodyEl, footerHtml = "") {
  document.getElementById("modalTitle").textContent = title;
  const tb = document.getElementById("modalToolbar");
  tb.innerHTML = toolbarHtml;
  const body = document.getElementById("modalBody");
  body.innerHTML = "";
  if (typeof bodyEl === "string") body.innerHTML = bodyEl;
  else body.appendChild(bodyEl);
  document.getElementById("modalFooter").innerHTML = footerHtml;
  document.getElementById("modalBackdrop").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.add("hidden");
  hideTooltip();
}

/* 1. Hero Picker Modal */
function openHeroModal() {
  const roles = ["Tất cả", "Đấu sĩ", "Pháp sư", "Sát thủ", "Xạ thủ", "Đỡ đòn", "Trợ thủ"];
  let selectedRole = "Tất cả";
  let query = "";

  const toolbar = `
    <input type="text" id="heroSearch" class="search-input" placeholder="Tìm tên tướng (VD: Triệu Vân, Airi, Nakroth...)" />
    <div class="filter-pills" id="heroRoleFilters">
      ${roles.map((r) => `<button class="filter-pill${r === selectedRole ? " active" : ""}" data-role="${r}">${r}</button>`).join("")}
    </div>
  `;

  const grid = document.createElement("div");
  grid.className = "hero-grid";

  function draw() {
    grid.innerHTML = "";
    const q = query.toLowerCase();
    const list = state.data.heroes.filter((h) => {
      const matchRole = selectedRole === "Tất cả" || h.roles.includes(selectedRole);
      const matchQ = !q || h.name.toLowerCase().includes(q) || h.slug.includes(q);
      return matchRole && matchQ;
    });
    for (const h of list) {
      const card = document.createElement("div");
      card.className = `hero-card${h.slug === state.heroSlug ? " active" : ""}`;
      card.innerHTML = `
        <img src="./${h.avatar}" alt="${escapeHtml(h.name)}" loading="lazy" />
        <span class="hero-card__name">${escapeHtml(h.name)}</span>
      `;
      card.addEventListener("click", () => {
        state.heroSlug = h.slug;
        state.activePresetIdx = 0;
        closeModal();
        renderAll();
      });
      grid.appendChild(card);
    }
  }

  openModal(`Chọn Tướng (${state.data.heroes.length})`, toolbar, grid);
  draw();

  document.getElementById("heroSearch").addEventListener("input", (e) => {
    query = e.target.value.trim();
    draw();
  });
  document.querySelectorAll("#heroRoleFilters .filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#heroRoleFilters .filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedRole = btn.dataset.role;
      draw();
    });
  });
}

/* Hero Skills Info Modal */
function openHeroInfoModal() {
  const hero = state.maps.heroes[state.heroSlug];
  if (!hero) return;
  const wrap = document.createElement("div");
  wrap.style.display = "flex";
  wrap.style.flexDirection = "column";
  wrap.style.gap = "12px";

  for (const sk of hero.skills || []) {
    const row = document.createElement("div");
    row.className = "item-row";
    row.style.cursor = "default";
    row.innerHTML = `
      ${sk.icon_url ? `<img src="${sk.icon_url}" alt="${escapeHtml(sk.name)}" />` : ""}
      <div class="item-row__info">
        <div class="item-row__top"><span class="item-row__name">${escapeHtml(sk.name)}</span></div>
        <div class="item-row__desc">${escapeHtml(sk.description)}</div>
      </div>
    `;
    wrap.appendChild(row);
  }
  openModal(`Kỹ năng — ${hero.name} (${hero.roles.join(" / ")})`, "", wrap);
}

/* 2. Equipment Picker Modal */
function openEquipmentModal(targetSlotIdx = null) {
  const preset = getCurrentPreset();
  const categories = ["Tất cả", "Công", "Phép", "Thủ", "Tốc độ", "Đi rừng", "Trợ thủ"];
  const levels = ["Tất cả", "Cấp 3", "Cấp 2", "Cấp 1"];
  let activeSlot = targetSlotIdx !== null ? targetSlotIdx : preset.equipments.findIndex((x) => !x);
  if (activeSlot < 0) activeSlot = 0;

  let cat = "Tất cả";
  let lvl = "Cấp 3";
  let query = "";

  const toolbar = `
    <input type="text" id="equipSearch" class="search-input" placeholder="Tìm tên trang bị hoặc chỉ số..." />
    <div class="filter-pills" id="equipCatFilters">
      ${categories.map((c) => `<button class="filter-pill${c === cat ? " active" : ""}" data-cat="${c}">${c}</button>`).join("")}
    </div>
    <div class="filter-pills" id="equipLvlFilters">
      ${levels.map((l) => `<button class="filter-pill${l === lvl ? " active" : ""}" data-lvl="${l}">${l}</button>`).join("")}
    </div>
  `;

  const grid = document.createElement("div");
  grid.className = "item-grid";

  function drawFooter() {
    const footer = document.getElementById("modalFooter");
    footer.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span style="font-size:0.82rem;color:#93a7d1">Đang chọn ô:</span>
        ${preset.equipments
          .map((slug, i) => {
            const it = slug ? state.maps.equipments[slug] : null;
            return `<button class="filter-pill${i === activeSlot ? " active" : ""}" data-slot="${i}">
              Ô ${i + 1}${it ? `: ${escapeHtml(it.name)}` : ""}
            </button>`;
          })
          .join("")}
      </div>
      <button class="btn-gold" id="btnDoneEquip">Xong</button>
    `;
    footer.querySelectorAll("[data-slot]").forEach((b) => {
      b.addEventListener("click", () => {
        activeSlot = Number(b.dataset.slot);
        drawFooter();
      });
    });
    document.getElementById("btnDoneEquip").addEventListener("click", closeModal);
  }

  function draw() {
    grid.innerHTML = "";
    const q = query.toLowerCase();
    const list = state.data.equipments.filter((it) => {
      if (cat !== "Tất cả" && it.category !== cat) return false;
      if (lvl !== "Tất cả" && it.level !== lvl) return false;
      if (q) {
        const hay = `${it.name} ${(it.effects || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    for (const it of list) {
      const row = document.createElement("div");
      row.className = "item-row";
      row.innerHTML = `
        <img src="./${it.icon}" alt="${escapeHtml(it.name)}" loading="lazy" />
        <div class="item-row__info">
          <div class="item-row__top">
            <span class="item-row__name">${escapeHtml(it.name)}</span>
            <span class="item-row__price">${it.price || 0} vàng</span>
          </div>
          <div class="item-row__desc">${escapeHtml((it.effects || [])[0] || "")}</div>
        </div>
      `;
      row.addEventListener("click", () => {
        preset.equipments[activeSlot] = it.slug;
        persistPresets();
        renderEquipmentsCard();
        // Auto-advance to next empty slot
        const nextEmpty = preset.equipments.findIndex((x, i) => i > activeSlot && !x);
        if (nextEmpty !== -1) activeSlot = nextEmpty;
        else if (activeSlot < 5) activeSlot += 1;
        drawFooter();
        showToast(`Đã gắn ${it.name}`);
      });
      grid.appendChild(row);
    }
  }

  openModal("Chọn Trang Bị", toolbar, grid, "");
  draw();
  drawFooter();

  document.getElementById("equipSearch").addEventListener("input", (e) => {
    query = e.target.value.trim();
    draw();
  });
  document.querySelectorAll("#equipCatFilters .filter-pill").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#equipCatFilters .filter-pill").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      cat = b.dataset.cat;
      draw();
    });
  });
  document.querySelectorAll("#equipLvlFilters .filter-pill").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#equipLvlFilters .filter-pill").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      lvl = b.dataset.lvl;
      draw();
    });
  });
}

/* 3. Enchantment Picker Modal */
function openEnchantmentModal() {
  const preset = getCurrentPreset();
  const ench = preset.enchantments;
  const factions = Object.keys(FACTION_COLORS);

  const container = document.createElement("div");
  container.className = "ench-picker-layout";

  function draw() {
    container.innerHTML = "";

    // Main faction column
    const mainCol = document.createElement("div");
    mainCol.className = "ench-section";
    mainCol.innerHTML = `
      <h3>Nhánh Chính (3 Cấp)</h3>
      <div class="filter-pills">
        ${factions
          .map(
            (f) =>
              `<button class="filter-pill${f === ench.mainFaction ? " active" : ""}" data-main-fac="${f}">${f}</button>`
          )
          .join("")}
      </div>
    `;
    [1, 2, 3].forEach((tier, idx) => {
      const opts = state.data.enchantments.filter((e) => e.faction === ench.mainFaction && e.tier === tier);
      const block = document.createElement("div");
      block.className = "ench-tier-block";
      block.innerHTML = `<div class="ench-tier-label">Cấp ${tier}</div><div class="ench-options"></div>`;
      const optWrap = block.querySelector(".ench-options");
      opts.forEach((o) => {
        const card = document.createElement("div");
        card.className = `ench-opt${ench.main[idx] === o.slug ? " active" : ""}`;
        card.title = o.description;
        card.innerHTML = `<img src="./${o.icon}" alt="${escapeHtml(o.name)}" /><span>${escapeHtml(o.name)}</span>`;
        card.addEventListener("click", () => {
          ench.main[idx] = o.slug;
          persistPresets();
          renderEnchantmentsCard();
          draw();
        });
        optWrap.appendChild(card);
      });
      mainCol.appendChild(block);
    });

    // Sub faction column
    const subCol = document.createElement("div");
    subCol.className = "ench-section";
    const subFactions = factions.filter((f) => f !== ench.mainFaction);
    if (!subFactions.includes(ench.subFaction)) ench.subFaction = subFactions[0];

    subCol.innerHTML = `
      <h3>Nhánh Phụ (2 Cấp)</h3>
      <div class="filter-pills">
        ${subFactions
          .map(
            (f) =>
              `<button class="filter-pill${f === ench.subFaction ? " active" : ""}" data-sub-fac="${f}">${f}</button>`
          )
          .join("")}
      </div>
    `;
    [1, 2].forEach((tier, idx) => {
      const opts = state.data.enchantments.filter((e) => e.faction === ench.subFaction && e.tier === tier);
      const block = document.createElement("div");
      block.className = "ench-tier-block";
      block.innerHTML = `<div class="ench-tier-label">Cấp ${tier}</div><div class="ench-options"></div>`;
      const optWrap = block.querySelector(".ench-options");
      opts.forEach((o) => {
        const card = document.createElement("div");
        card.className = `ench-opt${ench.sub[idx] === o.slug ? " active" : ""}`;
        card.title = o.description;
        card.innerHTML = `<img src="./${o.icon}" alt="${escapeHtml(o.name)}" /><span>${escapeHtml(o.name)}</span>`;
        card.addEventListener("click", () => {
          ench.sub[idx] = o.slug;
          persistPresets();
          renderEnchantmentsCard();
          draw();
        });
        optWrap.appendChild(card);
      });
      subCol.appendChild(block);
    });

    container.appendChild(mainCol);
    container.appendChild(subCol);

    container.querySelectorAll("[data-main-fac]").forEach((b) => {
      b.addEventListener("click", () => {
        ench.mainFaction = b.dataset.mainFac;
        ench.main = [1, 2, 3].map(
          (t) => state.data.enchantments.find((e) => e.faction === ench.mainFaction && e.tier === t)?.slug || null
        );
        if (ench.subFaction === ench.mainFaction) {
          ench.subFaction = factions.find((f) => f !== ench.mainFaction);
          ench.sub = [1, 2].map(
            (t) => state.data.enchantments.find((e) => e.faction === ench.subFaction && e.tier === t)?.slug || null
          );
        }
        persistPresets();
        renderEnchantmentsCard();
        draw();
      });
    });

    container.querySelectorAll("[data-sub-fac]").forEach((b) => {
      b.addEventListener("click", () => {
        ench.subFaction = b.dataset.subFac;
        ench.sub = [1, 2].map(
          (t) => state.data.enchantments.find((e) => e.faction === ench.subFaction && e.tier === t)?.slug || null
        );
        persistPresets();
        renderEnchantmentsCard();
        draw();
      });
    });
  }

  openModal("Chọn Phù Hiệu", "", container, `<span></span><button class="btn-gold" id="btnEnchDone">Xong</button>`);
  draw();
  document.getElementById("btnEnchDone").addEventListener("click", closeModal);
}

/* 4. Arcana Picker Modal */
function openArcanaModal() {
  const preset = getCurrentPreset();
  let activeColor = "Ngọc Đỏ";
  let activeLevel = "Cấp III";

  const toolbar = `
    <div class="filter-pills" id="arcColorFilters">
      ${ARCANA_COLORS.map((c) => `<button class="filter-pill${c.key === activeColor ? " active" : ""}" data-col="${c.key}">${c.key}</button>`).join("")}
    </div>
    <div class="filter-pills" id="arcLvlFilters">
      ${["Cấp III", "Cấp II", "Cấp I"].map((l) => `<button class="filter-pill${l === activeLevel ? " active" : ""}" data-lvl="${l}">${l}</button>`).join("")}
    </div>
  `;

  const listWrap = document.createElement("div");
  listWrap.className = "item-grid";

  function colorUsed(colorKey) {
    return Object.entries(preset.arcanas).reduce((sum, [slug, cnt]) => {
      const a = state.maps.arcanas[slug];
      return a && a.color === colorKey ? sum + cnt : sum;
    }, 0);
  }

  function updateFooter() {
    const summary = computeArcanaSummary(preset.arcanas);
    const footer = document.getElementById("modalFooter");
    footer.innerHTML = `
      <span style="font-size:0.86rem;color:#cfe0ff">
        Tổng cấp ngọc: <strong style="color:#ffe08a">${summary.totalLevel}</strong>
        (${ARCANA_COLORS.map((c) => `${c.short}: ${summary.byColor[c.key].count}/10`).join(" • ")})
      </span>
      <div style="display:flex;gap:8px">
        <button class="btn-secondary" id="btnClearArcanas">Xóa hết ngọc</button>
        <button class="btn-gold" id="btnArcDone">Xong</button>
      </div>
    `;
    document.getElementById("btnClearArcanas").addEventListener("click", () => {
      preset.arcanas = {};
      persistPresets();
      renderArcanasCard();
      draw();
      updateFooter();
    });
    document.getElementById("btnArcDone").addEventListener("click", closeModal);
  }

  function draw() {
    listWrap.innerHTML = "";
    const items = state.data.arcanas.filter((a) => a.color === activeColor && a.level === activeLevel);
    for (const a of items) {
      const qty = preset.arcanas[a.slug] || 0;
      const row = document.createElement("div");
      row.className = "arcana-row";
      row.innerHTML = `
        <img src="./${a.icon}" alt="${escapeHtml(a.name)}" loading="lazy" />
        <div class="arcana-row__info">
          <div class="item-row__name">${escapeHtml(a.name)}</div>
          <div class="item-row__desc">${escapeHtml((a.stats || []).join(" • ") || a.level)}</div>
        </div>
        <div class="arcana-row__controls">
          <button class="qty-btn" data-act="sub">-1</button>
          <span class="qty-val">${qty}</span>
          <button class="qty-btn" data-act="add">+1</button>
          <button class="qty-btn" data-act="fill">x10</button>
        </div>
      `;
      row.querySelector('[data-act="sub"]').addEventListener("click", () => {
        if (qty > 0) {
          preset.arcanas[a.slug] = qty - 1;
          if (preset.arcanas[a.slug] <= 0) delete preset.arcanas[a.slug];
          persistPresets();
          renderArcanasCard();
          draw();
          updateFooter();
        }
      });
      row.querySelector('[data-act="add"]').addEventListener("click", () => {
        if (colorUsed(a.color) >= 10) {
          showToast(`Đã đủ 10 viên ${a.color}`);
          return;
        }
        preset.arcanas[a.slug] = qty + 1;
        persistPresets();
        renderArcanasCard();
        draw();
        updateFooter();
      });
      row.querySelector('[data-act="fill"]').addEventListener("click", () => {
        // Clear same color then fill 10
        for (const slug of Object.keys(preset.arcanas)) {
          if (state.maps.arcanas[slug]?.color === a.color) delete preset.arcanas[slug];
        }
        preset.arcanas[a.slug] = 10;
        persistPresets();
        renderArcanasCard();
        draw();
        updateFooter();
      });
      listWrap.appendChild(row);
    }
  }

  openModal("Chọn Bảng Ngọc (tối đa 10 viên mỗi màu)", toolbar, listWrap, "");
  draw();
  updateFooter();

  document.querySelectorAll("#arcColorFilters .filter-pill").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#arcColorFilters .filter-pill").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      activeColor = b.dataset.col;
      draw();
    });
  });
  document.querySelectorAll("#arcLvlFilters .filter-pill").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#arcLvlFilters .filter-pill").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      activeLevel = b.dataset.lvl;
      draw();
    });
  });
}

/* Arcana Stats Preview Modal */
function openArcanaStatsModal() {
  const preset = getCurrentPreset();
  const summary = computeArcanaSummary(preset.arcanas);
  const wrap = document.createElement("div");
  const lines = Object.entries(summary.statTotals);
  if (!lines.length) {
    wrap.innerHTML = `<p style="color:#93a7d1">Chưa có ngọc nào hoặc các viên ngọc đã chọn không có chỉ số chi tiết.</p>`;
  } else {
    wrap.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
        ${lines
          .map(
            ([k, v]) => `
          <div class="item-row" style="cursor:default;justify-content:space-between;align-items:center">
            <span style="font-size:0.86rem;color:#cfe0ff">${escapeHtml(k)}</span>
            <strong style="color:#ffe08a">+${Number.isInteger(v) ? v : v.toFixed(1)}</strong>
          </div>`
          )
          .join("")}
      </div>
    `;
  }
  openModal(`Tổng chỉ số Ngọc (Cấp ${summary.totalLevel})`, "", wrap);
}

/* 5. Talent Picker Modal */
function openTalentModal() {
  const preset = getCurrentPreset();
  const grid = document.createElement("div");
  grid.className = "item-grid";

  for (const t of state.data.talents) {
    const row = document.createElement("div");
    row.className = "item-row";
    if (preset.talent === t.slug) row.style.borderColor = "#ffe08a";
    row.innerHTML = `
      <img src="./${t.icon}" alt="${escapeHtml(t.name)}" style="border-radius:50%" />
      <div class="item-row__info">
        <div class="item-row__top"><span class="item-row__name">${escapeHtml(t.name)}</span></div>
        <div class="item-row__desc">${escapeHtml(t.description)}</div>
      </div>
    `;
    row.addEventListener("click", () => {
      preset.talent = t.slug;
      persistPresets();
      renderTalentCard();
      closeModal();
      showToast(`Đã chọn phụ trợ ${t.name}`);
    });
    grid.appendChild(row);
  }
  openModal("Chọn Phép Bổ Trợ", "", grid);
}

/* 6. Saved Builds Modal */
function openSavedBuildsModal() {
  const wrap = document.createElement("div");
  function draw() {
    wrap.innerHTML = "";
    if (!state.savedBuilds.length) {
      wrap.innerHTML = `<p style="color:#93a7d1;text-align:center;padding:24px">Chưa có phương án nào được lưu. Bấm nút <strong>Lưu</strong> để lưu bộ trang bị hiện tại.</p>`;
      return;
    }
    state.savedBuilds.forEach((entry, idx) => {
      const hero = state.maps.heroes[entry.heroSlug];
      const card = document.createElement("div");
      card.className = "saved-card";
      card.innerHTML = `
        <div class="saved-card__left">
          ${hero ? `<img class="saved-card__avatar" src="./${hero.avatar}" alt="${escapeHtml(hero.name)}" />` : ""}
          <div>
            <div style="font-weight:700;color:#fff">${escapeHtml(hero?.name || entry.heroSlug)} — <span style="color:#ffe08a">${escapeHtml(entry.build.name)}</span></div>
            <div style="font-size:0.76rem;color:#93a7d1">Lưu lúc: ${new Date(entry.savedAt).toLocaleString("vi-VN")}</div>
          </div>
        </div>
        <div class="saved-card__actions">
          <button class="btn-gold" style="height:34px;padding:0 14px;font-size:0.8rem" data-load="${idx}">Áp dụng</button>
          <button class="btn-secondary" style="height:34px;padding:0 12px;font-size:0.8rem;color:#f87171" data-del="${idx}">Xóa</button>
        </div>
      `;
      card.querySelector("[data-load]").addEventListener("click", () => {
        state.heroSlug = entry.heroSlug;
        getPresetsForHero(entry.heroSlug)[state.activePresetIdx] = structuredClone(entry.build);
        persistPresets();
        renderAll();
        closeModal();
        showToast(`Đã tải phương án ${entry.build.name}`);
      });
      card.querySelector("[data-del]").addEventListener("click", () => {
        state.savedBuilds.splice(idx, 1);
        persistSavedBuilds();
        renderAll();
        draw();
      });
      wrap.appendChild(card);
    });
  }
  openModal(`Phương án đã lưu (${state.savedBuilds.length})`, "", wrap);
  draw();
}

/* ==================== EXPORT / COPY / CANVAS PNG ==================== */
function buildExportObject() {
  const hero = state.maps.heroes[state.heroSlug];
  const preset = getCurrentPreset();
  return {
    app: "ATG-Repository",
    version: "1.0",
    exportedAt: new Date().toISOString(),
    heroSlug: state.heroSlug,
    heroName: hero?.name || state.heroSlug,
    build: structuredClone(preset),
  };
}

function buildTextSummary() {
  const hero = state.maps.heroes[state.heroSlug];
  const p = getCurrentPreset();
  const equips = p.equipments.map((s) => state.maps.equipments[s]?.name || "(Trống)").join(" → ");
  const mainEnch = p.enchantments.main.map((s) => state.maps.enchantments[s]?.name || "-").join(" / ");
  const subEnch = p.enchantments.sub.map((s) => state.maps.enchantments[s]?.name || "-").join(" / ");
  const arcSummary = computeArcanaSummary(p.arcanas);
  const arcList = Object.entries(p.arcanas)
    .filter(([, c]) => c > 0)
    .map(([s, c]) => `${state.maps.arcanas[s]?.name || s} x${c}`)
    .join(", ");
  const talent = state.maps.talents[p.talent]?.name || "Chưa chọn";

  return [
    `⚔️ [${hero?.name || state.heroSlug}] — Phương án: ${p.name}`,
    `🛡️ Trang bị: ${equips}`,
    `✨ Phù hiệu: ${p.enchantments.mainFaction} (${mainEnch}) + ${p.enchantments.subFaction} (${subEnch})`,
    `💎 Ngọc (Cấp ${arcSummary.totalLevel}): ${arcList || "Chưa chọn"}`,
    `⚡ Phụ trợ: ${talent}`,
  ].join("\n");
}

function encodeShareLink() {
  const payload = { h: state.heroSlug, b: getCurrentPreset() };
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  const url = new URL(window.location.href);
  url.hash = `build=${b64}`;
  return url.toString();
}

function tryLoadFromHash() {
  if (!window.location.hash.startsWith("#build=")) return;
  try {
    const b64 = window.location.hash.slice("#build=".length);
    const obj = JSON.parse(decodeURIComponent(escape(atob(b64))));
    if (obj.h && state.maps.heroes[obj.h] && obj.b) {
      state.heroSlug = obj.h;
      getPresetsForHero(obj.h)[0] = obj.b;
      state.activePresetIdx = 0;
      showToast(`Đã tải phương án chia sẻ cho ${state.maps.heroes[obj.h].name}`);
    }
  } catch (e) {
    console.warn("Invalid share hash:", e);
  }
}

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function renderBuildCardCanvas() {
  const W = 1280;
  const H = 720;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const hero = state.maps.heroes[state.heroSlug];
  const preset = getCurrentPreset();

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0a132c");
  bg.addColorStop(0.5, "#111f47");
  bg.addColorStop(1, "#070d1f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Hero splash on left half
  if (hero?.splash) {
    const splash = await loadImg(`./${hero.splash}`);
    if (splash) {
      ctx.save();
      drawRoundedRect(ctx, 36, 86, 560, 586, 20);
      ctx.clip();
      const scale = Math.max(560 / splash.width, 586 / splash.height);
      const dw = splash.width * scale;
      const dh = splash.height * scale;
      ctx.drawImage(splash, 36 + (560 - dw) / 2, 86 + (586 - dh) / 4, dw, dh);
      const fade = ctx.createLinearGradient(0, 420, 0, 672);
      fade.addColorStop(0, "rgba(7,13,31,0)");
      fade.addColorStop(1, "rgba(7,13,31,0.92)");
      ctx.fillStyle = fade;
      ctx.fillRect(36, 420, 560, 252);
      ctx.restore();

      ctx.strokeStyle = "rgba(120, 175, 255, 0.35)";
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 36, 86, 560, 586, 20);
      ctx.stroke();
    }
  }

  // Header
  ctx.fillStyle = "#ffe08a";
  ctx.font = "700 32px 'Be Vietnam Pro', sans-serif";
  ctx.fillText("Chuẩn bị", 40, 56);
  ctx.fillStyle = "#93a7d1";
  ctx.font = "500 18px 'Be Vietnam Pro', sans-serif";
  ctx.fillText(`ATG Build Studio  •  ${preset.name}`, 195, 54);

  // Hero nameplate
  ctx.fillStyle = "rgba(12, 22, 54, 0.9)";
  drawRoundedRect(ctx, 146, 606, 340, 48, 24);
  ctx.fill();
  ctx.strokeStyle = "rgba(240, 204, 110, 0.65)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 22px 'Be Vietnam Pro', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${hero?.name || state.heroSlug}  •  ${(hero?.roles || []).join("/")}`, 316, 638);
  ctx.textAlign = "left";

  // Helper to draw right-side cards
  const rx = 626;
  const rw = 618;
  function cardBox(y, h, label, meta) {
    ctx.fillStyle = "rgba(18, 30, 66, 0.85)";
    drawRoundedRect(ctx, rx, y, rw, h, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(96, 150, 255, 0.3)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#8ea8db";
    ctx.font = "600 17px 'Be Vietnam Pro', sans-serif";
    ctx.fillText(label, rx + 20, y + 30);
    if (meta) {
      ctx.fillStyle = "#f0cc6e";
      ctx.textAlign = "right";
      ctx.fillText(meta, rx + rw - 20, y + 30);
      ctx.textAlign = "left";
    }
  }

  // Card 1: Equipments
  const totalGold = preset.equipments.reduce((s, sl) => s + (state.maps.equipments[sl]?.price || 0), 0);
  cardBox(86, 142, "Trang bị", `${totalGold.toLocaleString("vi-VN")} vàng`);
  for (let i = 0; i < 6; i++) {
    const ix = rx + 20 + i * 98;
    const iy = 132;
    const it = preset.equipments[i] ? state.maps.equipments[preset.equipments[i]] : null;
    ctx.fillStyle = "#091026";
    drawRoundedRect(ctx, ix, iy, 82, 82, 10);
    ctx.fill();
    if (it?.icon) {
      const img = await loadImg(`./${it.icon}`);
      if (img) {
        ctx.save();
        drawRoundedRect(ctx, ix, iy, 82, 82, 10);
        ctx.clip();
        ctx.drawImage(img, ix, iy, 82, 82);
        ctx.restore();
      }
    }
    ctx.strokeStyle = "rgba(120, 175, 255, 0.45)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, ix, iy, 82, 82, 10);
    ctx.stroke();
  }

  // Card 2: Enchantments
  const ench = preset.enchantments;
  cardBox(244, 134, "Phù hiệu", `${ench.mainFaction} + ${ench.subFaction}`);
  const mainCol = FACTION_COLORS[ench.mainFaction] || "#22c55e";
  const subCol = FACTION_COLORS[ench.subFaction] || "#38bdf8";
  const drawCircleImg = async (cx, cy, r, src, border) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#081026";
    ctx.fill();
    if (src) {
      const img = await loadImg(`./${src}`);
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
        ctx.restore();
      }
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = border;
    ctx.lineWidth = 3;
    ctx.stroke();
  };

  ctx.strokeStyle = mainCol;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rx + 60, 326);
  ctx.lineTo(rx + 250, 326);
  ctx.stroke();

  const mainPos = [
    [rx + 60, 326, 28],
    [rx + 150, 326, 28],
    [rx + 250, 326, 36],
  ];
  for (let i = 0; i < 3; i++) {
    const it = ench.main[i] ? state.maps.enchantments[ench.main[i]] : null;
    await drawCircleImg(mainPos[i][0], mainPos[i][1], mainPos[i][2], it?.icon, mainCol);
  }
  const subPos = [
    [rx + 365, 326, 24],
    [rx + 435, 326, 24],
  ];
  for (let i = 0; i < 2; i++) {
    const it = ench.sub[i] ? state.maps.enchantments[ench.sub[i]] : null;
    await drawCircleImg(subPos[i][0], subPos[i][1], subPos[i][2], it?.icon, subCol);
  }

  // Card 3: Arcanas
  const arcSummary = computeArcanaSummary(preset.arcanas);
  cardBox(394, 134, "Ngọc", `${arcSummary.totalCount}/30 viên`);
  ctx.beginPath();
  ctx.arc(rx + 62, 476, 32, 0, Math.PI * 2);
  ctx.fillStyle = "#1b3375";
  ctx.fill();
  ctx.strokeStyle = "#6ea8fe";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 24px 'Be Vietnam Pro', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(arcSummary.totalLevel), rx + 62, 485);

  for (let i = 0; i < ARCANA_COLORS.length; i++) {
    const c = ARCANA_COLORS[i];
    const b = arcSummary.byColor[c.key];
    const cx = rx + 160 + i * 105;
    await drawCircleImg(cx, 468, 25, b.sampleIcon, c.ring);
    ctx.fillStyle = "#cfe0ff";
    ctx.font = "700 14px 'Be Vietnam Pro', sans-serif";
    ctx.fillText(`x${b.count}`, cx, 512);
  }
  ctx.textAlign = "left";

  // Card 4: Talent
  const talent = preset.talent ? state.maps.talents[preset.talent] : null;
  cardBox(544, 128, "Phụ trợ", talent?.name || "Chưa chọn");
  await drawCircleImg(rx + 62, 622, 30, talent?.icon, "#5eead4");
  if (talent?.description) {
    ctx.fillStyle = "#9fb8e8";
    ctx.font = "400 15px 'Be Vietnam Pro', sans-serif";
    const desc = talent.description.length > 90 ? talent.description.slice(0, 90) + "…" : talent.description;
    ctx.fillText(desc, rx + 112, 626);
  }

  return canvas;
}

/* ==================== WIRE UP EVENTS ==================== */
function bindEvents() {
  // Card chevrons
  document.querySelectorAll(".card-chevron").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.open;
      if (target === "equipments") openEquipmentModal();
      else if (target === "enchantments") openEnchantmentModal();
      else if (target === "arcanas") openArcanaModal();
      else if (target === "talents") openTalentModal();
    });
  });

  document.getElementById("btnOpenHeroModal").addEventListener("click", openHeroModal);
  document.getElementById("btnHeroInfo").addEventListener("click", openHeroInfoModal);
  document.getElementById("btnViewArcanaStats").addEventListener("click", (e) => {
    e.stopPropagation();
    openArcanaStatsModal();
  });

  document.getElementById("btnResetBuild").addEventListener("click", () => {
    if (confirm("Đặt lại phương án hiện tại về trống?")) {
      getPresetsForHero(state.heroSlug)[state.activePresetIdx] = makeEmptyPreset(state.activePresetIdx);
      persistPresets();
      renderAll();
      showToast("Đã đặt lại phương án");
    }
  });

  document.getElementById("btnRenamePreset").addEventListener("click", () => {
    const p = getCurrentPreset();
    const next = prompt("Nhập tên phương án mới:", p.name);
    if (next && next.trim()) {
      p.name = next.trim().slice(0, 24);
      persistPresets();
      renderPresetTabs();
      showToast(`Đã đổi tên thành "${p.name}"`);
    }
  });

  // Save build
  document.getElementById("btnSaveBuild").addEventListener("click", () => {
    const p = getCurrentPreset();
    state.savedBuilds.unshift({
      id: Date.now(),
      savedAt: new Date().toISOString(),
      heroSlug: state.heroSlug,
      build: structuredClone(p),
    });
    persistSavedBuilds();
    persistPresets();
    renderAll();
    showToast(`Đã lưu phương án "${p.name}"`);
  });

  document.getElementById("btnSavedList").addEventListener("click", openSavedBuildsModal);

  // Dropdown toggles
  const copyDd = document.getElementById("copyDropdown");
  const dlDd = document.getElementById("downloadDropdown");
  document.getElementById("btnCopyMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    dlDd.classList.add("hidden");
    copyDd.classList.toggle("hidden");
  });
  document.getElementById("btnDownloadMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    copyDd.classList.add("hidden");
    dlDd.classList.toggle("hidden");
  });
  document.addEventListener("click", () => {
    copyDd.classList.add("hidden");
    dlDd.classList.add("hidden");
  });

  // Copy actions
  document.getElementById("btnCopyText").addEventListener("click", async () => {
    await navigator.clipboard.writeText(buildTextSummary());
    showToast("Đã copy văn bản phương án vào bộ nhớ tạm!");
  });

  document.getElementById("btnCopyLink").addEventListener("click", async () => {
    await navigator.clipboard.writeText(encodeShareLink());
    showToast("Đã copy link chia sẻ phương án!");
  });

  document.getElementById("btnCopyImage").addEventListener("click", async () => {
    try {
      const canvas = await renderBuildCardCanvas();
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("Đã copy ảnh PNG phương án vào bộ nhớ tạm!");
    } catch (err) {
      console.error(err);
      showToast("Trình duyệt không hỗ trợ copy ảnh trực tiếp — hãy dùng Tải ảnh PNG.");
    }
  });

  // Download actions
  document.getElementById("btnDownloadPng").addEventListener("click", async () => {
    const canvas = await renderBuildCardCanvas();
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `ATG-${state.heroSlug}-${Date.now()}.png`;
    a.click();
    showToast("Đã tải ảnh PNG phương án!");
  });

  document.getElementById("btnDownloadJson").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(buildExportObject(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ATG-${state.heroSlug}-build.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast("Đã tải file JSON phương án!");
  });

  document.getElementById("btnImportJson").addEventListener("click", () => {
    document.getElementById("importFileInput").click();
  });

  document.getElementById("importFileInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const obj = JSON.parse(await file.text());
      if (obj.heroSlug && state.maps.heroes[obj.heroSlug] && obj.build) {
        state.heroSlug = obj.heroSlug;
        getPresetsForHero(obj.heroSlug)[state.activePresetIdx] = obj.build;
        persistPresets();
        renderAll();
        showToast(`Đã nhập phương án cho ${state.maps.heroes[obj.heroSlug].name}`);
      } else {
        showToast("File JSON không đúng định dạng ATG Build!");
      }
    } catch {
      showToast("Không đọc được file JSON!");
    }
    e.target.value = "";
  });

  // Modal close
  document.getElementById("btnCloseModal").addEventListener("click", closeModal);
  document.getElementById("modalBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "modalBackdrop") closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });
}

/* ==================== INIT ==================== */
async function init() {
  try {
    const [heroes, equipments, arcanas, enchantments, talents] = await Promise.all([
      fetch("./data/heroes.json").then((r) => r.json()),
      fetch("./data/equipments.json").then((r) => r.json()),
      fetch("./data/arcanas.json").then((r) => r.json()),
      fetch("./data/enchantments.json").then((r) => r.json()),
      fetch("./data/talents.json").then((r) => r.json()),
    ]);

    state.data = { heroes, equipments, arcanas, enchantments, talents };
    for (const k of Object.keys(state.data)) {
      state.maps[k] = Object.fromEntries(state.data[k].map((x) => [x.slug, x]));
    }

    try {
      const savedP = localStorage.getItem(STORAGE_KEY_PRESETS);
      if (savedP) state.presetsByHero = JSON.parse(savedP);
      const savedB = localStorage.getItem(STORAGE_KEY_SAVED);
      if (savedB) state.savedBuilds = JSON.parse(savedB);
    } catch {}

    if (!state.maps.heroes[state.heroSlug] && heroes.length) {
      state.heroSlug = heroes[0].slug;
    }

    tryLoadFromHash();
    bindEvents();
    renderAll();
  } catch (err) {
    console.error("Failed to initialize ATG Build Studio:", err);
    document.body.innerHTML = `<div style="padding:40px;color:#fff;font-family:sans-serif">Không tải được dữ liệu JSON. Hãy chạy qua HTTP server (ví dụ: <code>python -m http.server 8080</code>) hoặc GitHub Pages.</div>`;
  }
}

init();
