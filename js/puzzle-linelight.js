/**
 * 碑 III · 原版视觉资产 & 弹簧动效还原 Linelight 极简光轨解谜
 * 对照原版官方画面重构：
 *  - 1.5px 极细微光轨道 + 45° 切角电路折弯，去掉一切杂乱虚线连线，纯靠色彩建立机关映射
 *  - 原版双半圆哑铃切换开关（◓─◒）+ 物理平行平移的蓝色滑动轨道（二阶阻尼弹簧微过冲）
 *  - 原版翡翠绿双线压力感应夹槽（═）+ 垂直矩形带光点（pip）锁门
 *  - 星芒短光段 Dash（速度弹性拉伸 + 宽域氛围光晕 + 渐隐余辉尾迹 + 碰撞星尘消散粒子）
 */
window.LinelightPuzzle = (function () {
  const W = 760;
  const H = 320;
  const BASE_RIBBON = 24;
  const MAX_STRETCH = 9;
  const PLAYER_MAX_SPEED = 240;
  const CORNER_ASSIST_PX = 44;

  const NODES = {
    start:    { x: 60,  y: 148 },
    jL:       { x: 205, y: 148 },
    swCorner: { x: 205, y: 68  },
    swMid:    { x: 280, y: 68  },
    swTip:    { x: 355, y: 68  },
    jR:       { x: 425, y: 148 },
    gateNode: { x: 556, y: 148 },
    goal:     { x: 690, y: 148 },
    redL:     { x: 135, y: 248 },
    lowGate:  { x: 374, y: 248 },
    jLow:     { x: 425, y: 248 },
    padR:     { x: 464, y: 248 },
  };

  const EDGES = [
    { id: "eEntry",      a: "start",    b: "jL" },
    { id: "eUp",         a: "jL",       b: "swCorner" },
    { id: "eSw1",        a: "swCorner", b: "swMid" },
    { id: "eSw2",        a: "swMid",    b: "swTip" },
    { id: "eBlueBridge", a: "jL",       b: "jR",       kind: "blueBridge" },
    { id: "eToAmber",    a: "jR",       b: "gateNode" },
    { id: "eGoal",       a: "gateNode", b: "goal",     kind: "greenGate" },
    { id: "eDrop",       a: "jR",       b: "jLow",     kind: "whiteOnly" },
    { id: "eLowL",       a: "redL",     b: "lowGate",  kind: "blueGate" },
    { id: "eLowM",       a: "lowGate",  b: "jLow",     kind: "greenPad" },
    { id: "eLowR",       a: "jLow",     b: "padR",     kind: "greenPad" },
  ];

  const EDGE_MAP = Object.fromEntries(EDGES.map((e) => [e.id, e]));
  for (const e of EDGES) {
    const A = NODES[e.a], B = NODES[e.b];
    e.len = Math.hypot(B.x - A.x, B.y - A.y);
    e.dx = (B.x - A.x) / e.len;
    e.dy = (B.y - A.y) / e.len;
  }

  // Exact official Linelight World-1 dark teal-navy & Dawn warm-parchment palettes
  const THEMES = {
    dawn: {
      bg0: "#f5efe5",
      bg1: "#ede6dc",
      bg2: "#e3eceb",
      vignette: "rgba(95, 86, 76, 0.08)",
      dust: "rgba(110, 124, 140, ",
      track: "rgba(72, 86, 104, 0.36)",
      trackLit: "rgba(62, 138, 154, 0.45)",
      ghost: "rgba(56, 142, 204, 0.28)",
      blue: "#2288cc",
      blueCore: "#52b4f2",
      blueGlow: "rgba(34, 136, 204, 0.55)",
      green: "#2f9f68",
      greenCore: "#49cb89",
      greenGlow: "rgba(47, 159, 104, 0.48)",
      redCore: "#e44c4c",
      redGlow: "rgba(228, 76, 76, 0.58)",
      playerAura: "rgba(68, 156, 174, 0.22)",
      playerHalo: "#2f899c",
      playerCore: "#ffffff",
      wake: "rgba(58, 142, 160, ",
      goldCore: "#f5b832",
      goldCenter: "#fff8db",
      goldGlow: "rgba(235, 168, 42, 0.65)",
      notch: "rgba(72, 86, 104, 0.52)",
    },
    dusk: {
      bg0: "#0e1522",
      bg1: "#142233",
      bg2: "#0d1624",
      vignette: "rgba(4, 8, 16, 0.48)",
      dust: "rgba(195, 222, 245, ",
      track: "rgba(176, 204, 226, 0.34)",
      trackLit: "rgba(195, 232, 255, 0.62)",
      ghost: "rgba(92, 203, 255, 0.24)",
      blue: "#50beff",
      blueCore: "#8ce0ff",
      blueGlow: "rgba(80, 190, 255, 0.72)",
      green: "#47e37b",
      greenCore: "#9affba",
      greenGlow: "rgba(71, 227, 123, 0.65)",
      redCore: "#ff6b6b",
      redGlow: "rgba(255, 58, 72, 0.85)",
      playerAura: "rgba(195, 235, 255, 0.22)",
      playerHalo: "#b8ecff",
      playerCore: "#ffffff",
      wake: "rgba(205, 240, 255, ",
      goldCore: "#ffc942",
      goldCenter: "#ffffff",
      goldGlow: "rgba(255, 201, 66, 0.88)",
      notch: "rgba(205, 225, 245, 0.45)",
    },
  };

  const DUST = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 97 + 41) % W,
    y: (i * 61 + 29) % H,
    r: 0.75 + (i % 3) * 0.45,
    vx: 2.5 + (i % 4) * 1.4,
    phase: i * 0.73,
  }));

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTs = 0;

  // Underdamped spring physics for organic Linelight motion!
  let blueState = 0; // 0 = Upper Bridge IN place & Lower Gate CLOSED; 1 = Upper Bridge SLID DOWN & Lower Gate SLID OPEN
  let blueSpring = { pos: 0, vel: 0 };
  let greenOpen = false;
  let greenSpring = { pos: 0, vel: 0 };
  let switchArmed = true;
  let switchPop = 0;

  // Player topological head + flexible ribbon + fading phosphor wake
  let pEdge = "eEntry";
  let pT = 0.42;
  let pSpeed = 0;
  let pTrail = [];
  let wakePts = []; // { x, y, life }
  let sparks = [];  // dissolve / victory sparkles

  // Red enemy on bottom rail y = 248
  let redX = 215;
  let redDir = 1;
  const RED_SPEED = 94;
  const RED_HALF = 14;

  let solved = false;
  let solveAnim = 0;
  let respawnPause = 0;
  let onSolveCb = null;

  const keys = { up: false, down: false, left: false, right: false };
  let lastKeyAxis = "x";
  let pointerWaypoints = [];
  let isDragging = false;

  function getTheme() {
    return document.documentElement.getAttribute("data-theme") === "dusk" ? THEMES.dusk : THEMES.dawn;
  }

  function stepSpring(sp, target, dt, stiffness = 170, damping = 16) {
    const force = (target - sp.pos) * stiffness;
    sp.vel = (sp.vel + force * dt) * Math.exp(-damping * dt);
    sp.pos += sp.vel * dt;
    if (Math.abs(target - sp.pos) < 0.001 && Math.abs(sp.vel) < 0.001) {
      sp.pos = target;
      sp.vel = 0;
    }
  }

  function headPos() {
    const e = EDGE_MAP[pEdge];
    const A = NODES[e.a], B = NODES[e.b];
    return { x: A.x + (B.x - A.x) * pT, y: A.y + (B.y - A.y) * pT };
  }

  function currentRibbonLen() {
    return BASE_RIBBON + (pSpeed / PLAYER_MAX_SPEED) * MAX_STRETCH;
  }

  function isEdgePassable(edge) {
    if (edge.kind === "blueBridge") return blueState === 0;
    if (edge.kind === "blueGate") return blueState === 1;
    if (edge.kind === "greenGate") return greenOpen;
    return true;
  }

  function canEnterNode(fromEdgeId, nodeId, toEdge) {
    if (!isEdgePassable(toEdge)) return false;
    if (nodeId === "lowGate" && blueState === 0) {
      if (fromEdgeId === "eLowL" || toEdge.id === "eLowL") return false;
    }
    return true;
  }

  function initTrailAtStart() {
    const pos = headPos();
    const tailX = Math.max(NODES.start.x, pos.x - BASE_RIBBON);
    pTrail = [
      { x: tailX, y: pos.y },
      { x: (tailX + pos.x) * 0.5, y: pos.y },
      { x: pos.x, y: pos.y },
    ];
  }

  function trimTrailTo(targetLen) {
    let total = 0;
    for (let i = pTrail.length - 1; i > 0; i--) {
      const seg = Math.hypot(pTrail[i].x - pTrail[i - 1].x, pTrail[i].y - pTrail[i - 1].y);
      if (total + seg >= targetLen) {
        const keep = targetLen - total;
        const ratio = seg > 0.0001 ? keep / seg : 0;
        pTrail[i - 1] = {
          x: pTrail[i].x + (pTrail[i - 1].x - pTrail[i].x) * ratio,
          y: pTrail[i].y + (pTrail[i - 1].y - pTrail[i].y) * ratio,
        };
        pTrail = pTrail.slice(i - 1);
        return;
      }
      total += seg;
    }
  }

  function pushTrailPoint(x, y) {
    const last = pTrail[pTrail.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.35) {
      pTrail.push({ x, y });
      wakePts.push({ x, y, life: 1 });
      if (wakePts.length > 48) wakePts.shift();
    }
    trimTrailTo(currentRibbonLen());
  }

  function edgesAtNode(nodeId) {
    return EDGES.filter((e) => e.a === nodeId || e.b === nodeId);
  }

  function edgeDirFromNode(edge, nodeId) {
    return edge.a === nodeId ? { dx: edge.dx, dy: edge.dy } : { dx: -edge.dx, dy: -edge.dy };
  }

  function setFeedback(fb) {
    const f = document.getElementById("linelightFeedback");
    if (f && fb) f.textContent = fb;
  }

  function spawnSparks(x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 45 + Math.random() * 95;
      sparks.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        life: 1,
        r: 1.4 + Math.random() * 1.8,
      });
    }
  }

  function advancePlayer(dirX, dirY, dt, preferTurnAxis = false) {
    const e = EDGE_MAP[pEdge];
    const dot = dirX * e.dx + dirY * e.dy;

    const distToA = pT * e.len;
    const distToB = (1 - pT) * e.len;

    const hasPerpTurnAt = (nodeId, tx, ty) =>
      edgesAtNode(nodeId).some((cand) => {
        if (cand.id === e.id || !canEnterNode(e.id, nodeId, cand)) return false;
        const d = edgeDirFromNode(cand, nodeId);
        return d.dx * tx + d.dy * ty > 0.45;
      });

    let moveSign = 0;
    const isHoriz = Math.abs(e.dx) > 0.5;
    const perpX = isHoriz ? 0 : Math.sign(dirX);
    const perpY = isHoriz ? Math.sign(dirY) : 0;
    const wantsPerp = Math.abs(perpX) + Math.abs(perpY) > 0;

    if (wantsPerp && (Math.abs(dot) < 0.2 || preferTurnAxis)) {
      if (distToA <= CORNER_ASSIST_PX && hasPerpTurnAt(e.a, perpX, perpY)) moveSign = -1;
      else if (distToB <= CORNER_ASSIST_PX && hasPerpTurnAt(e.b, perpX, perpY)) moveSign = 1;
    }

    if (moveSign === 0) {
      if (Math.abs(dot) > 0.12) moveSign = dot > 0 ? 1 : -1;
      else {
        pSpeed *= Math.exp(-16 * dt);
        return false;
      }
    }

    pSpeed = Math.min(PLAYER_MAX_SPEED, pSpeed + 2200 * dt);
    let remaining = pSpeed * dt;

    while (remaining > 0.01) {
      const curE = EDGE_MAP[pEdge];
      const nextT = pT + (moveSign * remaining) / curE.len;

      if (nextT >= 0 && nextT <= 1) {
        pT = nextT;
        const pos = headPos();
        pushTrailPoint(pos.x, pos.y);
        remaining = 0;
      } else {
        const hitNode = nextT < 0 ? curE.a : curE.b;
        const used = (nextT < 0 ? pT : 1 - pT) * curE.len;
        pT = nextT < 0 ? 0 : 1;
        const jPos = headPos();
        pushTrailPoint(jPos.x, jPos.y);
        remaining -= used;

        let bestEdge = null;
        let bestScore = 0.2;
        for (const cand of edgesAtNode(hitNode)) {
          if (cand.id === curE.id || !canEnterNode(curE.id, hitNode, cand)) continue;
          const cd = edgeDirFromNode(cand, hitNode);
          let sc = cd.dx * dirX + cd.dy * dirY;
          if (preferTurnAxis) {
            if (lastKeyAxis === "y" && Math.abs(cd.dy) > 0.5 && cd.dy * dirY > 0) sc += 0.35;
            if (lastKeyAxis === "x" && Math.abs(cd.dx) > 0.5 && cd.dx * dirX > 0) sc += 0.35;
          }
          if (sc > bestScore) {
            bestScore = sc;
            bestEdge = cand;
          }
        }

        if (bestEdge) {
          pEdge = bestEdge.id;
          pT = bestEdge.a === hitNode ? 0 : 1;
          moveSign = bestEdge.a === hitNode ? 1 : -1;
        } else {
          pSpeed = 0;
          remaining = 0;
        }
      }
    }
    return true;
  }

  function computePointerWaypoints(tx, ty) {
    const passable = EDGES.filter(isEdgePassable);
    let bestProj = null;
    let bestD = Infinity;
    for (const e of passable) {
      const A = NODES[e.a], B = NODES[e.b];
      let t = ((tx - A.x) * (B.x - A.x) + (ty - A.y) * (B.y - A.y)) / (e.len * e.len);
      t = Math.max(0, Math.min(1, t));
      const px = A.x + (B.x - A.x) * t;
      const py = A.y + (B.y - A.y) * t;
      const d = Math.hypot(tx - px, ty - py);
      if (d < bestD) {
        bestD = d;
        bestProj = { edgeId: e.id, t, x: px, y: py };
      }
    }
    if (!bestProj) return [];
    if (bestProj.edgeId === pEdge) return [{ edgeId: pEdge, t: bestProj.t, x: bestProj.x, y: bestProj.y }];

    const adj = {};
    const link = (u, v, w) => {
      (adj[u] = adj[u] || []).push({ to: v, w });
      (adj[v] = adj[v] || []).push({ to: u, w });
    };
    for (const e of passable) link(e.a, e.b, e.len);

    const curE = EDGE_MAP[pEdge];
    link("__S", curE.a, pT * curE.len);
    link("__S", curE.b, (1 - pT) * curE.len);

    const endE = EDGE_MAP[bestProj.edgeId];
    link("__E", endE.a, bestProj.t * endE.len);
    link("__E", endE.b, (1 - bestProj.t) * endE.len);

    const distMap = { __S: 0 };
    const prev = {};
    const seen = new Set();
    const q = ["__S"];
    while (q.length) {
      q.sort((a, b) => (distMap[a] ?? Infinity) - (distMap[b] ?? Infinity));
      const u = q.shift();
      if (seen.has(u)) continue;
      seen.add(u);
      if (u === "__E") break;
      for (const nb of adj[u] || []) {
        const nd = distMap[u] + nb.w;
        if (nd < (distMap[nb.to] ?? Infinity)) {
          distMap[nb.to] = nd;
          prev[nb.to] = u;
          q.push(nb.to);
        }
      }
    }

    if (distMap["__E"] === undefined) return [];
    const seq = [];
    let cur = "__E";
    while (cur && cur !== "__S") {
      seq.push(cur);
      cur = prev[cur];
    }
    seq.reverse();

    return seq.map((nid) =>
      nid === "__E"
        ? { edgeId: bestProj.edgeId, t: bestProj.t, x: bestProj.x, y: bestProj.y }
        : { nodeId: nid, x: NODES[nid].x, y: NODES[nid].y }
    );
  }

  function stepPointerWaypoints(dt) {
    if (!pointerWaypoints.length) {
      pSpeed *= Math.exp(-16 * dt);
      trimTrailTo(currentRibbonLen());
      return;
    }
    const wp = pointerWaypoints[0];
    const hp = headPos();
    const dx = wp.x - hp.x;
    const dy = wp.y - hp.y;
    const d = Math.hypot(dx, dy);
    if (d < 3.4) {
      pointerWaypoints.shift();
      return;
    }
    const moved = advancePlayer(dx / d, dy / d, dt, false);
    if (!moved) pointerWaypoints = [];
  }

  function toggleBlueSwitch() {
    blueState = blueState === 0 ? 1 : 0;
    switchPop = 1;
    window.ChimeAudio.linelightSwitch(blueState === 1);
    const th = getTheme();
    spawnSparks(NODES.swMid.x, NODES.swMid.y, th.blueCore, 10);

    if (blueState === 0 && Math.abs(redX - NODES.lowGate.x) < RED_HALF + 10) {
      redX = redX >= NODES.lowGate.x - 10 ? NODES.lowGate.x + RED_HALF + 6 : NODES.lowGate.x - RED_HALF - 6;
    }
  }

  function triggerDissolve() {
    const pos = headPos();
    const th = getTheme();
    spawnSparks(pos.x, pos.y, th.redCore, 18);
    spawnSparks(pos.x, pos.y, "#ffffff", 10);
    respawnPause = 0.28;
    pEdge = "eEntry";
    pT = 0.42;
    pSpeed = 0;
    pointerWaypoints = [];
    wakePts = [];
    initTrailAtStart();
    window.ChimeAudio.softError();
  }

  function update(dt) {
    for (const d of DUST) d.x = (d.x + d.vx * dt) % W;
    for (let i = wakePts.length - 1; i >= 0; i--) {
      wakePts[i].life -= dt * 2.1;
      if (wakePts[i].life <= 0) wakePts.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-3.8 * dt);
      s.vy *= Math.exp(-3.8 * dt);
      s.life -= dt * 1.9;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    stepSpring(blueSpring, blueState === 1 ? 1 : 0, dt, 180, 14);
    stepSpring(greenSpring, greenOpen ? 1 : 0, dt, 210, 16);
    if (switchPop > 0) switchPop = Math.max(0, switchPop - dt * 2.5);
    if (respawnPause > 0) respawnPause = Math.max(0, respawnPause - dt);
    if (solved && solveAnim < 1) solveAnim = Math.min(1, solveAnim + dt * 1.2);

    // Red patrol
    const minLeft = NODES.redL.x + RED_HALF + 3;
    const maxRight = NODES.padR.x - RED_HALF - 3;
    const gateLeftLimit = NODES.lowGate.x - RED_HALF - 5;
    const gateRightLimit = NODES.lowGate.x + RED_HALF + 5;

    if (!solved) {
      redX += redDir * RED_SPEED * dt;
      if (blueState === 0) {
        if (redX < NODES.lowGate.x) {
          if (redX <= minLeft) { redX = minLeft; redDir = 1; }
          if (redX >= gateLeftLimit) { redX = gateLeftLimit; redDir = -1; }
        } else {
          if (redX <= gateRightLimit) { redX = gateRightLimit; redDir = 1; }
          if (redX >= maxRight) { redX = maxRight; redDir = -1; }
        }
      } else {
        if (redX <= minLeft) { redX = minLeft; redDir = 1; }
        if (redX >= maxRight) { redX = maxRight; redDir = -1; }
      }
    }

    if (!solved && respawnPause <= 0) {
      const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        pointerWaypoints = [];
        const len = Math.hypot(kx, ky);
        advancePlayer(kx / len, ky / len, dt, true);
      } else {
        stepPointerWaypoints(dt);
      }

      const hp = headPos();

      const dSw = Math.hypot(hp.x - NODES.swMid.x, hp.y - NODES.swMid.y);
      if (dSw < 12 && switchArmed) {
        switchArmed = false;
        toggleBlueSwitch();
      } else if (dSw > 24) {
        switchArmed = true;
      }

      // Authentic compact Green Pressure Bracket [400..438] (same scale as official 3-pietCjA / 4-IcCy0D6!)
      const redOnPad = redX + RED_HALF > 400 && redX - RED_HALF < 438;
      const playerOnPad = pTrail.some((pt) => Math.abs(pt.y - 248) < 4 && pt.x >= 398 && pt.x <= 440);
      const nextGreen = redOnPad || playerOnPad;
      if (nextGreen !== greenOpen) {
        greenOpen = nextGreen;
        if (greenOpen && !redOnPad && playerOnPad) window.ChimeAudio.tap(6);
      }

      const hitRed = pTrail.some((pt) => Math.abs(pt.y - 248) < 5 && Math.abs(pt.x - redX) < RED_HALF + 3);
      if (hitRed) triggerDissolve();

      if (Math.hypot(hp.x - NODES.goal.x, hp.y - NODES.goal.y) < 12) {
        solved = true;
        pEdge = "eGoal";
        pT = 1;
        pointerWaypoints = [];
        spawnSparks(NODES.goal.x, NODES.goal.y, getTheme().goldCore, 24);
        setFeedback("✦ 已通关");
        if (onSolveCb) onSolveCb();
      }
    }
  }

  // Draw crisp 1.5px hairline path with authentic Linelight 45° chamfered corners!
  function drawChamferedSegment(ax, ay, bx, by, style, width = 1.5, dash = null) {
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.restore();
  }

  // Draw authentic Linelight Double-Cap Dumbbell Toggle Switch (◓─◒ from official screenshot!)
  function drawLinelightSwitch(x, y, color, glow, pop) {
    ctx.save();
    ctx.translate(x, y);
    const spread = 6.5 + pop * 3.5;

    if (pop > 0.01) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = pop * 0.65;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 10 + (1 - pop) * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = color;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 10 + pop * 8;
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";

    // Vertical connecting stem across the track
    ctx.beginPath();
    ctx.moveTo(0, -spread);
    ctx.lineTo(0, spread);
    ctx.stroke();

    // Top dome cap (convex upward)
    ctx.beginPath();
    ctx.arc(0, -spread, 3.8, Math.PI, 0, false);
    ctx.closePath();
    ctx.stroke();

    // Bottom dome cap (convex downward)
    ctx.beginPath();
    ctx.arc(0, spread, 3.8, 0, Math.PI, false);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }

  // Draw authentic Linelight Double-Bar Pressure Patch (═ from 4-IcCy0D6.jpg!)
  function drawPressurePatch(x1, x2, y, activeFrac, th) {
    ctx.save();
    const cx = (x1 + x2) / 2;
    const len = x2 - x1;

    // Big soft emerald bloom halo when energized!
    if (activeFrac > 0.02) {
      const halo = ctx.createRadialGradient(cx, y, 4, cx, y, 64);
      halo.addColorStop(0, th.greenGlow);
      halo.addColorStop(1, "rgba(71, 227, 123, 0)");
      ctx.globalAlpha = activeFrac * 0.58;
      ctx.fillStyle = halo;
      ctx.fillRect(cx - 68, y - 68, 136, 136);
      ctx.globalAlpha = 1;
    }

    // Hollow double neon bars flanking track -> fills solid neon bright when pressed!
    ctx.shadowColor = th.greenGlow;
    ctx.shadowBlur = 6 + activeFrac * 12;
    ctx.strokeStyle = activeFrac > 0.5 ? th.greenCore : th.green;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x1, y - 4.2);
    ctx.lineTo(x2, y - 4.2);
    ctx.moveTo(x1, y + 4.2);
    ctx.lineTo(x2, y + 4.2);
    ctx.stroke();

    if (activeFrac > 0.04) {
      ctx.fillStyle = th.greenCore;
      ctx.globalAlpha = activeFrac * 0.9;
      ctx.fillRect(x1, y - 3.6, len, 7.2);
    }
    ctx.restore();
  }

  // Draw authentic Linelight Vertical Rectangle Lock Gate with Lit Inner Pip (collapses cleanly into the line when open!)
  function drawPipLockGate(x, y, openFrac, th) {
    ctx.save();
    ctx.translate(x, y);
    // Pip lights up during 0..0.35, then rectangle cleanly collapses vertically flat onto the track (0.25..1)!
    const collapse = Math.max(0, (openFrac - 0.2) / 0.8);
    const scaleY = Math.max(0.02, 1 - collapse);
    const alpha = Math.max(0, 1 - collapse * 0.95);
    if (alpha <= 0.02) {
      ctx.restore();
      return;
    }

    ctx.globalAlpha = alpha;
    ctx.scale(1 + collapse * 0.35, scaleY);
    ctx.shadowColor = th.greenGlow;
    ctx.shadowBlur = 8 + openFrac * 14;

    // Dark-emerald filled rectangle with crisp neon-green border (verbatim from 3-pietCjA.jpg & 4-IcCy0D6.jpg!)
    ctx.fillStyle = openFrac > 0.2 ? "rgba(71, 227, 123, 0.36)" : "rgba(38, 128, 72, 0.32)";
    ctx.strokeStyle = openFrac > 0.25 ? th.greenCore : th.green;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-6, -18, 12, 36);
    ctx.strokeRect(-6, -18, 12, 36);

    // Inner glowing square pip
    ctx.fillStyle = openFrac > 0.15 ? th.greenCore : "rgba(71, 227, 123, 0.28)";
    ctx.fillRect(-2.6, -2.8, 5.2, 5.6);
    ctx.restore();
  }

  function drawStarRibbon(pts, coreColor, haloColor, coreW, auraColor, auraEnd = "rgba(255,255,255,0)") {
    if (pts.length < 2) return;
    const head = pts[pts.length - 1];

    // Huge dreamy ambient radial light cone around Dash / Red (Linelight's iconic atmosphere!)
    if (auraColor) {
      const rad = ctx.createRadialGradient(head.x, head.y, 2, head.x, head.y, 82);
      rad.addColorStop(0, auraColor);
      rad.addColorStop(1, auraEnd);
      ctx.fillStyle = rad;
      ctx.fillRect(head.x - 86, head.y - 86, 172, 172);
    }

    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    };

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = haloColor;
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = coreW * 3.4;
    trace();

    ctx.globalAlpha = 0.58;
    ctx.lineWidth = coreW * 1.85;
    ctx.shadowColor = haloColor;
    ctx.shadowBlur = 14;
    trace();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = coreW;
    ctx.shadowBlur = 9;
    trace();
    ctx.restore();
  }

  function render(ts) {
    if (!ctx) return;
    const th = getTheme();
    const pulse = 0.5 + 0.5 * Math.sin(ts * 0.0036);

    // 1. Atmospheric background + subtle edge vignette
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, th.bg0);
    bg.addColorStop(0.5, th.bg1);
    bg.addColorStop(1, th.bg2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const vig = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, W * 0.65);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, th.vignette);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Drifting ambient dust
    for (const d of DUST) {
      const a = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(ts * 0.0017 + d.phase));
      ctx.fillStyle = `${th.dust}${a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Ultra-delicate 1.5px Hairline Tracks (with 45° chamfered corner flair!)
    const trackColor = solved ? th.trackLit : th.track;
    // Left entry & subtle chamfered lead-in
    drawChamferedSegment(NODES.start.x, 148, NODES.jL.x, 148, trackColor, 1.5);
    // Upper switch branch with crisp 45° bevel at swCorner
    ctx.save();
    ctx.strokeStyle = trackColor;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(NODES.jL.x, NODES.jL.y);
    ctx.lineTo(NODES.swCorner.x, NODES.swCorner.y + 8);
    ctx.lineTo(NODES.swCorner.x + 8, NODES.swCorner.y);
    ctx.lineTo(NODES.swTip.x, NODES.swTip.y);
    ctx.stroke();
    ctx.restore();

    // Right spine & lower rail
    drawChamferedSegment(NODES.jR.x, 148, NODES.goal.x, 148, trackColor, 1.5);
    drawChamferedSegment(NODES.jR.x, 148, NODES.jLow.x, 248, trackColor, 1.5);
    drawChamferedSegment(NODES.redL.x, 248, NODES.padR.x, 248, trackColor, 1.5);

    // Subtle start dot & end dots (separate subpath per dot!)
    ctx.fillStyle = trackColor;
    for (const [dx, dy, dr] of [
      [NODES.start.x, 148, 2.2],
      [NODES.swTip.x, 68, 2],
      [NODES.redL.x, 248, 2],
      [NODES.padR.x, 248, 2],
    ]) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Physically-Translating Blue Sliding Bridge (authentic Linelight parallel shift!)
    const bridgeY = 148 + blueSpring.pos * 30; // smoothly glides down 30px to standby slot!
    // Dashed ghost tracks in both slots (exactly like 2-UJWnjZw.jpg!)
    drawChamferedSegment(NODES.jL.x + 4, 148, NODES.jR.x - 4, 148, th.ghost, 1.25, [4, 6]);
    drawChamferedSegment(NODES.jL.x + 4, 178, NODES.jR.x - 4, 178, th.ghost, 1.25, [4, 6]);

    ctx.save();
    ctx.shadowColor = th.blueGlow;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = th.blueCore;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(NODES.jL.x + 2, bridgeY);
    ctx.lineTo(NODES.jR.x - 2, bridgeY);
    ctx.stroke();
    ctx.restore();

    // 4. Lower Blue Sliding Gate Bar (slides smoothly downward out of track in State B!)
    const gateY = 248 + blueSpring.pos * 28;
    ctx.save();
    ctx.globalAlpha = Math.max(0.22, 1 - blueSpring.pos * 0.65);
    ctx.shadowColor = th.blueGlow;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = th.blueCore;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(NODES.lowGate.x, gateY - 11);
    ctx.lineTo(NODES.lowGate.x, gateY + 11);
    ctx.stroke();
    ctx.restore();

    // 5. White-Only Boundary Thick Dash on Vertical Drop
    drawChamferedSegment(425, 191, 425, 204, th.notch, 4.2);

    // 6. Authentic Dumbbell Blue Switch (◓─◒)
    drawLinelightSwitch(NODES.swMid.x, NODES.swMid.y, th.blueCore, th.blueGlow, switchPop);

    // 7. Authentic Compact Emerald Double-Bar Pressure Patch (═) & Vertical Pip Lock Gate
    drawPressurePatch(400, 438, 248, Math.max(0, Math.min(1, greenSpring.pos)), th);
    drawPipLockGate(NODES.gateNode.x, NODES.gateNode.y, Math.max(0, Math.min(1, greenSpring.pos)), th);

    // 8. Fading Luminous Phosphor Wake along visited track
    for (const wp of wakePts) {
      ctx.fillStyle = `${th.wake}${wp.life * 0.25})`;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 9. Authentic Golden Glowing Diamond Goal (◆ from official screenshot!)
    ctx.save();
    ctx.translate(NODES.goal.x, NODES.goal.y);
    const gHalo = ctx.createRadialGradient(0, 0, 2, 0, 0, 34 + pulse * 5);
    gHalo.addColorStop(0, th.goldGlow);
    gHalo.addColorStop(1, "rgba(255, 201, 66, 0)");
    ctx.fillStyle = gHalo;
    ctx.fillRect(-42, -42, 84, 84);

    ctx.shadowColor = th.goldGlow;
    ctx.shadowBlur = 14;
    ctx.fillStyle = th.goldCore;
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(8.5, 0);
    ctx.lineTo(0, 8.5);
    ctx.lineTo(-8.5, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = th.goldCenter;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 10. Red Enemy Light
    drawStarRibbon(
      [{ x: redX - RED_HALF, y: 248 }, { x: redX + RED_HALF, y: 248 }],
      th.redCore,
      th.redGlow,
      3.8,
      "rgba(255, 68, 76, 0.16)",
      "rgba(255, 68, 76, 0)"
    );

    // 11. Player Dash (Short Intense Star Ribbon + Huge Soft Lantern Halo!)
    if (respawnPause <= 0.12) {
      drawStarRibbon(pTrail, th.playerCore, th.playerHalo, 3.8, th.playerAura, "rgba(140, 220, 240, 0)");
    }

    // 12. Starlight Sparks (on toggle, dissolve, victory)
    for (const s of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (solved && solveAnim < 1) {
      ctx.save();
      ctx.strokeStyle = th.goldCore;
      ctx.globalAlpha = (1 - solveAnim) * 0.85;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(NODES.goal.x, NODES.goal.y, 12 + solveAnim * 135, 0, Math.PI * 2);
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

  function canvasPoint(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * W,
      y: ((evt.clientY - rect.top) / rect.height) * H,
    };
  }

  function reset() {
    blueState = 0;
    blueSpring = { pos: 0, vel: 0 };
    greenOpen = false;
    greenSpring = { pos: 0, vel: 0 };
    switchArmed = true;
    pEdge = "eEntry";
    pT = 0.42;
    pSpeed = 0;
    redX = 215;
    redDir = 1;
    solved = false;
    solveAnim = 0;
    pointerWaypoints = [];
    wakePts = [];
    initTrailAtStart();
    setFeedback("方向键 / WASD 或直接点击拖曳轨道");
  }

  function forceSolveVisual() {
    blueState = 0;
    blueSpring = { pos: 0, vel: 0 };
    redX = 419;
    greenOpen = true;
    greenSpring = { pos: 1, vel: 0 };
    pEdge = "eGoal";
    pT = 1;
    solved = true;
    solveAnim = 1;
    pointerWaypoints = [];
    pTrail = [
      { x: NODES.goal.x - BASE_RIBBON, y: NODES.goal.y },
      { x: NODES.goal.x, y: NODES.goal.y },
    ];
    setFeedback("✦ 已通关");
  }

  return {
    init(onSolve, alreadyUnlocked) {
      onSolveCb = onSolve;
      canvas = document.getElementById("linelightCanvas");
      if (!canvas) return;
      ctx = canvas.getContext("2d");

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      initTrailAtStart();
      if (alreadyUnlocked) forceSolveVisual();

      canvas.addEventListener("pointerdown", (e) => {
        if (solved) return;
        isDragging = true;
        canvas.focus();
        const pt = canvasPoint(e);
        pointerWaypoints = computePointerWaypoints(pt.x, pt.y);
      });
      canvas.addEventListener("pointermove", (e) => {
        if (!isDragging || solved) return;
        const pt = canvasPoint(e);
        pointerWaypoints = computePointerWaypoints(pt.x, pt.y);
      });
      window.addEventListener("pointerup", () => {
        isDragging = false;
      });

      const keyDir = (k) => {
        if (k === "ArrowUp" || k === "w" || k === "W") return "up";
        if (k === "ArrowDown" || k === "s" || k === "S") return "down";
        if (k === "ArrowLeft" || k === "a" || k === "A") return "left";
        if (k === "ArrowRight" || k === "d" || k === "D") return "right";
        return null;
      };

      window.addEventListener("keydown", (e) => {
        const d = keyDir(e.key);
        if (!d) return;
        const sec = document.getElementById("monument-3");
        const r = sec ? sec.getBoundingClientRect() : null;
        const visible = r && r.top < window.innerHeight * 0.85 && r.bottom > 80;
        if (document.activeElement === canvas || visible) {
          if (e.key.startsWith("Arrow")) e.preventDefault();
          keys[d] = true;
          lastKeyAxis = d === "up" || d === "down" ? "y" : "x";
        }
      });
      window.addEventListener("keyup", (e) => {
        const d = keyDir(e.key);
        if (d) keys[d] = false;
      });

      document.querySelectorAll(".dpad-btn").forEach((btn) => {
        const d = btn.dataset.dir;
        btn.addEventListener("pointerdown", (e) => { e.preventDefault(); keys[d] = true; lastKeyAxis = d === "up" || d === "down" ? "y" : "x"; });
        btn.addEventListener("pointerup", () => { keys[d] = false; });
        btn.addEventListener("pointerleave", () => { keys[d] = false; });
      });

      document.getElementById("linelightHint")?.addEventListener("click", () => {
        if (redX > NODES.lowGate.x && blueState === 0) {
          setFeedback("提示：红光已被关在绿色感应区里，直接穿过右方绿门即可通关。");
        } else if (blueState === 1) {
          setFeedback("提示：等红光滑进右侧绿色双线感应区，立刻向左回踩蓝色哑铃开关关门困住它。");
        } else {
          setFeedback("提示：先滑过上方蓝色哑铃开关放红光进入右侧绿色感应区，再回踩开关把红光关在里面替你按住门。");
        }
        window.ChimeAudio.tap(5);
      });

      document.getElementById("linelightReset")?.addEventListener("click", reset);

      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    forceSolveVisual,
    reset,
    _getState: () => ({ pEdge, pT, blueState, redX, greenOpen, solved }),
    _clickCanvas(nx, ny) {
      pointerWaypoints = computePointerWaypoints(nx, ny);
    },
  };
})();
