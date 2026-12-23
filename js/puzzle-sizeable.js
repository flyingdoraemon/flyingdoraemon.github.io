/**
 * 碑 II · Sizeable 风格 2.5D 等距微缩浮岛解谜
 * 点击浮云、太阳、古松或巨石并缩放大小（S / M / L），触发阳光、蒸发、长高、移石等因果连锁，
 * 集齐 3 枚发光光石（水之印 / 木之棱 / 石之钥）即可通关！
 */
window.SizeablePuzzle = (function () {
  const OBJECTS = [
    { id: "cloud", name: "浮云", icon: "☁️", initSize: 2 },
    { id: "sun", name: "太阳", icon: "☀️", initSize: 1 },
    { id: "tree", name: "古松", icon: "🌲", initSize: 0 },
    { id: "boulder", name: "巨石", icon: "🪨", initSize: 2 },
  ];

  const SCALES = [0.56, 0.88, 1.24];
  const SIZE_LABELS = ["小 (S)", "中 (M)", "大 (L)"];

  let sizes = { cloud: 2, sun: 1, tree: 0, boulder: 2 };
  let selected = "cloud";
  let collected = { water: false, wood: false, stone: false };
  let solved = false;
  let onSolveCb = null;

  function isSunny() {
    return sizes.cloud === 0;
  }

  function isPondDrained() {
    return isSunny() && sizes.sun === 2;
  }

  function isRaining() {
    return sizes.cloud === 2;
  }

  function isTreeTallEnough() {
    return isSunny() && sizes.tree === 2;
  }

  function isBoulderCleared() {
    return sizes.boulder === 0;
  }

  function gemCount() {
    return Object.values(collected).filter(Boolean).length;
  }

  function setFeedback(text) {
    const el = document.getElementById("sizeableFeedback");
    if (el) el.textContent = text;
  }

  function collectGem(id) {
    if (collected[id]) return;
    collected[id] = true;
    window.ChimeAudio.gem();

    const names = { water: "水之印", wood: "木之棱", stone: "石之钥" };
    const cnt = gemCount();
    setFeedback(`✦ 拾取了「${names[id]}」！（${cnt} / 3）`);

    render();

    if (cnt === 3 && !solved) {
      solved = true;
      setFeedback("✦ 三枚光石归位，中央纪念碑拱门已点亮！");
      if (onSolveCb) onSolveCb();
    }
  }

  function changeScale(delta) {
    if (!selected) return;
    const cur = sizes[selected];
    const next = Math.max(0, Math.min(2, cur + delta));
    if (next === cur) return;
    sizes[selected] = next;
    window.ChimeAudio.tap(next + 2);

    // Contextual diegetic feedback
    if (selected === "cloud") {
      if (next === 0) setFeedback("浮云收小了！温暖的阳光洒满整座庭院 ☀️");
      else if (next === 2) setFeedback("厚厚的云层聚拢，落下了细雨，水池重新蓄满 🌧️");
      else setFeedback("云朵变成中等大小，庭院半明半暗。");
    } else if (selected === "sun") {
      if (next === 2 && isSunny()) setFeedback("烈日照耀下池水蒸发下降，池底似乎露出了什么！✨");
      else if (next === 2 && !isSunny()) setFeedback("太阳变大了，但上方的厚云挡住了大部分阳光……");
      else setFeedback(`太阳调整为 ${SIZE_LABELS[next]}。`);
    } else if (selected === "tree") {
      if (next === 2 && isSunny()) setFeedback("沐浴着阳光的古松长高了，轻轻顶开了上方石龛，掉出一枚光石！✨");
      else if (next === 2 && !isSunny()) setFeedback("古松伸长了枝干，但被云影遮着还差一点阳光才能唤醒石龛……");
      else setFeedback(`古松调整为 ${SIZE_LABELS[next]}。`);
    } else if (selected === "boulder") {
      if (next === 0) setFeedback("巨石缩成一颗小鹅卵石，露出底下藏着的古老石碑基座！✨");
      else setFeedback(`巨石调整为 ${SIZE_LABELS[next]}。`);
    }

    render();
  }

  function selectObject(id) {
    selected = id;
    window.ChimeAudio.tap(1);
    const obj = OBJECTS.find((o) => o.id === id);
    if (obj) {
      setFeedback(`已选中「${obj.name}」（当前 ${SIZE_LABELS[sizes[id]]}）— 点下方按钮或滚轮缩放`);
    }
    render();
  }

  function renderDiorama() {
    const vp = document.getElementById("sizeableViewport");
    if (!vp) return;

    const sunny = isSunny();
    const drained = isPondDrained();
    const raining = isRaining();
    const treeReady = isTreeTallEnough();
    const boulderReady = isBoulderCleared();
    const allDone = gemCount() === 3;

    const cloudScale = SCALES[sizes.cloud];
    const sunScale = SCALES[sizes.sun];
    const treeScale = [0.55, 0.92, 1.32][sizes.tree];
    const boulderScale = [0.42, 0.78, 1.15][sizes.boulder];

    const selRing = (cx, cy, rx, ry, show) =>
      show
        ? `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#E5A23E" stroke-width="2.4" stroke-dasharray="6 4"/>`
        : "";

    const gemSvg = (id, x, y, color, visible) => {
      if (!visible || collected[id]) return "";
      return `
        <g class="sz-gem" data-gem="${id}" role="button" tabindex="0" aria-label="拾取光石">
          <circle cx="${x}" cy="${y}" r="18" fill="url(#szGemHalo)"/>
          <polygon points="${x},${y - 14} ${x + 10},${y} ${x},${y + 14} ${x - 10},${y}" fill="${color}" stroke="#FFFFFF" stroke-width="1.6"/>
          <polygon points="${x},${y - 14} ${x + 10},${y} ${x},${y + 2}" fill="rgba(255,255,255,0.45)"/>
        </g>
      `;
    };

    const archGemDot = (cx, cy, lit) =>
      `<polygon points="${cx},${cy - 6} ${cx + 4.5},${cy} ${cx},${cy + 6} ${cx - 4.5},${cy}" fill="${lit ? "#FFE38C" : "rgba(255,255,255,0.22)"}" stroke="${lit ? "#D98E2B" : "none"}" stroke-width="0.9"/>`;

    vp.innerHTML = `
      <svg viewBox="0 0 680 400" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="szGemHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FFE89E" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#E5A23E" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="sunBeam" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FFE69A" stop-opacity="${sunny ? "0.34" : "0"}"/>
            <stop offset="100%" stop-color="#FFE69A" stop-opacity="0"/>
          </linearGradient>
        </defs>

        <!-- Diagonal Golden Sunbeams when Cloud is S -->
        <polygon points="480,74 560,74 420,310 210,310" fill="url(#sunBeam)" pointer-events="none"/>

        <!-- Interactive SUN (behind cloud) -->
        <g class="sz-clickable" data-obj="sun" transform="translate(520, 82)">
          ${selRing(0, 0, 44, 44, selected === "sun")}
          <g class="sz-scalable" style="transform: scale(${sunScale}); transform-origin: 0px 0px;">
            <circle cx="0" cy="0" r="34" fill="#FFE8A6" opacity="${sunny ? 0.55 : 0.22}"/>
            <circle cx="0" cy="0" r="24" fill="#F5BC62" stroke="#FFF4D1" stroke-width="2"/>
            <circle cx="-6" cy="-6" r="5" fill="#FFF7DC" opacity="0.7"/>
          </g>
          <text x="0" y="54" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink-muted)">太阳</text>
        </g>

        <!-- Interactive CLOUD -->
        <g class="sz-clickable" data-obj="cloud" transform="translate(458, 92)">
          ${selRing(0, 0, 62, 34, selected === "cloud")}
          <g class="sz-scalable" style="transform: scale(${cloudScale}); transform-origin: 0px 0px;">
            <ellipse cx="-22" cy="4" rx="22" ry="15" fill="#F6F3EE"/>
            <ellipse cx="4" cy="-6" rx="27" ry="19" fill="#FFFFFF"/>
            <ellipse cx="28" cy="4" rx="21" ry="14" fill="#EFEBE4"/>
            <rect x="-32" y="4" width="66" height="15" rx="7.5" fill="#F3EFE8"/>
          </g>
          ${raining ? `
            <g stroke="#79AEB6" stroke-width="1.8" stroke-linecap="round" opacity="0.65">
              <line x1="-22" y1="30" x2="-28" y2="52"/>
              <line x1="0" y1="34" x2="-6" y2="58"/>
              <line x1="22" y1="30" x2="16" y2="52"/>
            </g>` : ""}
          <text x="0" y="-38" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink-muted)">浮云</text>
        </g>

        <!-- Floating Isometric Monument Island Base -->
        <g>
          <!-- Soft drop shadow -->
          <ellipse cx="340" cy="368" rx="190" ry="22" fill="rgba(45,42,52,0.12)"/>
          <!-- Underside stepped geometry -->
          <polygon points="150,248 340,342 340,368 150,274" fill="#D58E7F"/>
          <polygon points="530,248 340,342 340,368 530,274" fill="#5B8992"/>
          <polygon points="210,305 340,368 340,382 210,319" fill="#B97366"/>
          <polygon points="470,305 340,368 340,382 470,319" fill="#466F78"/>

          <!-- Top Sandstone Courtyard -->
          <polygon points="340,154 530,248 340,342 150,248" fill="${sunny ? "#FDF7EE" : "#EAE4DB"}" stroke="rgba(36,38,48,0.12)" stroke-width="1.2"/>
          <!-- Courtyard subtle tile lines -->
          <polygon points="340,174 494,248 340,322 186,248" fill="none" stroke="rgba(160,130,100,0.18)" stroke-width="1"/>
        </g>

        <!-- Back Central Monument Arch (displays 3 collected gem slots) -->
        <g transform="translate(340, 178)">
          <polygon points="0,-24 38,-6 0,12 -38,-6" fill="#FBF5EB" stroke="rgba(36,38,48,0.12)"/>
          <polygon points="-38,-6 0,12 0,32 -38,14" fill="#E09B89"/>
          <polygon points="38,-6 0,12 0,32 38,14" fill="#6F9FA6"/>
          <!-- Arch Pillars -->
          <rect x="-22" y="-66" width="10" height="48" rx="2" fill="#E4A38D"/>
          <rect x="12" y="-66" width="10" height="48" rx="2" fill="#6D9EA4"/>
          <path d="M -24 -64 Q 0 -92 24 -64 L 12 -64 Q 0 -78 -12 -64 Z" fill="${allDone ? "#F6C973" : "#EFE3D3"}" stroke="rgba(36,38,48,0.14)"/>
          <!-- 3 Gem Sockets -->
          ${archGemDot(-12, -72, collected.water)}
          ${archGemDot(0, -78, collected.wood)}
          ${archGemDot(12, -72, collected.stone)}
        </g>

        <!-- Recessed Isometric Pond (Water evaporates when Cloud=S & Sun=L) -->
        <g>
          <!-- Basin interior walls -->
          <polygon points="340,214 426,256 340,298 254,256" fill="#3F6B74"/>
          <polygon points="254,256 340,298 340,282 272,248" fill="#52828B"/>
          <polygon points="426,256 340,298 340,282 408,248" fill="#355C64"/>
          <!-- Basin dry stone floor -->
          <polygon points="340,236 402,266 340,296 278,266" fill="#D9C6AF"/>
          <!-- Water surface (slides down / fades when drained!) -->
          <g style="transition: opacity 0.55s ease, transform 0.55s ease; opacity: ${drained ? 0.14 : 0.92}; transform: translateY(${drained ? "14px" : "0px"});">
            <polygon points="340,220 420,258 340,296 260,258" fill="#73B3BC"/>
            <line x1="305" y1="256" x2="348" y2="256" stroke="rgba(255,255,255,0.55)" stroke-width="2" stroke-linecap="round"/>
            <line x1="340" y1="270" x2="372" y2="270" stroke="rgba(255,255,255,0.38)" stroke-width="1.8" stroke-linecap="round"/>
          </g>
          <!-- Gem #1: Water Seal -->
          ${gemSvg("water", 340, 260, "#7CE0EA", drained)}
        </g>

        <!-- Floating Bell Shrine above Pine Tree (nudged open when Tree is L & Sunny) -->
        <g transform="translate(226, 134)" style="transition: transform 0.45s ease; transform: translate(226px, ${treeReady ? "122px" : "136px"});">
          <polygon points="0,-16 18,-7 0,2 -18,-7" fill="#FBF5EB" stroke="rgba(36,38,48,0.14)"/>
          <polygon points="-18,-7 0,2 0,14 -18,5" fill="#9286B2"/>
          <polygon points="18,-7 0,2 0,14 18,5" fill="#637490"/>
          <circle cx="0" cy="8" r="4" fill="${treeReady ? "#FFE38C" : "#D6C5AF"}"/>
        </g>

        <!-- Interactive PINE TREE -->
        <g class="sz-clickable" data-obj="tree" transform="translate(226, 236)">
          ${selRing(0, 6, 36, 19, selected === "tree")}
          <ellipse cx="0" cy="6" rx="18" ry="9" fill="rgba(40,42,50,0.14)"/>
          <g class="sz-scalable" style="transform: scale(${treeScale}); transform-origin: 0px 4px;">
            <rect x="-4" y="-12" width="8" height="18" rx="2" fill="#8D6553"/>
            <polygon points="0,-46 22,-10 -22,-10" fill="#5D9A8B"/>
            <polygon points="0,-46 22,-10 0,-10" fill="#498175"/>
            <polygon points="0,-68 17,-30 -17,-30" fill="#73B3A0"/>
            <polygon points="0,-68 17,-30 0,-30" fill="#589786"/>
            <polygon points="0,-84 12,-54 -12,-54" fill="#8EC6B2"/>
          </g>
          <text x="0" y="30" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink-muted)">古松</text>
        </g>
        <!-- Gem #2: Wood Prism (drops beside the tree!) -->
        ${gemSvg("wood", 268, 224, "#9DE8B9", treeReady)}

        <!-- Buried Stone Pedestal under Boulder -->
        <g transform="translate(454, 244)">
          <polygon points="0,-12 22,-1 0,10 -22,-1" fill="#E8D8C2" stroke="rgba(36,38,48,0.15)"/>
          <polygon points="0,-8 14,-1 0,6 -14,-1" fill="#DF9E42" opacity="${boulderReady ? 0.55 : 0.1}"/>
        </g>

        <!-- Interactive BOULDER -->
        <g class="sz-clickable" data-obj="boulder" transform="translate(454, 244)">
          ${selRing(0, 4, 38, 20, selected === "boulder")}
          <g class="sz-scalable" style="transform: scale(${boulderScale}) translate(${boulderReady ? "24px, 14px" : "0px, 0px"}); transform-origin: 0px 0px;">
            <polygon points="-26,4 -16,-22 6,-28 28,-8 22,10 -8,14" fill="#8F94A2"/>
            <polygon points="-16,-22 6,-28 14,-4 -10,-2" fill="#B5B9C4"/>
            <polygon points="6,-28 28,-8 22,10 14,-4" fill="#6F7688"/>
          </g>
          <text x="0" y="34" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink-muted)">巨石</text>
        </g>
        <!-- Gem #3: Stone Key -->
        ${gemSvg("stone", 454, 226, "#FFD782", boulderReady)}
      </svg>
    `;

    // Wire clicks on diorama objects
    vp.querySelectorAll("[data-obj]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        selectObject(el.getAttribute("data-obj"));
      });
    });

    // Wire clicks on revealed gems
    vp.querySelectorAll("[data-gem]").forEach((el) => {
      const pick = (e) => {
        e.stopPropagation();
        collectGem(el.getAttribute("data-gem"));
      };
      el.addEventListener("click", pick);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          pick(e);
        }
      });
    });
  }

  function renderHud() {
    const pills = document.getElementById("sizeablePills");
    if (pills) {
      pills.innerHTML = OBJECTS.map(
        (o) =>
          `<button class="obj-pill ${selected === o.id ? "selected" : ""}" data-pill="${o.id}" type="button">${o.icon} ${o.name}</button>`
      ).join("");
      pills.querySelectorAll("[data-pill]").forEach((btn) => {
        btn.addEventListener("click", () => selectObject(btn.getAttribute("data-pill")));
      });
    }

    const curObj = OBJECTS.find((o) => o.id === selected);
    const curSize = curObj ? sizes[curObj.id] : 1;

    const nameEl = document.getElementById("sizeableSelectedName");
    if (nameEl) nameEl.textContent = curObj ? `${curObj.icon} ${curObj.name}` : "未选中物件";

    const dots = document.querySelectorAll("#sizeableScaleDots span");
    dots.forEach((d) => {
      d.classList.toggle("active", Number(d.dataset.lvl) === curSize);
    });

    const shrinkBtn = document.getElementById("sizeableShrink");
    const growBtn = document.getElementById("sizeableGrow");
    if (shrinkBtn) shrinkBtn.disabled = curSize <= 0;
    if (growBtn) growBtn.disabled = curSize >= 2;

    const countEl = document.getElementById("sizeableGemCount");
    if (countEl) countEl.textContent = `✦ 光石 ${gemCount()} / 3`;
  }

  function render() {
    renderDiorama();
    renderHud();
  }

  function giveHint() {
    if (!collected.stone) {
      selectObject("boulder");
      setFeedback("提示：那块「巨石」下面好像压着什么，把它缩小到 S 看看！");
    } else if (!isSunny()) {
      selectObject("cloud");
      setFeedback("提示：天上的「浮云」挡住了太阳，先把浮云缩小到 S 让阳光照进来！");
    } else if (!collected.water) {
      selectObject("sun");
      setFeedback("提示：云散了！试着把「太阳」放大到 L，看看中央水池会发生什么～");
    } else if (!collected.wood) {
      selectObject("tree");
      setFeedback("提示：把「古松」放大到 L，让树梢碰到悬空的小石龛吧！");
    } else {
      setFeedback("✦ 三枚光石已经全部收集完毕！");
    }
  }

  function reset() {
    sizes = { cloud: 2, sun: 1, tree: 0, boulder: 2 };
    collected = { water: false, wood: false, stone: false };
    selected = "cloud";
    solved = false;
    setFeedback("点选岛上的浮云、太阳、古松或巨石试试看");
    render();
  }

  return {
    init(onSolve, alreadyUnlocked) {
      onSolveCb = onSolve;
      solved = Boolean(alreadyUnlocked);
      if (solved) {
        sizes = { cloud: 0, sun: 2, tree: 2, boulder: 0 };
        collected = { water: true, wood: true, stone: true };
      }

      document.getElementById("sizeableShrink")?.addEventListener("click", () => changeScale(-1));
      document.getElementById("sizeableGrow")?.addEventListener("click", () => changeScale(1));
      document.getElementById("sizeableHint")?.addEventListener("click", giveHint);
      document.getElementById("sizeableReset")?.addEventListener("click", reset);

      // Mouse wheel scaling on diorama
      const vp = document.getElementById("sizeableViewport");
      if (vp) {
        let wheelLock = 0;
        vp.addEventListener(
          "wheel",
          (e) => {
            if (!selected) return;
            const now = Date.now();
            if (now - wheelLock < 220) return;
            e.preventDefault();
            wheelLock = now;
            changeScale(e.deltaY < 0 ? 1 : -1);
          },
          { passive: false }
        );
      }

      render();
    },
    forceSolveVisual() {
      sizes = { cloud: 0, sun: 2, tree: 2, boulder: 0 };
      collected = { water: true, wood: true, stone: true };
      solved = true;
      setFeedback("✦ 三枚光石归位，中央纪念碑拱门已点亮！");
      render();
    },
    reset,
  };
})();
