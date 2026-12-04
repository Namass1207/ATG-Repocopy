/* Shared ATG Tools Navigation Dropdown + Global VI/EN Language Switcher */
(() => {
  const LANG_KEY = "atg_lang";
  window.ATG_LANG = localStorage.getItem(LANG_KEY) === "en" ? "en" : "vi";

  const NAV_I18N = {
    vi: {
      bp: "⚡ Breakpoint Tốc Đánh",
      gold: "💰 Hiệu Quả Vàng",
      mls: "🩸 Hút Máu Phép",
      imap: "🗺️ Interactive Map",
      cmp: "📊 So sánh",
    },
    en: {
      bp: "⚡ Attack Speed Breakpoints",
      gold: "💰 Gold Efficiency",
      mls: "🩸 Magic Life Steal",
      imap: "🗺️ Interactive Map",
      cmp: "📊 Compare",
    },
  };

  function syncFooterLang() {
    const lang = window.ATG_LANG;
    document.querySelectorAll("footer.foot").forEach((f) => {
      const viEl = f.querySelector('[data-lang="vi"]');
      const enEl = f.querySelector('[data-lang="en"]');
      if (viEl && enEl) {
        viEl.hidden = lang !== "vi";
        enEl.hidden = lang !== "en";
      }
    });
  }

  async function loadSharedFooter() {
    const targets = document.querySelectorAll("footer.foot");
    if (!targets.length) return;
    try {
      const res = await fetch("./footer.html", { cache: "no-cache" });
      if (!res.ok) return;
      const html = await res.text();
      targets.forEach((f) => {
        f.removeAttribute("style");
        f.innerHTML = html;
      });
      syncFooterLang();
    } catch {}
  }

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
      else if (href.includes("interactive-map.html")) span.textContent = dict.imap;
    });
    const btn = document.getElementById("atgLangBtn");
    if (btn) {
      btn.innerHTML = lang === "vi" ? "🌐 <b>VI</b> / EN" : "🌐 VI / <b>EN</b>";
      btn.title = lang === "vi" ? "Switch to English (AVIX i18n)" : "Chuyển sang Tiếng Việt (AVIX i18n)";
    }
    syncFooterLang();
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

  // Mobile (<=820px): ten trang hien tai + nut hamburger mo/dong menu (Claude, 04/12/2026)
  const navEl = document.querySelector(".atg-nav");
  const navLinks = document.querySelector(".atg-nav__links");
  if (navEl && navInner && navLinks && !navInner.querySelector(".atg-nav__burger")) {
    const activeEl =
      navLinks.querySelector(".atg-nav__menu a.active") ||
      navLinks.querySelector(".atg-nav__link.active .atg-nav__dev-main") ||
      navLinks.querySelector(".atg-nav__link.active");
    const current = document.createElement("span");
    current.className = "atg-nav__current";
    current.textContent = activeEl ? activeEl.textContent.replace(/[▾]/g, "").trim() : "";
    navInner.querySelector(".atg-nav__brand")?.after(current);

    const burger = document.createElement("button");
    burger.type = "button";
    burger.className = "atg-nav__burger";
    burger.setAttribute("aria-label", "Menu");
    burger.setAttribute("aria-expanded", "false");
    burger.innerHTML = "<i></i><i></i><i></i>";
    navInner.appendChild(burger);

    const setOpen = (open) => {
      navEl.classList.toggle("is-open", open);
      document.body.classList.toggle("atg-nav-lock", open);
      burger.setAttribute("aria-expanded", String(open));
    };
    burger.addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(!navEl.classList.contains("is-open"));
    });
    navLinks.addEventListener("click", (e) => {
      if (e.target.closest("a[href]")) setOpen(false);
    });
    document.addEventListener("click", (e) => {
      if (navEl.classList.contains("is-open") && !e.target.closest(".atg-nav")) setOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });
    // Link Facebook/TikTok cua header.top -> cuoi menu ☰ (header bi an tren dien thoai)
    const social = document.querySelector("header.top .social");
    if (social && !navLinks.querySelector(".atg-nav__social")) {
      const box = document.createElement("div");
      box.className = "atg-nav__social";
      social.querySelectorAll("a").forEach((a) => box.appendChild(a.cloneNode(true)));
      navLinks.appendChild(box);
    }
    window.matchMedia("(min-width: 821px)").addEventListener("change", (m) => {
      if (m.matches) setOpen(false);
    });
  }
  applyNavLang();
  loadSharedFooter();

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
