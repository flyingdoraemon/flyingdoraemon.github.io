/**
 * 应用主控（去 AI 卡片化 · 独立纸刊目录 × Apple 工艺编排）：
 *  - 碑 I 解锁：3 列细线出版物目录（Puzzle Hunt 一行 3 个 + CTF 2 列）
 *  - 碑 II 解锁：无外框分类左标 + 轻透液态玻璃游戏图标胶囊墙 + GitHub Discussions 推荐链接
 *  - 碑 III 解锁：瑞士编年史横行时间轴 + 无框 GitHub 工程目录行（IBEET-LBA 随主题一致的 Steam 防剧透条）
 *  - 光点飞跃激活右上角《纪念碑谷》主章与 3 彩蛋隐藏章《图腾与乌鸦》
 */
(function () {
  const STORAGE_KEY = "flyingdoraemon_monument_unlocks_v5";
  const THEME_KEY = "flyingdoraemon_monument_theme_v1";
  const data = window.PROFILE_DATA;

  let unlocked = loadUnlocks();

  function loadUnlocks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          akari: Boolean(parsed.akari),
          sizeable: Boolean(parsed.sizeable),
          linelight: Boolean(parsed.linelight),
          bulbShikaku: Boolean(parsed.bulbShikaku),
          turtle: Boolean(parsed.turtle),
          linelightSecret: Boolean(parsed.linelightSecret),
        };
      }
    } catch (_) {}
    return {
      akari: false,
      sizeable: false,
      linelight: false,
      bulbShikaku: false,
      turtle: false,
      linelightSecret: false,
    };
  }

  function saveUnlocks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(unlocked));
    } catch (_) {}
  }

  // ---------- Luminous Light-Orb Flight Animation ----------
  const activeOrbs = [];
  let orbRaf = null;

  function ensureOrbLoop() {
    if (orbRaf) return;
    const canvas = document.getElementById("orbFlightCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    const step = (ts) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
        canvas.width = Math.round(vw * dpr);
        canvas.height = Math.round(vh * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      for (let i = activeOrbs.length - 1; i >= 0; i--) {
        const o = activeOrbs[i];
        if (!o.startTs) o.startTs = ts;
        const rawT = Math.min(1, (ts - o.startTs) / o.duration);
        const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

        const tRect = o.targetEl.getBoundingClientRect();
        const ex = tRect.left + tRect.width * 0.5;
        const ey = tRect.top + tRect.height * 0.5;

        const inv = 1 - t;
        const x = inv * inv * o.sx + 2 * inv * t * o.cx + t * t * ex;
        const y = inv * inv * o.sy + 2 * inv * t * o.cy + t * t * ey;

        o.trail.push({ x, y, life: 1 });
        if (o.trail.length > 26) o.trail.shift();

        for (let j = 0; j < o.trail.length; j++) {
          const pt = o.trail[j];
          pt.life -= 0.045;
          const frac = Math.max(0, (j / o.trail.length) * Math.max(0, pt.life));
          ctx.fillStyle = o.color;
          ctx.globalAlpha = frac * 0.65;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.8 + frac * 5.2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = 1;
        const halo = ctx.createRadialGradient(x, y, 1, x, y, 26);
        halo.addColorStop(0, "#ffffff");
        halo.addColorStop(0.32, o.color);
        halo.addColorStop(1, "rgba(255,220,130,0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(x, y, 26, 0, Math.PI * 2);
        ctx.fill();

        if (rawT >= 1) {
          activeOrbs.splice(i, 1);
          if (o.onArrive) o.onArrive();
        }
      }

      if (activeOrbs.length > 0) {
        orbRaf = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, vw, vh);
        orbRaf = null;
      }
    };
    orbRaf = requestAnimationFrame(step);
  }

  function launchUnlockOrb(fromSelector, color, gearKey, onArrive) {
    const srcEl = document.querySelector(fromSelector);
    const targetEl = document.getElementById("progressPill");
    if (!srcEl || !targetEl) {
      if (onArrive) onArrive();
      return;
    }

    const sRect = srcEl.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();
    const sx = Math.max(24, Math.min(window.innerWidth - 24, sRect.left + sRect.width * 0.5));
    const sy = Math.max(60, Math.min(window.innerHeight - 24, sRect.top + sRect.height * 0.5));
    const ex = tRect.left + tRect.width * 0.5;
    const ey = tRect.top + tRect.height * 0.5;

    const cx = Math.min(window.innerWidth - 36, Math.max(sx, ex) + 60);
    const cy = Math.max(40, (sy + ey) * 0.45 - 80);

    window.ChimeAudio.orbLaunch();
    activeOrbs.push({
      sx, sy, cx, cy,
      targetEl,
      color,
      duration: 780,
      startTs: 0,
      trail: [],
      onArrive() {
        targetEl.classList.remove("is-activating");
        void targetEl.offsetWidth;
        targetEl.classList.add("is-activating");

        if (gearKey) {
          const g = targetEl.querySelector(`[data-gear="${gearKey}"]`);
          if (g) {
            g.classList.remove("just-lit");
            void g.offsetWidth;
            g.classList.add("just-lit");
          }
        }
        const idx = gearKey === "akari" ? 0 : gearKey === "sizeable" ? 1 : 2;
        window.ChimeAudio.orbLand(idx);
        if (onArrive) onArrive();
      },
    });
    ensureOrbLoop();
  }

  // ---------- Editorial Non-AI Section Renderers ----------
  function renderCatalogEntry(item) {
    const links = item.extraLink
      ? `<a class="ed-link" href="${item.url}" target="_blank" rel="noopener noreferrer">题库 / 官网 ↗</a>
         <a class="ed-link ed-link-muted" href="${item.extraLink.url}" target="_blank" rel="noopener noreferrer">${item.extraLink.label} ↗</a>`
      : `<a class="ed-link" href="${item.url}" target="_blank" rel="noopener noreferrer">查看存档 ↗</a>`;

    return `
      <article class="catalog-entry">
        <div class="catalog-head">
          <h4 class="catalog-title">
            <a href="${item.url}" target="_blank" rel="noopener noreferrer">${item.title}</a>
          </h4>
          <span class="catalog-year">${item.tag}</span>
        </div>
        <p class="catalog-desc">${item.desc}</p>
        <div class="catalog-links">${links}</div>
      </article>
    `;
  }

  function renderTurtlePanel() {
    const el = document.getElementById("unlock-turtle");
    if (!el || !data.turtleEasterEgg) return;
    el.innerHTML = `
      <div class="turtle-secret-head">
        <span class="turtle-secret-tag">${data.turtleEasterEgg.badge}</span>
        <h4>${data.turtleEasterEgg.title}</h4>
      </div>
      <p>${data.turtleEasterEgg.desc}</p>
    `;
  }

  function renderUnlockedPanel(id) {
    const panel = document.getElementById(`unlock-${id}`);
    if (!panel) return;

    if (id === "akari") {
      // Monument I: Fine-rule 3-column Puzzle Hunt catalog + 2-column CTF catalog (Zero SaaS boxes!)
      panel.innerHTML = `
        <div class="editorial-sheet">
          ${data.competitions
            .map(
              (sec, idx) => `
            <div class="ed-group ${idx > 0 ? "ed-group-spaced" : ""}">
              <div class="ed-section-label">${sec.group}</div>
              <div class="catalog-grid catalog-cols-${sec.columns || 3}">
                ${sec.items.map(renderCatalogEntry).join("")}
              </div>
            </div>`
            )
            .join("")}
          ${data.unlockNotes?.akari ? `<p class="unlock-footnote">${data.unlockNotes.akari}</p>` : ""}
        </div>
      `;
    } else if (id === "sizeable") {
      // Monument II: Open borderless editorial category rows + Apple glass game pills
      const icons = window.GAME_ICONS || {};
      const imgIcons = window.GAME_ICON_IMAGES || {};
      panel.innerHTML = `
        <div class="editorial-sheet">
          <div class="game-rows">
            ${data.gameCategories
              .map(
                (cat) => `
              <div class="game-row">
                <div class="game-row-label">${cat.group}</div>
                <div class="game-pill-list">
                  ${cat.items
                    .map((g) => {
                      const imgSrc = imgIcons[g.iconKey];
                      const iconHtml = imgSrc
                        ? `<span class="game-pill-icon" aria-hidden="true"><img class="game-pill-img" src="${imgSrc}" alt="" loading="lazy" /></span>`
                        : icons[g.iconKey]
                        ? `<span class="game-pill-icon" aria-hidden="true">${icons[g.iconKey]}</span>`
                        : "";
                      return g.url
                        ? `<a class="game-pill is-link" href="${g.url}" target="_blank" rel="noopener noreferrer">${iconHtml}<span>${g.name} ↗</span></a>`
                        : `<span class="game-pill">${iconHtml}<span>${g.name}</span></span>`;
                    })
                    .join("")}
                </div>
              </div>`
              )
              .join("")}
          </div>
          ${
            data.unlockNotes?.sizeableDiscussionsUrl
              ? `<p class="unlock-footnote">如果有其他你很喜欢的游戏，欢迎来<a class="inline-accent-link" href="${data.unlockNotes.sizeableDiscussionsUrl}" target="_blank" rel="noopener noreferrer">这里 ↗</a>推荐！如果是多人游戏，也可以带我一起玩！</p>`
              : ""
          }
        </div>
      `;
    } else if (id === "linelight") {
      // Monument III: Swiss horizontal chronological ledger + Editorial GitHub project index rows
      panel.innerHTML = `
        <div class="editorial-sheet">
          <div class="ed-group">
            <div class="ed-section-label">个人经历</div>
            <div class="ledger-list">
              ${data.timeline
                .map(
                  (t) => `
                <div class="ledger-row">
                  <div class="ledger-period">${t.period}</div>
                  <div class="ledger-main">
                    <div class="ledger-role">${t.role}</div>
                    ${t.note ? `<p class="ledger-note">${t.note}</p>` : ""}
                  </div>
                </div>`
                )
                .join("")}
            </div>
          </div>

          <div class="ed-group ed-group-spaced">
            <div class="ed-section-label">GitHub 小项目</div>
            <div class="repo-index">
              ${data.projects
                .map(
                  (p) => `
                <article class="repo-row">
                  <div class="repo-meta">
                    <a class="repo-name" href="${p.url}" target="_blank" rel="noopener noreferrer">${p.name}</a>
                    <span class="repo-lang">${p.tag}</span>
                  </div>
                  <div class="repo-body">
                    <p class="repo-desc">${p.desc}</p>
                    ${
                      p.spoiler
                        ? `<p class="card-spoiler-wrap"><span class="steam-spoiler" tabindex="0" role="button" title="悬停或点击查看隐藏吐槽">${p.spoiler}</span></p>`
                        : ""
                    }
                  </div>
                  <a class="repo-arrow" href="${p.url}" target="_blank" rel="noopener noreferrer" aria-label="前往 ${p.name}">↗</a>
                </article>`
                )
                .join("")}
            </div>
          </div>

          ${data.unlockNotes?.linelight ? `<p class="unlock-footnote">${data.unlockNotes.linelight}</p>` : ""}
        </div>
      `;
    }
  }

  function syncUi(pulseMvId = null) {
    const count = ["akari", "sizeable", "linelight"].filter((k) => unlocked[k]).length;
    const secretCount = ["bulbShikaku", "turtle", "linelightSecret"].filter((k) => unlocked[k]).length;

    const progressText = document.getElementById("progressText");
    if (progressText) {
      progressText.textContent = count === 3 ? "✦ 碑谷全开" : `${count} / 3`;
    }

    const pill = document.getElementById("progressPill");
    if (pill) {
      pill.classList.toggle("all-lit", count === 3);
      for (const k of ["akari", "sizeable", "linelight"]) {
        const g = pill.querySelector(`[data-gear="${k}"]`);
        if (g) g.classList.toggle("is-lit", unlocked[k]);
      }
    }

    const secretPip = document.getElementById("mvSecretPip");
    if (secretPip) {
      if (secretCount > 0) {
        secretPip.hidden = false;
        secretPip.textContent = secretCount === 3 ? "✦ 彩蛋3/3" : `✦ ${secretCount}/3`;
        secretPip.classList.toggle("is-complete", secretCount === 3);
      } else {
        secretPip.hidden = true;
      }
    }

    const quickBtn = document.getElementById("quickUnlockBtn");
    const whisperEl = document.getElementById("heroSecretWhisper");
    if (quickBtn) {
      if (count < 3) {
        quickBtn.innerHTML = "<span>全部解锁</span>";
      } else if (secretCount < 3) {
        quickBtn.innerHTML = "<span>看起来全部解锁了</span>";
      } else {
        quickBtn.innerHTML = "<span>✦ 真的全部解锁了</span>";
      }
    }
    if (whisperEl && (count < 3 || secretCount === 3)) {
      whisperEl.hidden = true;
    }

    for (const id of ["akari", "sizeable", "linelight"]) {
      const isLit = unlocked[id];
      const badge = document.getElementById(`badge-${id}`);
      const panel = document.getElementById(`unlock-${id}`);
      const pav = document.getElementById(`pavilion-${id}`);
      const dot = document.querySelector(`[data-dot="${id}"]`);

      if (badge) {
        badge.textContent = isLit ? "✦ 已解锁" : "未解锁";
        badge.classList.toggle("unlocked", isLit);
      }
      if (pav) pav.classList.toggle("solved", isLit);
      if (dot) dot.classList.toggle("lit", isLit);
      if (panel) {
        if (isLit) {
          if (!panel.innerHTML.trim()) renderUnlockedPanel(id);
          panel.hidden = false;
        } else {
          panel.hidden = true;
        }
      }
    }

    const akSec = document.getElementById("akariSecretBadge");
    if (akSec) akSec.hidden = !unlocked.bulbShikaku;

    const llTribute = document.getElementById("linelightTribute");
    if (llTribute) llTribute.hidden = !unlocked.linelight;

    const turtlePanel = document.getElementById("unlock-turtle");
    if (turtlePanel) {
      if (unlocked.turtle) {
        if (!turtlePanel.innerHTML.trim()) renderTurtlePanel();
        turtlePanel.hidden = false;
      } else {
        turtlePanel.hidden = true;
      }
    }

    window.HeroSanctuary.update(unlocked, pulseMvId);
  }

  function unlockMonument(id, { silent = false } = {}) {
    const wasLit = unlocked[id];
    unlocked[id] = true;
    saveUnlocks();
    renderUnlockedPanel(id);

    const orbMeta = {
      akari:     { sel: "#akariCanvas",     color: "#f5c25b", pulse: "m1" },
      sizeable:  { sel: "#sizeableCanvas",  color: "#ef9d8c", pulse: "m2" },
      linelight: { sel: "#linelightCanvas", color: "#7cc8f7", pulse: "m3" },
    }[id];

    if (!silent && !wasLit && orbMeta) {
      syncUi(null);
      launchUnlockOrb(orbMeta.sel, orbMeta.color, id, () => {
        syncUi(orbMeta.pulse);
      });
    } else {
      syncUi(orbMeta ? orbMeta.pulse : null);
    }
  }

  function unlockSecretEgg(eggKey, fromSelector) {
    const wasFound = unlocked[eggKey];
    unlocked[eggKey] = true;
    saveUnlocks();

    const allThree = unlocked.bulbShikaku && unlocked.turtle && unlocked.linelightSecret;
    if (!wasFound) {
      syncUi(null);
      launchUnlockOrb(fromSelector, allThree ? "#7ef0c2" : "#b98cff", null, () => {
        syncUi(allThree ? "secret" : null);
      });
    } else {
      syncUi(allThree ? "secret" : null);
    }
  }

  function initBrokenBulbModal() {
    const modal = document.getElementById("brokenBulbModal");
    const noticeView = document.getElementById("bulbNoticeView");
    const shikakuView = document.getElementById("shikakuView");
    const titleEl = document.getElementById("brokenBulbTitle");
    const descEl = document.getElementById("brokenBulbDesc");
    const closeBtn = document.getElementById("closeBulbModal");
    const acceptBtn = document.getElementById("acceptShikakuBtn");
    const selfHealBtn = document.getElementById("selfHealOkBtn");

    const closeModal = (playHeal = false) => {
      if (modal) modal.hidden = true;
      if (unlocked.bulbShikaku) {
        window.AkariPuzzle.repairSecretBulb(true, playHeal);
      }
    };

    acceptBtn?.addEventListener("click", () => {
      if (noticeView) noticeView.hidden = true;
      if (shikakuView) shikakuView.hidden = false;
      window.ShikakuPuzzle.init(() => {
        window.AkariPuzzle.repairSecretBulb(true, true);
        unlockSecretEgg("bulbShikaku", "#shikakuCanvas");
      });
      window.ChimeAudio.tap(6);
    });

    selfHealBtn?.addEventListener("click", () => {
      window.ChimeAudio.akariSmile();
      closeModal(true);
    });
    closeBtn?.addEventListener("click", () => closeModal(unlocked.bulbShikaku));
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) closeModal(unlocked.bulbShikaku);
    });

    return function openBrokenBulbModal() {
      if (!modal) return;
      if (noticeView) noticeView.hidden = false;
      if (shikakuView) shikakuView.hidden = true;

      if (unlocked.bulbShikaku) {
        if (titleEl) titleEl.textContent = "诶呀，又被你点坏了";
        if (descEl) descEl.textContent = "但是你已经把隐藏的题目做出来了，这个灯泡好像自己就可以复原了！";
        if (acceptBtn) acceptBtn.textContent = "再玩一次 Shikaku（数方）→";
        if (selfHealBtn) selfHealBtn.hidden = false;
      } else {
        if (titleEl) titleEl.textContent = "诶呀，灯泡被你点坏了";
        if (descEl)
          descEl.innerHTML =
            "规则里的这盏小灯经不起连点 5 下的热情……作为补偿，你可以做一道新类型的纸笔谜题：<strong>Shikaku（数方）</strong>！";
        if (acceptBtn) acceptBtn.textContent = "作为补偿，来做一道新谜题 →";
        if (selfHealBtn) selfHealBtn.hidden = true;
      }

      modal.hidden = false;
    };
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dawn" || saved === "dusk") {
      document.documentElement.setAttribute("data-theme", saved);
    }
    const updateIcon = () => {
      const cur = document.documentElement.getAttribute("data-theme");
      const icon = document.getElementById("themeIcon");
      if (icon) icon.textContent = cur === "dusk" ? "☀" : "☾";
    };
    updateIcon();

    document.getElementById("themeToggle")?.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      const next = cur === "dusk" ? "dawn" : "dusk";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
      updateIcon();
      window.ShikakuPuzzle?.render();
      window.ChimeAudio.tap(4);
    });
  }

  function initSound() {
    const btn = document.getElementById("soundToggle");
    const icon = document.getElementById("soundIcon");
    btn?.addEventListener("click", () => {
      const on = window.ChimeAudio.toggle();
      if (icon) icon.textContent = on ? "🔊" : "🔇";
    });
  }

  function boot() {
    initTheme();
    initSound();

    const openBrokenBulbModal = initBrokenBulbModal();

    // Secret Monument Valley Victory Modal ("恭喜你找到了所有的彩蛋！" + Coffee Invite!)
    const secretWinModal = document.getElementById("mvSecretWinModal");
    const closeSecretWinModal = () => {
      if (secretWinModal) secretWinModal.hidden = true;
    };
    const openSecretWinModal = () => {
      if (secretWinModal) secretWinModal.hidden = false;
    };
    document.getElementById("closeMvSecretWinModal")?.addEventListener("click", closeSecretWinModal);
    document.getElementById("secretWinCloseBtn")?.addEventListener("click", closeSecretWinModal);
    secretWinModal?.addEventListener("click", (e) => {
      if (e.target === secretWinModal) closeSecretWinModal();
    });

    window.HeroSanctuary.init(document.getElementById("heroSanctuary"), unlocked, {
      onSecretWin: () => {
        setTimeout(openSecretWinModal, 520);
      },
    });
    window.AkariPuzzle.init(() => unlockMonument("akari"), unlocked.akari, {
      onBulbBreak: openBrokenBulbModal,
      alreadyBonusSolved: unlocked.bulbShikaku,
    });
    window.SizeablePuzzle.init(
      () => unlockMonument("sizeable"),
      () => unlockSecretEgg("turtle", "#sizeableCanvas"),
      unlocked.sizeable,
      unlocked.turtle
    );
    window.LinelightPuzzle.init(
      () => unlockMonument("linelight"),
      () => unlockSecretEgg("linelightSecret", "#linelightCanvas"),
      unlocked.linelight,
      unlocked.linelightSecret
    );

    document.getElementById("progressPill")?.addEventListener("click", () => {
      const stage = document.getElementById("heroSanctuary");
      if (stage) {
        stage.scrollIntoView({ behavior: "smooth", block: "center" });
        stage.classList.remove("mv-focus-ring");
        void stage.offsetWidth;
        stage.classList.add("mv-focus-ring");
      }
      window.ChimeAudio.tap(5);
    });

    document.getElementById("akariSkip")?.addEventListener("click", () => {
      window.AkariPuzzle.forceSolveVisual();
      unlockMonument("akari");
    });
    document.getElementById("sizeableSkip")?.addEventListener("click", () => {
      window.SizeablePuzzle.forceSolveVisual();
      unlockMonument("sizeable");
    });
    document.getElementById("linelightSkip")?.addEventListener("click", () => {
      window.LinelightPuzzle.forceSolveVisual();
      unlockMonument("linelight");
    });

    let lastSecretHintKey = "";
    const SECRET_HINTS = [
      { key: "bulbShikaku", text: "似乎有一个不对劲的地方？" },
      { key: "turtle", text: "或许可以换个视角看问题？" },
      { key: "linelightSecret", text: "回头是岸" },
    ];

    document.getElementById("quickUnlockBtn")?.addEventListener("click", () => {
      const mainDone = unlocked.akari && unlocked.sizeable && unlocked.linelight;
      if (!mainDone) {
        window.AkariPuzzle.forceSolveVisual();
        window.SizeablePuzzle.forceSolveVisual();
        window.LinelightPuzzle.forceSolveVisual();
        unlocked = { ...unlocked, akari: true, sizeable: true, linelight: true };
        saveUnlocks();
        ["akari", "sizeable", "linelight"].forEach(renderUnlockedPanel);
        syncUi();
        launchUnlockOrb("#akariCanvas", "#f5c25b", "akari", () => syncUi("m1"));
        setTimeout(() => launchUnlockOrb("#sizeableCanvas", "#ef9d8c", "sizeable", () => syncUi("m2")), 140);
        setTimeout(() => launchUnlockOrb("#linelightCanvas", "#7cc8f7", "linelight", () => syncUi("m3")), 280);
        return;
      }

      const remaining = SECRET_HINTS.filter((h) => !unlocked[h.key]);
      const whisperEl = document.getElementById("heroSecretWhisper");
      if (remaining.length > 0 && whisperEl) {
        const pool = remaining.length > 1 ? remaining.filter((h) => h.key !== lastSecretHintKey) : remaining;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        lastSecretHintKey = pick.key;
        whisperEl.textContent = pick.text;
        whisperEl.hidden = false;
        whisperEl.classList.remove("is-pop");
        void whisperEl.offsetWidth;
        whisperEl.classList.add("is-pop");
        window.ChimeAudio.tap(6);
      } else {
        // All 3 secrets also unlocked -> spotlight the Monument Valley secret chapter!
        window.HeroSanctuary.setMode("secret");
        const stage = document.getElementById("heroSanctuary");
        if (stage) {
          stage.classList.remove("mv-focus-ring");
          void stage.offsetWidth;
          stage.classList.add("mv-focus-ring");
        }
      }
    });

    function performClearRecords(alsoClearEggs = false) {
      unlocked = alsoClearEggs
        ? { akari: false, sizeable: false, linelight: false, bulbShikaku: false, turtle: false, linelightSecret: false }
        : { ...unlocked, akari: false, sizeable: false, linelight: false };
      saveUnlocks();

      window.AkariPuzzle.reset();
      if (alsoClearEggs) {
        window.AkariPuzzle.repairSecretBulb(false);
        window.ShikakuPuzzle?.reset();
      }
      window.SizeablePuzzle.reset(alsoClearEggs);
      window.LinelightPuzzle.reset(alsoClearEggs);
      if (alsoClearEggs) window.HeroSanctuary.resetAll();
      else window.HeroSanctuary.resetMainOnly();

      syncUi();
      window.ChimeAudio.tap(2);
    }

    const clearModal = document.getElementById("clearRecordsModal");
    const clearDesc = document.getElementById("clearRecordsDesc");
    const clearEggWrap = document.getElementById("clearEggOptionWrap");
    const clearEggsCb = document.getElementById("clearEggsCheckbox");

    function handleClearRecordsClick() {
      const secretCount = ["bulbShikaku", "turtle", "linelightSecret"].filter((k) => unlocked[k]).length;
      if (secretCount === 0) {
        performClearRecords(false);
        return;
      }
      if (clearEggsCb) clearEggsCb.checked = false;
      if (clearEggWrap) clearEggWrap.hidden = false;
      if (clearDesc) {
        clearDesc.textContent =
          secretCount === 3
            ? "将重置三座主碑与纪念碑谷主章的游玩进度。你已发现全部 3 个隐藏彩蛋，默认保留。"
            : `将重置三座主碑与纪念碑谷主章的游玩进度。目前已发现 ${secretCount} / 3 个隐藏彩蛋，默认保留。`;
      }
      if (clearModal) clearModal.hidden = false;
      window.ChimeAudio.tap(4);
    }

    const closeClearModal = () => {
      if (clearModal) clearModal.hidden = true;
    };

    document.getElementById("resetAllBtn")?.addEventListener("click", handleClearRecordsClick);
    document.getElementById("closeClearModal")?.addEventListener("click", closeClearModal);
    document.getElementById("cancelClearBtn")?.addEventListener("click", closeClearModal);
    clearModal?.addEventListener("click", (e) => {
      if (e.target === clearModal) closeClearModal();
    });
    document.getElementById("confirmClearBtn")?.addEventListener("click", () => {
      const wipeEggs = Boolean(clearEggsCb && clearEggsCb.checked);
      closeClearModal();
      performClearRecords(wipeEggs);
    });

    // WeChat QR Popup Modal
    const qrModal = document.getElementById("wechatQrModal");
    const qrImg = document.getElementById("wechatQrImg");
    const closeQrModal = () => {
      if (qrModal) qrModal.hidden = true;
    };
    const openWechatQr = () => {
      if (qrImg && !qrImg.getAttribute("src")) {
        qrImg.setAttribute("src", data.contact.wechatQrUrl);
      }
      if (qrModal) qrModal.hidden = false;
      window.ChimeAudio.tap(5);
    };
    document.getElementById("openWechatQrBtn")?.addEventListener("click", openWechatQr);
    document.getElementById("secretWinWechatBtn")?.addEventListener("click", () => {
      closeSecretWinModal();
      openWechatQr();
    });
    document.getElementById("closeWechatQrModal")?.addEventListener("click", closeQrModal);
    qrModal?.addEventListener("click", (e) => {
      if (e.target === qrModal) closeQrModal();
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (qrModal && !qrModal.hidden) closeQrModal();
        if (clearModal && !clearModal.hidden) closeClearModal();
        if (secretWinModal && !secretWinModal.hidden) closeSecretWinModal();
      }
    });

    // Steam spoiler click-to-toggle
    document.addEventListener("click", (e) => {
      const sp = e.target.closest?.(".steam-spoiler");
      if (sp) sp.classList.toggle("is-revealed");
    });

    syncUi();
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
