/**
 * 碑 I · Akari 5x5 纸笔谜题（HTML5 Canvas · 深浅双主题自适应 + 液体波前点亮动效）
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
  const SIZE = N * CELL + PAD * 2;
  const SOLUTION = new Set(["0,1", "1,0", "1,4", "2,2", "3,1", "4,3"]);
  const TOTAL_WHITE = 19;

  const PALETTES = {
    dawn: {
      frame: "#dfd2c0",
      tileEven: "#f3ece0",
      tileOdd: "#e9dfd0",
      litEven: [252, 224, 152],
      litOdd: [244, 212, 134],
      winEven: [162, 226, 194],
      winOdd: [146, 214, 180],
      conflictEven: "rgba(232, 118, 104, 0.72)",
      conflictOdd: "rgba(220, 102, 88, 0.72)",
      waveA: [255, 218, 196],
      waveB: [255, 240, 210],
      waveEdge: [255, 255, 255],
      wallShadow: "rgba(56, 48, 42, 0.22)",
      wallEdge: "#313a4a",
      wallTop: "#49566b",
      wallOver: "#a8443c",
      wallStroke: "rgba(255, 255, 255, 0.24)",
      wallNum: "#fbf7f0",
      smiley: "#9cf2cf",
      bulbCore: "#ffffff",
      bulbCenter: "#e89c32",
      bulbWinCenter: "#43b581",
      bulbGlow: "#f5b84c",
      rayColor: [232, 162, 62],
      mark: "rgba(74, 68, 62, 0.48)",
      hover: "rgba(223, 158, 66, 0.16)",
      border: "rgba(70, 62, 54, 0.22)",
    },
    dusk: {
      frame: "#11141c",
      tileEven: "#53677f",
      tileOdd: "#495b72",
      litEven: [140, 214, 246],
      litOdd: [122, 198, 236],
      winEven: [96, 222, 162],
      winOdd: [82, 206, 148],
      conflictEven: "rgba(242, 118, 108, 0.72)",
      conflictOdd: "rgba(228, 102, 94, 0.72)",
      waveA: [255, 224, 250],
      waveB: [215, 232, 255],
      waveEdge: [255, 255, 255],
      wallShadow: "rgba(8, 12, 20, 0.34)",
      wallEdge: "#080a0f",
      wallTop: "#151923",
      wallOver: "#3b1519",
      wallStroke: "rgba(255, 255, 255, 0.14)",
      wallNum: "#f2f5fa",
      smiley: "#8df0c5",
      bulbCore: "#ffffff",
      bulbCenter: "#fff3c6",
      bulbWinCenter: "#58d69b",
      bulbGlow: "#ffffff",
      rayColor: [255, 255, 255],
      mark: "rgba(255, 255, 255, 0.55)",
      hover: "rgba(255, 255, 255, 0.14)",
      border: "rgba(255, 255, 255, 0.22)",
    },
  };

  let canvas = null;
  let ctx = null;
  let rafId = null;

  let lamps = new Map();
  let fadingLamps = [];
  let marks = new Set();
  let wallAnim = new Map();
  let hoverCell = null;
  let hintCell = null;
  let solved = false;
  let solvedAt = 0;
  let onSolveCb = null;

  const key = (r, c) => `${r},${c}`;
  const isWall = (r, c) => BOARD[r][c] !== ".";

  function getPalette() {
    const theme = document.documentElement.getAttribute("data-theme");
    return theme === "dusk" ? PALETTES.dusk : PALETTES.dawn;
  }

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
      prog.textContent = conflicts.size > 0 ? `⚠ ${lit.size}/${TOTAL_WHITE}` : `${lit.size}/${TOTAL_WHITE}`;
    }

    if (isComplete && !solved) {
      solved = true;
      solvedAt = now;
      hintCell = null;
      const tip = document.getElementById("akariTip");
      if (tip) tip.hidden = true;
      if (onSolveCb) onSolveCb();
    }
  }

  function handleCell(r, c, forceMark) {
    if (r < 0 || r >= N || c < 0 || c >= N || isWall(r, c)) return;
    const k = key(r, c);
    const now = performance.now();
    hintCell = null;

    if (forceMark) {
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

  function drawSmileyFace(cx, cy, popScale, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(popScale, popScale);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.1;
    ctx.lineCap = "round";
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
    const pal = getPalette();
    const { conflicts, wallState } = analyze();
    const isWinWave = solved && solvedAt > 0;
    const winElapsed = isWinWave ? (now - solvedAt) / 1000 : 0;

    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = pal.frame;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // 1. Seamless checkerboard floor
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? pal.tileEven : pal.tileOdd;
        ctx.fillRect(PAD + c * CELL, PAD + r * CELL, CELL, CELL);
      }
    }

    // 2. Dynamic liquid light wavefronts
    fadingLamps = fadingLamps.filter((f) => now - f.removedAt < 220);

    const drawLampRays = (lamp, alphaMult, isConflict) => {
      const elapsed = Math.max(0, (now - lamp.placedAt) / 1000);
      const waveDist = elapsed * 15.5;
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

      const fillCell = (r, c, distFromLamp) => {
        if (waveDist < distFromLamp) return;
        const localT = Math.min(1, (waveDist - distFromLamp) * 1.8);
        const even = (r + c) % 2 === 0;
        const winDelay = (Math.abs(r - 2) + Math.abs(c - 2)) * 0.085;
        const winT = isWinWave ? Math.max(0, Math.min(1, (winElapsed - winDelay) * 3.2)) : 0;

        if (isConflict) {
          ctx.fillStyle = even ? pal.conflictEven : pal.conflictOdd;
        } else {
          const base = even ? pal.litEven : pal.litOdd;
          const target = even ? pal.winEven : pal.winOdd;
          const Rch = Math.round(base[0] * (1 - winT) + target[0] * winT);
          const Gch = Math.round(base[1] * (1 - winT) + target[1] * winT);
          const Bch = Math.round(base[2] * (1 - winT) + target[2] * winT);
          ctx.fillStyle = `rgba(${Rch}, ${Gch}, ${Bch}, ${0.88 * localT})`;
        }
        ctx.fillRect(PAD + c * CELL, PAD + r * CELL, CELL, CELL);
      };

      fillCell(lamp.r, lamp.c, 0);
      for (const [dc, dr, len] of dirs) {
        for (let step = 1; step <= len; step++) {
          fillCell(lamp.r + dr * step, lamp.c + dc * step, step);
        }
      }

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
          grad.addColorStop(0, `rgba(${pal.waveA.join(",")}, ${0.82 * flashFade})`);
          grad.addColorStop(0.75, `rgba(${pal.waveB.join(",")}, ${0.65 * flashFade})`);
          grad.addColorStop(1, `rgba(${pal.waveEdge.join(",")}, ${0.95 * flashFade})`);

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
      drawLampRays(fl, Math.max(0, 1 - (now - fl.removedAt) / 220) * 0.6, false);
    }
    for (const [k, lamp] of lamps.entries()) {
      drawLampRays(lamp, 1, conflicts.has(k));
    }

    // 3. Hover & Hint
    if (hoverCell && !isWall(hoverCell.r, hoverCell.c) && !solved) {
      ctx.fillStyle = pal.hover;
      ctx.fillRect(PAD + hoverCell.c * CELL, PAD + hoverCell.r * CELL, CELL, CELL);
    }

    if (hintCell) {
      const [hr, hc] = hintCell.split(",").map(Number);
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
      ctx.save();
      ctx.strokeStyle = `rgba(223, 158, 66, ${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(PAD + hc * CELL + 3, PAD + hr * CELL + 3, CELL - 6, CELL - 6, 7);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Right-click × marks
    ctx.save();
    ctx.strokeStyle = pal.mark;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (const mk of marks) {
      const [mr, mc] = mk.split(",").map(Number);
      const cx = PAD + mc * CELL + CELL / 2;
      const cy = PAD + mr * CELL + CELL / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 5);
      ctx.lineTo(cx + 5, cy + 5);
      ctx.moveTo(cx + 5, cy - 5);
      ctx.lineTo(cx - 5, cy + 5);
      ctx.stroke();
    }
    ctx.restore();

    // 5. Bulbs + starburst rays
    for (const [k, lamp] of lamps.entries()) {
      const elapsed = Math.max(0, (now - lamp.placedAt) / 1000);
      const pop = elapsed < 0.22 ? 0.55 + 0.58 * Math.sin((elapsed / 0.22) * Math.PI * 0.72) : 1;
      const cx = PAD + lamp.c * CELL + CELL / 2;
      const cy = PAD + lamp.r * CELL + CELL / 2;
      const isConflict = conflicts.has(k);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pop, pop);

      const rayAlpha = isWinWave ? 0.52 : Math.max(0.26, 0.68 - elapsed * 0.8);
      ctx.strokeStyle = isConflict
        ? `rgba(224, 92, 82, ${rayAlpha})`
        : `rgba(${pal.rayColor.join(",")}, ${rayAlpha})`;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + now * 0.0005;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 10.5, Math.sin(ang) * 10.5);
        ctx.lineTo(Math.cos(ang) * 16.5, Math.sin(ang) * 16.5);
        ctx.stroke();
      }

      ctx.shadowColor = isConflict ? "#FF5D52" : isWinWave ? "#6FDFA8" : pal.bulbGlow;
      ctx.shadowBlur = 12;
      ctx.fillStyle = isConflict ? "#FFE5E2" : pal.bulbCore;
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = isConflict ? "#E05A50" : isWinWave ? pal.bulbWinCenter : pal.bulbCenter;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. 3D Extruded Wall Blocks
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

        ctx.fillStyle = pal.wallShadow;
        ctx.fillRect(x + 2, y + CELL - 1, CELL - 2, 4);

        ctx.fillStyle = pal.wallEdge;
        ctx.fillRect(x, y + 4, CELL, CELL - 4);

        ctx.fillStyle = st === "over" ? pal.wallOver : pal.wallTop;
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 6);

        ctx.strokeStyle = st === "satisfied"
          ? "rgba(141, 240, 197, 0.55)"
          : st === "over"
          ? "rgba(255, 118, 108, 0.75)"
          : pal.wallStroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1.5, y + 1.5, CELL - 3, CELL - 7);

        const ch = BOARD[r][c];
        if (ch !== "#") {
          const cx = x + CELL / 2;
          const cy = y + (CELL - 5) / 2 + 1;
          if (st === "satisfied") {
            const satElapsed = Math.max(0, (now - anim.satisfiedAt) / 1000);
            const pop = satElapsed < 0.25 ? 0.65 + 0.45 * Math.sin((satElapsed / 0.25) * Math.PI * 0.75) : 1;
            drawSmileyFace(cx, cy, pop, pal.smiley);
          } else {
            ctx.fillStyle = st === "over" ? "#FFB0A8" : pal.wallNum;
            ctx.font = '700 18px "JetBrains Mono", sans-serif';
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(ch, cx, cy + 0.5);
          }
        }
      }
    }

    ctx.strokeStyle = pal.border;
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
        if (tip) {
          tip.textContent = `提示：第 ${r + 1} 行第 ${c + 1} 列的灯放错了，先拿掉它。`;
          tip.hidden = false;
        }
        window.ChimeAudio.softError();
        return;
      }
    }
    const order = [
      ["0,1", "左上角「2」只有两个相邻空位，第 1 行第 2 列必放灯。"],
      ["1,0", "左上角「2」正下方（第 2 行第 1 列）也必放灯。"],
      ["2,2", "正中央（第 3 行第 3 列）被四面黑格围住，只能放灯照亮自己。"],
      ["4,3", "结合右下角「1」和中间「2」，第 5 行第 4 列需要一盏灯。"],
      ["1,4", "右上第 2 行第 5 列未照亮且「1」已满足，这里需要放灯。"],
      ["3,1", "最后一盏放在第 4 行第 2 列。"],
    ];
    for (const [k, msg] of order) {
      if (!lamps.has(k)) {
        hintCell = k;
        if (tip) {
          tip.textContent = `提示：${msg}`;
          tip.hidden = false;
        }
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
    if (tip) tip.hidden = true;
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
      lamps.set(k, { r, c, placedAt: now + i * 60, rays: computeRays(r, c) });
      i++;
    }
    solved = true;
    solvedAt = now + 240;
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

      if (alreadyUnlocked) forceSolveVisual();
      else syncToolbar(analyze(), performance.now());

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

      document.getElementById("akariHint")?.addEventListener("click", giveHint);
      document.getElementById("akariReset")?.addEventListener("click", reset);

      if (!rafId) rafId = requestAnimationFrame(render);
    },
    forceSolveVisual,
    reset,
    _clickCell(r, c) {
      handleCell(r, c, false);
    },
  };
})();
