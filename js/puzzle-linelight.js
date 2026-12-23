/**
 * 碑 III · Linelight 风格极简光轨解谜
 * 几何正交线条轨道 + 金色开关接通断桥 + 珊瑚红巡逻光段 + 避让岔路。
 * 支持「点击/拖动轨道自动沿线滑行」和「方向键 / WASD」双操作。
 */
window.LinelightPuzzle = (function () {
  const W = 760;
  const H = 300;

  // Orthogonal track nodes
  const NODES = {
    start: { x: 75, y: 150 },
    j1: { x: 215, y: 150 },
    upCorner: { x: 215, y: 68 },
    sw: { x: 365, y: 68 },
    j2: { x: 320, y: 150 },
    alcove: { x: 320, y: 232 },
    bridgeL: { x: 425, y: 150 },
    bridgeR: { x: 545, y: 150 },
    goal: { x: 685, y: 150 },
  };

  // Undirected track edges
  const EDGES = [
    { id: "e0", a: "start", b: "j1" },
    { id: "e1", a: "j1", b: "upCorner" },
    { id: "e2", a: "upCorner", b: "sw" },
    { id: "e3", a: "j1", b: "j2" },
    { id: "e4", a: "j2", b: "alcove" },
    { id: "e5", a: "j2", b: "bridgeL" },
    { id: "bridge", a: "bridgeL", b: "bridgeR", isBridge: true },
    { id: "e7", a: "bridgeR", b: "goal" },
  ];

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTs = 0;

  // Player state
  let px = NODES.start.x;
  let py = NODES.start.y;
  let dirAngle = 0;
  let switchLit = false;
  let bridgeAnim = 0; // 0..1 smooth bridge light-up
  let solved = false;
  let hitFlash = 0;
  let celebration = 0;
  let onSolveCb = null;

  // Patrolling coral light along main corridor (x: 242 .. 404, y: 150)
  let enemyX = 395;
  let enemyDir = -1;
  const ENEMY_MIN = 242;
  const ENEMY_MAX = 404;
  const ENEMY_SPEED = 92;

  // Input state
  const keys = { up: false, down: false, left: false, right: false };
  let pointerPath = []; // array of {x,y} waypoints for click/drag autopilot
  let dragging = false;

  const PLAYER_SPEED = 185;
  const SNAP = 14;

  function activeEdges() {
    return EDGES.filter((e) => !e.isBridge || switchLit);
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function setStatus(switchText, feedbackText) {
    const swEl = document.getElementById("linelightSwitchStatus");
    const fbEl = document.getElementById("linelightFeedback");
    if (swEl && switchText) swEl.textContent = switchText;
    if (fbEl && feedbackText) fbEl.textContent = feedbackText;
  }

  function closestPointOnEdge(x, y, edge) {
    const A = NODES[edge.a];
    const B = NODES[edge.b];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((x - A.x) * dx + (y - A.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return { x: A.x + t * dx, y: A.y + t * dy, t, edge };
  }

  function findEdgeContaining(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const e of activeEdges()) {
      const cp = closestPointOnEdge(x, y, e);
      const d = dist(x, y, cp.x, cp.y);
      if (d < bestD) {
        bestD = d;
        best = cp;
      }
    }
    return best;
  }

  // Shortest path on graph from current (px,py) to projected target (tx,ty)
  function buildPathTo(tx, ty) {
    const edges = activeEdges();
    const startProj = findEdgeContaining(px, py);
    const targetProj = findEdgeContaining(tx, ty);
    if (!startProj || !targetProj) return [];

    // Same edge: go straight!
    if (startProj.edge.id === targetProj.edge.id) {
      return [{ x: targetProj.x, y: targetProj.y }];
    }

    // Build adjacency list with virtual __start and __end
    const adj = {};
    const addLink = (u, v, w) => {
      (adj[u] = adj[u] || []).push({ to: v, w });
      (adj[v] = adj[v] || []).push({ to: u, w });
    };

    for (const e of edges) {
      const A = NODES[e.a];
      const B = NODES[e.b];
      addLink(e.a, e.b, dist(A.x, A.y, B.x, B.y));
    }

    const sA = NODES[startProj.edge.a];
    const sB = NODES[startProj.edge.b];
    addLink("__start", startProj.edge.a, dist(startProj.x, startProj.y, sA.x, sA.y));
    addLink("__start", startProj.edge.b, dist(startProj.x, startProj.y, sB.x, sB.y));

    const tA = NODES[targetProj.edge.a];
    const tB = NODES[targetProj.edge.b];
    addLink("__end", targetProj.edge.a, dist(targetProj.x, targetProj.y, tA.x, tA.y));
    addLink("__end", targetProj.edge.b, dist(targetProj.x, targetProj.y, tB.x, tB.y));

    // Dijkstra
    const dMap = { __start: 0 };
    const prev = {};
    const visited = new Set();
    const pq = ["__start"];

    while (pq.length) {
      pq.sort((a, b) => (dMap[a] ?? Infinity) - (dMap[b] ?? Infinity));
      const u = pq.shift();
      if (visited.has(u)) continue;
      visited.add(u);
      if (u === "__end") break;
      for (const { to, w } of adj[u] || []) {
        const nd = dMap[u] + w;
        if (nd < (dMap[to] ?? Infinity)) {
          dMap[to] = nd;
          prev[to] = u;
          pq.push(to);
        }
      }
    }

    if (dMap["__end"] === undefined) return [];
    const chain = [];
    let cur = "__end";
    while (cur && cur !== "__start") {
      if (cur === "__end") chain.push({ x: targetProj.x, y: targetProj.y });
      else chain.push({ x: NODES[cur].x, y: NODES[cur].y });
      cur = prev[cur];
    }
    chain.reverse();
    return chain;
  }

  function stepKeyboard(dt) {
    let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (dx === 0 && dy === 0) return false;

    pointerPath = []; // manual keys take priority
    const step = PLAYER_SPEED * dt;
    const edges = activeEdges();

    // Try horizontal move
    if (dx !== 0) {
      const hEdge = edges.find((e) => {
        const A = NODES[e.a], B = NODES[e.b];
        if (A.y !== B.y) return false;
        const minX = Math.min(A.x, B.x), maxX = Math.max(A.x, B.x);
        return Math.abs(py - A.y) <= SNAP && px >= minX - 2 && px <= maxX + 2;
      });
      if (hEdge) {
        const A = NODES[hEdge.a], B = NODES[hEdge.b];
        const minX = Math.min(A.x, B.x), maxX = Math.max(A.x, B.x);
        const nx = Math.max(minX, Math.min(maxX, px + dx * step));
        if (Math.abs(nx - px) > 0.01 || Math.abs(py - A.y) > 0.01) {
          py = A.y;
          px = nx;
          dirAngle = 0;
          return true;
        }
      }
    }

    // Try vertical move
    if (dy !== 0) {
      const vEdge = edges.find((e) => {
        const A = NODES[e.a], B = NODES[e.b];
        if (A.x !== B.x) return false;
        const minY = Math.min(A.y, B.y), maxY = Math.max(A.y, B.y);
        return Math.abs(px - A.x) <= SNAP && py >= minY - 2 && py <= maxY + 2;
      });
      if (vEdge) {
        const A = NODES[vEdge.a], B = NODES[vEdge.b];
        const minY = Math.min(A.y, B.y), maxY = Math.max(A.y, B.y);
        const ny = Math.max(minY, Math.min(maxY, py + dy * step));
        if (Math.abs(ny - py) > 0.01 || Math.abs(px - A.x) > 0.01) {
          px = A.x;
          py = ny;
          dirAngle = Math.PI / 2;
          return true;
        }
      }
    }
    return false;
  }

  function stepPointerPath(dt) {
    if (!pointerPath.length) return;
    let remaining = PLAYER_SPEED * 1.12 * dt;
    while (remaining > 0 && pointerPath.length) {
      const wp = pointerPath[0];
      const d = dist(px, py, wp.x, wp.y);
      if (d <= remaining) {
        if (d > 0.5) dirAngle = Math.abs(wp.x - px) >= Math.abs(wp.y - py) ? 0 : Math.PI / 2;
        px = wp.x;
        py = wp.y;
        remaining -= d;
        pointerPath.shift();
      } else {
        dirAngle = Math.abs(wp.x - px) >= Math.abs(wp.y - py) ? 0 : Math.PI / 2;
        px += ((wp.x - px) / d) * remaining;
        py += ((wp.y - py) / d) * remaining;
        remaining = 0;
      }
    }
  }

  function update(dt) {
    if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt * 2.4);
    if (switchLit && bridgeAnim < 1) bridgeAnim = Math.min(1, bridgeAnim + dt * 2.5);
    if (solved && celebration < 1) celebration = Math.min(1, celebration + dt * 1.6);

    // Move patrolling coral light
    if (!solved) {
      enemyX += enemyDir * ENEMY_SPEED * dt;
      if (enemyX <= ENEMY_MIN) {
        enemyX = ENEMY_MIN;
        enemyDir = 1;
      } else if (enemyX >= ENEMY_MAX) {
        enemyX = ENEMY_MAX;
        enemyDir = -1;
      }
    }

    if (!solved) {
      const movedManual = stepKeyboard(dt);
      if (!movedManual) stepPointerPath(dt);

      // Check Switch activation
      if (!switchLit && dist(px, py, NODES.sw.x, NODES.sw.y) < 15) {
        switchLit = true;
        window.ChimeAudio.gem();
        setStatus("断桥状态：✦ 已接通", "断桥已点亮！借上下岔路躲开红光，向右冲向终点 ◈");
      }

      // Check Coral Patrol collision on main corridor
      if (Math.abs(py - 150) < 12 && Math.abs(px - enemyX) < 25) {
        hitFlash = 1;
        px = NODES.start.x;
        py = NODES.start.y;
        dirAngle = 0;
        pointerPath = [];
        window.ChimeAudio.softError();
        setStatus(
          null,
          switchLit
            ? "被红光碰到了～断桥仍然连通，躲进上方或下方岔路等它过去再冲！"
            : "被红光碰到了～先向上走点亮金色开关，或躲进岔路避让！"
        );
      }

      // Check Goal
      if (switchLit && dist(px, py, NODES.goal.x, NODES.goal.y) < 16) {
        solved = true;
        px = NODES.goal.x;
        py = NODES.goal.y;
        pointerPath = [];
        setStatus("✦ 光轨已贯通！", "终点点亮，下方「个人经历与 GitHub 精选项目」已为你展开。");
        if (onSolveCb) onSolveCb();
      }
    }
  }

  function drawGlowingBar(x, y, angle, halfLen, thickness, coreColor, glowColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = thickness;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(halfLen, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawDiamond(x, y, r, fill, stroke, glow) {
    ctx.save();
    ctx.translate(x, y);
    if (glow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = 18;
    }
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function render(ts) {
    if (!ctx) return;
    const pulse = 0.5 + 0.5 * Math.sin(ts * 0.0045);

    ctx.clearRect(0, 0, W, H);

    // Subtle ambient geometric background rings
    ctx.save();
    ctx.strokeStyle = "rgba(138, 214, 220, 0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(685, 150, 42 + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(365, 68, 26 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Dotted circuit wire linking Switch -> Bridge
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = switchLit ? "rgba(240, 193, 98, 0.58)" : "rgba(240, 193, 98, 0.22)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(NODES.sw.x, NODES.sw.y);
    ctx.lineTo(485, NODES.sw.y);
    ctx.lineTo(485, NODES.bridgeL.y);
    ctx.stroke();
    ctx.restore();

    // Base Track Lines
    for (const e of EDGES) {
      const A = NODES[e.a];
      const B = NODES[e.b];
      ctx.save();
      ctx.lineCap = "round";
      if (e.isBridge) {
        if (!switchLit) {
          ctx.setLineDash([7, 8]);
          ctx.strokeStyle = "rgba(240, 193, 98, 0.34)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(A.x, A.y);
          ctx.lineTo(B.x, B.y);
          ctx.stroke();
        } else {
          // Animated golden bridge connection
          ctx.strokeStyle = "rgba(240, 193, 98, 0.22)";
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(A.x, A.y);
          ctx.lineTo(B.x, B.y);
          ctx.stroke();

          const mid = (A.x + B.x) / 2;
          const half = ((B.x - A.x) / 2) * bridgeAnim;
          ctx.shadowColor = "#F0BD62";
          ctx.shadowBlur = 14;
          ctx.strokeStyle = "#F7D388";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(mid - half, A.y);
          ctx.lineTo(mid + half, B.y);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = solved ? "rgba(145, 224, 228, 0.65)" : "rgba(198, 212, 232, 0.26)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle labels
    ctx.save();
    ctx.font = '500 11px "JetBrains Mono", "PingFang SC", sans-serif';
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(196, 208, 228, 0.55)";
    ctx.fillText("START", NODES.start.x, NODES.start.y + 28);
    ctx.fillStyle = switchLit ? "#F7D388" : "rgba(240, 193, 98, 0.78)";
    ctx.fillText(switchLit ? "开关已亮 ✦" : "开关 ◆", NODES.sw.x, NODES.sw.y - 22);
    ctx.fillStyle = "rgba(168, 184, 208, 0.45)";
    ctx.fillText("避让岔路", NODES.alcove.x, NODES.alcove.y + 22);
    ctx.fillStyle = switchLit ? "#F7D388" : "rgba(240, 193, 98, 0.52)";
    ctx.fillText(switchLit ? "光桥已通" : "断桥", 485, 134);
    ctx.fillStyle = "#F7D388";
    ctx.fillText("终点 ◈", NODES.goal.x, NODES.goal.y + 30);
    ctx.restore();

    // Switch Diamond
    drawDiamond(
      NODES.sw.x,
      NODES.sw.y,
      11,
      switchLit ? "#FFE38C" : "#222638",
      "#F0BD62",
      switchLit ? "#F0BD62" : null
    );

    // Goal Prism
    drawDiamond(
      NODES.goal.x,
      NODES.goal.y,
      13 + pulse * 1.5,
      solved ? "#FFE89E" : "rgba(240, 193, 98, 0.22)",
      "#F7D388",
      "#F0BD62"
    );
    drawDiamond(NODES.goal.x, NODES.goal.y, 5, "#FFF9E0", null, null);

    // Patrolling Coral Enemy Light
    if (!solved) {
      drawGlowingBar(enemyX, 150, 0, 17, 7, "#FF7F6E", "rgba(255, 108, 92, 0.92)");
    }

    // Player Glowing Cyan-Ivory Light Bar
    drawGlowingBar(px, py, dirAngle, 16, 7.5, "#FFFFFF", "#8CE6EC");

    // Soft collision flash ring
    if (hitFlash > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 120, 104, ${hitFlash * 0.7})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(NODES.start.x, NODES.start.y, 12 + (1 - hitFlash) * 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Celebration ripple
    if (solved && celebration < 1) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 232, 158, ${(1 - celebration) * 0.85})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(NODES.goal.x, NODES.goal.y, 14 + celebration * 85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render(ts);
    rafId = requestAnimationFrame(loop);
  }

  function getCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * W,
      y: ((evt.clientY - rect.top) / rect.height) * H,
    };
  }

  function handlePointer(evt) {
    if (solved) return;
    const { x, y } = getCanvasCoords(evt);
    pointerPath = buildPathTo(x, y);
  }

  function reset() {
    px = NODES.start.x;
    py = NODES.start.y;
    dirAngle = 0;
    switchLit = false;
    bridgeAnim = 0;
    solved = false;
    celebration = 0;
    enemyX = 395;
    enemyDir = -1;
    pointerPath = [];
    setStatus("断桥状态：待接通", "点击轨道任意处，或按方向键 / WASD 移动");
  }

  return {
    init(onSolve, alreadyUnlocked) {
      onSolveCb = onSolve;
      canvas = document.getElementById("linelightCanvas");
      if (!canvas) return;
      ctx = canvas.getContext("2d");

      // Retina scaling
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (alreadyUnlocked) {
        switchLit = true;
        bridgeAnim = 1;
        solved = true;
        celebration = 1;
        px = NODES.goal.x;
        py = NODES.goal.y;
        setStatus("✦ 光轨已贯通！", "终点已点亮，可随时点击「重置」再玩一次。");
      }

      canvas.addEventListener("pointerdown", (e) => {
        dragging = true;
        canvas.focus();
        handlePointer(e);
      });
      canvas.addEventListener("pointermove", (e) => {
        if (dragging) handlePointer(e);
      });
      window.addEventListener("pointerup", () => {
        dragging = false;
      });

      // Keyboard controls (only prevent scroll when canvas is focused or section active)
      const mapKey = (k) => {
        if (k === "ArrowUp" || k === "w" || k === "W") return "up";
        if (k === "ArrowDown" || k === "s" || k === "S") return "down";
        if (k === "ArrowLeft" || k === "a" || k === "A") return "left";
        if (k === "ArrowRight" || k === "d" || k === "D") return "right";
        return null;
      };

      window.addEventListener("keydown", (e) => {
        const dir = mapKey(e.key);
        if (!dir) return;
        const sec = document.getElementById("monument-3");
        const rect = sec ? sec.getBoundingClientRect() : null;
        const inView = rect && rect.top < window.innerHeight * 0.85 && rect.bottom > 80;
        if (document.activeElement === canvas || inView) {
          if (e.key.startsWith("Arrow")) e.preventDefault();
          keys[dir] = true;
        }
      });
      window.addEventListener("keyup", (e) => {
        const dir = mapKey(e.key);
        if (dir) keys[dir] = false;
      });

      // Mobile D-pad
      document.querySelectorAll(".dpad-btn").forEach((btn) => {
        const dir = btn.dataset.dir;
        const down = (e) => {
          e.preventDefault();
          keys[dir] = true;
        };
        const up = () => {
          keys[dir] = false;
        };
        btn.addEventListener("pointerdown", down);
        btn.addEventListener("pointerup", up);
        btn.addEventListener("pointerleave", up);
      });

      document.getElementById("linelightHint")?.addEventListener("click", () => {
        setStatus(
          null,
          switchLit
            ? "提示：先停在下方「避让岔路」，等红光往左滑过后，立刻向右冲过金色光桥！"
            : "提示：直接点击右上方的「开关 ◆」，白色光段就会自动滑上去接通断桥～"
        );
        window.ChimeAudio.tap(5);
      });

      document.getElementById("linelightReset")?.addEventListener("click", reset);

      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    forceSolveVisual() {
      switchLit = true;
      bridgeAnim = 1;
      solved = true;
      celebration = 1;
      px = NODES.goal.x;
      py = NODES.goal.y;
      pointerPath = [];
      setStatus("✦ 光轨已贯通！", "已直接展开「个人经历与 GitHub 精选项目」，也可点重置体验原谜题。");
    },
    reset,
  };
})();
