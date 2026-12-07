/* Shared ATG Tools Navigation Dropdown */
(() => {
  const NAV_LABELS = {
    bp: "Breakpoint Tốc Đánh",
    gold: "Hiệu Quả Vàng",
    mls: "Hút Máu Phép",
    imap: "Interactive Map",
    bpD: "Mốc tốc đánh cho từng tướng",
    goldD: "Giá trị chỉ số trên mỗi vàng",
    mlsD: "Cách tính hút máu phép",
    imapD: "Bản đồ chiến thuật 5v5",
  };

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
    } catch {}
  }

  function initNavMenuItems() {
    document.documentElement.lang = "vi";
    const MENU_KEYS = [["mechanic.html", "bp"], ["gold-efficiency.html", "gold"], ["magic-lifesteal.html", "mls"], ["interactive-map.html", "imap"]];
    document.querySelectorAll(".atg-nav__menu a").forEach((a) => {
      const href = a.getAttribute("href") || "";
      const hit = MENU_KEYS.find(([page]) => href.includes(page));
      if (!hit) return;
      const full = NAV_LABELS[hit[1]];
      a.innerHTML = `<span class="atg-nav__mi-ico"><img src="${MECH_ICONS[hit[0]]}" alt="" loading="lazy"></span><span class="atg-nav__mi-txt"><span class="atg-nav__mi-t">${full}</span><small class="atg-nav__mi-d">${NAV_LABELS[hit[1] + "D"]}</small></span>`;
    });
  }

  // Menu kieu gach chan (Claude, 05/12/2026): bo emoji dau nhan o cac link tang tren
  const LEAD_EMOJI = /^[\p{Extended_Pictographic}️‍\s]+/u;

  // Icon Game Mechanic lay tu anh trang bi / ban do Lien Quan thay cho emoji (Claude, 05/12/2026)
  const MECH_ICONS = {
    "mechanic.html": "./img/mechanic/attack-speed.svg",
    "gold-efficiency.html": "./img/mechanic/gold.webp",
    "magic-lifesteal.html": "./img/mechanic/magic-lifesteal.webp",
    "interactive-map.html": "./img/mechanic/map.webp",
  };
  // Nut tab con tren cac trang Game Mechanic: "Breakpoint..." -> <img> + chu
  document.querySelectorAll("a.btn[href]").forEach((a) => {
    const page = Object.keys(MECH_ICONS).find((k) => (a.getAttribute("href") || "").replace(/^\.\//, "") === k);
    const t = a.firstChild;
    if (!page || !t || t.nodeType !== 3 || !LEAD_EMOJI.test(t.textContent)) return;
    t.textContent = t.textContent.replace(LEAD_EMOJI, "");
    a.classList.add("atg-mech-btn");
    a.insertAdjacentHTML("afterbegin", `<img class="atg-mech-ico" src="${MECH_ICONS[page]}" alt="">`);
  });
  const WIKI_ITEMS = [
    { tab: "heroes", title: "Tướng", desc: "Danh sách toàn bộ tướng", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>' },
    { tab: "equipments", title: "Trang bị", desc: "Phân loại theo nhóm & cấp", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>' },
    { tab: "enchantments", title: "Phù hiệu", desc: "Phân chia theo 4 phe & bậc", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>' },
    { tab: "arcanas", title: "Ngọc", desc: "Đỏ, Tím, Xanh & thuộc tính", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l4 6-10 13L2 9z"/><path d="M2 9h20"/><path d="M12 22L8 9l4-6 4 6-4 13"/></svg>' },
    { tab: "talents", title: "Phụ trợ", desc: "Toàn bộ phép bổ trợ", svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>' },
  ];

  function injectWikiDropdown() {
    const linksWrap = document.querySelector(".atg-nav__links");
    if (!linksWrap || linksWrap.querySelector(".atg-nav__dropdown--wiki")) return;
    const isWiki = /(?:^|\/)wiki\.html$/i.test(location.pathname);
    const activeTab = isWiki ? (new URLSearchParams(location.search).get("tab") || "heroes") : "";
    const dd = document.createElement("div");
    dd.className = "atg-nav__dropdown atg-nav__dropdown--wiki";
    dd.innerHTML = `
      <a class="atg-nav__link${isWiki ? " active" : ""}" href="./wiki.html">Wiki</a>
      <div class="atg-nav__menu">
        ${WIKI_ITEMS.map((it) => `
          <a href="./wiki.html?tab=${it.tab}"${isWiki && activeTab === it.tab ? ' class="active"' : ""}>
            <span class="atg-nav__mi-ico">${it.svg}</span>
            <span class="atg-nav__mi-txt">
              <span class="atg-nav__mi-t">${it.title}</span>
              <small class="atg-nav__mi-d">${it.desc}</small>
            </span>
          </a>
        `).join("")}
      </div>
    `;
    const soonBtn = linksWrap.querySelector(".atg-nav__link--soon");
    if (soonBtn) soonBtn.after(dd);
    else linksWrap.appendChild(dd);
  }

  injectWikiDropdown();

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

  // Mobile (<=820px): ten trang hien tai + nut hamburger mo/dong menu (Claude, 04/12/2026)
  const navEl = document.querySelector(".atg-nav");
  const navInner = document.querySelector(".atg-nav__inner");
  const navLinks = document.querySelector(".atg-nav__links");
  if (navEl && navInner && navLinks && !navInner.querySelector(".atg-nav__burger")) {
    const activeEl =
      navLinks.querySelector(".atg-nav__menu a.active") ||
      navLinks.querySelector(".atg-nav__link.active .atg-nav__dev-main") ||
      navLinks.querySelector(".atg-nav__link.active");
    const current = document.createElement("span");
    current.className = "atg-nav__current";
    current.textContent = activeEl ? activeEl.textContent.replace(/[▾]/g, "").trim().replace(LEAD_EMOJI, "") : "";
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
    window.matchMedia("(min-width: 821px)").addEventListener("change", (m) => {
      if (m.matches) setOpen(false);
    });
  }
  // ===== Motion (Claude, 05/12/2026): gon song khi bam nut + nay nhe khi tha (CSS o motion.css) =====
  const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)");
  const RIPPLE_SEL = ".btn, .im-tbtn, .pn-pill, .sim-spd, .bk-tab, .atg-nav__menu a, button.tab";
  document.addEventListener("pointerdown", (e) => {
    if (REDUCE.matches || e.button > 0) return;
    const el = e.target.closest(RIPPLE_SEL);
    if (!el || el.disabled) return;
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    let wrap = el.querySelector(":scope > .atg-ripple-wrap");
    if (!wrap) {
      wrap = document.createElement("span");
      wrap.className = "atg-ripple-wrap";
      el.appendChild(wrap);
    }
    const r = el.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2.2;
    const dot = document.createElement("span");
    dot.className = "atg-ripple";
    dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    wrap.appendChild(dot);
    dot.addEventListener("animationend", () => dot.remove());
  }, { passive: true });

  const POP_SEL = ".tile, .sv-equip-slot, .arcana-gem-slot, .arcana-wheel-center, .im-token";
  const popAt = (x, y) => {
    if (REDUCE.matches || x == null) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.elementFromPoint(x, y)?.closest(POP_SEL);
      if (!el) return;
      el.classList.remove("atg-pop");
      void el.offsetWidth;
      el.classList.add("atg-pop");
      el.addEventListener("animationend", () => el.classList.remove("atg-pop"), { once: true });
    }));
  };
  document.addEventListener("drop", (e) => popAt(e.clientX, e.clientY), true);
  document.addEventListener("dragend", (e) => { if (e.clientX || e.clientY) popAt(e.clientX, e.clientY); }, true);
  // Keo bang chuot/cham (Interactive Map): nay khi nha ra neu da di chuyen
  let pdown = null;
  document.addEventListener("pointerdown", (e) => { pdown = e.target.closest(".im-token") ? { x: e.clientX, y: e.clientY } : null; }, true);
  document.addEventListener("pointerup", (e) => {
    if (pdown && Math.hypot(e.clientX - pdown.x, e.clientY - pdown.y) > 6) popAt(e.clientX, e.clientY);
    pdown = null;
  }, true);

  initNavMenuItems();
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
