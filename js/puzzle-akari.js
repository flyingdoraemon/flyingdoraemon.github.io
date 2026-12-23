/**
 * 碑 I · Daily Akari 风格 5x5 纸笔谜题（HTML5 Canvas 丝滑动效版）
 * 还原 dailyakari.com 核心手感：
 *  - 紧凑棋盘 + 3D 凸起深色石柱 + 无缝棋盘格底纹
 *  - 放灯时四向液体光束逐格扩散（粉白高光波前 + 星芒 + 柔和青蓝光格）
 *  - 数字石柱满足后弹跳变形为可爱笑脸（☺），超额则红闪轻晃
 *  - 通关时全盘由青蓝涌动渐变为翡翠绿庆祝波纹
 */
window.AkariPuzzle = (function () {
  const BOARD = [
    "2....",
    "..1..",
    ".#.#.",
    "..2..",
    "....1",
  ];
  const N = 5;
  const CELL = 48;
  const PAD = 4;
  const SIZE = N * CELL + PAD * 2; // 248px compact jewel-like grid
  const SOLUTION = new Set(["0,1", "1,0", "1,4", "2,2", "3,1", "4,3"]);
  const TOTAL_WHITE = 19;

  let canvas = null;
  let ctx = null;
  let rafId = null;

  let lamps = new Map(); // "r,c" -> { r, c, placedAt, rays: {up,down,left,right} }
  let fadingLamps = [];  // retracting lamp rays on removal
  let marks = new Set(); // "r,c"
  let wallAnim = new Map(); // "r,c" -> { satisfiedAt, wobbleAt, wasSatisfied }
  let markMode = false;
  let hoverCell = null;
  let hintCell = null;
  let solved = false;
  let solvedAt = 0;
  let onSolveCb = null;

  const key = (r, c) => `${r},${c}`;
  const isWall = (r, c) => BOARD[r][c] !== ".";

  function computeRays(r, c) {
    const countDir = (dr, dc) => {
      let steps = 0;
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < N && nc >= 0 && nc < N && !isWall(nr, nc)) {
        steps++;
        nr += dr;
        nc += dc;
      }
      return steps;
    };
    return {
      up: countDir(-1, 0),
      down: countDir(1, 0),
      left: countDir(0, -1),
      right: countDir(0, 1),
    };
  }

  function analyze() {
    const lit = new Set();
    const conflicts = new Set();

    for (const [k, lamp] of lamps.entries()) {
      lit.add(k);
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        let nr = lamp.r + dr;
        let nc = lamp.c + dc;
        while (nr >= 0 && nr < N && nc >= 0 && nc < N && !isWall(nr, nc)) {
          const vk = key(nr, nc);
          lit.add(vk);
          if (lamps.has(vk)) {
            conflicts.add(k);
            conflicts.add(vk);
          }
          nr += dr;
          nc += dc;
        }
      }
    }

    let allWallsExact = true;
    const wallState = {};
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const ch = BOARD[r][c];
        if (ch >= "0" && ch <= "4") {
          const target = Number(ch);
          let adj = 0;
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < N && nc >= 0 && nc < N && lamps.has(key(nr, nc))) adj++;
          }
          wallState[key(r, c)] = adj === target ? "satisfied" : adj > target ? "over" : "pending";
          if (adj !== target) allWallsExact = false;
        }
      }
    }

    const isComplete = lit.size === TOTAL_WHITE && conflicts.size === 0 && allWallsExact;
    return { lit, conflicts, wallState, isComplete };
  }

  function syncToolbar(state, now) {
    const { lit, conflicts, wallState, isComplete } = state;

    // Trigger smiley / wobble wall transitions
    for (const [wk, st] of Object.entries(wallState)) {
      const prev = wallAnim.get(wk) || { satisfiedAt: 0, wobbleAt: 0, state: "pending" };
      if (st === "satisfied" && prev.state !== "satisfied") {
        prev.satisfiedAt = now;
        window.ChimeAudio.akariSmile();
      } else if (st === "over" && prev.state !== "over") {
        prev.wobbleAt = now;
      }
      prev.state = st;
      wallAnim.set(wk, prev);
    }

    const prog = document.getElementById("akariProgress");
    if (prog) {
      if (isComplete) prog.textContent = `✦ 全部 ${TOTAL_WHITE} / ${TOTAL_WHITE} 格已点亮`;
      else if (conflicts.size > 0) prog.textContent = `⚠ 灯光互相直射 · ${lit.size}/${TOTAL_WHITE}`;
      else prog.textContent = `${lit.size} / ${TOTAL_WHITE} 格已照亮`;
    }

    if (isComplete && !solved) {
      solved = true;
      solvedAt = now;
      hintCell = null;
      const tip = document.getElementById("akariTip");
      if (tip) tip.textContent = "✦ 庭院灯火通明！下方「兴趣爱好与日常玩具」已解锁。";
      if (onSolveCb) onSolveCb();
    }
  }

  function handleCell(r, c, forceMark) {
    if (r < 0 || r >= N || c < 0 || c >= N || isWall(r, c)) return;
    const k = key(r, c);
    const now = performance.now();
    hintCell = null;
    const isMarking = forceMark || markMode;

    if (isMarking) {
      if (lamps.has(k)) {
        fadingLamps.push({ ...lamps.get(k), removedAt: now });
        lamps.delete(k);
      }
      if (marks.has(k)) marks.delete(k);
      else marks.add(k);
      window.ChimeAudio.tap(1);
    } else {
      if (lamps.has(k)) {
        fadingLamps.push({ ...lamps.get(k), removedAt: now });
        lamps.delete(k);
        window.ChimeAudio.tap(2);
      } else {
        marks.delete(k);
        const rays = computeRays(r, c);
        lamps.set(k, { r, c, placedAt: now, rays });
        const st = analyze();
        if (st.conflicts.has(k)) {
          window.ChimeAudio.softError();
        } else {
          const maxRay = Math.max(rays.up, rays.down, rays.left, rays.right) + 1;
          window.ChimeAudio.akariCascade(maxRay);
        }
      }
    }

    syncToolbar(analyze(), now);
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawSmileyFace(cx, cy, popScale) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(popScale, popScale);
    ctx.strokeStyle = "#8DF0C5";
    ctx.fillStyle = "#8DF0C5";
    ctx.lineWidth = 2.1;
    ctx.lineCap = "round";
    // Cute Daily-Akari-style happy eyes & curved smile
    ctx.beginPath();
    ctx.arc(-6.5, -3.5, 2, 0, Math.PI * 2);
    ctx.arc(6.5, -3.5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 1.5, 6.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  function render(now) {
    if (!ctx) return;
    const { conflicts, wallState } = analyze();
    const isWinWave = solved && solvedAt > 0;
    const winElapsed = isWinWave ? (now - solvedAt) / 1000 : 0;

    ctx.clearRect(0, 0, SIZE, SIZE);

    // Outer deep board frame
    ctx.fillStyle = "#11141c";
    ctx.fillRect(0, 0, SIZE, SIZE);

    // 1. Seamless Daily-Akari-style checkerboard floor
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const x = PAD + c * CELL;
        const y = PAD + r * CELL;
        const isEven = (r + c) % 2 === 0;
        ctx.fillStyle = isEven ? "#53677f" : "#495b72";
        ctx.fillRect(x, y, CELL, CELL);
      }
    }

    // 2. Dynamic Liquid Light Beams (Daily Akari wavefront sweep!)
    // Render active lamps + briefly fading removed lamps
    fadingLamps = fadingLamps.filter((f) => now - f.removedAt < 220);

    const drawLampRays = (lamp, alphaMult, isConflict) => {
      const elapsed = Math.max(0, (now - lamp.placedAt) / 1000);
      const speed = 15.5; // tiles per second liquid wavefront!
      const waveDist = elapsed * speed;
      const cx = PAD + lamp.c * CELL + CELL / 2;
      const cy = PAD + lamp.r * CELL + CELL / 2;

      const dirs = [
        [0, -1, lamp.rays.up],
        [0, 1, lamp.rays.down],
        [-1, 0, lamp.rays.left],
        [1, 0, lamp.rays.right],
      ];

      ctx.save();
      ctx.globalAlpha = alphaMult;

      // First: steady lit tile fill per reached tile (with smooth win green transition!)
      const fillCell = (r, c, distFromLamp) => {
        if (waveDist < distFromLamp) return;
        const localT = Math.min(1, (waveDist - distFromLamp) * 1.8);
        const x = PAD + c * CELL;
        const y = PAD + r * CELL;
        const even = (r + c) % 2 === 0;

        // Win celebratory green wave propagating from center
        const winDelay = (Math.abs(r - 2) + Math.abs(c - 2)) * 0.085;
        const winT = isWinWave ? Math.max(0, Math.min(1, (winElapsed - winDelay) * 3.2)) : 0;

        if (isConflict) {
          ctx.fillStyle = even ? "rgba(242, 118, 108, 0.72)" : "rgba(228, 102, 94, 0.72)";
        } else if (winT > 0) {
          // Shift Daily Akari blue -> celebratory bright emerald green!
          const Rch = Math.round(132 * (1 - winT) + 92 * winT);
          const Gch = Math.round(208 * (1 - winT) + 219 * winT);
          const Bch = Math.round(244 * (1 - winT) + 158 * winT);
          ctx.fillStyle = `rgba(${Rch}, ${Gch}, ${Bch}, ${even ? 0.88 : 0.78})`;
        } else {
          // Iconic Daily Akari cool luminous cyan-sky fill
          ctx.fillStyle = even
            ? `rgba(140, 214, 246, ${0.84 * localT})`
            : `rgba(122, 198, 236, ${0.82 * localT})`;
        }
        ctx.fillRect(x, y, CELL, CELL);
      };

      fillCell(lamp.r, lamp.c, 0);
      for (const [dc, dr, len] of dirs) {
        for (let step = 1; step <= len; step++) {
          fillCell(lamp.r + dr * step, lamp.c + dc * step, step);
        }
      }

      // Second: Daily Akari luminous pink-white wavefront beam sweeping outward!
      const flashFade = Math.max(0, 1 - elapsed * 2.1);
      if (flashFade > 0.01 && !isConflict) {
        for (const [dc, dr, len] of dirs) {
          if (len === 0) continue;
          const reachPx = Math.min(len * CELL, waveDist * CELL);
          if (reachPx <= 1) continue;
          const grad = ctx.createLinearGradient(
            cx,
            cy,
            cx + dc * (reachPx + CELL * 0.45),
            cy + dr * (reachPx + CELL * 0.45)
          );
          grad.addColorStop(0, `rgba(255, 224, 250, ${0.82 * flashFade})`);
          grad.addColorStop(0.75, `rgba(215, 232, 255, ${0.65 * flashFade})`);
          grad.addColorStop(1, `rgba(255, 255, 255, ${0.95 * flashFade})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = CELL - 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + dc * reachPx, cy + dr * reachPx);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    for (const fl of fadingLamps) {
      const a = Math.max(0, 1 - (now - fl.removedAt) / 220);
      drawLampRays(fl, a * 0.6, false);
    }
    for (const [k, lamp] of lamps.entries()) {
      drawLampRays(lamp, 1, conflicts.has(k));
    }

    // 3. Hover subtle highlight & Hint ring
    if (hoverCell && !isWall(hoverCell.r, hoverCell.c) && !solved) {
      const x = PAD + hoverCell.c * CELL;
      const y = PAD + hoverCell.r * CELL;
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(x, y, CELL, CELL);
    }

    if (hintCell) {
      const [hr, hc] = hintCell.split(",").map(Number);
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 232, 130, ${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      drawRoundedRect(PAD + hc * CELL + 3, PAD + hr * CELL + 3, CELL - 6, CELL - 6, 7);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Marks (×) on ruled-out tiles
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (const mk of marks) {
      const [mr, mc] = mk.split(",").map(Number);
      const cx = PAD + mc * CELL + CELL / 2;
      const cy = PAD + mr * CELL + CELL / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 5.5, cy - 5.5);
      ctx.lineTo(cx + 5.5, cy + 5.5);
      ctx.moveTo(cx + 5.5, cy - 5.5);
      ctx.lineTo(cx - 5.5, cy + 5.5);
      ctx.stroke();
    }
    ctx.restore();

    // 5. Glowing Bulbs + Starburst Rays (Daily Akari signature!)
    for (const [k, lamp] of lamps.entries()) {
      const elapsed = Math.max(0, (now - lamp.placedAt) / 1000);
      const pop = elapsed < 0.22 ? 0.55 + 0.58 * Math.sin((elapsed / 0.22) * Math.PI * 0.72) : 1;
      const cx = PAD + lamp.c * CELL + CELL / 2;
      const cy = PAD + lamp.r * CELL + CELL / 2;
      const isConflict = conflicts.has(k);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pop, pop);

      // Soft starburst rays
      const rayAlpha = isWinWave ? 0.48 : Math.max(0.22, 0.65 - elapsed * 0.8);
      ctx.strokeStyle = isConflict
        ? `rgba(255, 190, 185, ${rayAlpha})`
        : `rgba(255, 255, 255, ${rayAlpha})`;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + now * 0.0005;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 11, Math.sin(ang) * 11);
        ctx.lineTo(Math.cos(ang) * 17, Math.sin(ang) * 17);
        ctx.stroke();
      }

      // Luminous white orb
      ctx.shadowColor = isConflict ? "#FF5D52" : isWinWave ? "#9BF7C8" : "#FFFFFF";
      ctx.shadowBlur = 14;
      ctx.fillStyle = isConflict ? "#FFE5E2" : "#FFFFFF";
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // Inner warm highlight
      ctx.shadowBlur = 0;
      ctx.fillStyle = isConflict ? "#F26457" : isWinWave ? "#58D69B" : "#FFF3C6";
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. 3D Extruded Black Wall Blocks (Daily Akari signature depth + smiley morph!)
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (!isWall(r, c)) continue;
        const wk = key(r, c);
        const st = wallState[wk] || "solid";
        const anim = wallAnim.get(wk) || { satisfiedAt: 0, wobbleAt: 0 };
        const wobbleElapsed = (now - anim.wobbleAt) / 1000;
        const wobbleX = wobbleElapsed < 0.35 ? Math.sin(wobbleElapsed * 42) * 3 * (1 - wobbleElapsed / 0.35) : 0;

        const x = PAD + c * CELL + wobbleX;
        const y = PAD + r * CELL;

        // Cast shadow below block
        ctx.fillStyle = "rgba(8, 12, 20, 0.32)";
        ctx.fillRect(x + 2, y + CELL - 1, CELL - 2, 4);

        // 3D Bottom Extruded Edge
        ctx.fillStyle = "#080a0f";
        ctx.fillRect(x, y + 4, CELL, CELL - 4);

        // Raised Top Face (slightly lifted 4px like Daily Akari's 3D perspective blocks)
        ctx.fillStyle = st === "over" ? "#3b1519" : "#151923";
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 6);

        // Crisp subtle top-edge highlight
        ctx.strokeStyle = st === "satisfied"
          ? "rgba(141, 240, 197, 0.5)"
          : st === "over"
          ? "rgba(255, 118, 108, 0.7)"
          : "rgba(255, 255, 255, 0.14)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1.5, y + 1.5, CELL - 3, CELL - 7);

        const ch = BOARD[r][c];
        if (ch !== "#") {
          const cx = x + CELL / 2;
          const cy = y + (CELL - 5) / 2 + 1;
          if (st === "satisfied") {
            const satElapsed = Math.max(0, (now - anim.satisfiedAt) / 1000);
            const pop = satElapsed < 0.25 ? 0.65 + 0.45 * Math.sin((satElapsed / 0.25) * Math.PI * 0.75) : 1;
            drawSmileyFace(cx, cy, pop);
          } else {
            ctx.fillStyle = st === "over" ? "#FF8A80" : "#F2F5FA";
            ctx.font = '700 18px "JetBrains Mono", sans-serif';
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(ch, cx, cy + 0.5);
          }
        }
      }
    }

    // Clean crisp outer border
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(PAD - 0.5, PAD - 0.5, N * CELL + 1, N * CELL + 1);

    rafId = requestAnimationFrame(render);
  }

  function cellFromEvent(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = ((evt.clientX - rect.left) / rect.width) * SIZE - PAD;
    const y = ((evt.clientY - rect.top) / rect.height) * SIZE - PAD;
    const c = Math.floor(x / CELL);
    const r = Math.floor(y / CELL);
    if (r < 0 || r >= N || c < 0 || c >= N) return null;
    return { r, c };
  }

  function giveHint() {
    const tip = document.getElementById("akariTip");
    for (const k of lamps.keys()) {
      if (!SOLUTION.has(k)) {
        hintCell = k;
        const [r, c] = k.split(",").map(Number);
        if (tip) tip.textContent = `提示：第 ${r + 1} 行第 ${c + 1} 列的灯放错啦，先点一下拿掉它。`;
        window.ChimeAudio.softError();
        return;
      }
    }
    const order = [
      ["0,1", "左上角「2」只有两个相邻空位，第 1 行第 2 列必放灯！"],
      ["1,0", "左上角「2」正下方（第 2 行第 1 列）也必放灯！"],
      ["2,2", "正中央（第 3 行第 3 列）被四面围死，只有自己能照亮自己！"],
      ["4,3", "右下角「1」和中间「2」配合推导，第 5 行第 4 列需要一盏灯。"],
      ["1,4", "右上第 2 行第 5 列还暗着，而「1」已经笑脸了，所以灯在第 2 行第 5 列！"],
      ["3,1", "最后一盏放第 4 行第 2 列，全部点亮！"],
    ];
    for (const [k, msg] of order) {
      if (!lamps.has(k)) {
        hintCell = k;
        if (tip) tip.textContent = `提示：${msg}`;
        window.ChimeAudio.tap(5);
        return;
      }
    }
  }

  function reset() {
    lamps.clear();
    fadingLamps = [];
    marks.clear();
    wallAnim.clear();
    hintCell = null;
    solved = false;
    solvedAt = 0;
    const tip = document.getElementById("akariTip");
    if (tip) tip.textContent = "小提示：先看左上角的「2」和正中央被围住的那一格。";
    syncToolbar(analyze(), performance.now());
  }

  function forceSolveVisual() {
    const now = performance.now();
    lamps.clear();
    marks.clear();
    hintCell = null;
    let i = 0;
    for (const k of SOLUTION) {
      const [r, c] = k.split(",").map(Number);
      lamps.set(k, { r, c, placedAt: now + i * 65, rays: computeRays(r, c) });
      i++;
    }
    solved = true;
    solvedAt = now + 260;
    syncToolbar(analyze(), now);
  }

  return {
    init(onSolve, alreadyUnlocked) {
      onSolveCb = onSolve;
      canvas = document.getElementById("akariCanvas");
      if (!canvas) return;
      ctx = canvas.getContext("2d");

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = SIZE * dpr;
      canvas.height = SIZE * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (alreadyUnlocked) {
        forceSolveVisual();
      } else {
        syncToolbar(analyze(), performance.now());
      }

      canvas.addEventListener("mousemove", (e) => {
        hoverCell = cellFromEvent(e);
      });
      canvas.addEventListener("mouseleave", () => {
        hoverCell = null;
      });
      canvas.addEventListener("click", (e) => {
        const cell = cellFromEvent(e);
        if (cell) handleCell(cell.r, cell.c, false);
      });
      canvas.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const cell = cellFromEvent(e);
        if (cell) handleCell(cell.r, cell.c, true);
      });

      const markBtn = document.getElementById("akariMarkMode");
      markBtn?.addEventListener("click", () => {
        markMode = !markMode;
        markBtn.classList.toggle("active", markMode);
        markBtn.textContent = markMode ? "× 标禁放" : "💡 放灯";
      });

      document.getElementById("akariHint")?.addEventListener("click", giveHint);
      document.getElementById("akariReset")?.addEventListener("click", reset);

      if (!rafId) rafId = requestAnimationFrame(render);
    },
    forceSolveVisual,
    reset,
    // Expose clean helper for automated verification
    _clickCell(r, c) {
      handleCell(r, c, false);
    },
  };
})();
