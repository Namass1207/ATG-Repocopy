/* Shared ATG Tools Navigation Dropdown + Global VI/EN Language Switcher */
(() => {
  const LANG_KEY = "atg_lang";
  window.ATG_LANG = localStorage.getItem(LANG_KEY) === "en" ? "en" : "vi";

  const NAV_I18N = {
    vi: {
      bp: "⚡ Breakpoint Tốc Đánh",
      gold: "💰 Hiệu Quả Vàng",
      mls: "🩸 Hút Máu Phép",
      cmp: "📊 So sánh",
    },
    en: {
      bp: "⚡ Attack Speed Breakpoints",
      gold: "💰 Gold Efficiency",
      mls: "🩸 Magic Life Steal",
      cmp: "📊 Compare",
    },
  };

  const FOOTER_I18N = {
    vi: 'Công cụ cộng đồng của <b>AoV Tactics &amp; Guides (ATG)</b>. Ảnh tướng, trang bị, ngọc, phù hiệu và phụ trợ thuộc bản quyền Garena / Tencent, lấy trực tiếp từ <a href="https://github.com/tienanhkz/ATG-Repository" target="_blank" rel="noopener">ATG-Repository</a> (máy chủ Việt Nam). Phương án tự động lưu trên trình duyệt của bạn.',
    en: 'Community tool by <b>AoV Tactics &amp; Guides (ATG)</b>. Hero, equipment, arcana, enchantment, and talent assets belong to Garena / Tencent, served directly from <a href="https://github.com/tienanhkz/ATG-Repository" target="_blank" rel="noopener">ATG-Repository</a> (Vietnam server). Presets are saved locally in your browser.',
  };

  function applyNavLang() {
    const lang = window.ATG_LANG;
    const dict = NAV_I18N[lang];
    document.documentElement.lang = lang;
    document.querySelectorAll(".atg-nav__menu a").forEach((a) => {
      const href = a.getAttribute("href") || "";
      const span = a.querySelector("span") || a;
      if (href.includes("mechanic.html")) span.textContent = dict.bp;
      else if (href.includes("gold-efficiency.html")) span.textContent = dict.gold;
      else if (href.includes("magic-lifesteal.html")) span.textContent = dict.mls;
    });
    const btn = document.getElementById("atgLangBtn");
    if (btn) {
      btn.innerHTML = lang === "vi" ? "🌐 <b>VI</b> / EN" : "🌐 VI / <b>EN</b>";
      btn.title = lang === "vi" ? "Switch to English (AVIX i18n)" : "Chuyển sang Tiếng Việt (AVIX i18n)";
    }
    document.querySelectorAll("footer.foot").forEach((f) => {
      f.removeAttribute("style");
      f.innerHTML = FOOTER_I18N[lang] || FOOTER_I18N.vi;
    });
  }

  window.atgSetLang = (lang) => {
    window.ATG_LANG = lang === "en" ? "en" : "vi";
    try { localStorage.setItem(LANG_KEY, window.ATG_LANG); } catch {}
    applyNavLang();
    window.dispatchEvent(new CustomEvent("atg-lang-change", { detail: { lang: window.ATG_LANG } }));
  };

  // Add "Developing" sub-label directly under Ban/Pick nav item across all pages
  document.querySelectorAll('.atg-nav__link[href*="banpick.html"]').forEach((el) => {
    if (el.classList.contains("atg-nav__link--dev")) return;
    el.classList.add("atg-nav__link--dev");
    el.innerHTML = `<span class="atg-nav__dev-main">🎯 Ban/Pick</span><span class="atg-nav__dev-sub">Developing</span>`;
  });

  // Inject VI/EN toggle button into .atg-nav__inner
  const navInner = document.querySelector(".atg-nav__inner");
  if (navInner && !document.getElementById("atgLangBtn")) {
    const langBtn = document.createElement("button");
    langBtn.type = "button";
    langBtn.id = "atgLangBtn";
    langBtn.className = "atg-nav__lang";
    langBtn.addEventListener("click", () => {
      window.atgSetLang(window.ATG_LANG === "vi" ? "en" : "vi");
    });
    navInner.appendChild(langBtn);
  }
  applyNavLang();

  // Dropdown toggle controller (desktop click + mobile tap)
  const dropdowns = document.querySelectorAll(".atg-nav__dropdown");
  if (!dropdowns.length) return;

  function closeAll(except = null) {
    dropdowns.forEach((dd) => {
      if (dd !== except) dd.classList.remove("open");
    });
  }

  dropdowns.forEach((dd) => {
    const trigger = dd.querySelector(":scope > .atg-nav__link");
    if (!trigger) return;

    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const willOpen = !dd.classList.contains("open");
      closeAll(dd);
      dd.classList.toggle("open", willOpen);
    });
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".atg-nav__dropdown")) closeAll();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAll();
  });
})();
