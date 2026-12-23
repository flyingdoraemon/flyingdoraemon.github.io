/**
 * 碑 III · Linelight 极简光轨协作解谜（深浅双主题自适应 + Frame-0 光带显示 + 丝滑操控手感）
 */
window.LinelightPuzzle = (function () {
  const W = 760;
  const H = 320;
  const RIBBON_LEN = 40;
  const PLAYER_MAX_SPEED = 235;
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
    redL:     { x: 135, y: 246 },
    lowGate:  { x: 338, y: 246 },
    jLow:     { x: 425, y: 246 },
    padR:     { x: 525, y: 246 },
  };

  const EDGES = [
    { id: "eEntry",      a: "start",    b: "jL" },
    { id: "eUp",         a: "jL",       b: "swCorner" },
    { id: "eSw1",        a: "swCorner", b: "swMid" },
    { id: "eSw2",        a: "swMid",    b: "swTip" },
    { id: "eBlueBridge", a: "jL",       b: "jR",       kind: "blueBridge" },
    { id: "eToAmber",    a: "jR",       b: "gateNode" },
    { id: "eGoal",       a: "gateNode", b: "goal",     kind: "amberGate" },
    { id: "eDrop",       a: "jR",       b: "jLow",     kind: "whiteOnly" },
    { id: "eLowL",       a: "redL",     b: "lowGate",  kind: "blueGate" },
    { id: "eLowM",       a: "lowGate",  b: "jLow",     kind: "amberPad" },
    { id: "eLowR",       a: "jLow",     b: "padR",     kind: "amberPad" },
  ];

  const EDGE_MAP = Object.fromEntries(EDGES.map((e) => [e.id, e]));
  for (const e of EDGES) {
    const A = NODES[e.a], B = NODES[e.b];
    e.len = Math.hypot(B.x - A.x, B.y - A.y);
    e.dx = (B.x - A.x) / e.len;
    e.dy = (B.y - A.y) / e.len;
  }

  const THEMES = {
    dawn: {
      bg0: "#f5eee3",
      bg1: "#ece5da",
      bg2: "#e4ecea",
      aura: "rgba(92, 165, 175, 0.16)",
      dust: "rgba(110, 122, 138, ",
      track: "rgba(74, 88, 108, 0.28)",
      trackSolved: "rgba(74, 150, 156, 0.52)",
      blue: "#2286c7",
      blueLight: "#49a8e3",
      blueWire: "rgba(34, 134, 199, 0.34)",
      blueSwitchFillOff: "#f5eee3",
      amber: "#d4881c",
      amberGlow: "#e8a53a",
      amberWireOff: "rgba(212, 136, 28, 0.3)",
      amberWireOn: "rgba(212, 136, 28, 0.72)",
      amberPadFillOff: "rgba(212, 136, 28, 0.08)",
      amberPadFillOn: "rgba(232, 165, 58, 0.22)",
      amberPipOff: "rgba(212, 136, 28, 0.4)",
      amberPipOn: "#ffffff",
      notch: "rgba(74, 88, 108, 0.46)",
      redCore: "#e04848",
      redGlow: "rgba(224, 72, 72, 0.65)",
      playerCore: "#ffffff",
      playerHalo: "#2f899c",
      playerHaloAlpha: 0.42,
      goalStroke: "#d4881c",
      goalFill: "rgba(232, 165, 58, 0.22)",
      goalCore: "#d4881c",
    },
    dusk: {
      bg0: "#131426",
      bg1: "#1c1f38",
      bg2: "#121728",
      aura: "rgba(130, 210, 255, 0.12)",
      dust: "rgba(210, 225, 255, ",
      track: "rgba(182, 202, 234, 0.30)",
      trackSolved: "rgba(155, 232, 255, 0.55)",
      blue: "#5ccbff",
      blueLight: "#7ad8ff",
      blueWire: "rgba(92, 203, 255, 0.28)",
      blueSwitchFillOff: "#181d33",
      amber: "#f7c45f",
      amberGlow: "#ffd77a",
      amberWireOff: "rgba(247, 196, 95, 0.25)",
      amberWireOn: "rgba(247, 196, 95, 0.68)",
      amberPadFillOff: "rgba(247, 196, 95, 0.05)",
      amberPadFillOn: "rgba(247, 196, 95, 0.18)",
      amberPipOff: "rgba(247, 196, 95, 0.35)",
      amberPipOn: "#fff3c2",
      notch: "rgba(218, 228, 245, 0.42)",
      redCore: "#ff948e",
      redGlow: "#ff4757",
      playerCore: "#ffffff",
      playerHalo: "#8ce4ff",
      playerHaloAlpha: 0.24,
      goalStroke: "#ffe38c",
      goalFill: "rgba(255, 227, 140, 0.28)",
      goalCore: "#ffffff",
    },
  };

  const DUST = Array.from({ length: 24 }, (_, i) => ({
    x: (i * 97 + 41) % W,
    y: (i * 61 + 29) % H,
    r: 0.9 + (i % 3) * 0.55,
    vx: 4 + (i % 4) * 2.2,
    phase: i * 0.7,
  }));

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTs = 0;

  let blueState = 0;
  let blueAnim = 0;
  let amberOpen = false;
  let amberAnim = 0;
  let switchArmed = true;
  let switchPulse = 0;

  // Player starts clearly visible as a full 40px luminous ribbon on Frame 0!
  let pEdge = "eEntry";
  let pT = 0.42;
  let pSpeed = 0;
  let pTrail = [];

  let redX = 215;
  let redDir = 1;
  const RED_SPEED = 96;
  const RED_HALF = 19;

  let solved = false;
  let solveAnim = 0;
  let dissolveAnim = 0;
  let dissolvePos = { x: 118, y: 148 };
  let onSolveCb = null;

  const keys = { up: false, down: false, left: false, right: false };
  let lastKeyAxis = "x"; // gives crisp turn priority when holding 2 keys around a corner!
  let pointerWaypoints = [];
  let isDragging = false;

  function getTheme() {
    return document.documentElement.getAttribute("data-theme") === "dusk" ? THEMES.dusk : THEMES.dawn;
  }

  function headPos() {
    const e = EDGE_MAP[pEdge];
    const A = NODES[e.a], B = NODES[e.b];
    return { x: A.x + (B.x - A.x) * pT, y: A.y + (B.y - A.y) * pT };
  }

  function isEdgePassable(edge) {
    if (edge.kind === "blueBridge") return blueState === 0;
    if (edge.kind === "blueGate") return blueState === 1;
    if (edge.kind === "amberGate") return amberOpen;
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
    const tailX = Math.max(NODES.start.x, pos.x - RIBBON_LEN);
    pTrail = [
      { x: tailX, y: pos.y },
      { x: (tailX + pos.x) * 0.5, y: pos.y },
      { x: pos.x, y: pos.y },
    ];
  }

  function pushTrailPoint(x, y) {
    const last = pTrail[pTrail.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.35) {
      pTrail.push({ x, y });
    }
    let total = 0;
    for (let i = pTrail.length - 1; i > 0; i--) {
      const seg = Math.hypot(pTrail[i].x - pTrail[i - 1].x, pTrail[i].y - pTrail[i - 1].y);
      if (total + seg >= RIBBON_LEN) {
        const keep = RIBBON_LEN - total;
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

    // If holding a perpendicular turn (or diagonal with newly pressed perpendicular key) near a junction,
    // smoothly pull Dash into the junction so corners feel effortless!
    let moveSign = 0;
    const isHoriz = Math.abs(e.dx) > 0.5;
    const perpX = isHoriz ? 0 : Math.sign(dirX);
    const perpY = isHoriz ? Math.sign(dirY) : 0;
    const wantsPerp = Math.abs(perpX) + Math.abs(perpY) > 0;

    if (wantsPerp && (Math.abs(dot) < 0.2 || preferTurnAxis)) {
      if (distToA <= CORNER_ASSIST_PX && hasPerpTurnAt(e.a, perpX, perpY)) {
        moveSign = -1;
      } else if (distToB <= CORNER_ASSIST_PX && hasPerpTurnAt(e.b, perpX, perpY)) {
        moveSign = 1;
      }
    }

    if (moveSign === 0) {
      if (Math.abs(dot) > 0.12) {
        moveSign = dot > 0 ? 1 : -1;
      } else {
        pSpeed *= Math.exp(-18 * dt);
        return false;
      }
    }

    pSpeed = Math.min(PLAYER_MAX_SPEED, pSpeed + 2400 * dt);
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
          // Give slight turn preference to the newly pressed perpendicular axis when holding diagonal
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
      pSpeed *= Math.exp(-18 * dt);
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
    switchPulse = 1;
    window.ChimeAudio.linelightSwitch(blueState === 1);

    if (blueState === 0 && Math.abs(redX - NODES.lowGate.x) < RED_HALF + 10) {
      redX = redX >= NODES.lowGate.x - 10 ? NODES.lowGate.x + RED_HALF + 6 : NODES.lowGate.x - RED_HALF - 6;
    }
  }

  function triggerDissolve() {
    dissolvePos = headPos();
    dissolveAnim = 1;
    pEdge = "eEntry";
    pT = 0.42;
    pSpeed = 0;
    pointerWaypoints = [];
    initTrailAtStart();
    window.ChimeAudio.softError();
  }

  function update(dt) {
    for (const d of DUST) d.x = (d.x + d.vx * dt) % W;

    blueAnim += ((blueState === 1 ? 1 : 0) - blueAnim) * Math.min(1, dt * 8.5);
    amberAnim += ((amberOpen ? 1 : 0) - amberAnim) * Math.min(1, dt * 9.5);
    if (switchPulse > 0) switchPulse = Math.max(0, switchPulse - dt * 2.4);
    if (dissolveAnim > 0) dissolveAnim = Math.max(0, dissolveAnim - dt * 2.2);
    if (solved && solveAnim < 1) solveAnim = Math.min(1, solveAnim + dt * 1.4);

    // Update Red patrol
    const minLeft = NODES.redL.x + RED_HALF + 2;
    const maxRight = NODES.padR.x - RED_HALF - 2;
    const gateLeftLimit = NODES.lowGate.x - RED_HALF - 4;
    const gateRightLimit = NODES.lowGate.x + RED_HALF + 4;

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

    if (!solved) {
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

      const redOnPad = redX + RED_HALF > 350 && redX - RED_HALF < 525;
      const playerOnPad = pTrail.some((pt) => Math.abs(pt.y - 246) < 4 && pt.x >= 348 && pt.x <= 526);
      const nextAmber = redOnPad || playerOnPad;
      if (nextAmber !== amberOpen) {
        amberOpen = nextAmber;
        if (amberOpen && !redOnPad && playerOnPad) window.ChimeAudio.tap(6);
      }

      const hitRed = pTrail.some((pt) => Math.abs(pt.y - 246) < 5 && Math.abs(pt.x - redX) < RED_HALF + 3);
      if (hitRed) triggerDissolve();

      if (Math.hypot(hp.x - NODES.goal.x, hp.y - NODES.goal.y) < 12) {
        solved = true;
        pEdge = "eGoal";
        pT = 1;
        pointerWaypoints = [];
        setFeedback("✦ 已通关");
        if (onSolveCb) onSolveCb();
      }
    }
  }

  function drawPolylineGlow(pts, coreColor, glowColor, coreW, haloAlpha = 0.25) {
    if (pts.length < 2) return;
    const strokePath = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = glowColor;
    ctx.globalAlpha = haloAlpha;
    ctx.lineWidth = coreW * 3.1;
    strokePath();

    ctx.globalAlpha = Math.min(0.85, haloAlpha * 2.1);
    ctx.lineWidth = coreW * 1.75;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 14;
    strokePath();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = coreW;
    ctx.shadowBlur = 8;
    strokePath();
    ctx.restore();
  }

  function render(ts) {
    if (!ctx) return;
    const th = getTheme();
    const pulse = 0.5 + 0.5 * Math.sin(ts * 0.004);
    const hp = headPos();

    // 1. Theme-matched backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, th.bg0);
    bg.addColorStop(0.52, th.bg1);
    bg.addColorStop(1, th.bg2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Soft ambient aura following Dash
    const aura = ctx.createRadialGradient(hp.x, hp.y, 6, hp.x, hp.y, 165);
    aura.addColorStop(0, th.aura);
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    // Drifting ambient dust
    for (const d of DUST) {
      const a = 0.09 + 0.13 * (0.5 + 0.5 * Math.sin(ts * 0.0018 + d.phase));
      ctx.fillStyle = `${th.dust}${a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Faint Color-Coded Circuit Wires
    ctx.save();
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = th.blueWire;
    ctx.beginPath();
    ctx.moveTo(NODES.swMid.x, NODES.swMid.y + 12);
    ctx.lineTo(NODES.swMid.x, 112);
    ctx.lineTo(315, 112);
    ctx.lineTo(315, 148);
    ctx.moveTo(315, 112);
    ctx.lineTo(338, 112);
    ctx.lineTo(338, 246);
    ctx.stroke();

    ctx.strokeStyle = amberOpen ? th.amberWireOn : th.amberWireOff;
    ctx.beginPath();
    ctx.moveTo(525, 246);
    ctx.lineTo(556, 246);
    ctx.lineTo(556, 166);
    ctx.stroke();
    ctx.restore();

    // 3. Track Lines
    for (const e of EDGES) {
      const A = NODES[e.a], B = NODES[e.b];
      ctx.save();
      ctx.lineCap = "round";

      if (e.kind === "blueBridge") {
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = th.blueWire;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.stroke();
        ctx.setLineDash([]);

        const fillFrac = 1 - blueAnim;
        if (fillFrac > 0.02) {
          const mid = (A.x + B.x) / 2;
          const half = ((B.x - A.x) / 2) * fillFrac;
          ctx.shadowColor = th.blue;
          ctx.shadowBlur = 10;
          ctx.strokeStyle = th.blueLight;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(mid - half, A.y);
          ctx.lineTo(mid + half, B.y);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = solved ? th.trackSolved : th.track;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Amber Pressure Zone
    ctx.save();
    ctx.strokeStyle = amberOpen ? th.amberGlow : th.amber;
    ctx.fillStyle = amberOpen ? th.amberPadFillOn : th.amberPadFillOff;
    ctx.lineWidth = 2;
    if (amberOpen) {
      ctx.shadowColor = th.amberGlow;
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.roundRect(352, 236, 174, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 5. White-Only Boundary Notch
    ctx.save();
    ctx.strokeStyle = th.notch;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(425, 192);
    ctx.lineTo(425, 204);
    ctx.stroke();
    ctx.restore();

    // 6. Lower Blue Gate Bar
    ctx.save();
    const gateOpenOffset = blueAnim * 18;
    const gateAlpha = 1 - blueAnim * 0.78;
    ctx.globalAlpha = gateAlpha;
    ctx.strokeStyle = th.blue;
    ctx.fillStyle = th.blueWire;
    ctx.shadowColor = th.blue;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(NODES.lowGate.x - 5, NODES.lowGate.y - 16 - gateOpenOffset, 10, 32, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 7. Amber Lock Gate + Pip
    ctx.save();
    const ambSlide = amberAnim * 20;
    ctx.globalAlpha = 1 - amberAnim * 0.45;
    ctx.strokeStyle = amberOpen ? th.amberGlow : th.amber;
    ctx.fillStyle = amberOpen ? th.amberPadFillOn : th.amberPadFillOff;
    ctx.shadowColor = th.amberGlow;
    ctx.shadowBlur = amberOpen ? 14 : 6;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(NODES.gateNode.x - 11, NODES.gateNode.y - 19 - ambSlide, 22, 38, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = amberOpen ? th.amberPipOn : th.amberPipOff;
    ctx.beginPath();
    ctx.arc(NODES.gateNode.x, NODES.gateNode.y - ambSlide, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 8. Blue Toggle Switch Ring
    ctx.save();
    if (switchPulse > 0) {
      ctx.strokeStyle = th.blue;
      ctx.globalAlpha = switchPulse * 0.75;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(NODES.swMid.x, NODES.swMid.y, 11 + (1 - switchPulse) * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.shadowColor = th.blue;
    ctx.shadowBlur = 12;
    ctx.fillStyle = blueState === 1 ? th.blueLight : th.blueSwitchFillOff;
    ctx.strokeStyle = th.blue;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(NODES.swMid.x, NODES.swMid.y, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 9. Goal Star-Prism
    ctx.save();
    ctx.translate(NODES.goal.x, NODES.goal.y);
    ctx.strokeStyle = th.goalStroke;
    ctx.globalAlpha = 0.25 + pulse * 0.25;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 22 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.rotate(ts * 0.0007);
    ctx.shadowColor = th.amberGlow;
    ctx.shadowBlur = 14;
    ctx.fillStyle = solved ? th.amberGlow : th.goalFill;
    ctx.strokeStyle = th.goalStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(13, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = th.goalCore;
    ctx.beginPath();
    ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 10. Red Patrol Light
    drawPolylineGlow(
      [{ x: redX - RED_HALF, y: 246 }, { x: redX + RED_HALF, y: 246 }],
      th.redCore,
      th.redGlow,
      6,
      0.24
    );

    // 11. Player Dash Ribbon (always crisp & unmistakable in both Dawn and Dusk!)
    drawPolylineGlow(pTrail, th.playerCore, th.playerHalo, 6, th.playerHaloAlpha);

    if (dissolveAnim > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(224, 72, 72, ${dissolveAnim * 0.85})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(dissolvePos.x, dissolvePos.y, 8 + (1 - dissolveAnim) * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (solved && solveAnim < 1) {
      ctx.save();
      ctx.strokeStyle = th.amberGlow;
      ctx.globalAlpha = (1 - solveAnim) * 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(NODES.goal.x, NODES.goal.y, 14 + solveAnim * 120, 0, Math.PI * 2);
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
    blueAnim = 0;
    amberOpen = false;
    amberAnim = 0;
    switchArmed = true;
    pEdge = "eEntry";
    pT = 0.42;
    pSpeed = 0;
    redX = 215;
    redDir = 1;
    solved = false;
    solveAnim = 0;
    pointerWaypoints = [];
    initTrailAtStart();
    setFeedback("方向键 / WASD 或直接点击拖曳轨道");
  }

  function forceSolveVisual() {
    blueState = 0;
    blueAnim = 0;
    redX = 445;
    amberOpen = true;
    amberAnim = 1;
    pEdge = "eGoal";
    pT = 1;
    solved = true;
    solveAnim = 1;
    pointerWaypoints = [];
    pTrail = [
      { x: NODES.goal.x - RIBBON_LEN, y: NODES.goal.y },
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
        btn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          keys[d] = true;
          lastKeyAxis = d === "up" || d === "down" ? "y" : "x";
        });
        btn.addEventListener("pointerup", () => { keys[d] = false; });
        btn.addEventListener("pointerleave", () => { keys[d] = false; });
      });

      document.getElementById("linelightHint")?.addEventListener("click", () => {
        if (redX > NODES.lowGate.x && blueState === 0) {
          setFeedback("提示：红光已经帮你按住琥珀感应区了，直接向右穿过琥珀门抵达终点。");
        } else if (blueState === 1) {
          setFeedback("提示：等下方红光滑进右侧琥珀框里，立刻向左回踩蓝色开关把门关上。");
        } else {
          setFeedback("提示：先向上滑过蓝色开关打开下层蓝门，等红光进右侧琥珀框后再回踩蓝开关把它关进去。");
        }
        window.ChimeAudio.tap(5);
      });

      document.getElementById("linelightReset")?.addEventListener("click", reset);

      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    forceSolveVisual,
    reset,
    _getState: () => ({ pEdge, pT, blueState, redX, amberOpen, solved, trailLen: pTrail.length }),
    _clickCanvas(nx, ny) {
      pointerWaypoints = computePointerWaypoints(nx, ny);
    },
  };
})();
