/**
 * 纪念碑谷风格等距浮岛互动预览（Hero Sanctuary）
 * 三座光碑会随着对应谜题解锁实时点亮，点击任意光碑平滑跳转到该关卡。
 */
window.HeroSanctuary = (function () {
  let container = null;
  let state = { akari: false, sizeable: false, linelight: false };

  function spireMarkup(id, x, y, label, lit, targetHash, tintLeft, tintRight) {
    const glow = lit
      ? `<g class="spire-glow">
           <ellipse cx="${x}" cy="${y - 42}" rx="28" ry="12" fill="url(#goldGlow)" opacity="0.85"/>
           <polygon points="${x},${y - 68} ${x + 9},${y - 54} ${x},${y - 40} ${x - 9},${y - 54}" fill="#FFE79B" stroke="#E09B36" stroke-width="1.2" class="float-slow"/>
           <line x1="${x}" y1="${y - 40}" x2="${x}" y2="${y - 10}" stroke="#F3C368" stroke-width="2" stroke-dasharray="3 3" opacity="0.75"/>
         </g>`
      : `<polygon points="${x},${y - 54} ${x + 6},${y - 44} ${x},${y - 34} ${x - 6},${y - 44}" fill="rgba(160,155,168,0.45)" stroke="rgba(120,115,130,0.4)" stroke-width="1"/>`;

    const badgeFill = lit ? "#FFF4D0" : "var(--surface-solid)";
    const badgeStroke = lit ? "#DF9E42" : "var(--border-strong)";

    return `
      <g class="sz-clickable hero-spire" data-jump="${targetHash}" role="button" tabindex="0" aria-label="跳转到${label}">
        <!-- Isometric Pedestal -->
        <polygon points="${x},${y - 18} ${x + 28},${y - 4} ${x},${y + 10} ${x - 28},${y - 4}" fill="${lit ? "#FFF5DC" : "var(--mv-top)"}" stroke="rgba(36,38,48,0.16)" stroke-width="1"/>
        <polygon points="${x - 28},${y - 4} ${x},${y + 10} ${x},${y + 42} ${x - 28},${y + 28}" fill="${tintLeft}" stroke="rgba(36,38,48,0.14)" stroke-width="1"/>
        <polygon points="${x + 28},${y - 4} ${x},${y + 10} ${x},${y + 42} ${x + 28},${y + 28}" fill="${tintRight}" stroke="rgba(36,38,48,0.14)" stroke-width="1"/>
        <!-- Mini Arch Door -->
        <path d="M ${x - 16} ${y + 24} L ${x - 16} ${y + 12} A 6 6 0 0 1 ${x - 6} ${y + 16} L ${x - 6} ${y + 29} Z" fill="rgba(30,36,48,0.34)"/>
        ${glow}
        <!-- Floating Pill Label (hyacinth.im-site touch) -->
        <g transform="translate(${x}, ${y + 56})">
          <rect x="-36" y="-12" width="72" height="22" rx="11" fill="${badgeFill}" stroke="${badgeStroke}" stroke-width="1.2"/>
          <text x="0" y="3" text-anchor="middle" font-size="10.5" font-weight="600" fill="${lit ? "#8B5A12" : "var(--ink-secondary)"}">${lit ? "✦ " : ""}${label}</text>
        </g>
      </g>
    `;
  }

  function render() {
    if (!container) return;
    const litCount = [state.akari, state.sizeable, state.linelight].filter(Boolean).length;
    const allLit = litCount === 3;

    container.innerHTML = `
      <svg viewBox="0 0 480 400" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="goldGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FFE694" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#DF9E42" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="waterGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#90BCC1" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#608D98" stop-opacity="0.72"/>
          </linearGradient>
          <linearGradient id="sunHalo" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#F6D08A" stop-opacity="${allLit ? "0.6" : "0.26"}"/>
            <stop offset="100%" stop-color="#DF9686" stop-opacity="0"/>
          </linearGradient>
        </defs>

        <!-- Pastel Sky Moon/Sun Arc -->
        <circle cx="240" cy="116" r="${allLit ? 92 : 74}" fill="url(#sunHalo)"/>
        <circle cx="240" cy="90" r="24" fill="${allLit ? "#FFE399" : "#F3D9B5"}" opacity="0.88"/>
        <!-- Soft Clouds -->
        <g opacity="0.55">
          <rect x="44" y="64" width="66" height="14" rx="7" fill="var(--mv-top)"/>
          <rect x="364" y="76" width="76" height="14" rx="7" fill="var(--mv-top)"/>
          <rect x="386" y="58" width="42" height="10" rx="5" fill="var(--mv-top)"/>
        </g>

        <!-- Reflecting Low-Poly Water Pool -->
        <polygon points="240,378 432,282 240,210 48,282" fill="url(#waterGrad)"/>
        <polygon points="240,356 384,284 240,228 96,284" fill="rgba(255,255,255,0.16)"/>
        <line x1="150" y1="305" x2="215" y2="305" stroke="rgba(255,255,255,0.45)" stroke-width="2" stroke-linecap="round"/>
        <line x1="265" y1="325" x2="328" y2="325" stroke="rgba(255,255,255,0.35)" stroke-width="2" stroke-linecap="round"/>

        <!-- Floating Main Isometric Foundation -->
        <g>
          <!-- Underside stepped rock -->
          <polygon points="240,334 374,266 240,198 106,266" fill="#46586C" opacity="0.22"/>
          <polygon points="106,250 240,316 240,338 106,272" fill="#C78175"/>
          <polygon points="374,250 240,316 240,338 374,272" fill="#527B84"/>
          <!-- Main Courtyard Surface -->
          <polygon points="240,184 374,250 240,316 106,250" fill="var(--mv-top)" stroke="rgba(36,38,48,0.12)" stroke-width="1"/>
          <!-- Geometric Tile Inlay -->
          <polygon points="240,204 334,250 240,296 146,250" fill="none" stroke="rgba(223,158,66,0.28)" stroke-width="1.2"/>
          <polygon points="240,224 294,250 240,276 186,250" fill="rgba(108,158,164,0.14)"/>
        </g>

        <!-- Monument Valley Stepped Connecting Bridges -->
        <g opacity="0.95">
          <!-- Left bridge -->
          <polygon points="148,220 212,188 228,196 164,228" fill="#EFE4D6" stroke="rgba(36,38,48,0.12)" stroke-width="0.9"/>
          <polygon points="164,228 228,196 228,205 164,237" fill="#6C9EA4"/>
          <!-- Right bridge -->
          <polygon points="332,220 268,188 252,196 316,228" fill="#EFE4D6" stroke="rgba(36,38,48,0.12)" stroke-width="0.9"/>
          <polygon points="316,228 252,196 252,205 316,237" fill="#DF9686"/>
        </g>

        <!-- Energy Light Bridges when Unlocked -->
        ${state.akari ? `<line x1="138" y1="196" x2="240" y2="150" stroke="#F0BD62" stroke-width="2.2" stroke-dasharray="5 4" opacity="0.85"/>` : ""}
        ${state.linelight ? `<line x1="342" y1="196" x2="240" y2="150" stroke="#85D2D8" stroke-width="2.2" stroke-dasharray="5 4" opacity="0.85"/>` : ""}

        <!-- Central Crown Arch (Lights up fully when 3/3) -->
        <g>
          <polygon points="240,118 264,130 240,142 216,130" fill="${allLit ? "#FFF3CC" : "var(--mv-top)"}" stroke="rgba(36,38,48,0.15)"/>
          <polygon points="216,130 240,142 240,162 216,150" fill="#8F84AE"/>
          <polygon points="264,130 240,142 240,162 264,150" fill="#5D6F88"/>
          ${allLit ? `<polygon points="240,72 252,92 240,112 228,92" fill="#FFE694" stroke="#E09B36" stroke-width="1.4" class="float-slow"/>` : ""}
        </g>

        <!-- Three Clickable Monument Spires -->
        ${spireMarkup("sizeable", 240, 178, "碑 II · 缩影", state.sizeable, "#monument-2", "#E5AE7E", "#6F9FA5")}
        ${spireMarkup("akari", 138, 228, "碑 I · 纸笔", state.akari, "#monument-1", "#DF9686", "#5D8790")}
        ${spireMarkup("linelight", 342, 228, "碑 III · 光轨", state.linelight, "#monument-3", "#988BB8", "#5A7D8A")}

        <!-- Tiny Monument Valley Traveler Silhouette standing on courtyard -->
        <g transform="translate(240, 290)">
          <ellipse cx="0" cy="8" rx="7" ry="3.5" fill="rgba(36,38,48,0.18)"/>
          <polygon points="0,-16 6,6 -6,6" fill="#FFFFFF" stroke="rgba(36,38,48,0.18)" stroke-width="1"/>
          <circle cx="0" cy="-19" r="3.4" fill="#FFFFFF" stroke="rgba(36,38,48,0.18)" stroke-width="1"/>
          <polygon points="0,-31 4,-21 -4,-21" fill="#E39787"/>
        </g>
      </svg>
    `;

    container.querySelectorAll(".hero-spire").forEach((el) => {
      const jump = () => {
        const target = document.querySelector(el.getAttribute("data-jump"));
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      el.addEventListener("click", jump);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          jump();
        }
      });
    });

    const labelEl = document.getElementById("stageStatusLabel");
    if (labelEl) {
      if (litCount === 0) labelEl.textContent = "等待点亮第 1 座碑…";
      else if (litCount < 3) labelEl.textContent = `已点亮 ${litCount} / 3 座碑，继续探索`;
      else labelEl.textContent = "✦ 全部三座光碑已点亮！";
    }
  }

  return {
    init(el, initialState) {
      container = el;
      state = { ...initialState };
      render();
    },
    update(nextState) {
      state = { ...nextState };
      render();
    },
  };
})();
