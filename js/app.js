/**
 * 应用主控：读取 profile-data.js 渲染页面、管理三座碑 + 隐藏乌龟彩蛋状态、主题与音效切换
 */
(function () {
  const STORAGE_KEY = "flyingdoraemon_monument_unlocks_v2";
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
          turtle: Boolean(parsed.turtle),
        };
      }
    } catch (_) {}
    return { akari: false, sizeable: false, linelight: false, turtle: false };
  }

  function saveUnlocks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(unlocked));
    } catch (_) {}
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function renderHeroAndFooter() {
    const tagEl = document.getElementById("heroTag");
    const subEl = document.getElementById("heroSubtitle");
    const chipsEl = document.getElementById("heroChips");
    const bentoEl = document.getElementById("heroBento");
    const footerEl = document.getElementById("footerCard");

    if (tagEl) tagEl.textContent = data.heroTag;
    if (subEl) subEl.textContent = data.heroSubtitle;
    if (chipsEl) {
      chipsEl.innerHTML = data.chips.map((c) => `<span class="meta-chip">${c}</span>`).join("");
    }
    if (bentoEl) {
      bentoEl.innerHTML = data.bentoStats
        .map(
          (s) => `
          <div class="bento-stat">
            <span class="bento-k">${s.k}</span>
            <span class="bento-v">${s.v}</span>
            <span class="bento-s">${s.s}</span>
          </div>`
        )
        .join("");
    }
    if (footerEl) {
      footerEl.innerHTML = `
        <div>
          <h3 class="footer-title">${data.contact.title}</h3>
          <p class="footer-desc">${data.contact.desc}</p>
        </div>
        <div class="footer-links">
          <a class="btn btn-primary" href="${data.contact.githubUrl}" target="_blank" rel="noopener noreferrer">
            GitHub @${data.handle} ↗
          </a>
          <span class="btn btn-ghost" style="cursor: default;">💬 ${data.contact.wechatDisplay}</span>
        </div>
      `;
    }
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
      panel.innerHTML = `
        <div class="unlock-banner">
          <span>✦ 碑 I 已点亮 · ${data.hobbiesUnlockTitle}</span>
          <span>${data.hobbies.length} 枚兴趣碎片</span>
        </div>
        <div class="unlock-body">
          <p style="margin: 0 0 1.1rem; color: var(--ink-secondary); font-size: 0.9rem;">${data.hobbiesIntro}</p>
          <div class="cards-grid-3">
            ${data.hobbies
              .map(
                (h) => `
              <article class="info-card">
                <div class="card-head">
                  <span class="card-icon">${h.icon}</span>
                  <span class="card-tag">${h.tag}</span>
                </div>
                <h4>${h.title}</h4>
                <p>${h.desc}</p>
              </article>`
              )
              .join("")}
          </div>
        </div>
      `;
    } else if (id === "sizeable") {
      panel.innerHTML = `
        <div class="unlock-banner">
          <span>✦ 碑 II 已点亮 · ${data.gamesUnlockTitle}</span>
          <span>解谜同好欢迎安利</span>
        </div>
        <div class="unlock-body">
          <p style="margin: 0 0 1.1rem; color: var(--ink-secondary); font-size: 0.9rem;">${data.gamesIntro}</p>
          <div class="cards-grid-3">
            ${data.games
              .map(
                (g) => `
              <article class="info-card">
                <div class="card-head">
                  <span class="card-icon">${g.icon}</span>
                  <span class="card-tag">${g.tag}</span>
                </div>
                <h4>${g.title}</h4>
                <p>${g.desc}</p>
              </article>`
              )
              .join("")}
          </div>
        </div>
      `;
    } else if (id === "linelight") {
      panel.innerHTML = `
        <div class="unlock-banner">
          <span>✦ 碑 III 已点亮 · ${data.expUnlockTitle}</span>
          <span>9本9硕 · GitHub 精选</span>
        </div>
        <div class="unlock-body">
          <div class="sub-heading">
            个人经历
            <span>简洁时间线</span>
          </div>
          <div class="timeline">
            ${data.timeline
              .map(
                (t) => `
              <div class="timeline-item">
                <div class="timeline-period">${t.period}</div>
                <div class="timeline-role">${t.role}</div>
                <p class="timeline-note">${t.note}</p>
              </div>`
              )
              .join("")}
          </div>

          <div class="sub-heading">
            GitHub 精选仓库 &amp; 近期折腾
            <span>公开仓库可直达 · 实验项目标明 Private Lab</span>
          </div>
          <div class="cards-grid-2">
            ${data.projects
              .map(
                (p) => `
              <article class="info-card">
                <div class="card-head">
                  <span class="card-icon">${p.icon}</span>
                  <span class="card-tag ${p.isPrivate ? "is-private" : ""}">${p.visibility}</span>
                </div>
                <h4>${p.name}</h4>
                <p>${p.desc}</p>
                ${
                  p.url
                    ? `<a class="card-link" href="${p.url}" target="_blank" rel="noopener noreferrer">在 GitHub 查看仓库 ↗</a>`
                    : `<span class="card-link" style="color: var(--ink-muted); cursor: default;">个人实验室项目（欢迎私聊交流）</span>`
                }
              </article>`
              )
              .join("")}
          </div>
        </div>
      `;
    }
  }

  function syncUi() {
    const count = ["akari", "sizeable", "linelight"].filter((k) => unlocked[k]).length;
    const progressText = document.getElementById("progressText");
    if (progressText) {
      progressText.textContent = unlocked.turtle ? `${count} / 3 · 🐢` : `${count} / 3`;
    }

    const quickBtn = document.getElementById("quickUnlockBtn");
    if (quickBtn) {
      quickBtn.innerHTML =
        count === 3 ? "<span>✦ 全部内容已解锁</span>" : "<span>速览模式 · 一键解锁全部</span>";
    }

    for (const id of ["akari", "sizeable", "linelight"]) {
      const isLit = unlocked[id];
      const badge = document.getElementById(`badge-${id}`);
      const panel = document.getElementById(`unlock-${id}`);
      const pav = document.getElementById(`pavilion-${id}`);
      const dot = document.querySelector(`[data-dot="${id}"]`);

      if (badge) {
        badge.textContent = isLit ? "✦ 已点亮" : "未点亮";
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

    const turtlePanel = document.getElementById("unlock-turtle");
    if (turtlePanel) {
      if (unlocked.turtle) {
        if (!turtlePanel.innerHTML.trim()) renderTurtlePanel();
        turtlePanel.hidden = false;
      } else {
        turtlePanel.hidden = true;
      }
    }

    window.HeroSanctuary.update(unlocked);
  }

  function unlockMonument(id, { silent = false, scrollToPanel = true } = {}) {
    const wasLit = unlocked[id];
    unlocked[id] = true;
    saveUnlocks();
    renderUnlockedPanel(id);
    syncUi();

    if (!silent) {
      window.ChimeAudio.unlock();
      const labels = {
        akari: "✦ 碑 I 点亮！「兴趣爱好与日常玩具」已解锁",
        sizeable: "✦ 碑 II 点亮！「私藏解谜游戏」已解锁",
        linelight: "✦ 碑 III 点亮！「个人经历与 GitHub 项目」已解锁",
      };
      showToast(labels[id]);
    }

    if (scrollToPanel && !wasLit) {
      setTimeout(() => {
        document.getElementById(`unlock-${id}`)?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 240);
    }
  }

  function unlockTurtle() {
    unlocked.turtle = true;
    saveUnlocks();
    renderTurtlePanel();
    syncUi();
    showToast("🐢 发现隐藏小乌龟！神秘彩蛋槽已点亮");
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
      window.ChimeAudio.tap(4);
    });
  }

  function initSound() {
    const btn = document.getElementById("soundToggle");
    const icon = document.getElementById("soundIcon");
    btn?.addEventListener("click", () => {
      const on = window.ChimeAudio.toggle();
      if (icon) icon.textContent = on ? "🔊" : "🔇";
      showToast(on ? "风铃音效已开启 🎵" : "已静音");
    });
  }

  function boot() {
    renderHeroAndFooter();
    initTheme();
    initSound();

    window.HeroSanctuary.init(document.getElementById("heroSanctuary"), unlocked);

    window.AkariPuzzle.init(() => unlockMonument("akari"), unlocked.akari);
    window.SizeablePuzzle.init(
      () => unlockMonument("sizeable"),
      unlockTurtle,
      unlocked.sizeable,
      unlocked.turtle
    );
    window.LinelightPuzzle.init(() => unlockMonument("linelight"), unlocked.linelight);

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

    document.getElementById("quickUnlockBtn")?.addEventListener("click", () => {
      window.AkariPuzzle.forceSolveVisual();
      window.SizeablePuzzle.forceSolveVisual();
      window.LinelightPuzzle.forceSolveVisual();
      unlocked = { ...unlocked, akari: true, sizeable: true, linelight: true };
      saveUnlocks();
      ["akari", "sizeable", "linelight"].forEach(renderUnlockedPanel);
      syncUi();
      window.ChimeAudio.unlock();
      showToast("✦ 已为你一键展开全部三座碑的内容（隐藏小乌龟等你亲自转岛找哦 🐢）");
      document.getElementById("monument-1")?.scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("resetAllBtn")?.addEventListener("click", () => {
      unlocked = { akari: false, sizeable: false, linelight: false, turtle: false };
      saveUnlocks();
      window.AkariPuzzle.reset();
      window.SizeablePuzzle.reset();
      window.LinelightPuzzle.reset();
      syncUi();
      showToast("已重置全部解锁进度，重新开始解谜吧 🧩");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    syncUi();
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
