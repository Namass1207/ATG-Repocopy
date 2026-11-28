/* ATG Build Studio — AoV Tactics & Guides (facebook.com/aovtacticsguides)
 * Animated Preparation & Loadout Builder powered by ATG-Repository
 */

const STORAGE_KEY_PRESETS = "atg_aov_presets_v1";
const STORAGE_KEY_SAVED = "atg_aov_saved_builds_v1";
const STORAGE_KEY_CROPS = "atg_aov_hero_crops_v1";
const ATG_BRAND = {
  short: "ATG",
  full: "AoV Tactics & Guides",
  url: "https://www.facebook.com/aovtacticsguides",
  handle: "fb.com/aovtacticsguides",
};

const FACTION_COLORS = {
  "Rừng nguyên sinh": "#22c55e",
  "Thành khởi nguyên": "#38bdf8",
  "Tháp quang minh": "#f59e0b",
  "Vực hỗn mang": "#ef4444",
};

const FACTION_ICONS = {
  "Rừng nguyên sinh": "enchantments/factions/rung-nguyen-sinh.webp",
  "Thành khởi nguyên": "enchantments/factions/thanh-khoi-nguyen.webp",
  "Tháp quang minh": "enchantments/factions/thap-quang-minh.webp",
  "Vực hỗn mang": "enchantments/factions/vuc-hon-mang.webp",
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

const ARCANA_LEVEL_NUM = { "Cấp I": 1, "Cấp II": 2, "Cấp III": 3 };
const ARCANA_LEVEL_ROMAN = { 1: "I", 2: "II", 3: "III" };

function getRecipeGraph(selectedSlug) {
  const related = new Set();
  const edges = [];
  if (!selectedSlug) return { related, edges };
  related.add(selectedSlug);

  // Ancestors (components leading into selectedSlug) — read directly from data/equipments.json
  const upQueue = [selectedSlug];
  while (upQueue.length) {
    const cur = upQueue.shift();
    const item = state.maps.equipments[cur];
    for (const comp of item?.recipe || []) {
      edges.push([comp, cur]);
      if (!related.has(comp)) {
        related.add(comp);
        upQueue.push(comp);
      }
    }
  }

  // Descendants (upgrades built from selectedSlug)
  const downQueue = [selectedSlug];
  while (downQueue.length) {
    const cur = downQueue.shift();
    for (const parent of state.data.equipments) {
      if ((parent.recipe || []).includes(cur)) {
        edges.push([cur, parent.slug]);
        if (!related.has(parent.slug)) {
          related.add(parent.slug);
          downQueue.push(parent.slug);
        }
      }
    }
  }
  return { related, edges };
}

const state = {
  data: { heroes: [], equipments: [], arcanas: [], enchantments: [], talents: [] },
  maps: { heroes: {}, equipments: {}, arcanas: {}, enchantments: {}, talents: {} },
  heroSlug: "trieu-van",
  activePresetIdx: 0,
  presetsByHero: {},
  savedBuilds: [],
  heroCrops: {}, // { [heroSlug]: { x: 50, y: 18, scale: 1 } }
  soundEnabled: true,
  currentSubView: null,
};

/* ==================== SUBTLE GAME UI SOUND (WEB AUDIO) ==================== */
let audioCtx = null;
function playSfx(type = "click") {
  if (!state.soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === "equip") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === "remove") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === "open") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.11);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now);
      osc.stop(now + 0.13);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(780, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.045);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.start(now);
      osc.stop(now + 0.055);
    }
  } catch {}
}

/* ==================== FLYING ITEM ANIMATION ==================== */
function flyIconToTarget(fromEl, toEl, imgSrc, onLand) {
  if (!fromEl || !toEl || !imgSrc) {
    if (onLand) onLand();
    return;
  }
  const fromRect = fromEl.getBoundingClientRect();
  const toRect = toEl.getBoundingClientRect();

  const clone = document.createElement("div");
  clone.className = "flying-item-clone";
  clone.style.left = `${fromRect.left}px`;
  clone.style.top = `${fromRect.top}px`;
  clone.style.width = `${fromRect.width}px`;
  clone.style.height = `${fromRect.height}px`;
  clone.innerHTML = `<img src="${imgSrc}" alt="" />`;
  document.body.appendChild(clone);

  // Force reflow then fly to target
  clone.getBoundingClientRect();
  requestAnimationFrame(() => {
    clone.style.left = `${toRect.left}px`;
    clone.style.top = `${toRect.top}px`;
    clone.style.width = `${toRect.width}px`;
    clone.style.height = `${toRect.height}px`;
    clone.style.transform = "scale(1.05)";
  });

  setTimeout(() => {
    clone.remove();
    if (onLand) onLand();
  }, 370);
}

/* ==================== HELPERS ==================== */
function makeEmptyPreset(index) {
  return {
    name: index === 0 ? "Mặc định" : `Phương án ${index + 1}`,
    equipments: [null, null, null, null, null, null],
    buildPath: Array(12).fill(null),
    enchantments: {
      mainFaction: "Rừng nguyên sinh",
      main: [null, null, null],
      subFaction: "Thành khởi nguyên",
      subFactions: ["Thành khởi nguyên", "Thành khởi nguyên"],
      sub: [null, null],
    },
    arcanas: {},
    talent: null,
  };
}

function ensureBuildPath(preset) {
  if (!Array.isArray(preset.buildPath)) preset.buildPath = Array(12).fill(null);
  while (preset.buildPath.length < 12) preset.buildPath.push(null);
  if (preset.buildPath.length > 12) preset.buildPath = preset.buildPath.slice(0, 12);
  return preset.buildPath;
}

function normalizeEnchantments(ench) {
  const factions = Object.keys(FACTION_COLORS);
  if (!ench.mainFaction || !factions.includes(ench.mainFaction)) ench.mainFaction = factions[0];
  const fallbackSub = factions.find((f) => f !== ench.mainFaction);
  if (!Array.isArray(ench.subFactions) || ench.subFactions.length < 2) {
    const sf = ench.subFaction && ench.subFaction !== ench.mainFaction ? ench.subFaction : fallbackSub;
    ench.subFactions = [sf, sf];
  }
  ench.subFactions = ench.subFactions.map((f) => (f && f !== ench.mainFaction && factions.includes(f) ? f : fallbackSub));
  ench.subFaction = ench.subFactions[0] === ench.subFactions[1]
    ? ench.subFactions[0]
    : `${ench.subFactions[0]} / ${ench.subFactions[1]}`;
  return ench;
}

function getSubSlotTier(ench, idx) {
  // AoV rule: Slot 0 is always Tier 1; Slot 1 is Tier 2 if same faction as Slot 0, otherwise Tier 1!
  if (idx === 0) return 1;
  return ench.subFactions[0] === ench.subFactions[1] ? 2 : 1;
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
    if (slug === "trieu-van") state.presetsByHero[slug][0] = makeDefaultTrieuVanPreset();
  }
  return state.presetsByHero[slug];
}

function getCurrentPreset() {
  return getPresetsForHero(state.heroSlug)[state.activePresetIdx];
}

function persistPresets() {
  try { localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(state.presetsByHero)); } catch {}
}

function persistSavedBuilds() {
  try { localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(state.savedBuilds)); } catch {}
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2500);
}

function showTooltip(e, title, lines) {
  const tt = document.getElementById("tooltip");
  tt.innerHTML = `<strong>${escapeHtml(title)}</strong>${lines.map((l) => `<div>${formatRichText(l)}</div>`).join("")}`;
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

function formatRichText(raw) {
  let html = escapeHtml(raw || "");
  // Highlight magic damage / AP / magic stats (purple/magenta)
  html = html.replace(/(sát thương phép|ST phép|công phép|xuyên giáp phép|hút máu phép|giáp phép)/gi, '<span class="rt-ap">$1</span>');
  // Highlight physical damage / AD / physical stats (orange)
  html = html.replace(/(sát thương vật lý|ST vật lý|công vật lý|xuyên giáp|hút máu|chí mạng)/gi, '<span class="rt-ad">$1</span>');
  // Highlight true damage (bright bold white)
  html = html.replace(/(sát thương chuẩn|ST chuẩn)/gi, '<span class="rt-true">$1</span>');
  // Highlight shield / heal / mana / defensive buffs (teal/cyan)
  html = html.replace(/(lá chắn|miễn chịu sát thương|miễn dịch|miễn thương|siêu hồi máu|hồi máu|máu tối đa|năng lượng tối đa|năng lượng|giảm hồi chiêu|hồi sinh|tốc chạy|tốc đánh)/gi, '<span class="rt-buff">$1</span>');
  // Highlight CC & burn keywords (gold)
  html = html.replace(/(làm chậm|làm choáng|khống chế|hóa giải|thiêu đốt|khiêu khích|hất tung|đánh lui|hóa đá)/gi, '<span class="rt-cc">$1</span>');
  // Highlight numbers, ranges, percentages, durations (gold)
  html = html.replace(/(\+?\d+(?:[.,]\d+)?(?:\s*-\s*\d+(?:[.,]\d+)?)?(?:%|\s*giây)?)/gi, '<span class="rt-num">$1</span>');
  return html.replace(/\n/g, "<br>");
}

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
        const label = m[1].trim();
        const isPct = m[3] === "%";
        const val = parseFloat(m[2]) * count;
        if (!statTotals[label]) statTotals[label] = { value: 0, isPct };
        statTotals[label].value += val;
      } else {
        if (!statTotals[line]) statTotals[line] = { value: 0, isPct: false, raw: true };
        statTotals[line].value += count;
      }
    }
  }
  return { totalLevel, totalCount, byColor, statTotals };
}

function formatStatVal(entry) {
  if (typeof entry === "number") return `+${Number.isInteger(entry) ? entry : entry.toFixed(1)}`;
  const num = Number.isInteger(entry.value) ? entry.value : Number(entry.value.toFixed(1));
  return entry.isPct ? `+${num}%` : `+${num}`;
}

const AVIX_STAT_LABELS = {
  attackDamage: ["Công vật lý", "Attack Damage", false],
  abilityPower: ["Công phép", "Ability Power", false],
  attackSpeed: ["Tốc đánh", "Attack Speed", true],
  criticalRate: ["Tỷ lệ chí mạng", "Critical Rate", true],
  criticalDamage: ["ST chí mạng", "Critical Damage", true],
  physicalPierce: ["Xuyên giáp", "Physical Pierce", false],
  physicalPiercePct: ["Xuyên giáp %", "Physical Pierce %", true],
  magicPierce: ["Xuyên giáp phép", "Magic Pierce", false],
  magicPiercePct: ["Xuyên giáp phép %", "Magic Pierce %", true],
  physicalLifesteal: ["Hút máu", "Life Steal", true],
  lifesteal: ["Hút máu", "Life Steal", true],
  magicLifesteal: ["Hút máu phép", "Magic Life Steal", true],
  physicalArmor: ["Giáp", "Armor", false],
  magicArmor: ["Giáp phép", "Magic Defense", false],
  resistance: ["Kháng hiệu ứng", "Resistance", true],
  maxHp: ["Máu tối đa", "Max HP", false],
  hpRegen: ["Hồi máu/5s", "HP Regen/5s", false],
  maxMana: ["Năng lượng tối đa", "Max Mana", false],
  manaRegen: ["Hồi năng lượng/5s", "Mana Regen/5s", false],
  movementSpeed: ["Tốc chạy", "Movement Speed", false],
  movementSpeedPct: ["Tốc chạy %", "Movement Speed %", true],
  cooldownReduction: ["Giảm hồi chiêu", "Cooldown Reduction", true],
  damageDealt: ["ST gây ra", "Damage Dealt", true],
  damageReduction: ["Miễn thương", "Damage Reduction", true],
  healingEfficiency: ["Hiệu quả hồi máu", "Healing Efficiency", true],
  slowEfficiency: ["Hiệu quả làm chậm", "Slow Efficiency", true],
};

function getLang() {
  return window.ATG_LANG === "en" ? "en" : "vi";
}
function L(obj, field = "name") {
  if (!obj) return "";
  const lang = getLang();
  if (lang === "en") return obj[`${field}_en`] || obj[field] || "";
  return obj[`${field}_vi`] || obj[field] || "";
}

function applyBuildUiLang() {
  const isEn = getLang() === "en";
  const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  set("bTitle", isEn ? "EQUIPMENT LOADOUT" : "CHUẨN BỊ TRANG BỊ");
  set("lblEquipCard", isEn ? "EQUIPMENTS" : "TRANG BỊ");
  set("lblEnchCard", isEn ? "ENCHANTMENTS" : "PHÙ HIỆU");
  set("lblArcanaCard", isEn ? "ARCANAS" : "NGỌC");
  const talLbl = document.querySelector("#cardTalent .loadout-card__label");
  if (talLbl) talLbl.textContent = isEn ? "TALENT" : "PHỤ TRỢ";
  const btnSt = document.getElementById("btnBuildTotalStats");
  if (btnSt) btnSt.textContent = isEn ? "📊 Stats" : "📊 Chỉ số";
  set("lblBuildPath", isEn ? "🗺️ BUILD PATH (12 STEPS)" : "🗺️ LỘ TRÌNH LÊN ĐỒ");
  const btnBp = document.getElementById("btnEditBuildPath");
  if (btnBp) btnBp.textContent = isEn ? "+ Edit Path" : "+ Xếp 12 bước";
}

function openBuildTotalStatsModal() {
  const preset = getCurrentPreset();
  const isEn = getLang() === "en";
  const eqTotals = {};
  const arcTotals = {};
  const allKeys = new Set();

  const addStat = (bucket, k, v) => {
    const num = Number(v);
    if (!num) return;
    let key = k;
    if (k === "movementSpeed" && num <= 20) key = "movementSpeedPct";
    if (k === "lifesteal") key = "physicalLifesteal";
    bucket[key] = (bucket[key] || 0) + num;
    allKeys.add(key);
  };

  for (const sl of preset.equipments) {
    const it = sl ? state.maps.equipments[sl] : null;
    if (it?.stats) {
      for (const [k, v] of Object.entries(it.stats)) addStat(eqTotals, k, v);
    }
  }
  for (const [sl, cnt] of Object.entries(preset.arcanas || {})) {
    const a = state.maps.arcanas[sl];
    if (a?.statsObj && cnt > 0) {
      for (const [k, v] of Object.entries(a.statsObj)) addStat(arcTotals, k, Number(v) * cnt);
    }
  }

  const fmt = (k, v) => {
    if (!v) return "—";
    const isPct = AVIX_STAT_LABELS[k]?.[2];
    const n = Number.isInteger(v) ? v : Number(v.toFixed(1));
    return `+${n}${isPct ? "%" : ""}`;
  };

  const rows = [...allKeys].map((k) => {
    const lbl = AVIX_STAT_LABELS[k] ? AVIX_STAT_LABELS[k][isEn ? 1 : 0] : k;
    const e = eqTotals[k] || 0;
    const a = arcTotals[k] || 0;
    return `<tr><td>${escapeHtml(lbl)}</td><td>${fmt(k, e)}</td><td>${fmt(k, a)}</td><td>${fmt(k, e + a)}</td></tr>`;
  }).join("");

  const html = rows
    ? `<table class="build-stats-table">
         <thead><tr><th>${isEn ? "Stat" : "Chỉ số"}</th><th>${isEn ? "Equip" : "Trang bị"}</th><th>${isEn ? "Arcana" : "Ngọc"}</th><th>${isEn ? "Total" : "Tổng"}</th></tr></thead>
         <tbody>${rows}</tbody>
       </table>`
    : `<p style="color:var(--muted)">${isEn ? "Equip items or arcanas to see total build stats." : "Hãy chọn trang bị hoặc ngọc để xem tổng chỉ số."}</p>`;

  openModal(isEn ? "📊 Total Build Stats (AVIX DB)" : "📊 Tổng Chỉ Số Build (Trang bị + Ngọc)", "", html);
}

/* ==================== MAIN VIEW RENDERING ==================== */
function renderAll(animateHero = false, animateCards = false) {
  applyBuildUiLang();
  renderHeroRail();
  renderHeroStage(animateHero);
  renderPresetTabs();
  renderEquipmentsCard();
  renderEnchantmentsCard();
  renderArcanasCard();
  renderTalentCard();
  const bSubEl = document.getElementById("bSub");
  if (bSubEl) {
    const savedNote = getCurrentPreset().note || "";
    if (bSubEl.textContent !== savedNote) bSubEl.textContent = savedNote;
  }
  document.getElementById("savedBadge").textContent = state.savedBuilds.length;

  if (animateCards) {
    const panel = document.getElementById("loadoutPanel");
    panel.classList.remove("loadout-shimmer");
    void panel.offsetWidth;
    panel.classList.add("loadout-shimmer");
  }
}

let heroPoolRole = "Tất cả";
let heroPoolQuery = "";

function renderHeroPoolChips() {
  const chipsEl = document.getElementById("heroPoolChips");
  if (!chipsEl) return;
  const roles = ["Tất cả", "Đỡ đòn", "Đấu sĩ", "Sát thủ", "Pháp sư", "Xạ thủ", "Trợ thủ"];
  chipsEl.innerHTML = "";
  roles.forEach((r) => {
    const b = document.createElement("button");
    b.className = "chip";
    b.textContent = r;
    b.setAttribute("aria-pressed", r === heroPoolRole ? "true" : "false");
    b.addEventListener("click", () => {
      playSfx("click");
      heroPoolRole = r;
      renderHeroPoolChips();
      renderHeroRail();
    });
    chipsEl.appendChild(b);
  });
}

function renderHeroRail() {
  const list = document.getElementById("heroRailList");
  if (!list) return;
  list.innerHTML = "";
  const q = heroPoolQuery.toLowerCase();
  const filtered = state.data.heroes.filter((h) => {
    const matchRole = heroPoolRole === "Tất cả" || h.roles.includes(heroPoolRole);
    const matchQ = !q || h.name.toLowerCase().includes(q) || h.slug.includes(q);
    return matchRole && matchQ;
  });
  const countEl = document.getElementById("poolCount");
  if (countEl) countEl.textContent = `${filtered.length}/${state.data.heroes.length} đang hiện`;

  for (const hero of filtered) {
    const btn = document.createElement("button");
    btn.className = `hero-tile${hero.slug === state.heroSlug ? " active" : ""}`;
    btn.title = `${hero.name} (${hero.roles.join(", ")})`;
    btn.innerHTML = `<img src="./${hero.avatar}" alt="${escapeHtml(hero.name)}" loading="lazy" />`;
    btn.addEventListener("click", () => {
      if (state.heroSlug === hero.slug) return;
      playSfx("click");
      state.heroSlug = hero.slug;
      state.activePresetIdx = 0;
      renderAll(true, true);
    });
    list.appendChild(btn);
  }
}

function getHeroCrop(slug = state.heroSlug) {
  if (!state.heroCrops[slug]) state.heroCrops[slug] = { x: 50, y: 18, scale: 1 };
  return state.heroCrops[slug];
}

function persistHeroCrops() {
  try { localStorage.setItem(STORAGE_KEY_CROPS, JSON.stringify(state.heroCrops)); } catch {}
}

function applyHeroCrop() {
  const crop = getHeroCrop();
  const img = document.getElementById("heroSplashMain");
  if (!img) return;
  img.style.objectPosition = `${crop.x}% ${crop.y}%`;
  img.style.transform = `scale(${crop.scale})`;
  const lbl = document.getElementById("zoomLabel");
  if (lbl) lbl.textContent = `${Math.round(crop.scale * 100)}%`;
}

function renderHeroStage(animate = false) {
  const hero = state.maps.heroes[state.heroSlug] || state.data.heroes[0];
  if (!hero) return;
  document.getElementById("heroSplashBg").src = `./${hero.splash}`;
  const mainImg = document.getElementById("heroSplashMain");
  mainImg.src = `./${hero.splash}`;
  applyHeroCrop();
  if (animate) {
    mainImg.classList.remove("hero-anim-enter");
    void mainImg.offsetWidth;
    mainImg.classList.add("hero-anim-enter");
  }
  document.getElementById("heroNameDisplay").textContent = L(hero, "name");
  const rolesArr = getLang() === "en" && hero.roles_en?.length ? hero.roles_en : hero.roles;
  document.getElementById("heroRoleDisplay").textContent = rolesArr.join(" / ") || "Tướng";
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
      if (state.activePresetIdx === idx) return;
      playSfx("click");
      state.activePresetIdx = idx;
      renderAll(false, true);
    });
    container.appendChild(btn);
  });
}

function renderEquipmentsCard() {
  const preset = getCurrentPreset();
  const isEn = getLang() === "en";
  const slotsEl = document.getElementById("equipSlots");
  slotsEl.innerHTML = "";
  let totalGold = 0;

  preset.equipments.forEach((slug, idx) => {
    const item = slug ? state.maps.equipments[slug] : null;
    if (item?.price) totalGold += item.price;

    const slot = document.createElement("div");
    slot.className = `equip-slot${item ? "" : " equip-slot--empty"}`;
    if (item) {
      const iName = L(item, "name");
      const iEffects = isEn && item.effects_en?.length ? item.effects_en : (item.effects || []);
      slot.innerHTML = `
        <img src="./${item.icon}" alt="${escapeHtml(iName)}" />
        <button class="equip-slot__remove" title="${isEn ? "Remove" : "Gỡ trang bị"}">✕</button>
      `;
      slot.querySelector(".equip-slot__remove").addEventListener("click", (e) => {
        e.stopPropagation();
        playSfx("remove");
        preset.equipments[idx] = null;
        persistPresets();
        hideTooltip();
        renderEquipmentsCard();
      });
      slot.addEventListener("mouseenter", (e) =>
        showTooltip(e, `${iName} (${item.price || 0} ${isEn ? "gold" : "vàng"})`, iEffects)
      );
      slot.addEventListener("mousemove", moveTooltip);
      slot.addEventListener("mouseleave", hideTooltip);
    } else {
      slot.textContent = "+";
    }
    slot.addEventListener("click", () => openEquipmentSubView(idx));
    slotsEl.appendChild(slot);
  });

  document.getElementById("equipTotalGold").textContent = `${totalGold.toLocaleString("vi-VN")} ${isEn ? "gold" : "vàng"}`;

  // Detect Unique Passive Conflicts (uniqueGroup from AVIX 3_equipment-passives)
  const warnEl = document.getElementById("equipWarnings");
  if (warnEl) {
    const groupMap = new Map();
    preset.equipments.forEach((slug) => {
      const item = slug ? state.maps.equipments[slug] : null;
      if (!item?.passives) return;
      for (const p of item.passives) {
        if (!p.uniqueGroup) continue;
        if (!groupMap.has(p.uniqueGroup)) {
          groupMap.set(p.uniqueGroup, { label: isEn ? (p.name_en || p.uniqueGroup) : (p.name_vi || p.uniqueGroup), items: [] });
        }
        groupMap.get(p.uniqueGroup).items.push(L(item, "name"));
      }
    });
    const conflicts = [...groupMap.values()].filter((g) => g.items.length >= 2);
    warnEl.innerHTML = conflicts
      .map((c) => `<div class="equip-warn-pill">⚠️ ${isEn ? "Duplicate Unique Passive" : "Trùng nội tại duy nhất"}: <b>${escapeHtml(c.label)}</b> (${c.items.map(escapeHtml).join(" + ")})</div>`)
      .join("");
  }

  // Render 12-step Build Path strip
  const bpWrap = document.getElementById("buildPathNodes");
  if (bpWrap) {
    const bp = ensureBuildPath(preset);
    const filled = bp.map((slug, idx) => ({ slug, idx, item: slug ? state.maps.equipments[slug] : null })).filter((x) => x.item);
    bpWrap.innerHTML = "";
    if (!filled.length) {
      bpWrap.innerHTML = `<span class="build-path-empty">${isEn ? "+ Click to arrange sequential buy order (up to 12 steps)" : "+ Nhấn để xếp thứ tự mua từng mảnh đồ theo giai đoạn (tối đa 12 bước)"}</span>`;
    } else {
      filled.forEach((entry, i) => {
        if (i > 0) {
          const arrow = document.createElement("span");
          arrow.className = "bp-arrow";
          arrow.textContent = "→";
          bpWrap.appendChild(arrow);
        }
        const node = document.createElement("div");
        node.className = "bp-node";
        const iName = L(entry.item, "name");
        const iEffects = isEn && entry.item.effects_en?.length ? entry.item.effects_en : (entry.item.effects || []);
        node.innerHTML = `<img src="./${entry.item.icon}" alt="${escapeHtml(iName)}" /><span class="bp-node__num">${i + 1}</span>`;
        node.addEventListener("mouseenter", (e) =>
          showTooltip(e, `#${i + 1} ${iName} (${entry.item.price || 0} ${isEn ? "gold" : "vàng"})`, iEffects)
        );
        node.addEventListener("mousemove", moveTooltip);
        node.addEventListener("mouseleave", hideTooltip);
        node.addEventListener("click", (e) => {
          e.stopPropagation();
          openEquipmentSubView(entry.idx, "path");
        });
        bpWrap.appendChild(node);
      });
    }
    bpWrap.onclick = () => openEquipmentSubView(null, "path");
  }
}

function renderEnchantmentsCard() {
  const preset = getCurrentPreset();
  const ench = normalizeEnchantments(preset.enchantments);
  const wrap = document.getElementById("enchPreview");
  wrap.innerHTML = "";

  const mainColor = FACTION_COLORS[ench.mainFaction] || "#22c55e";
  const subLabel = ench.subFactions[0] === ench.subFactions[1]
    ? ench.subFactions[0]
    : `${ench.subFactions[0]} + ${ench.subFactions[1]}`;
  document.getElementById("enchFactionLabel").textContent = `${ench.mainFaction} • ${subLabel}`;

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

  const subGroup = document.createElement("div");
  subGroup.className = "ench-group";
  ench.sub.forEach((slug, idx) => {
    const subCol = FACTION_COLORS[ench.subFactions[idx]] || "#38bdf8";
    const tierNum = getSubSlotTier(ench, idx);
    const item = slug ? state.maps.enchantments[slug] : null;
    const node = document.createElement("div");
    node.className = `ench-node ench-node--sub${item ? "" : " ench-node--empty"}`;
    node.style.setProperty("--ench-color", subCol);
    if (item) {
      node.innerHTML = `<img src="./${item.icon}" alt="${escapeHtml(item.name)}" /><span class="ench-node__tier">${romans[tierNum - 1]}</span>`;
      node.addEventListener("mouseenter", (e) =>
        showTooltip(e, `${item.name} (${item.faction} — Cấp ${item.tier})`, [item.description])
      );
      node.addEventListener("mousemove", moveTooltip);
      node.addEventListener("mouseleave", hideTooltip);
    } else {
      node.textContent = romans[tierNum - 1];
    }
    subGroup.appendChild(node);
  });

  wrap.appendChild(mainGroup);
  wrap.appendChild(subGroup);
  wrap.onclick = () => openEnchantmentSubView();
}

function getArcanaShortName(arc) {
  if (!arc?.name) return "";
  let s = arc.name
    .replace(/^(?:Đỏ|Tím|Xanh)\s+(?:III|II|I)\s+/i, "")
    .replace(/1$/g, "")
    .trim();

  // Handle combined slash phrases first before per-part mapping
  const fullMap = [
    [/^công\/xuyên giáp phép$/i, "CP/XGP"],
    [/^công\/hút máu phép$/i, "CP/HMP"],
    [/^t[ỷỉ] lệ\/sát thương chí mạng$/i, "TL/STCM"],
    [/^t[ỷỉ] lệ chí mạng\/sát thương chí mạng$/i, "TL/STCM"],
    [/^tốc đánh\/chạy$/i, "TĐ/TC"],
    [/^tốc đánh\/tốc chạy$/i, "TĐ/TC"],
    [/^tốc đánh\/máu\/giáp$/i, "TĐ/Máu/G"],
    [/^giáp\/giáp phép\/hồi chiêu$/i, "G/GP/GHC"],
    [/^máu\/hồi máu\/tốc chạy$/i, "Máu/Hồi/TC"],
  ];
  for (const [re, out] of fullMap) {
    if (re.test(s)) return out;
  }

  const partMap = [
    [/^t[ỷỉ] lệ chí mạng$/i, "TLCM"],
    [/^t[ỷỉ] lệ cm$/i, "TLCM"],
    [/^sát thương chí mạng$/i, "STCM"],
    [/^công vật lý$/i, "CVL"],
    [/^công phép$/i, "CP"],
    [/^xuyên giáp phép$/i, "XGP"],
    [/^xuyên thủ phép$/i, "XGP"],
    [/^xuyên giáp$/i, "XG"],
    [/^tốc đánh$/i, "TĐ"],
    [/^tốc chạy$/i, "TC"],
    [/^chạy$/i, "TC"],
    [/^hút máu phép$/i, "HMP"],
    [/^hút phép$/i, "HMP"],
    [/^hút máu$/i, "HM"],
    [/^giảm hồi chiêu$/i, "GHC"],
    [/^hồi chiêu$/i, "GHC"],
    [/^máu tối đa$/i, "Máu"],
    [/^máu$/i, "Máu"],
    [/^hồi máu$/i, "Hồi"],
    [/^giáp phép$/i, "GP"],
    [/^thủ phép$/i, "GP"],
    [/^giáp$/i, "Giáp"],
  ];

  return s
    .split("/")
    .map((p) => {
      const t = p.trim();
      for (const [re, abbr] of partMap) {
        if (re.test(t)) return abbr;
      }
      return t;
    })
    .join("/");
}

function getDistinctArcanaItems(summary) {
  const list = [];
  for (const c of ARCANA_COLORS) {
    const items = [...summary.byColor[c.key].items].sort((a, b) => b.count - a.count);
    for (const entry of items) {
      list.push({ color: c, arc: entry.arc, count: entry.count });
    }
  }
  return list;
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

  const distinct = getDistinctArcanaItems(summary);
  if (distinct.length) {
    for (const { color, arc, count } of distinct) {
      const lvlNum = ARCANA_LEVEL_NUM[arc.level] || 3;
      const shortName = getArcanaShortName(arc);
      const pill = document.createElement("div");
      pill.className = "arcana-color-pill";
      pill.innerHTML = `
        <div class="arcana-color-circle" style="--ring-color: ${color.ring}">
          <img src="./${arc.icon}" alt="${escapeHtml(arc.name)}" />
        </div>
        <span class="arcana-color-count">${ARCANA_LEVEL_ROMAN[lvlNum]} x${count}</span>
        <span class="arcana-color-abbr">${escapeHtml(shortName)}</span>
      `;
      pill.addEventListener("mouseenter", (e) =>
        showTooltip(e, `${arc.name} (x${count})`, arc.stats || [arc.level])
      );
      pill.addEventListener("mousemove", moveTooltip);
      pill.addEventListener("mouseleave", hideTooltip);
      wrap.appendChild(pill);
    }
  } else {
    for (const c of ARCANA_COLORS) {
      const pill = document.createElement("div");
      pill.className = "arcana-color-pill";
      pill.innerHTML = `
        <div class="arcana-color-circle" style="--ring-color: ${c.ring}">
          <span style="color:${c.ring};font-size:0.75rem">${c.short}</span>
        </div>
        <span class="arcana-color-count">x0</span>
      `;
      wrap.appendChild(pill);
    }
  }
  wrap.onclick = () => openArcanaSubView();

  // Render inline Arcana stats chips directly on the card (visible in screenshots too!)
  const statsEl = document.getElementById("arcanaInlineStats");
  if (statsEl) {
    const entries = Object.entries(summary.statTotals);
    if (entries.length) {
      statsEl.innerHTML = entries
        .map(([k, v]) => `<span class="arcana-stat-chip">${escapeHtml(k)}<b>${formatStatVal(v)}</b></span>`)
        .join("");
    } else {
      statsEl.innerHTML = "";
    }
  }
}

function renderTalentCard() {
  const preset = getCurrentPreset();
  const isEn = getLang() === "en";
  const talent = preset.talent ? state.maps.talents[preset.talent] : null;
  document.getElementById("talentNameLabel").textContent = talent ? L(talent, "name") : (isEn ? "Not selected" : "Chưa chọn");

  const wrap = document.getElementById("talentPreview");
  wrap.innerHTML = "";

  const circle = document.createElement("div");
  circle.className = "talent-circle";
  circle.innerHTML = talent
    ? `<img src="./${talent.icon}" alt="${escapeHtml(L(talent, "name"))}" />`
    : `<span style="color:#64748b">+</span>`;

  const desc = document.createElement("div");
  desc.className = "talent-desc";
  desc.textContent = talent ? L(talent, "description") : (isEn ? "Click to choose talent" : "Nhấn để chọn phép bổ trợ");

  wrap.appendChild(circle);
  wrap.appendChild(desc);
  wrap.onclick = () => openTalentSubView();
}

/* ==================== FULL-SCREEN SUBVIEW ENGINE ==================== */
function openSubView(title, extraHtml, renderFn) {
  playSfx("open");
  hideTooltip();
  state.currentSubView = title;
  const hero = state.maps.heroes[state.heroSlug];
  const preset = getCurrentPreset();

  document.getElementById("subViewTitle").textContent = title;
  document.getElementById("subViewHeroBadge").innerHTML = hero
    ? `<img src="./${hero.avatar}" alt="${escapeHtml(hero.name)}" />
       <div class="subview-hero-badge__text">
         <span class="subview-hero-badge__name">${escapeHtml(hero.name)}</span>
         <span class="subview-hero-badge__preset">${escapeHtml(preset.name)}</span>
       </div>`
    : "";
  document.getElementById("subViewHeaderExtra").innerHTML = extraHtml;

  const body = document.getElementById("subViewBody");
  body.innerHTML = "";
  renderFn(body);

  document.getElementById("mainView").classList.add("view-screen--dimmed");
  const sv = document.getElementById("subView");
  sv.classList.remove("hidden", "subview--closing");
}

function closeSubView() {
  const sv = document.getElementById("subView");
  if (sv.classList.contains("hidden")) return;
  playSfx("click");
  sv.classList.add("subview--closing");
  document.getElementById("mainView").classList.remove("view-screen--dimmed");
  setTimeout(() => {
    sv.classList.add("hidden");
    sv.classList.remove("subview--closing");
    state.currentSubView = null;
    renderAll(false, true);
  }, 190);
}

/* ==================== SUBVIEW 1: TRANG BỊ (6 Main + 12-Step Build Path) ==================== */
function openEquipmentSubView(initialSlotIdx = null, initialMode = "main") {
  const preset = getCurrentPreset();
  ensureBuildPath(preset);
  const categories = ["Công", "Phép", "Thủ", "Tốc độ", "Đi rừng", "Trợ thủ"];
  let activeCat = "Công";
  let query = "";
  let mode = initialMode === "path" ? "path" : "main";
  const getArr = () => (mode === "path" ? preset.buildPath : preset.equipments);
  const maxSlot = () => (mode === "path" ? 11 : 5);

  let activeSlot = initialSlotIdx !== null ? initialSlotIdx : getArr().findIndex((x) => !x);
  if (activeSlot < 0) activeSlot = 0;
  let inspectedItem = getArr()[activeSlot]
    ? state.maps.equipments[getArr()[activeSlot]]
    : state.data.equipments.find((x) => x.category === activeCat && x.level === "Cấp 3");

  openSubView(
    getLang() === "en" ? "Equipments & Build Path" : "Trang bị & Lộ trình",
    `<input type="search" id="svEquipSearch" class="search" style="max-width:240px;margin:0" placeholder="${getLang() === "en" ? "Quick search item…" : "Tìm nhanh trang bị…"}" />`,
    (body) => {
      const isEn = getLang() === "en";
      body.innerHTML = `
        <div class="sv-equip-top">
          <div class="sv-equip-mode-row">
            <div class="sv-equip-mode-tabs">
              <button type="button" class="sv-mode-tab${mode === "main" ? " active" : ""}" id="svModeMain">${isEn ? "🛡️ 6 Full Build Slots" : "🛡️ 6 Ô Cuối Game"}</button>
              <button type="button" class="sv-mode-tab${mode === "path" ? " active" : ""}" id="svModePath">${isEn ? "🗺️ Build Path (12 Steps)" : "🗺️ Lộ trình lên đồ (12 bước)"}</button>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span id="svEquipGold" style="color:#FFE15A;font-weight:900;font-size:14px">0 vàng</span>
              <button type="button" class="btn${mode === "path" ? "" : " hidden"}" id="svAutoFillPath" style="padding:6px 11px;font-size:12.5px" title="Tự tạo lộ trình mua mảnh ghép từ 6 trang bị chính">⚡ ${isEn ? "Auto-fill from 6 Items" : "Tự tạo từ 6 đồ chính"}</button>
              <button type="button" class="btn" id="svEquipClearAll" style="padding:6px 11px;font-size:12.5px">${isEn ? "Clear" : "Xóa hết"}</button>
            </div>
          </div>
          <div class="sv-equip-slots${mode === "path" ? " sv-equip-slots--path" : ""}" id="svEquipSlots"></div>
        </div>
        <div class="sv-equip-main">
          <nav class="sv-cat-sidebar" id="svCatSidebar"></nav>
          <div class="sv-equip-columns" id="svEquipColumns"></div>
          <aside class="sv-detail-panel" id="svEquipDetail"></aside>
        </div>
      `;

      function drawTopSlots(landedIdx = -1) {
        const arr = getArr();
        const wrap = document.getElementById("svEquipSlots");
        wrap.className = `sv-equip-slots${mode === "path" ? " sv-equip-slots--path" : ""}`;
        wrap.innerHTML = "";
        document.getElementById("svModeMain").classList.toggle("active", mode === "main");
        document.getElementById("svModePath").classList.toggle("active", mode === "path");
        document.getElementById("svAutoFillPath").classList.toggle("hidden", mode !== "path");

        let totalGold = 0;
        let filledCount = 0;
        arr.forEach((slug, idx) => {
          const it = slug ? state.maps.equipments[slug] : null;
          if (it) {
            filledCount++;
            if (it.price) totalGold += it.price;
          }
          const slotWrap = document.createElement("div");
          slotWrap.className = `sv-equip-slot-wrap${idx === activeSlot ? " active" : ""}`;
          const slot = document.createElement("div");
          slot.className = `sv-equip-slot${idx === activeSlot ? " active" : ""}${idx === landedIdx ? " slot-landed" : ""}`;
          slot.dataset.slotIdx = idx;
          slot.draggable = !!it;
          if (it) {
            const iName = L(it, "name");
            slot.innerHTML = `<img src="./${it.icon}" alt="${escapeHtml(iName)}" draggable="false" /><button class="sv-equip-slot__x" title="Gỡ">✕</button>`;
            slot.querySelector(".sv-equip-slot__x").addEventListener("click", (e) => {
              e.stopPropagation();
              playSfx("remove");
              arr[idx] = null;
              activeSlot = idx;
              persistPresets();
              drawTopSlots();
            });
            slot.addEventListener("dragstart", (e) => {
              e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "slot", fromIdx: idx }));
            });
          } else {
            slot.innerHTML = `<span style="color:var(--muted);font-size:${mode === "path" ? "1.1rem" : "1.6rem"}">${mode === "path" ? idx + 1 : "+"}</span>`;
          }
          slot.addEventListener("dragover", (e) => {
            e.preventDefault();
            slot.classList.add("drop-hover");
          });
          slot.addEventListener("dragleave", () => slot.classList.remove("drop-hover"));
          slot.addEventListener("drop", (e) => {
            e.preventDefault();
            slot.classList.remove("drop-hover");
            try {
              const payload = JSON.parse(e.dataTransfer.getData("text/plain"));
              if (payload.kind === "equip" && payload.slug) {
                playSfx("equip");
                arr[idx] = payload.slug;
                activeSlot = idx;
                persistPresets();
                drawTopSlots(idx);
              } else if (payload.kind === "slot" && payload.fromIdx !== idx) {
                playSfx("equip");
                const tmp = arr[idx];
                arr[idx] = arr[payload.fromIdx];
                arr[payload.fromIdx] = tmp;
                activeSlot = idx;
                persistPresets();
                drawTopSlots(idx);
              }
            } catch {}
          });
          slot.addEventListener("click", () => {
            playSfx("click");
            activeSlot = idx;
            if (it) { inspectedItem = it; drawDetail(); }
            drawTopSlots();
          });
          const lbl = document.createElement("span");
          lbl.className = "sv-equip-slot__label";
          lbl.textContent = it ? L(it, "name") : (mode === "path" ? `#${idx + 1}` : `Ô ${idx + 1}`);
          lbl.title = it ? L(it, "name") : (mode === "path" ? `Bước ${idx + 1}` : `Ô trang bị ${idx + 1}`);
          slotWrap.appendChild(slot);
          slotWrap.appendChild(lbl);
          wrap.appendChild(slotWrap);
        });
        document.getElementById("svEquipGold").textContent = mode === "path"
          ? `${filledCount}/12 ${isEn ? "steps" : "bước"}`
          : `${totalGold.toLocaleString("vi-VN")} ${isEn ? "gold" : "vàng"}`;
      }

      function drawSidebar() {
        const nav = document.getElementById("svCatSidebar");
        nav.innerHTML = "";
        categories.forEach((cat) => {
          const btn = document.createElement("button");
          btn.className = `sv-cat-btn${cat === activeCat ? " active" : ""}`;
          btn.textContent = cat;
          btn.addEventListener("click", () => {
            playSfx("click");
            activeCat = cat;
            drawSidebar();
            drawColumns();
          });
          nav.appendChild(btn);
        });
      }

      function drawDetail() {
        const panel = document.getElementById("svEquipDetail");
        if (!inspectedItem) {
          panel.innerHTML = `<p style="color:#93a7d1">Chọn một trang bị để xem chỉ số chi tiết.</p>`;
          return;
        }
        const comps = (inspectedItem.recipe || []).map((sl) => state.maps.equipments[sl]).filter(Boolean);
        panel.innerHTML = `
          <div class="sv-detail-panel__head">
            <img src="./${inspectedItem.icon}" alt="${escapeHtml(inspectedItem.name)}" />
            <div>
              <div class="sv-detail-panel__title">${escapeHtml(inspectedItem.name)}</div>
              <div class="sv-detail-panel__sub">${escapeHtml(inspectedItem.category)} • ${escapeHtml(inspectedItem.level)} • ${inspectedItem.price || 0} vàng</div>
            </div>
          </div>
          ${
            comps.length
              ? `<div style="padding:10px;border-radius:10px;background:#151515;border:1px solid var(--line)">
                  <div style="font-size:11px;font-weight:900;color:var(--gold);letter-spacing:.6px;text-transform:uppercase;margin-bottom:8px">Công thức ghép</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px">
                    ${comps
                      .map(
                        (c) => `<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 8px 4px 4px;border-radius:8px;background:var(--panel);border:1px solid var(--line);font-size:12px;font-weight:700">
                          <img src="./${c.icon}" style="width:24px;height:24px;border-radius:5px" />
                          <span>${escapeHtml(c.name)}</span>
                        </div>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
          <div class="sv-detail-panel__effects">
            ${(inspectedItem.effects || []).map((ef) => `<p>${formatRichText(ef)}</p>`).join("")}
          </div>
        `;
      }

      function drawRecipeLines() {
        const cols = document.getElementById("svEquipColumns");
        const svg = document.getElementById("svEquipLines");
        if (!cols || !svg) return;
        const { related, edges } = getRecipeGraph(inspectedItem?.slug);

        cols.querySelectorAll(".sv-item-tile").forEach((el) => {
          const sl = el.dataset.slug;
          el.classList.toggle("selected", sl === inspectedItem?.slug);
          el.classList.toggle("related", sl !== inspectedItem?.slug && related.has(sl));
        });

        svg.setAttribute("width", cols.scrollWidth);
        svg.setAttribute("height", cols.scrollHeight);
        svg.innerHTML = "";
        if (!edges.length) return;

        const cRect = cols.getBoundingClientRect();
        const scrollTop = cols.scrollTop;
        const scrollLeft = cols.scrollLeft;

        edges.forEach(([fromSlug, toSlug]) => {
          const a = cols.querySelector(`.sv-item-tile[data-slug="${fromSlug}"]`);
          const b = cols.querySelector(`.sv-item-tile[data-slug="${toSlug}"]`);
          if (!a || !b) return;
          const ar = a.getBoundingClientRect();
          const br = b.getBoundingClientRect();
          const x1 = ar.right - cRect.left + scrollLeft;
          const y1 = ar.top + ar.height / 2 - cRect.top + scrollTop;
          const x2 = br.left - cRect.left + scrollLeft;
          const y2 = br.top + br.height / 2 - cRect.top + scrollTop;
          const skipsCol = (x2 - x1) > 60;
          const midX = skipsCol ? x1 + 14 : x1 + (x2 - x1) * 0.5;

          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`);
          path.setAttribute("fill", "none");
          path.setAttribute("stroke", "#FFE15A");
          path.setAttribute("stroke-width", "2.2");
          path.setAttribute("stroke-opacity", skipsCol ? "0.65" : "0.9");
          if (skipsCol) path.setAttribute("stroke-dasharray", "5 4");
          path.setAttribute("stroke-linejoin", "round");
          svg.appendChild(path);

          for (const [cx, cy] of [[x1, y1], [x2, y2]]) {
            const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            dot.setAttribute("cx", cx);
            dot.setAttribute("cy", cy);
            dot.setAttribute("r", "3.5");
            dot.setAttribute("fill", "#FFE15A");
            svg.appendChild(dot);
          }
        });
      }

      function drawColumns() {
        const cols = document.getElementById("svEquipColumns");
        cols.innerHTML = `<svg id="svEquipLines" class="sv-equip-lines"></svg>`;
        const q = query.toLowerCase();
        const filtered = state.data.equipments.filter((it) => {
          if (q) return `${it.name} ${(it.effects || []).join(" ")}`.toLowerCase().includes(q);
          return it.category === activeCat;
        });

        ["Cấp 1", "Cấp 2", "Cấp 3"].forEach((tier) => {
          const col = document.createElement("div");
          col.className = "sv-tier-col";
          col.innerHTML = `<div class="sv-tier-col__title">${tier}</div>`;
          filtered
            .filter((it) => it.level === tier)
            .forEach((it) => {
              const tile = document.createElement("div");
              tile.className = `sv-item-tile${inspectedItem?.slug === it.slug ? " selected" : ""}`;
              tile.dataset.slug = it.slug;
              tile.draggable = true;
              tile.innerHTML = `
                <img src="./${it.icon}" alt="${escapeHtml(it.name)}" loading="lazy" draggable="false" />
                <div>
                  <div class="sv-item-tile__name">${escapeHtml(it.name)}</div>
                  <div class="sv-item-tile__price">${it.price || 0} vàng</div>
                </div>
              `;
              tile.addEventListener("dragstart", (e) => {
                e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "equip", slug: it.slug }));
              });
              tile.addEventListener("mouseenter", () => {
                inspectedItem = it;
                drawDetail();
                drawRecipeLines();
              });
              tile.addEventListener("click", () => {
                inspectedItem = it;
                drawDetail();
                drawRecipeLines();
                const targetIdx = activeSlot;
                const targetEl = document.querySelector(`.sv-equip-slot[data-slot-idx="${targetIdx}"]`);
                const imgEl = tile.querySelector("img");
                playSfx("equip");

                flyIconToTarget(imgEl, targetEl, `./${it.icon}`, () => {
                  const arr = getArr();
                  arr[targetIdx] = it.slug;
                  persistPresets();
                  const nextEmpty = arr.findIndex((x, i) => i > targetIdx && !x);
                  if (nextEmpty !== -1) activeSlot = nextEmpty;
                  else if (targetIdx < maxSlot()) activeSlot = targetIdx + 1;
                  drawTopSlots(targetIdx);
                });
              });
              col.appendChild(tile);
            });
          cols.appendChild(col);
        });
        requestAnimationFrame(drawRecipeLines);
      }

      drawTopSlots();
      drawSidebar();
      drawColumns();
      drawDetail();

      document.getElementById("svModeMain").addEventListener("click", () => {
        if (mode === "main") return;
        playSfx("click");
        mode = "main";
        activeSlot = preset.equipments.findIndex((x) => !x);
        if (activeSlot < 0) activeSlot = 0;
        drawTopSlots();
      });
      document.getElementById("svModePath").addEventListener("click", () => {
        if (mode === "path") return;
        playSfx("click");
        mode = "path";
        activeSlot = preset.buildPath.findIndex((x) => !x);
        if (activeSlot < 0) activeSlot = 0;
        drawTopSlots();
      });
      document.getElementById("svAutoFillPath").addEventListener("click", () => {
        playSfx("equip");
        const seq = [];
        for (const sl of preset.equipments) {
          const it = sl ? state.maps.equipments[sl] : null;
          if (!it) continue;
          if (it.recipe?.length && seq.length < 11) {
            const firstComp = it.recipe.find((c) => state.maps.equipments[c]);
            if (firstComp) seq.push(firstComp);
          }
          if (seq.length < 12) seq.push(it.slug);
        }
        preset.buildPath = Array.from({ length: 12 }, (_, i) => seq[i] || null);
        activeSlot = Math.min(11, seq.length);
        persistPresets();
        drawTopSlots();
        showToast(getLang() === "en" ? "Auto-generated build path from 6 main items!" : "Đã tự tạo lộ trình từ 6 trang bị chính!");
      });
      document.getElementById("svEquipSearch").addEventListener("input", (e) => {
        query = e.target.value.trim();
        drawColumns();
      });
      document.getElementById("svEquipClearAll").addEventListener("click", () => {
        playSfx("remove");
        if (mode === "path") preset.buildPath = Array(12).fill(null);
        else preset.equipments = [null, null, null, null, null, null];
        activeSlot = 0;
        persistPresets();
        drawTopSlots();
      });
    }
  );
}

/* ==================== SUBVIEW 2: PHÙ HIỆU (Radial Arc Fan-Out Animation) ==================== */
function openEnchantmentSubView() {
  const preset = getCurrentPreset();
  const ench = normalizeEnchantments(preset.enchantments);
  const factions = Object.keys(FACTION_COLORS);
  let openFan = null; // { kind: 'mainFac'|'mainTier'|'subFac'|'subTier', idx: number }
  let inspected = ench.main[2] ? state.maps.enchantments[ench.main[2]] : state.data.enchantments[0];

  openSubView("Phù hiệu", `<span style="font-size:0.82rem;color:#93a7d1">Nhấn vào biểu tượng thế lực hoặc từng cấp để bung vòng chọn</span>`, (body) => {
    body.innerHTML = `
      <div class="sv-ench-layout">
        <div class="sv-ench-canvas" id="svEnchCanvas"></div>
        <aside class="sv-detail-panel" id="svEnchDetail"></aside>
      </div>
    `;

    function drawDetail() {
      const panel = document.getElementById("svEnchDetail");
      const activeList = [
        ...ench.main.map((sl, i) => ({ item: sl ? state.maps.enchantments[sl] : null, tag: `Chính • Cấp ${i + 1}` })),
        ...ench.sub.map((sl, i) => ({ item: sl ? state.maps.enchantments[sl] : null, tag: `Phụ • Cấp ${i + 1}` })),
      ];
      panel.innerHTML = `
        ${
          inspected
            ? `<div class="sv-detail-panel__head">
                ${inspected.icon ? `<img src="./${inspected.icon}" style="border-radius:50%" />` : ""}
                <div>
                  <div class="sv-detail-panel__title">${escapeHtml(inspected.name)}</div>
                  <div class="sv-detail-panel__sub">${escapeHtml(inspected.faction)} • Cấp ${inspected.tier}${inspected.type ? " (" + escapeHtml(inspected.type) + ")" : ""}</div>
                  ${inspected.usage ? `<div style="margin-top:4px;font-size:12px;font-weight:700;color:var(--yellow)">⏱ ${escapeHtml(inspected.usage)}</div>` : ""}
                </div>
              </div>
              <div class="sv-detail-panel__effects"><p>${formatRichText(inspected.description)}</p></div>`
            : ""
        }
        <div class="ench-summary-list">
          <div style="font-size:11.5px;font-weight:900;color:var(--gold);letter-spacing:.7px;text-transform:uppercase;margin-bottom:2px">Bộ phù hiệu đang chọn</div>
          ${activeList
            .map(
              ({ item, tag }) =>
                item
                  ? `<div class="ench-summary-item${inspected?.slug === item.slug ? " active" : ""}" data-inspect="${item.slug}">
                      <img src="./${item.icon}" alt="" />
                      <div>
                        <div class="ench-summary-item__name">${escapeHtml(item.name)}</div>
                        <div class="ench-summary-item__meta">${tag} · ${escapeHtml(item.faction)}</div>
                      </div>
                    </div>`
                  : ""
            )
            .join("")}
        </div>
      `;
      panel.querySelectorAll("[data-inspect]").forEach((el) => {
        el.addEventListener("click", () => {
          playSfx("click");
          inspected = state.maps.enchantments[el.dataset.inspect];
          drawDetail();
        });
      });
    }

    function buildFanRing(options, activeVal, onSelect, radius = 92, startDeg = -70, endDeg = 70) {
      const ring = document.createElement("div");
      ring.className = "ench-fan-ring";
      const step = options.length > 1 ? (endDeg - startDeg) / (options.length - 1) : 0;
      options.forEach((opt, i) => {
        const deg = startDeg + step * i;
        const rad = (deg * Math.PI) / 180;
        const tx = Math.round(Math.cos(rad) * radius);
        const ty = Math.round(Math.sin(rad) * radius);

        const btn = document.createElement("button");
        btn.className = `ench-fan-opt${opt.value === activeVal ? " active" : ""}`;
        btn.style.setProperty("--tx", `${tx}px`);
        btn.style.setProperty("--ty", `${ty}px`);
        btn.style.setProperty("--delay", `${i * 45}ms`);
        btn.innerHTML = opt.icon
          ? `<img src="./${opt.icon}" alt="${escapeHtml(opt.label)}" /><span class="ench-fan-opt__label">${escapeHtml(opt.label)}</span>`
          : `<span style="font-size:1.4rem">${opt.emoji}</span><span class="ench-fan-opt__label">${escapeHtml(opt.label)}</span>`;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          playSfx("equip");
          onSelect(opt.value);
          openFan = null;
          persistPresets();
          drawCanvas();
          drawDetail();
        });
        ring.appendChild(btn);
      });
      return ring;
    }

    function buildMobilePickerTray(title, options, activeVal, onSelect) {
      const tray = document.createElement("div");
      tray.className = "ench-mobile-tray";
      tray.innerHTML = `
        <div class="ench-mobile-tray__head">
          <span>${escapeHtml(title)}</span>
          <button type="button" class="ench-mobile-tray__close" title="Đóng">✕</button>
        </div>
        <div class="ench-mobile-tray__grid"></div>
      `;
      tray.addEventListener("click", (e) => e.stopPropagation());
      tray.querySelector(".ench-mobile-tray__close").addEventListener("click", () => {
        playSfx("click");
        openFan = null;
        drawCanvas();
      });
      const grid = tray.querySelector(".ench-mobile-tray__grid");
      options.forEach((opt) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `ench-mobile-opt${opt.value === activeVal ? " active" : ""}`;
        btn.innerHTML = `
          <div class="ench-mobile-opt__orb">
            ${opt.icon ? `<img src="./${opt.icon}" alt="${escapeHtml(opt.label)}" />` : `<span>${opt.emoji || ""}</span>`}
          </div>
          <span class="ench-mobile-opt__label">${escapeHtml(opt.label)}</span>
        `;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          playSfx("equip");
          onSelect(opt.value);
          openFan = null;
          persistPresets();
          drawCanvas();
          drawDetail();
        });
        grid.appendChild(btn);
      });
      return tray;
    }

    function drawCanvas() {
      const canvas = document.getElementById("svEnchCanvas");
      canvas.innerHTML = "";
      const isMobile = window.innerWidth <= 768;
      canvas.classList.toggle("sv-ench-canvas--fan-open", !!openFan && !isMobile);
      const mainCol = FACTION_COLORS[ench.mainFaction] || "#22c55e";
      let mobileTrayMain = null;
      let mobileTraySub = null;

      // Block 1: Main Faction -> Tier 1 -> Tier 2 -> Tier 3
      const block1 = document.createElement("div");
      block1.className = "ench-section-block";
      block1.innerHTML = `<div class="ench-section-title">NHÁNH CHÍNH — ${escapeHtml(ench.mainFaction)}</div>`;
      const row1 = document.createElement("div");
      row1.className = "ench-tree-row";
      row1.style.setProperty("--ench-color", mainCol);
      row1.innerHTML = `<div class="ench-tree-connector"></div>`;

      // Main faction emblem
      const mainFacAnchor = document.createElement("div");
      mainFacAnchor.className = `ench-anchor${openFan?.kind === "mainFac" ? " ench-anchor--open" : ""}`;
      const mainFacOrb = document.createElement("button");
      mainFacOrb.className = "ench-orb ench-orb--faction";
      mainFacOrb.innerHTML = `<img src="./${FACTION_ICONS[ench.mainFaction]}" alt="${escapeHtml(ench.mainFaction)}" /><span class="ench-orb__badge">Thế lực</span><span class="ench-orb__name">${escapeHtml(ench.mainFaction)}</span>`;
      mainFacOrb.addEventListener("click", (e) => {
        e.stopPropagation();
        playSfx("click");
        openFan = openFan?.kind === "mainFac" ? null : { kind: "mainFac" };
        drawCanvas();
      });
      mainFacAnchor.appendChild(mainFacOrb);
      if (openFan?.kind === "mainFac") {
        const opts = factions.map((f) => ({ value: f, label: f, icon: FACTION_ICONS[f] }));
        const onPick = (val) => {
          ench.mainFaction = val;
          ench.main = [1, 2, 3].map((t) => state.data.enchantments.find((x) => x.faction === val && x.tier === t)?.slug || null);
          normalizeEnchantments(ench);
          [0, 1].forEach((si) => {
            const neededTier = getSubSlotTier(ench, si);
            const curItem = ench.sub[si] ? state.maps.enchantments[ench.sub[si]] : null;
            if (!curItem || curItem.faction !== ench.subFactions[si] || curItem.tier !== neededTier) {
              ench.sub[si] = state.data.enchantments.find(
                (x) => x.faction === ench.subFactions[si] && x.tier === neededTier
              )?.slug || null;
            }
          });
          inspected = state.maps.enchantments[ench.main[2]];
        };
        if (isMobile) {
          mobileTrayMain = buildMobilePickerTray("Chọn Thế lực nhánh chính", opts, ench.mainFaction, onPick);
        } else {
          mainFacAnchor.appendChild(buildFanRing(opts, ench.mainFaction, onPick, 132, 115, 245));
        }
      }
      row1.appendChild(mainFacAnchor);

      // Main Tiers 1..3
      [1, 2, 3].forEach((tier, idx) => {
        const isOpen = openFan?.kind === "mainTier" && openFan.idx === idx;
        const anchor = document.createElement("div");
        anchor.className = `ench-anchor${isOpen ? " ench-anchor--open" : ""}`;
        const current = ench.main[idx] ? state.maps.enchantments[ench.main[idx]] : null;
        const orb = document.createElement("button");
        orb.className = `ench-orb${tier === 3 ? " ench-orb--core" : ""}`;
        orb.innerHTML = current
          ? `<img src="./${current.icon}" alt="${escapeHtml(current.name)}" /><span class="ench-orb__badge">${["I", "II", "III"][idx]}</span><span class="ench-orb__name">${escapeHtml(current.name)}</span>`
          : `<span>${["I", "II", "III"][idx]}</span>`;
        orb.addEventListener("click", (e) => {
          e.stopPropagation();
          playSfx("click");
          if (current) { inspected = current; drawDetail(); }
          openFan = isOpen ? null : { kind: "mainTier", idx };
          drawCanvas();
        });
        anchor.appendChild(orb);

        if (isOpen) {
          const opts = state.data.enchantments
            .filter((x) => x.faction === ench.mainFaction && x.tier === tier)
            .map((o) => ({ value: o.slug, label: o.name, icon: o.icon }));
          const onPick = (val) => {
            ench.main[idx] = val;
            inspected = state.maps.enchantments[val];
          };
          if (isMobile) {
            mobileTrayMain = buildMobilePickerTray(`Chọn Phù hiệu chính · Cấp ${["I", "II", "III"][idx]}`, opts, ench.main[idx], onPick);
          } else {
            anchor.appendChild(buildFanRing(opts, ench.main[idx], onPick, 116, -145, -35));
          }
        }
        row1.appendChild(anchor);
      });
      block1.appendChild(row1);
      if (mobileTrayMain) block1.appendChild(mobileTrayMain);

      // Block 2: Two independent Sub-Faction pairs (same faction -> Tier I + II; different factions -> Tier I + Tier I!)
      const block2 = document.createElement("div");
      block2.className = "ench-section-block";
      const subTitle = ench.subFactions[0] === ench.subFactions[1]
        ? `NHÁNH PHỤ — ${ench.subFactions[0]} (Cấp I + II)`
        : `NHÁNH PHỤ — ${ench.subFactions[0]} (Cấp I) + ${ench.subFactions[1]} (Cấp I)`;
      block2.innerHTML = `<div class="ench-section-title">${escapeHtml(subTitle)}</div>`;

      const subPairs = document.createElement("div");
      subPairs.className = "ench-sub-pairs";
      const subFactionsAllowed = factions.filter((f) => f !== ench.mainFaction);

      [0, 1].forEach((pairIdx) => {
        const fac = ench.subFactions[pairIdx];
        const pairCol = FACTION_COLORS[fac] || "#38bdf8";
        const tierNum = getSubSlotTier(ench, pairIdx);
        const pairRow = document.createElement("div");
        pairRow.className = "ench-tree-row ench-tree-row--pair";
        pairRow.style.setProperty("--ench-color", pairCol);
        pairRow.innerHTML = `<div class="ench-tree-connector"></div>`;

        // Sub Faction Emblem (independent for pair 0 and pair 1)
        const isFacOpen = openFan?.kind === "subFac" && openFan.idx === pairIdx;
        const facAnchor = document.createElement("div");
        facAnchor.className = `ench-anchor${isFacOpen ? " ench-anchor--open" : ""}`;
        const facOrb = document.createElement("button");
        facOrb.className = "ench-orb ench-orb--faction";
        facOrb.innerHTML = `<img src="./${FACTION_ICONS[fac]}" alt="${escapeHtml(fac)}" /><span class="ench-orb__badge">Phụ ${pairIdx + 1}</span><span class="ench-orb__name">${escapeHtml(fac)}</span>`;
        facOrb.addEventListener("click", (e) => {
          e.stopPropagation();
          playSfx("click");
          openFan = isFacOpen ? null : { kind: "subFac", idx: pairIdx };
          drawCanvas();
        });
        facAnchor.appendChild(facOrb);
        if (isFacOpen) {
          const opts = subFactionsAllowed.map((f) => ({ value: f, label: f, icon: FACTION_ICONS[f] }));
          const onPick = (val) => {
            ench.subFactions[pairIdx] = val;
            normalizeEnchantments(ench);
            [0, 1].forEach((si) => {
              const neededTier = getSubSlotTier(ench, si);
              const curItem = ench.sub[si] ? state.maps.enchantments[ench.sub[si]] : null;
              if (!curItem || curItem.faction !== ench.subFactions[si] || curItem.tier !== neededTier) {
                ench.sub[si] = state.data.enchantments.find(
                  (x) => x.faction === ench.subFactions[si] && x.tier === neededTier
                )?.slug || null;
              }
            });
            inspected = ench.sub[pairIdx] ? state.maps.enchantments[ench.sub[pairIdx]] : inspected;
          };
          if (isMobile) {
            mobileTraySub = buildMobilePickerTray(`Chọn Thế lực Phụ ${pairIdx + 1}`, opts, fac, onPick);
          } else {
            facAnchor.appendChild(
              buildFanRing(opts, fac, onPick, 120, pairIdx === 0 ? 125 : 40, pairIdx === 0 ? 235 : 140)
            );
          }
        }
        pairRow.appendChild(facAnchor);

        // Sub Skill Orb
        const isTierOpen = openFan?.kind === "subTier" && openFan.idx === pairIdx;
        const skillAnchor = document.createElement("div");
        skillAnchor.className = `ench-anchor${isTierOpen ? " ench-anchor--open" : ""}`;
        const current = ench.sub[pairIdx] ? state.maps.enchantments[ench.sub[pairIdx]] : null;
        const orb = document.createElement("button");
        orb.className = "ench-orb";
        orb.innerHTML = current
          ? `<img src="./${current.icon}" alt="${escapeHtml(current.name)}" /><span class="ench-orb__badge">${["I", "II"][tierNum - 1]}</span><span class="ench-orb__name">${escapeHtml(current.name)}</span>`
          : `<span>${["I", "II"][tierNum - 1]}</span>`;
        orb.addEventListener("click", (e) => {
          e.stopPropagation();
          playSfx("click");
          if (current) { inspected = current; drawDetail(); }
          openFan = isTierOpen ? null : { kind: "subTier", idx: pairIdx };
          drawCanvas();
        });
        skillAnchor.appendChild(orb);

        if (isTierOpen) {
          const opts = state.data.enchantments
            .filter((x) => x.faction === fac && x.tier === tierNum)
            .map((o) => ({ value: o.slug, label: o.name, icon: o.icon }));
          const onPick = (val) => {
            ench.sub[pairIdx] = val;
            inspected = state.maps.enchantments[val];
          };
          if (isMobile) {
            mobileTraySub = buildMobilePickerTray(`Chọn Phù hiệu Phụ ${pairIdx + 1} · Cấp ${["I", "II"][tierNum - 1]}`, opts, ench.sub[pairIdx], onPick);
          } else {
            skillAnchor.appendChild(buildFanRing(opts, ench.sub[pairIdx], onPick, 114, 35, 145));
          }
        }
        pairRow.appendChild(skillAnchor);
        subPairs.appendChild(pairRow);
      });

      block2.appendChild(subPairs);
      if (mobileTraySub) block2.appendChild(mobileTraySub);

      canvas.appendChild(block1);
      canvas.appendChild(block2);
      canvas.onclick = () => {
        if (openFan) { openFan = null; drawCanvas(); }
      };
    }

    drawCanvas();
    drawDetail();
  });
}

/* ==================== SUBVIEW 3: NGỌC (30-Slot Circular Mandala Wheel) ==================== */
function openArcanaSubView() {
  const preset = getCurrentPreset();
  let activeColor = "Ngọc Đỏ";
  let activeLevel = "Cấp III";

  openSubView("Ngọc", `<button class="btn" id="svClearArcanaBtn" style="padding:7px 12px;font-size:13px">Bỏ chọn tất cả</button>`, (body) => {
    body.innerHTML = `
      <div class="sv-arcana-layout">
        <div class="arcana-wheel-wrap" id="arcanaWheel"></div>
        <div class="sv-arcana-right">
          <div class="arcana-stats-box" id="svArcanaStats"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <div class="filter-pills" id="svArcColorTabs"></div>
            <div class="filter-pills" id="svArcLvlTabs"></div>
          </div>
          <div class="item-grid" id="svArcanaList" style="flex:1"></div>
        </div>
      </div>
    `;

    function colorUsed(colorKey) {
      return Object.entries(preset.arcanas).reduce((sum, [slug, cnt]) => {
        const a = state.maps.arcanas[slug];
        return a && a.color === colorKey ? sum + cnt : sum;
      }, 0);
    }

    function expandColorSlots(colorKey) {
      const slots = [];
      for (const [slug, cnt] of Object.entries(preset.arcanas)) {
        const a = state.maps.arcanas[slug];
        if (a && a.color === colorKey) {
          for (let i = 0; i < cnt && slots.length < 10; i++) slots.push(a);
        }
      }
      while (slots.length < 10) slots.push(null);
      return slots;
    }

    function drawWheel() {
      const wheel = document.getElementById("arcanaWheel");
      const summary = computeArcanaSummary(preset.arcanas);
      wheel.innerHTML = `
        <div class="arcana-wheel-center" id="arcanaWheelCenter" title="Kéo ngọc thả vào tâm để gắn đủ x10 viên">
          <span class="arcana-wheel-center__num">${summary.totalLevel}</span>
          <span class="arcana-wheel-center__sub">${summary.totalCount}/30 viên</span>
        </div>
      `;

      // Drop onto center badge -> fill x10 of that color
      const centerEl = document.getElementById("arcanaWheelCenter");
      centerEl.addEventListener("dragover", (e) => { e.preventDefault(); centerEl.classList.add("drop-hover"); });
      centerEl.addEventListener("dragleave", () => centerEl.classList.remove("drop-hover"));
      centerEl.addEventListener("drop", (e) => {
        e.preventDefault();
        centerEl.classList.remove("drop-hover");
        try {
          const payload = JSON.parse(e.dataTransfer.getData("text/plain"));
          if (payload.kind === "arcana" && payload.slug) {
            const dragged = state.maps.arcanas[payload.slug];
            if (!dragged) return;
            playSfx("equip");
            for (const slug of Object.keys(preset.arcanas)) {
              if (state.maps.arcanas[slug]?.color === dragged.color) delete preset.arcanas[slug];
            }
            preset.arcanas[dragged.slug] = 10;
            persistPresets();
            drawWheel(); drawStats(); drawList();
            showToast(`Đã gắn x10 ${dragged.name}`);
          }
        } catch {}
      });

      // Non-overlapping 30-slot geometry on 450x450 wheel (cx=225, cy=225)
      const cx = 225;
      const cy = 225;
      const sectorStart = { "Ngọc Đỏ": -150, "Ngọc Tím": -30, "Ngọc Xanh": 90 };

      let globalIdx = 0;
      for (const c of ARCANA_COLORS) {
        const slots = expandColorSlots(c.key);
        const baseDeg = sectorStart[c.key];
        const ringLayout = [
          { r: 186, count: 6, offset: 0, span: 96 },
          { r: 128, count: 4, offset: 6, span: 84 },
        ];
        for (const rl of ringLayout) {
          const step = rl.span / (rl.count - 1);
          const start = baseDeg + (120 - rl.span) / 2;
          for (let i = 0; i < rl.count; i++) {
            const arc = slots[rl.offset + i];
            const deg = start + step * i;
            const rad = (deg * Math.PI) / 180;
            const x = cx + Math.cos(rad) * rl.r;
            const y = cy + Math.sin(rad) * rl.r;

            const gem = document.createElement("button");
            gem.className = "arcana-gem-slot";
            gem.style.left = `${x}px`;
            gem.style.top = `${y}px`;
            gem.style.setProperty("--ring-color", c.ring);
            gem.style.setProperty("--delay", `${globalIdx * 12}ms`);
            if (arc) {
              const lvlNum = ARCANA_LEVEL_NUM[arc.level] || 3;
              gem.title = `${arc.name} (${(arc.stats || []).join(", ")}) — Kéo ngọc thả vào để thay`;
              gem.innerHTML = `<img src="./${arc.icon}" alt="" draggable="false" /><span class="arcana-gem-slot__lvl">${ARCANA_LEVEL_ROMAN[lvlNum]}</span>`;
            } else {
              gem.title = `Ô ${c.key} trống — kéo ngọc thả vào đây`;
              gem.innerHTML = `<span style="color:${c.ring};opacity:0.45">+</span>`;
            }
            gem.addEventListener("dragover", (e) => {
              e.preventDefault();
              gem.classList.add("drop-hover");
            });
            gem.addEventListener("dragleave", () => gem.classList.remove("drop-hover"));
            gem.addEventListener("drop", (e) => {
              e.preventDefault();
              gem.classList.remove("drop-hover");
              try {
                const payload = JSON.parse(e.dataTransfer.getData("text/plain"));
                if (payload.kind !== "arcana" || !payload.slug) return;
                const dragged = state.maps.arcanas[payload.slug];
                if (!dragged) return;
                if (dragged.color !== c.key) {
                  showToast(`Ô này chỉ nhận ${c.key}!`);
                  return;
                }
                playSfx("equip");
                if (arc && arc.slug !== dragged.slug) {
                  preset.arcanas[arc.slug] = (preset.arcanas[arc.slug] || 1) - 1;
                  if (preset.arcanas[arc.slug] <= 0) delete preset.arcanas[arc.slug];
                  preset.arcanas[dragged.slug] = (preset.arcanas[dragged.slug] || 0) + 1;
                } else if (!arc && colorUsed(c.key) < 10) {
                  preset.arcanas[dragged.slug] = (preset.arcanas[dragged.slug] || 0) + 1;
                }
                persistPresets();
                drawWheel(); drawStats(); drawList();
              } catch {}
            });
            gem.addEventListener("click", () => {
              playSfx("click");
              activeColor = c.key;
              drawTabs();
              drawList();
            });
            wheel.appendChild(gem);
            globalIdx++;
          }
        }
      }
    }

    function drawStats() {
      const box = document.getElementById("svArcanaStats");
      const summary = computeArcanaSummary(preset.arcanas);
      const entries = Object.entries(summary.statTotals);
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="color:#ffe08a;font-size:0.9rem">Thuộc tính ngọc</strong>
          <span style="font-size:0.78rem;color:#93a7d1">${ARCANA_COLORS.map((c) => `${c.short}: ${summary.byColor[c.key].count}/10`).join(" • ")}</span>
        </div>
        <div class="arcana-stats-grid">
          ${
            entries.length
              ? entries
                  .map(([k, v]) => `<div class="arcana-stat-row"><span>${escapeHtml(k)}</span><strong>${formatStatVal(v)}</strong></div>`)
                  .join("")
              : `<span style="font-size:0.8rem;color:#93a7d1">Chọn ngọc bên dưới để xem tổng thuộc tính</span>`
          }
        </div>
      `;
    }

    function drawTabs() {
      document.getElementById("svArcColorTabs").innerHTML = ARCANA_COLORS.map(
        (c) => `<button class="filter-pill${c.key === activeColor ? " active" : ""}" data-col="${c.key}">${c.key}</button>`
      ).join("");
      document.getElementById("svArcLvlTabs").innerHTML = ["Cấp III", "Cấp II", "Cấp I"]
        .map((l) => `<button class="filter-pill${l === activeLevel ? " active" : ""}" data-lvl="${l}">${l}</button>`)
        .join("");

      document.querySelectorAll("#svArcColorTabs button").forEach((b) =>
        b.addEventListener("click", () => { playSfx("click"); activeColor = b.dataset.col; drawTabs(); drawList(); })
      );
      document.querySelectorAll("#svArcLvlTabs button").forEach((b) =>
        b.addEventListener("click", () => { playSfx("click"); activeLevel = b.dataset.lvl; drawTabs(); drawList(); })
      );
    }

    function drawList() {
      const list = document.getElementById("svArcanaList");
      list.innerHTML = "";
      state.data.arcanas
        .filter((a) => a.color === activeColor && a.level === activeLevel)
        .forEach((a) => {
          const qty = preset.arcanas[a.slug] || 0;
          const row = document.createElement("div");
          row.className = "arcana-row";
          row.draggable = true;
          row.innerHTML = `
            <img src="./${a.icon}" alt="${escapeHtml(a.name)}" loading="lazy" draggable="false" />
            <div class="arcana-row__info">
              <div class="item-row__name">${escapeHtml(a.name.replace(/\//g, " / "))}</div>
              <div class="arcana-row__stats">${(a.stats && a.stats.length ? a.stats : [a.level]).map((st) => `<div>${escapeHtml(st)}</div>`).join("")}</div>
            </div>
            <div class="arcana-row__controls">
              <button class="qty-btn" data-act="sub">-1</button>
              <span class="qty-val">${qty}</span>
              <button class="qty-btn" data-act="add">+1</button>
              <button class="qty-btn" data-act="fill">x10</button>
            </div>
          `;
          row.addEventListener("dragstart", (e) => {
            e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "arcana", slug: a.slug }));
          });
          row.querySelector('[data-act="sub"]').addEventListener("click", () => {
            if (qty > 0) {
              playSfx("remove");
              preset.arcanas[a.slug] = qty - 1;
              if (preset.arcanas[a.slug] <= 0) delete preset.arcanas[a.slug];
              persistPresets();
              drawWheel(); drawStats(); drawList();
            }
          });
          row.querySelector('[data-act="add"]').addEventListener("click", () => {
            if (colorUsed(a.color) >= 10) { showToast(`Đã đủ 10 viên ${a.color}`); return; }
            playSfx("equip");
            preset.arcanas[a.slug] = qty + 1;
            persistPresets();
            drawWheel(); drawStats(); drawList();
          });
          row.querySelector('[data-act="fill"]').addEventListener("click", () => {
            playSfx("equip");
            for (const slug of Object.keys(preset.arcanas)) {
              if (state.maps.arcanas[slug]?.color === a.color) delete preset.arcanas[slug];
            }
            preset.arcanas[a.slug] = 10;
            persistPresets();
            drawWheel(); drawStats(); drawList();
          });
          list.appendChild(row);
        });
    }

    drawWheel();
    drawStats();
    drawTabs();
    drawList();

    document.getElementById("svClearArcanaBtn").addEventListener("click", () => {
      playSfx("remove");
      preset.arcanas = {};
      persistPresets();
      drawWheel(); drawStats(); drawList();
    });
  });
}

/* ==================== SUBVIEW 4: PHÉP PHỤ TRỢ (Video 0:37) ==================== */
function openTalentSubView() {
  const preset = getCurrentPreset();
  openSubView("Phép phụ trợ", "", (body) => {
    body.innerHTML = `
      <div class="sv-talent-layout">
        <div class="sv-talent-grid" id="svTalentGrid"></div>
        <div class="sv-talent-showcase" id="svTalentShowcase"></div>
      </div>
    `;

    function draw() {
      const grid = document.getElementById("svTalentGrid");
      grid.innerHTML = "";
      for (const t of state.data.talents) {
        const btn = document.createElement("button");
        btn.className = `sv-talent-btn${preset.talent === t.slug ? " active" : ""}`;
        btn.innerHTML = `
          <div class="sv-talent-btn__orb"><img src="./${t.icon}" alt="${escapeHtml(t.name)}" /></div>
          <span style="font-size:0.82rem">${escapeHtml(t.name)}</span>
        `;
        btn.addEventListener("click", () => {
          playSfx("equip");
          preset.talent = t.slug;
          persistPresets();
          draw();
        });
        grid.appendChild(btn);
      }

      const cur = preset.talent ? state.maps.talents[preset.talent] : state.data.talents[0];
      const sc = document.getElementById("svTalentShowcase");
      sc.innerHTML = cur
        ? `
          <div style="display:flex;align-items:center;gap:18px">
            <img src="./${cur.icon}" alt="${escapeHtml(cur.name)}" style="width:84px;height:84px;border-radius:50%;border:3px solid #ffe08a;box-shadow:0 0 24px rgba(255,224,138,0.45)" />
            <div>
              <h3 style="font-size:1.5rem;color:#FFE15A">${escapeHtml(cur.name)}</h3>
              <div style="display:flex;gap:10px;align-items:center;margin-top:4px;flex-wrap:wrap">
                <span style="font-size:0.84rem;color:#4ade80;font-weight:700">Đang sử dụng</span>
                ${cur.cooldown ? `<span style="font-size:0.82rem;color:#D8C7A0;font-weight:700">⏱ Hồi chiêu: ${escapeHtml(cur.cooldown)}</span>` : ""}
              </div>
            </div>
          </div>
          <div style="font-size:0.95rem;color:var(--ink);line-height:1.7">${formatRichText(cur.description)}</div>
        `
        : "";
    }
    draw();
  });
}

/* ==================== MODALS (Hero Picker, Skills, Saved Builds, Arcana Stats) ==================== */
function openModal(title, toolbarHtml, bodyEl, footerHtml = "") {
  playSfx("open");
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalToolbar").innerHTML = toolbarHtml;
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

function openHeroModal() {
  const roles = ["Tất cả", "Đấu sĩ", "Pháp sư", "Sát thủ", "Xạ thủ", "Đỡ đòn", "Trợ thủ"];
  let selectedRole = "Tất cả";
  let query = "";

  const toolbar = `
    <input type="text" id="heroSearch" class="search-input" placeholder="Tìm tên tướng (VD: Triệu Vân, Airi, Tulen...)" />
    <div class="filter-pills" id="heroRoleFilters">
      ${roles.map((r) => `<button class="filter-pill${r === selectedRole ? " active" : ""}" data-role="${r}">${r}</button>`).join("")}
    </div>
  `;
  const grid = document.createElement("div");
  grid.className = "hero-grid";

  function draw() {
    grid.innerHTML = "";
    const q = query.toLowerCase();
    state.data.heroes
      .filter((h) => (selectedRole === "Tất cả" || h.roles.includes(selectedRole)) && (!q || h.name.toLowerCase().includes(q) || h.slug.includes(q)))
      .forEach((h) => {
        const card = document.createElement("div");
        card.className = `hero-card${h.slug === state.heroSlug ? " active" : ""}`;
        card.innerHTML = `<img src="./${h.avatar}" alt="${escapeHtml(h.name)}" loading="lazy" /><span class="hero-card__name">${escapeHtml(h.name)}</span>`;
        card.addEventListener("click", () => {
          playSfx("equip");
          state.heroSlug = h.slug;
          state.activePresetIdx = 0;
          closeModal();
          renderAll(true, true);
        });
        grid.appendChild(card);
      });
  }
  openModal(`Chọn Tướng (${state.data.heroes.length})`, toolbar, grid);
  draw();
  document.getElementById("heroSearch").addEventListener("input", (e) => { query = e.target.value.trim(); draw(); });
  document.querySelectorAll("#heroRoleFilters .filter-pill").forEach((btn) =>
    btn.addEventListener("click", () => {
      playSfx("click");
      document.querySelectorAll("#heroRoleFilters .filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedRole = btn.dataset.role;
      draw();
    })
  );
}

function openHeroInfoModal() {
  const hero = state.maps.heroes[state.heroSlug];
  if (!hero) return;
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;gap:12px";
  for (const sk of hero.skills || []) {
    const row = document.createElement("div");
    row.className = "item-row";
    row.style.cursor = "default";
    row.innerHTML = `${sk.icon_url ? `<img src="${sk.icon_url}" alt="${escapeHtml(sk.name)}" />` : ""}
      <div class="item-row__info">
        <div class="item-row__top"><span class="item-row__name">${escapeHtml(sk.name)}</span></div>
        <div class="item-row__desc">${escapeHtml(sk.description)}</div>
      </div>`;
    wrap.appendChild(row);
  }
  openModal(`Kỹ năng — ${hero.name} (${hero.roles.join(" / ")})`, "", wrap);
}

function openArcanaStatsModal() {
  const summary = computeArcanaSummary(getCurrentPreset().arcanas);
  const wrap = document.createElement("div");
  const lines = Object.entries(summary.statTotals);
  wrap.innerHTML = lines.length
    ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
        ${lines.map(([k, v]) => `<div class="item-row" style="cursor:default;justify-content:space-between;align-items:center"><span style="font-size:0.86rem;color:#cfe0ff">${escapeHtml(k)}</span><strong style="color:#ffe08a">${formatStatVal(v)}</strong></div>`).join("")}
      </div>`
    : `<p style="color:#93a7d1">Chưa có chỉ số ngọc.</p>`;
  openModal(`Tổng chỉ số Ngọc (Cấp ${summary.totalLevel})`, "", wrap);
}

function openSavedBuildsModal() {
  const wrap = document.createElement("div");
  function draw() {
    wrap.innerHTML = "";
    if (!state.savedBuilds.length) {
      wrap.innerHTML = `<p style="color:#93a7d1;text-align:center;padding:24px">Chưa có phương án nào được lưu.</p>`;
      return;
    }
    state.savedBuilds.forEach((entry, idx) => {
      const hero = state.maps.heroes[entry.heroSlug];
      const card = document.createElement("div");
      card.className = "saved-card";
      card.innerHTML = `
        <div class="saved-card__left">
          ${hero ? `<img class="saved-card__avatar" src="./${hero.avatar}" />` : ""}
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
        playSfx("equip");
        state.heroSlug = entry.heroSlug;
        getPresetsForHero(entry.heroSlug)[state.activePresetIdx] = structuredClone(entry.build);
        persistPresets();
        renderAll(true, true);
        closeModal();
        showToast(`Đã áp dụng phương án ${entry.build.name}`);
      });
      card.querySelector("[data-del]").addEventListener("click", () => {
        playSfx("remove");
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

/* ==================== EXPORT / COPY / CANVAS PNG (WITH ATG WATERMARK) ==================== */
function buildExportObject() {
  const hero = state.maps.heroes[state.heroSlug];
  return {
    app: ATG_BRAND.full,
    fanpage: ATG_BRAND.url,
    version: "1.0",
    exportedAt: new Date().toISOString(),
    heroSlug: state.heroSlug,
    heroName: hero?.name || state.heroSlug,
    build: structuredClone(getCurrentPreset()),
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
    `— Tạo bởi ${ATG_BRAND.full} (${ATG_BRAND.handle})`,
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
  } catch {}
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
  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch {}
  }
  const hero = state.maps.heroes[state.heroSlug];
  const preset = getCurrentPreset();
  const buildPathItems = ensureBuildPath(preset)
    .map((sl) => (sl ? state.maps.equipments[sl] : null))
    .filter(Boolean);
  const pathExtra = buildPathItems.length ? 76 : 0;
  const W = 1280;
  const H = 720 + pathExtra;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const titleText = document.getElementById("bTitle")?.textContent?.trim() || "CHUẨN BỊ TRANG BỊ";
  const noteText = document.getElementById("bSub")?.textContent?.trim() || preset.name;
  const todayStr = new Date().toLocaleDateString("vi-VN");
  const atgLogo = await loadImg("./img/brand/atg-logo.webp");

  // Exact ATG Tier List Maker Board Colors (#151515, #181818, #FFE15A, #D8C7A0, #f4f0e6)
  ctx.fillStyle = "#151515";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#181818";
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 14);
  ctx.fill();
  ctx.strokeStyle = "#343434";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Header bar gradient
  const hGrad = ctx.createLinearGradient(0, 18, 0, 106);
  hGrad.addColorStop(0, "#232323");
  hGrad.addColorStop(1, "#1b1b1b");
  ctx.fillStyle = hGrad;
  drawRoundedRect(ctx, 18, 18, W - 36, 88, 14);
  ctx.fill();

  ctx.fillStyle = "#FFE15A";
  ctx.font = "900 30px BVP, sans-serif";
  ctx.fillText(titleText, 42, 62);
  ctx.fillStyle = "#D8C7A0";
  ctx.font = "700 15px BVP, sans-serif";
  ctx.fillText(`${preset.name}${noteText && noteText !== preset.name ? " · " + noteText : ""}`, 42, 88);

  // Right ATG Stamp with real logo
  if (atgLogo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(W - 232, 62, 24, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(atgLogo, W - 256, 38, 48, 48);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(W - 232, 62, 24, 0, Math.PI * 2);
    ctx.strokeStyle = "#D8C7A0";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = "#a39d90";
  ctx.font = "700 11px BVP, sans-serif";
  ctx.fillText("BUILD BY", W - 198, 54);
  ctx.fillStyle = "#f4f0e6";
  ctx.font = "900 15px BVP, sans-serif";
  ctx.fillText("AoV Tactics & Guides", W - 198, 74);

  // Signature 3px yellow bar
  ctx.fillStyle = "#FFE15A";
  ctx.fillRect(18, 104, W - 36, 3);

  // Subtle center watermark
  if (atgLogo) {
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.drawImage(atgLogo, W / 2 - 140, H / 2 - 140, 280, 280);
    ctx.restore();
  }

  const heroH = 520 + pathExtra;
  if (hero?.splash) {
    const splash = await loadImg(`./${hero.splash}`);
    if (splash) {
      const crop = getHeroCrop(state.heroSlug);
      ctx.save();
      drawRoundedRect(ctx, 44, 124, 548, heroH, 14);
      ctx.clip();
      const baseScale = Math.max(548 / splash.width, heroH / splash.height);
      const dw = splash.width * baseScale * crop.scale;
      const dh = splash.height * baseScale * crop.scale;
      const dx = 44 + (548 - dw) * (crop.x / 100);
      const dy = 124 + (heroH - dh) * (crop.y / 100);
      ctx.drawImage(splash, dx, dy, dw, dh);
      const fadeTop = 124 + heroH - 224;
      const fade = ctx.createLinearGradient(0, fadeTop, 0, 124 + heroH);
      fade.addColorStop(0, "rgba(13,13,15,0)");
      fade.addColorStop(1, "rgba(13,13,15,0.92)");
      ctx.fillStyle = fade;
      ctx.fillRect(44, fadeTop, 548, 224);
      ctx.restore();

      ctx.strokeStyle = "#2a2a30";
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, 44, 124, 548, heroH, 14);
      ctx.stroke();
    }
  }

  // Hero nameplate
  ctx.fillStyle = "rgba(20, 20, 20, 0.92)";
  drawRoundedRect(ctx, 148, 582 + pathExtra, 340, 46, 23);
  ctx.fill();
  ctx.strokeStyle = "#FFE15A";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#f4f0e6";
  ctx.font = "900 20px BVP, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${hero?.name || state.heroSlug}  •  ${(hero?.roles || []).join("/")}`, 318, 612 + pathExtra);
  ctx.textAlign = "left";

  const rx = 616;
  const rw = 620;
  function cardBox(y, h, label, meta) {
    ctx.fillStyle = "#1f1f1f";
    drawRoundedRect(ctx, rx, y, rw, h, 12);
    ctx.fill();
    ctx.strokeStyle = "#343434";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#D8C7A0";
    ctx.font = "900 13px BVP, sans-serif";
    ctx.fillText(label, rx + 18, y + 25);
    if (meta) {
      ctx.fillStyle = "#FFE15A";
      ctx.font = "700 13px BVP, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(meta, rx + rw - 18, y + 25);
      ctx.textAlign = "left";
    }
  }

  const totalGold = preset.equipments.reduce((s, sl) => s + (state.maps.equipments[sl]?.price || 0), 0);
  cardBox(124, 128 + pathExtra, "TRANG BỊ", `${totalGold.toLocaleString("vi-VN")} vàng`);
  for (let i = 0; i < 6; i++) {
    const ix = rx + 18 + i * 98;
    const iy = 160;
    const it = preset.equipments[i] ? state.maps.equipments[preset.equipments[i]] : null;
    ctx.fillStyle = "#101013";
    drawRoundedRect(ctx, ix, iy, 80, 80, 9);
    ctx.fill();
    if (it?.icon) {
      const img = await loadImg(`./${it.icon}`);
      if (img) {
        ctx.save();
        drawRoundedRect(ctx, ix, iy, 80, 80, 9);
        ctx.clip();
        ctx.drawImage(img, ix, iy, 80, 80);
        ctx.restore();
      }
    }
    ctx.strokeStyle = "#3b3b44";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, ix, iy, 80, 80, 9);
    ctx.stroke();
  }

  if (buildPathItems.length) {
    ctx.save();
    ctx.strokeStyle = "#333333";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(rx + 18, 252);
    ctx.lineTo(rx + rw - 18, 252);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#D8C7A0";
    ctx.font = "900 10.5px BVP, sans-serif";
    ctx.fillText(getLang() === "en" ? "BUILD PATH" : "LỘ TRÌNH LÊN ĐỒ", rx + 18, 268);

    const iconSize = 36;
    const gap = 13;
    const iy = 277;
    for (let i = 0; i < buildPathItems.length && i < 12; i++) {
      const it = buildPathItems[i];
      const ix = rx + 18 + i * (iconSize + gap);
      if (i > 0) {
        ctx.fillStyle = "#FFE15A";
        ctx.font = "900 11px BVP, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("→", ix - gap / 2, iy + 22);
        ctx.textAlign = "left";
      }
      ctx.fillStyle = "#101013";
      drawRoundedRect(ctx, ix, iy, iconSize, iconSize, 7);
      ctx.fill();
      if (it.icon) {
        const img = await loadImg(`./${it.icon}`);
        if (img) {
          ctx.save();
          drawRoundedRect(ctx, ix, iy, iconSize, iconSize, 7);
          ctx.clip();
          ctx.drawImage(img, ix, iy, iconSize, iconSize);
          ctx.restore();
        }
      }
      ctx.strokeStyle = "#4a4538";
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, ix, iy, iconSize, iconSize, 7);
      ctx.stroke();
    }
  }

  const ench = normalizeEnchantments(preset.enchantments);
  const subHeaderLabel = ench.subFactions[0] === ench.subFactions[1]
    ? ench.subFactions[0]
    : `${ench.subFactions[0]} + ${ench.subFactions[1]}`;
  cardBox(262 + pathExtra, 118, "PHÙ HIỆU", `${ench.mainFaction} • ${subHeaderLabel}`);
  const mainCol = FACTION_COLORS[ench.mainFaction] || "#22c55e";
  const drawCircleImg = async (cx, cy, r, src, border) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#101013";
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

  const ey = 332 + pathExtra;
  ctx.strokeStyle = mainCol;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rx + 56, ey);
  ctx.lineTo(rx + 242, ey);
  ctx.stroke();

  const mainPos = [[rx + 56, ey, 25], [rx + 146, ey, 25], [rx + 242, ey, 33]];
  for (let i = 0; i < 3; i++) {
    const it = ench.main[i] ? state.maps.enchantments[ench.main[i]] : null;
    await drawCircleImg(mainPos[i][0], mainPos[i][1], mainPos[i][2], it?.icon, mainCol);
  }
  const subPos = [[rx + 360, ey, 22], [rx + 428, ey, 22]];
  for (let i = 0; i < 2; i++) {
    const it = ench.sub[i] ? state.maps.enchantments[ench.sub[i]] : null;
    const sCol = FACTION_COLORS[ench.subFactions[i]] || "#38bdf8";
    await drawCircleImg(subPos[i][0], subPos[i][1], subPos[i][2], it?.icon, sCol);
  }

  const arcSummary = computeArcanaSummary(preset.arcanas);
  cardBox(390 + pathExtra, 164, "NGỌC", `${arcSummary.totalCount}/30 viên`);
  ctx.beginPath();
  ctx.arc(rx + 48, 450 + pathExtra, 23, 0, Math.PI * 2);
  ctx.fillStyle = "#151515";
  ctx.fill();
  ctx.strokeStyle = "#FFE15A";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#FFE15A";
  ctx.font = "900 18px BVP, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(arcSummary.totalLevel), rx + 48, 456 + pathExtra);

  const distinctArcanas = getDistinctArcanaItems(arcSummary);
  if (distinctArcanas.length) {
    const maxShow = Math.min(distinctArcanas.length, 9);
    const startX = rx + (maxShow >= 7 ? 104 : 114);
    const availW = rx + rw - 24 - startX;
    const stepX = maxShow > 1 ? Math.min(76, Math.floor(availW / (maxShow - 1))) : 0;
    const radius = maxShow > 6 ? 15 : 18;
    const abbrFont = maxShow > 6 ? "700 9px BVP, sans-serif" : "700 10px BVP, sans-serif";
    for (let i = 0; i < maxShow; i++) {
      const { color, arc, count } = distinctArcanas[i];
      const cx = startX + i * stepX;
      await drawCircleImg(cx, 443 + pathExtra, radius, arc.icon, color.ring);
      ctx.fillStyle = "#f4f0e6";
      ctx.font = "700 11px BVP, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`x${count}`, cx, 474 + pathExtra);
      ctx.fillStyle = "#D8C7A0";
      ctx.font = abbrFont;
      ctx.fillText(getArcanaShortName(arc), cx, 487 + pathExtra);
    }
  } else {
    for (let i = 0; i < ARCANA_COLORS.length; i++) {
      const c = ARCANA_COLORS[i];
      const cx = rx + 122 + i * 74;
      await drawCircleImg(cx, 443 + pathExtra, 18, null, c.ring);
      ctx.fillStyle = "#f4f0e6";
      ctx.font = "700 11.5px BVP, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("x0", cx, 474 + pathExtra);
    }
  }
  ctx.textAlign = "left";

  // Draw Arcana stat pills cleanly inside the NGỌC card
  const arcEntries = Object.entries(arcSummary.statTotals);
  if (arcEntries.length) {
    let chipX = rx + 18;
    let chipY = 498 + pathExtra;
    const maxRight = rx + rw - 18;
    const chipH = 22;
    let rowCount = 0;

    for (const [label, entry] of arcEntries) {
      const valStr = formatStatVal(entry);
      ctx.font = "700 11.5px BVP, sans-serif";
      const lw = ctx.measureText(label).width;
      ctx.font = "900 11.5px BVP, sans-serif";
      const vw = ctx.measureText(valStr).width;
      const chipW = lw + vw + 20;

      if (chipX + chipW > maxRight && chipX > rx + 18) {
        rowCount++;
        if (rowCount >= 2) break;
        chipX = rx + 18;
        chipY += chipH + 5;
      }

      ctx.fillStyle = "#151515";
      drawRoundedRect(ctx, chipX, chipY, chipW, chipH, 6);
      ctx.fill();
      ctx.strokeStyle = "#343434";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#f4f0e6";
      ctx.font = "700 11.5px BVP, sans-serif";
      ctx.fillText(label, chipX + 8, chipY + 15);
      ctx.fillStyle = "#FFE15A";
      ctx.font = "900 11.5px BVP, sans-serif";
      ctx.fillText(valStr, chipX + 12 + lw, chipY + 15);

      chipX += chipW + 6;
    }
  }

  const talent = preset.talent ? state.maps.talents[preset.talent] : null;
  cardBox(564 + pathExtra, 90, "PHỤ TRỢ", talent?.name || "Chưa chọn");
  await drawCircleImg(rx + 56, 618 + pathExtra, 22, talent?.icon, "#FFE15A");
  if (talent?.description) {
    ctx.fillStyle = "#a39d90";
    ctx.font = "500 12.5px BVP, sans-serif";
    const maxW = rw - 116;
    const words = talent.description.split(/\s+/);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (lines.length === 1) {
          let trimmed = cur;
          while (trimmed && ctx.measureText(trimmed + "…").width > maxW) trimmed = trimmed.slice(0, -1);
          lines.push(trimmed + "…");
          cur = "";
          break;
        }
        lines.push(cur);
        cur = w;
      }
    }
    if (cur && lines.length < 2) lines.push(cur);
    const startY = (lines.length === 2 ? 610 : 622) + pathExtra;
    lines.forEach((ln, idx) => ctx.fillText(ln, rx + 94, startY + idx * 18));
  }

  // Footer Bar (matching Tier List Maker with real logo & BVP font)
  ctx.fillStyle = "#111111";
  ctx.fillRect(18, H - 56, W - 36, 38);
  if (atgLogo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(44, H - 37, 11, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(atgLogo, 33, H - 48, 22, 22);
    ctx.restore();
  }
  ctx.fillStyle = "#D8C7A0";
  ctx.font = "700 13px BVP, sans-serif";
  ctx.fillText("fb.com/aovtacticsguides · TikTok @aov.tactics.guides", 64, H - 32);
  ctx.fillStyle = "#a39d90";
  ctx.textAlign = "right";
  ctx.fillText(`Tạo ngày ${todayStr}`, W - 38, H - 32);
  ctx.textAlign = "left";

  return canvas;
}

/* ==================== EVENTS ==================== */
function bindEvents() {
  document.querySelectorAll(".card-chevron").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.open;
      if (target === "equipments") openEquipmentSubView();
      else if (target === "enchantments") openEnchantmentSubView();
      else if (target === "arcanas") openArcanaSubView();
      else if (target === "talents") openTalentSubView();
    });
  });

  // Hero Splash Pan & Zoom Controls
  const frame = document.getElementById("heroStageFrame");
  if (frame) {
    let dragging = false, startX = 0, startY = 0, origX = 50, origY = 18;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    frame.addEventListener("pointerdown", (e) => {
      if (e.target.closest("#heroCropControls")) return;
      dragging = true;
      frame.classList.add("dragging");
      frame.setPointerCapture(e.pointerId);
      const c = getHeroCrop();
      startX = e.clientX; startY = e.clientY;
      origX = c.x; origY = c.y;
    });
    frame.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const c = getHeroCrop();
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      c.x = clamp(origX - dx * 0.28, 0, 100);
      c.y = clamp(origY - dy * 0.28, 0, 100);
      applyHeroCrop();
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      frame.classList.remove("dragging");
      persistHeroCrops();
    };
    frame.addEventListener("pointerup", endDrag);
    frame.addEventListener("pointercancel", endDrag);

    frame.addEventListener("wheel", (e) => {
      e.preventDefault();
      const c = getHeroCrop();
      c.scale = clamp(+(c.scale + (e.deltaY < 0 ? 0.12 : -0.12)).toFixed(2), 1, 2.6);
      applyHeroCrop();
      persistHeroCrops();
    }, { passive: false });

    document.getElementById("btnZoomIn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      playSfx("click");
      const c = getHeroCrop();
      c.scale = clamp(+(c.scale + 0.15).toFixed(2), 1, 2.6);
      applyHeroCrop(); persistHeroCrops();
    });
    document.getElementById("btnZoomOut")?.addEventListener("click", (e) => {
      e.stopPropagation();
      playSfx("click");
      const c = getHeroCrop();
      c.scale = clamp(+(c.scale - 0.15).toFixed(2), 1, 2.6);
      applyHeroCrop(); persistHeroCrops();
    });
    document.getElementById("btnZoomReset")?.addEventListener("click", (e) => {
      e.stopPropagation();
      playSfx("click");
      state.heroCrops[state.heroSlug] = { x: 50, y: 18, scale: 1 };
      applyHeroCrop(); persistHeroCrops();
    });
  }

  document.getElementById("btnSubViewBack").addEventListener("click", closeSubView);
  const bSubInput = document.getElementById("bSub");
  if (bSubInput) {
    bSubInput.addEventListener("input", () => {
      getCurrentPreset().note = bSubInput.textContent.replace(/\r?\n/g, " ").trim();
      persistPresets();
    });
  }
  document.querySelectorAll("[data-soon]").forEach((btn) => {
    btn.addEventListener("click", () => {
      playSfx("click");
      showToast(btn.dataset.soon);
    });
  });
  document.getElementById("btnOpenHeroModal")?.addEventListener("click", openHeroModal);
  document.getElementById("heroPoolSearch")?.addEventListener("input", (e) => {
    heroPoolQuery = e.target.value.trim();
    renderHeroRail();
  });
  document.getElementById("btnHeroInfo").addEventListener("click", openHeroInfoModal);
  document.getElementById("btnViewArcanaStats").addEventListener("click", (e) => {
    e.stopPropagation();
    openArcanaStatsModal();
  });
  document.getElementById("btnBuildTotalStats")?.addEventListener("click", (e) => {
    e.stopPropagation();
    playSfx("click");
    openBuildTotalStatsModal();
  });
  document.getElementById("btnEditBuildPath")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openEquipmentSubView(null, "path");
  });
  window.addEventListener("atg-lang-change", () => {
    renderAll(false, false);
  });

  document.getElementById("btnSoundToggle").addEventListener("click", (e) => {
    state.soundEnabled = !state.soundEnabled;
    e.currentTarget.textContent = state.soundEnabled ? "🔊" : "🔇";
    if (state.soundEnabled) playSfx("click");
    showToast(state.soundEnabled ? "Đã bật âm thanh UI" : "Đã tắt âm thanh UI");
  });

  document.getElementById("btnResetBuild").addEventListener("click", () => {
    if (confirm("Đặt lại phương án hiện tại về trống?")) {
      playSfx("remove");
      getPresetsForHero(state.heroSlug)[state.activePresetIdx] = makeEmptyPreset(state.activePresetIdx);
      persistPresets();
      renderAll(false, true);
      showToast("Đã đặt lại phương án");
    }
  });

  document.getElementById("btnRenamePreset").addEventListener("click", () => {
    const p = getCurrentPreset();
    const next = prompt("Nhập tên phương án mới:", p.name);
    if (next && next.trim()) {
      playSfx("click");
      p.name = next.trim().slice(0, 24);
      persistPresets();
      renderPresetTabs();
      showToast(`Đã đổi tên thành "${p.name}"`);
    }
  });

  document.getElementById("btnSaveBuild").addEventListener("click", () => {
    playSfx("equip");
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

  const copyDd = document.getElementById("copyDropdown");
  const dlDd = document.getElementById("downloadDropdown");
  document.getElementById("btnCopyMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    playSfx("click");
    dlDd.classList.add("hidden");
    copyDd.classList.toggle("hidden");
  });
  document.getElementById("btnDownloadMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    playSfx("click");
    copyDd.classList.add("hidden");
    dlDd.classList.toggle("hidden");
  });
  document.addEventListener("click", () => {
    copyDd.classList.add("hidden");
    dlDd.classList.add("hidden");
  });

  document.getElementById("btnCopyText").addEventListener("click", async () => {
    playSfx("equip");
    await navigator.clipboard.writeText(buildTextSummary());
    showToast("Đã copy văn bản phương án vào bộ nhớ tạm!");
  });

  document.getElementById("btnCopyLink").addEventListener("click", async () => {
    playSfx("equip");
    await navigator.clipboard.writeText(encodeShareLink());
    showToast("Đã copy link chia sẻ phương án!");
  });

  document.getElementById("btnCopyImage").addEventListener("click", async () => {
    try {
      playSfx("equip");
      const canvas = await renderBuildCardCanvas();
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("Đã copy ảnh PNG phương án vào bộ nhớ tạm!");
    } catch {
      showToast("Trình duyệt không hỗ trợ copy ảnh trực tiếp — hãy dùng Tải ảnh PNG.");
    }
  });

  document.getElementById("btnDownloadPng").addEventListener("click", async () => {
    playSfx("equip");
    const canvas = await renderBuildCardCanvas();
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `ATG-${state.heroSlug}-${Date.now()}.png`;
    a.click();
    showToast("Đã tải ảnh PNG phương án!");
  });

  document.getElementById("btnDownloadJson").addEventListener("click", () => {
    playSfx("equip");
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
        playSfx("equip");
        state.heroSlug = obj.heroSlug;
        getPresetsForHero(obj.heroSlug)[state.activePresetIdx] = obj.build;
        persistPresets();
        renderAll(true, true);
        showToast(`Đã nhập phương án cho ${state.maps.heroes[obj.heroSlug].name}`);
      } else {
        showToast("File JSON không đúng định dạng ATG Build!");
      }
    } catch {
      showToast("Không đọc được file JSON!");
    }
    e.target.value = "";
  });

  document.getElementById("btnCloseModal").addEventListener("click", closeModal);
  document.getElementById("modalBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "modalBackdrop") closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!document.getElementById("modalBackdrop").classList.contains("hidden")) closeModal();
      else if (state.currentSubView) closeSubView();
    }
  });
}

/* ==================== INIT ==================== */
async function init() {
  try {
    const v = "20261128avix";
    const opts = { cache: "no-cache" };
    const [heroes, equipments, arcanas, enchantments, talents] = await Promise.all([
      fetch(`./data/heroes.json?v=${v}`, opts).then((r) => r.json()),
      fetch(`./data/equipments.json?v=${v}`, opts).then((r) => r.json()),
      fetch(`./data/arcanas.json?v=${v}`, opts).then((r) => r.json()),
      fetch(`./data/enchantments.json?v=${v}`, opts).then((r) => r.json()),
      fetch(`./data/talents.json?v=${v}`, opts).then((r) => r.json()),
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
      const savedC = localStorage.getItem(STORAGE_KEY_CROPS);
      if (savedC) state.heroCrops = JSON.parse(savedC);
    } catch {}

    const urlHero = new URLSearchParams(location.search).get("hero");
    if (urlHero && state.maps.heroes[urlHero]) {
      state.heroSlug = urlHero;
    } else if (!state.maps.heroes[state.heroSlug] && heroes.length) {
      state.heroSlug = heroes[0].slug;
    }

    tryLoadFromHash();
    bindEvents();
    renderHeroPoolChips();
    const dateEl = document.getElementById("boardDateDisplay");
    if (dateEl) dateEl.textContent = `Tạo ngày ${new Date().toLocaleDateString("vi-VN")}`;
    renderAll(true, true);
  } catch (err) {
    console.error("Failed to initialize ATG Build Studio:", err);
    document.body.innerHTML = `<div style="padding:40px;color:#fff;font-family:sans-serif">Không tải được dữ liệu JSON. Hãy chạy qua HTTP server hoặc GitHub Pages.</div>`;
  }
}

init();
