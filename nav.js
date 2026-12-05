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
      bpD: "Mốc tốc đánh cho từng tướng",
      goldD: "Giá trị chỉ số trên mỗi vàng",
      mlsD: "Cách tính hút máu phép",
      imapD: "Bản đồ chiến thuật 5v5",
    },
    en: {
      bp: "⚡ Attack Speed Breakpoints",
      gold: "💰 Gold Efficiency",
      mls: "🩸 Magic Life Steal",
      imap: "🗺️ Interactive Map",
      cmp: "📊 Compare",
      bpD: "Attack speed thresholds per hero",
      goldD: "Stat value per gold",
      mlsD: "How magic life steal works",
      imapD: "5v5 tactical map",
    },
  };

  function syncFooterLang() {
    const lang = window.ATG_LANG;
    document.querySelectorAll("footer.foot [data-lang]").forEach((el) => {
      el.hidden = el.dataset.lang !== lang;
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
    const MENU_KEYS = [["mechanic.html", "bp"], ["gold-efficiency.html", "gold"], ["magic-lifesteal.html", "mls"], ["interactive-map.html", "imap"]];
    document.querySelectorAll(".atg-nav__menu a").forEach((a) => {
      const href = a.getAttribute("href") || "";
      const hit = MENU_KEYS.find(([page]) => href.includes(page));
      if (!hit) return;
      const full = dict[hit[1]];
      const ico = MECH_ICONS[hit[0]] ? `<img src="${MECH_ICONS[hit[0]]}" alt="" loading="lazy">` : (full.match(LEAD_EMOJI) || [""])[0].trim();
      a.innerHTML = `<span class="atg-nav__mi-ico">${ico}</span><span class="atg-nav__mi-txt"><span class="atg-nav__mi-t">${full.replace(LEAD_EMOJI, "")}</span><small class="atg-nav__mi-d">${dict[hit[1] + "D"]}</small></span>`;
    });
    const btn = document.getElementById("atgLangBtn");
    if (btn) {
      btn.innerHTML = lang === "vi" ? "<b>VI</b> / EN" : "VI / <b>EN</b>";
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

  // Menu kieu gach chan (Claude, 05/12/2026): bo emoji dau nhan o cac link tang tren
  const LEAD_EMOJI = /^[\p{Extended_Pictographic}️‍\s]+/u;

  // Icon Game Mechanic lay tu anh trang bi / ban do Lien Quan thay cho emoji (Claude, 05/12/2026)
  const MECH_ICONS = {
    "mechanic.html": "./img/mechanic/attack-speed.webp",
    "gold-efficiency.html": "./img/mechanic/gold.webp",
    "magic-lifesteal.html": "./img/mechanic/magic-lifesteal.webp",
    "interactive-map.html": "./img/mechanic/map.webp",
  };
  // Nut tab con tren cac trang Game Mechanic: "⚡ Breakpoint..." -> <img> + chu
  document.querySelectorAll("a.btn[href]").forEach((a) => {
    const page = Object.keys(MECH_ICONS).find((k) => (a.getAttribute("href") || "").replace(/^\.\//, "") === k);
    const t = a.firstChild;
    if (!page || !t || t.nodeType !== 3 || !LEAD_EMOJI.test(t.textContent)) return;
    t.textContent = t.textContent.replace(LEAD_EMOJI, "");
    a.classList.add("atg-mech-btn");
    a.insertAdjacentHTML("afterbegin", `<img class="atg-mech-ico" src="${MECH_ICONS[page]}" alt="">`);
  });
  document.querySelectorAll(".atg-nav__links > .atg-nav__link, .atg-nav__dropdown > .atg-nav__link").forEach((el) => {
    const t = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (t) t.textContent = t.textContent.replace(LEAD_EMOJI, "").replace(/\s*▾\s*$/, "");
    if (el.parentElement.classList.contains("atg-nav__dropdown") && !el.querySelector(".atg-nav__chev")) {
      el.insertAdjacentHTML("beforeend", '<svg class="atg-nav__chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    }
  });

  // Add "Developing" sub-label directly under Ban/Pick nav item across all pages
  document.querySelectorAll('.atg-nav__link[href*="banpick.html"]').forEach((el) => {
    if (el.classList.contains("atg-nav__link--dev")) return;
    el.classList.add("atg-nav__link--dev");
    el.innerHTML = `<span class="atg-nav__dev-main">Ban/Pick</span><span class="atg-nav__dev-sub">Developing</span>`;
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
