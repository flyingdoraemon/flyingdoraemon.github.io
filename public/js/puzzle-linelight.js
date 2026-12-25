/**
 * 碑 III · 原版视觉资产 & 弹簧动效还原《Linelight》+ 隐藏向左紫轨彩蛋关卡
 *
 * 1. 主关卡（x: 0..760）：
 *    - 1.5px 极细微光轨道 + 45° 切角折弯 + 原版蓝色哑铃开关（◓─◒）+ 平行滑动蓝桥 + 翡翠绿双线夹槽（═）+ 坍缩绿门
 *    - 通关后**绝不暂停画面**，玩家可继续自由滑动探索！
 * 2. 隐藏向左关卡（x: -760..0）：
 *    - 触发条件：先通关默认主关卡后，当且仅当光点停在主轨最左侧起点（start）时，持续按住 A / ← 超过 0.8 秒 → 起点左侧生长出紫罗兰隐藏通道！
 *    - 左侧高阶关卡逻辑（严格无死锁、无误锁）：
 *      · 品红开关（◓─◒）：仅控制【品红主桥】与下方【品红闸门】——放橙色同步敌进入中段后再关门过桥。
 *      · 天蓝开关（◓─◒）：仅控制【天蓝主桥】与下方【天蓝闸门】——微调脚步等橙光进入左下绿色感应夹槽后回踩关门困敌！
 *      · 左上宽敞金色钥匙回路（独立接在蓝桥左侧节点，不受开关锁门影响！）：躲避红色巡逻敌取得金色钥匙 → 开钥匙孔门 → 过绿门摘取翡翠星（◆）！
 */
window.LinelightPuzzle = (function () {
  const W = 760;
  const H = 320;
  const BASE_RIBBON = 24;
  const MAX_STRETCH = 9;
  const PLAYER_MAX_SPEED = 240;
  const CORNER_ASSIST_PX = 40;

  const NODES = {
    // ---- Main Room (0 .. 760) ----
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

    // ---- Secret Left Room (-760 .. 0) ----
    sEntry:     { x: -52,  y: 148 },
    sJ1:        { x: -152, y: 148 },
    sMagC:      { x: -152, y: 64  },
    sMagSw:     { x: -214, y: 64  },
    sMagTip:    { x: -294, y: 64  },

    sJ2:        { x: -312, y: 148 },
    sBlueC:     { x: -312, y: 64  },
    sBlueSw:    { x: -376, y: 64  },
    sBlueTip:   { x: -456, y: 64  },

    // Clean dedicated spacious Key Loop branching directly UP from sJ3 (NEVER locked out by Blue Switch!)
    sJ3:        { x: -492, y: 148 },
    sKL4:       { x: -492, y: 108 },
    sKL1:       { x: -492, y: 44  },
    sKL2:       { x: -620, y: 44  },
    sKeyNode:   { x: -620, y: 76  },
    sKL3:       { x: -620, y: 108 },

    sKeyGate:   { x: -568, y: 148 },
    sGreenGate: { x: -638, y: 148 },
    sGoal:      { x: -706, y: 148 },

    // Lower isolated Orange Sync Enemy track (y = 252)
    sLowL:      { x: -568, y: 252 },
    sLowBlueG:  { x: -474, y: 252 },
    sLowMagG:   { x: -312, y: 252 },
    sLowR:      { x: -152, y: 252 },
  };

  const EDGES = [
    // Main Room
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

    // Secret Leftward Purple Connector
    { id: "eSecretPortal", a: "sEntry", b: "start", kind: "secretPortal" },

    // Secret Left Room (-760 .. 0)
    { id: "seEntry",    a: "sJ1",        b: "sEntry" },
    { id: "seMagUp",    a: "sJ1",        b: "sMagC" },
    { id: "seMag1",     a: "sMagSw",     b: "sMagC" },
    { id: "seMag2",     a: "sMagTip",    b: "sMagSw" },
    { id: "seMagBr",    a: "sJ2",        b: "sJ1",        kind: "sMagBridge" },

    { id: "seBlueUp",   a: "sJ2",        b: "sBlueC" },
    { id: "seBlue1",    a: "sBlueSw",    b: "sBlueC" },
    { id: "seBlue2",    a: "sBlueTip",   b: "sBlueSw" },
    { id: "seBlueBr",   a: "sJ3",        b: "sJ2",        kind: "sBlueBridge" },

    // Dedicated Golden Key Loop from sJ3 (-492, 148)
    { id: "seKeyNeck",  a: "sKL4",       b: "sJ3" },
    { id: "seLoopR",    a: "sKL1",       b: "sKL4" },
    { id: "seLoopTop",  a: "sKL2",       b: "sKL1" },
    { id: "seLoopL1",   a: "sKL2",       b: "sKeyNode" },
    { id: "seLoopL2",   a: "sKeyNode",   b: "sKL3" },
    { id: "seLoopBot",  a: "sKL3",       b: "sKL4" },

    { id: "seToKeyG",   a: "sKeyGate",   b: "sJ3" },
    { id: "seKeyG",     a: "sGreenGate", b: "sKeyGate",   kind: "sKeyGate" },
    { id: "seGoal",     a: "sGoal",      b: "sGreenGate", kind: "sGreenGate" },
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
      bg0: "#f5efe5",
      bg1: "#ede6dc",
      bg2: "#e3eceb",
      secBg0: "#eae4f2",
      secBg1: "#e6e2ee",
      secBg2: "#dde6ec",
      vignette: "rgba(95, 86, 76, 0.08)",
      dust: "rgba(110, 124, 140, ",
      track: "rgba(72, 86, 104, 0.36)",
      trackLit: "rgba(62, 138, 154, 0.45)",
      ghost: "rgba(56, 142, 204, 0.28)",
      purple: "#8f5cd6",
      purpleGlow: "rgba(143, 92, 214, 0.45)",
      blue: "#2288cc",
      blueCore: "#52b4f2",
      blueGlow: "rgba(34, 136, 204, 0.55)",
      mag: "#c9468c",
      magCore: "#ea78b5",
      magGlow: "rgba(201, 70, 140, 0.52)",
      green: "#2f9f68",
      greenCore: "#49cb89",
      greenGlow: "rgba(47, 159, 104, 0.48)",
      redCore: "#e44c4c",
      redGlow: "rgba(228, 76, 76, 0.58)",
      orangeCore: "#ea8528",
      orangeGlow: "rgba(234, 133, 40, 0.58)",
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
      secBg0: "#141026",
      secBg1: "#1b1634",
      secBg2: "#101728",
      vignette: "rgba(4, 8, 16, 0.48)",
      dust: "rgba(195, 222, 245, ",
      track: "rgba(176, 204, 226, 0.34)",
      trackLit: "rgba(195, 232, 255, 0.62)",
      ghost: "rgba(92, 203, 255, 0.24)",
      purple: "#c08cff",
      purpleGlow: "rgba(182, 122, 255, 0.72)",
      blue: "#50beff",
      blueCore: "#8ce0ff",
      blueGlow: "rgba(80, 190, 255, 0.72)",
      mag: "#f268b3",
      magCore: "#ff9ed4",
      magGlow: "rgba(242, 104, 179, 0.72)",
      green: "#47e37b",
      greenCore: "#9affba",
      greenGlow: "rgba(71, 227, 123, 0.65)",
      redCore: "#ff6b6b",
      redGlow: "rgba(255, 58, 72, 0.85)",
      orangeCore: "#ffa242",
      orangeGlow: "rgba(255, 152, 46, 0.82)",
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

  const DUST = Array.from({ length: 34 }, (_, i) => ({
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

  // Camera smooth pan (0 = Main Room, -760 = Secret Left Room)
  let camX = 0;
  let targetCamX = 0;

  // ---- Main Room State ----
  let blueState = 0;
  let blueSpring = { pos: 0, vel: 0 };
  let greenOpen = false;
  let greenSpring = { pos: 0, vel: 0 };
  let swSide = 0; // -1 = left of swMid, +1 = right of swMid, 0 = off switch rail
  let switchPop = 0;
  let redX = 215;
  let redDir = 1;
  const RED_SPEED = 94;
  const RED_HALF = 14;

  // ---- Hidden Leftward Secret Trigger & State ----
  let secretUnlocked = false;
  let secretGrowT = 0;
  let secretSolved = false;
  let secretSolveAnim = 0;
  let leftWallHoldTime = 0;

  let sMagState = 0;
  let sMagSpring = { pos: 0, vel: 0 };
  let sMagSide = 0;
  let sMagPop = 0;

  let sBlueState = 0;
  let sBlueSpring = { pos: 0, vel: 0 };
  let sBlueSide = 0;
  let sBluePop = 0;

  let sHasKey = false;
  let sKeyUnlocked = false;
  let sKeyGateSpring = { pos: 0, vel: 0 };

  let sGreenOpen = false;
  let sGreenSpring = { pos: 0, vel: 0 };

  // Orange Sync Enemy on lower secret track (y = 252): moves ONLY when player moves!
  let sOrangeX = -232;
  let sOrangeDir = -1;
  const ORANGE_HALF = 13;

  // Red Patrol circling spacious 128×64 Key Loop (perimeter = 384px, comfortable 66px/s!)
  let sLoopDist = 0;
  const LOOP_W = 128;
  const LOOP_H = 64;
  const LOOP_PERIM = (LOOP_W + LOOP_H) * 2;
  const LOOP_SPEED = 66;

  // ---- Player Dash ----
  let pEdge = "eEntry";
  let pT = 0.42;
  let pSpeed = 0;
  let pTrail = [];
  let wakePts = [];
  let sparks = [];

  let solved = false;
  let solveAnim = 0;
  let respawnPause = 0;
  let onSolveCb = null;
  let onSecretSolveCb = null;

  const keys = { up: false, down: false, left: false, right: false };
  let lastKeyAxis = "x";
  let pointerWaypoints = [];
  let isDragging = false;

  function getTheme() {
    return document.documentElement.getAttribute("data-theme") === "dusk" ? THEMES.dusk : THEMES.dawn;
  }

  function stepSpring(sp, target, dt, stiffness = 175, damping = 15) {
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

  function inSecretRoom() {
    return headPos().x < 0;
  }

  function currentRibbonLen() {
    return BASE_RIBBON + (pSpeed / PLAYER_MAX_SPEED) * MAX_STRETCH;
  }

  function isEdgePassable(edge) {
    if (edge.kind === "blueBridge") return blueState === 0;
    if (edge.kind === "blueGate") return blueState === 1;
    if (edge.kind === "greenGate") return greenOpen;
    if (edge.kind === "secretPortal") return secretUnlocked;
    if (edge.kind === "sMagBridge") return sMagState === 0;
    if (edge.kind === "sBlueBridge") return sBlueState === 0;
    if (edge.kind === "sKeyGate") return sKeyUnlocked || sHasKey;
    if (edge.kind === "sGreenGate") return sGreenOpen;
    return true;
  }

  function canEnterNode(fromEdgeId, nodeId, toEdge) {
    if (!isEdgePassable(toEdge)) return false;
    if (nodeId === "lowGate" && blueState === 0) {
      if (fromEdgeId === "eLowL" || toEdge.id === "eLowL") return false;
    }
    return true;
  }

  function initTrailAt(edgeId, tVal) {
    pEdge = edgeId;
    pT = tVal;
    const pos = headPos();
    const tailX = pos.x < 0 ? pos.x + BASE_RIBBON * 0.7 : Math.max(NODES.start.x, pos.x - BASE_RIBBON);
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

  function trailArcLen(pts) {
    let total = 0;
    for (let i = pts.length - 1; i > 0; i--) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    return total;
  }

  // Ensure Dash's white ribbon ALWAYS smoothly maintains / recovers its natural BASE_RIBBON width even after reversing or stopping!
  function ensureRibbonLength(targetLen, dt = 0.016) {
    if (pTrail.length < 2) {
      initTrailAt(pEdge, pT);
      return;
    }
    trimTrailTo(targetLen);
    const curLen = trailArcLen(pTrail);
    if (curLen >= targetLen - 0.8) return;

    // Smoothly grow the tail back along the current edge direction so Dash NEVER stays squished!
    const head = pTrail[pTrail.length - 1];
    const prev = pTrail[pTrail.length - 2];
    const e = EDGE_MAP[pEdge];
    const A = NODES[e.a], B = NODES[e.b];
    // Pick backward direction along current edge away from head
    let bx = prev.x - head.x;
    let by = prev.y - head.y;
    const bl = Math.hypot(bx, by);
    if (bl < 0.01) {
      bx = -e.dx;
      by = -e.dy;
    } else {
      bx /= bl;
      by /= bl;
    }
    // Project backward onto current edge axis
    const sign = bx * e.dx + by * e.dy >= 0 ? 1 : -1;
    const growStep = Math.min(targetLen - curLen, 180 * dt);
    const desiredLen = Math.min(targetLen, curLen + growStep);
    const tailX = head.x + sign * e.dx * desiredLen;
    const tailY = head.y + sign * e.dy * desiredLen;
    // Clamp tail inside current edge segment bounds
    const minX = Math.min(A.x, B.x), maxX = Math.max(A.x, B.x);
    const minY = Math.min(A.y, B.y), maxY = Math.max(A.y, B.y);
    const cx = Math.max(minX, Math.min(maxX, tailX));
    const cy = Math.max(minY, Math.min(maxY, tailY));
    pTrail = [{ x: cx, y: cy }, { x: head.x, y: head.y }];
  }

  function pushTrailPoint(x, y) {
    const last = pTrail[pTrail.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.35) {
      // Detect clean 180° reversal along the same straight track so the ribbon slides smoothly instead of folding onto itself!
      if (pTrail.length >= 2) {
        const prev = pTrail[pTrail.length - 2];
        const vOldX = last.x - prev.x, vOldY = last.y - prev.y;
        const vNewX = x - last.x, vNewY = y - last.y;
        const lOld = Math.hypot(vOldX, vOldY), lNew = Math.hypot(vNewX, vNewY);
        if (lOld > 0.1 && lNew > 0.1 && (vOldX * vNewX + vOldY * vNewY) / (lOld * lNew) < -0.65) {
          // Reverse ribbon cleanly: shift tail smoothly behind the new heading
          const e = EDGE_MAP[pEdge];
          const A = NODES[e.a], B = NODES[e.b];
          const sign = (vNewX * e.dx + vNewY * e.dy) >= 0 ? -1 : 1;
          const len = Math.max(BASE_RIBBON, trailArcLen(pTrail));
          const minX = Math.min(A.x, B.x), maxX = Math.max(A.x, B.x);
          const minY = Math.min(A.y, B.y), maxY = Math.max(A.y, B.y);
          const tx = Math.max(minX, Math.min(maxX, x + sign * e.dx * len));
          const ty = Math.max(minY, Math.min(maxY, y + sign * e.dy * len));
          pTrail = [{ x: tx, y: ty }, { x, y }];
          wakePts.push({ x, y, life: 1 });
          if (wakePts.length > 50) wakePts.shift();
          return;
        }
      }
      pTrail.push({ x, y });
      wakePts.push({ x, y, life: 1 });
      if (wakePts.length > 50) wakePts.shift();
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

  function syncSecretBadge() {
    const el = document.getElementById("linelightSecretBadge");
    if (!el) return;
    if (!secretUnlocked && !secretSolved) {
      el.hidden = true;
      el.classList.remove("found");
      return;
    }
    el.hidden = false;
    el.textContent = secretSolved ? "◆ 1/1" : "◆ 0/1";
    el.classList.toggle("found", secretSolved);
  }

  function unlockSecretBranch() {
    if (secretUnlocked) return;
    secretUnlocked = true;
    secretGrowT = 0.01;
    const th = getTheme();
    spawnSparks(NODES.start.x, NODES.start.y, th.purple, 22);
    window.ChimeAudio.secretReveal();
    syncSecretBadge();
  }

  function advancePlayer(dirX, dirY, dt, preferTurnAxis = false) {
    const e = EDGE_MAP[pEdge];
    const dot = dirX * e.dx + dirY * e.dy;

    const distToA = pT * e.len;
    const distToB = (1 - pT) * e.len;
    // Clamp corner assist proportionally so short edges never fight player direction!
    const assistPx = Math.min(CORNER_ASSIST_PX, e.len * 0.42);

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
      if (distToA <= assistPx && hasPerpTurnAt(e.a, perpX, perpY)) moveSign = -1;
      else if (distToB <= assistPx && hasPerpTurnAt(e.b, perpX, perpY)) moveSign = 1;
    }

    if (moveSign === 0) {
      if (Math.abs(dot) > 0.12) moveSign = dot > 0 ? 1 : -1;
      else {
        pSpeed *= Math.exp(-16 * dt);
        return 0;
      }
    }

    pSpeed = Math.min(PLAYER_MAX_SPEED, pSpeed + 2200 * dt);
    let remaining = pSpeed * dt;
    let movedDist = 0;
    let guardIter = 0;

    while (remaining > 0.01 && guardIter++ < 12) {
      const curE = EDGE_MAP[pEdge];
      const nextT = pT + (moveSign * remaining) / curE.len;

      if (nextT >= 0 && nextT <= 1) {
        movedDist += remaining;
        pT = nextT;
        const pos = headPos();
        pushTrailPoint(pos.x, pos.y);
        remaining = 0;
      } else {
        const hitNode = nextT < 0 ? curE.a : curE.b;
        const used = (nextT < 0 ? pT : 1 - pT) * curE.len;
        movedDist += used;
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
    return movedDist;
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
      return 0;
    }
    const wp = pointerWaypoints[0];
    const hp = headPos();
    const dx = wp.x - hp.x;
    const dy = wp.y - hp.y;
    const d = Math.hypot(dx, dy);
    if (d < 3.4) {
      pointerWaypoints.shift();
      return 0;
    }
    const moved = advancePlayer(dx / d, dy / d, dt, false);
    if (moved <= 0.001) pointerWaypoints = [];
    return moved;
  }

  // Strict topological crossing detector with ±2.5px commit threshold:
  // brushing the side of a switch and pulling back NEVER half-triggers or jams!
  function stepSwitchCrossing(hp, swNode, prevSide, onToggle) {
    if (Math.abs(hp.y - swNode.y) > 4 || Math.abs(hp.x - swNode.x) > 54) {
      return 0;
    }
    const curSide = hp.x < swNode.x - 2.5 ? -1 : hp.x > swNode.x + 2.5 ? 1 : prevSide;
    if (prevSide !== 0 && curSide !== 0 && curSide !== prevSide) {
      onToggle();
    }
    return curSide;
  }

  function toggleBlueSwitch() {
    blueState = blueState === 0 ? 1 : 0;
    switchPop = 1;
    window.ChimeAudio.linelightSwitch(blueState === 1);
    spawnSparks(NODES.swMid.x, NODES.swMid.y, getTheme().blueCore, 10);
    if (blueState === 0 && Math.abs(redX - NODES.lowGate.x) < RED_HALF + 10) {
      redX = redX >= NODES.lowGate.x - 10 ? NODES.lowGate.x + RED_HALF + 6 : NODES.lowGate.x - RED_HALF - 6;
    }
  }

  function toggleSecretMagSwitch() {
    sMagState = sMagState === 0 ? 1 : 0;
    sMagPop = 1;
    window.ChimeAudio.linelightSwitch(sMagState === 1);
    spawnSparks(NODES.sMagSw.x, NODES.sMagSw.y, getTheme().magCore, 10);
    if (sMagState === 0 && Math.abs(sOrangeX - NODES.sLowMagG.x) < ORANGE_HALF + 10) {
      sOrangeX = sOrangeX < NODES.sLowMagG.x ? NODES.sLowMagG.x - ORANGE_HALF - 6 : NODES.sLowMagG.x + ORANGE_HALF + 6;
    }
  }

  function toggleSecretBlueSwitch() {
    sBlueState = sBlueState === 0 ? 1 : 0;
    sBluePop = 1;
    window.ChimeAudio.linelightSwitch(sBlueState === 1);
    spawnSparks(NODES.sBlueSw.x, NODES.sBlueSw.y, getTheme().blueCore, 10);
    if (sBlueState === 0 && Math.abs(sOrangeX - NODES.sLowBlueG.x) < ORANGE_HALF + 10) {
      sOrangeX = sOrangeX < NODES.sLowBlueG.x ? NODES.sLowBlueG.x - ORANGE_HALF - 6 : NODES.sLowBlueG.x + ORANGE_HALF + 6;
    }
  }

  function getLoopPos(dist) {
    const d = ((dist % LOOP_PERIM) + LOOP_PERIM) % LOOP_PERIM;
    // Clockwise around spacious 128×64 rectangle: (-620,44) -> (-492,44) -> (-492,108) -> (-620,108)
    if (d < LOOP_W) return { x: -620 + d, y: 44 };
    if (d < LOOP_W + LOOP_H) return { x: -492, y: 44 + (d - LOOP_W) };
    if (d < LOOP_W * 2 + LOOP_H) return { x: -492 - (d - LOOP_W - LOOP_H), y: 108 };
    return { x: -620, y: 108 - (d - LOOP_W * 2 - LOOP_H) };
  }

  function triggerDissolve(secretRespawn = false) {
    const pos = headPos();
    const th = getTheme();
    spawnSparks(pos.x, pos.y, th.redCore, 18);
    spawnSparks(pos.x, pos.y, "#ffffff", 10);
    respawnPause = 0.28;
    pSpeed = 0;
    swSide = 0;
    sMagSide = 0;
    sBlueSide = 0;
    pointerWaypoints = [];
    wakePts = [];
    if (secretRespawn) {
      // Respawn cleanly right at sJ3 (just below the Key Loop!) keeping trapped Orange intact & bridges open!
      if (!sKeyUnlocked) sHasKey = false;
      sMagState = 0;
      sBlueState = 0;
      initTrailAt("seToKeyG", 0.92);
    } else {
      initTrailAt("eEntry", 0.42);
    }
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

    targetCamX = inSecretRoom() ? -W : 0;
    camX += (targetCamX - camX) * Math.min(1, dt * 6.5);

    stepSpring(blueSpring, blueState === 1 ? 1 : 0, dt, 180, 14);
    stepSpring(greenSpring, greenOpen ? 1 : 0, dt, 210, 16);
    stepSpring(sMagSpring, sMagState === 1 ? 1 : 0, dt, 180, 14);
    stepSpring(sBlueSpring, sBlueState === 1 ? 1 : 0, dt, 180, 14);
    stepSpring(sKeyGateSpring, sKeyUnlocked ? 1 : 0, dt, 200, 15);
    stepSpring(sGreenSpring, sGreenOpen ? 1 : 0, dt, 210, 16);

    if (switchPop > 0) switchPop = Math.max(0, switchPop - dt * 2.5);
    if (sMagPop > 0) sMagPop = Math.max(0, sMagPop - dt * 2.5);
    if (sBluePop > 0) sBluePop = Math.max(0, sBluePop - dt * 2.5);
    if (respawnPause > 0) respawnPause = Math.max(0, respawnPause - dt);
    if (solved && solveAnim < 1) solveAnim = Math.min(1, solveAnim + dt * 1.2);
    if (secretSolved && secretSolveAnim < 1) secretSolveAnim = Math.min(1, secretSolveAnim + dt * 1.2);
    if (secretUnlocked && secretGrowT < 1) secretGrowT = Math.min(1, secretGrowT + dt * 2.2);

    // ---- Main Room Red Patrol (NEVER PAUSES AFTER SOLVING) ----
    const minLeft = NODES.redL.x + RED_HALF + 3;
    const maxRight = NODES.padR.x - RED_HALF - 3;
    const gateLeftLimit = NODES.lowGate.x - RED_HALF - 5;
    const gateRightLimit = NODES.lowGate.x + RED_HALF + 5;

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

    // ---- Secret Room Red Patrol on Spacious 128×64 Key Loop ----
    sLoopDist = (sLoopDist + LOOP_SPEED * dt) % LOOP_PERIM;

    // ---- Hidden Leftward Secret Trigger: ONLY AFTER main level is solved AND at leftmost start holding A / Left >= 0.8s! ----
    if (solved && !secretUnlocked) {
      const hpNow = headPos();
      if (keys.left && hpNow.x <= NODES.start.x + 2 && pSpeed < 2) {
        leftWallHoldTime += dt;
        if (leftWallHoldTime >= 0.8) unlockSecretBranch();
      } else {
        leftWallHoldTime = 0;
      }
    } else {
      leftWallHoldTime = 0;
    }

    // ---- Player Movement (ALWAYS LIVE EVEN AFTER SOLVING) ----
    let playerMovedDist = 0;
    if (respawnPause <= 0) {
      const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        pointerWaypoints = [];
        const len = Math.hypot(kx, ky);
        playerMovedDist = advancePlayer(kx / len, ky / len, dt, true);
      } else {
        playerMovedDist = stepPointerWaypoints(dt);
      }
      // Always smoothly recover natural ribbon width (BASE_RIBBON = 24px) when slowing, stopping, or after reversing!
      ensureRibbonLength(currentRibbonLen(), dt);

      const hp = headPos();

      // ---- Main Room Triggers ----
      swSide = stepSwitchCrossing(hp, NODES.swMid, swSide, toggleBlueSwitch);

      const redOnPad = redX + RED_HALF > 400 && redX - RED_HALF < 438;
      const playerOnPad = pTrail.some((pt) => Math.abs(pt.y - 248) < 4 && pt.x >= 398 && pt.x <= 440);
      const nextGreen = redOnPad || playerOnPad;
      if (nextGreen !== greenOpen) {
        greenOpen = nextGreen;
        if (greenOpen && !redOnPad && playerOnPad) window.ChimeAudio.tap(6);
      }

      const hitRedMain = pTrail.some((pt) => Math.abs(pt.y - 248) < 5 && Math.abs(pt.x - redX) < RED_HALF + 3);
      if (hitRedMain) triggerDissolve(false);

      if (!solved && Math.hypot(hp.x - NODES.goal.x, hp.y - NODES.goal.y) < 13) {
        solved = true;
        spawnSparks(NODES.goal.x, NODES.goal.y, getTheme().goldCore, 24);
        setFeedback("✦ 已通关 · 仍可自由探索光轨");
        if (onSolveCb) onSolveCb();
      }

      // ---- Secret Room Triggers ----
      if (inSecretRoom() && playerMovedDist > 0.05) {
        // World-2 Orange Sync Enemy: moves ONLY when Dash moves (1.0× speed)!
        sOrangeX += sOrangeDir * playerMovedDist * 1.0;
        const oMinL = NODES.sLowL.x + ORANGE_HALF + 3;
        const oMaxR = NODES.sLowR.x - ORANGE_HALF - 3;
        const bgL = NODES.sLowBlueG.x - ORANGE_HALF - 5;
        const bgR = NODES.sLowBlueG.x + ORANGE_HALF + 5;
        const mgL = NODES.sLowMagG.x - ORANGE_HALF - 5;
        const mgR = NODES.sLowMagG.x + ORANGE_HALF + 5;

        if (sOrangeX <= oMinL) { sOrangeX = oMinL; sOrangeDir = 1; }
        if (sOrangeX >= oMaxR) { sOrangeX = oMaxR; sOrangeDir = -1; }
        if (sMagState === 0) {
          if (sOrangeX > NODES.sLowMagG.x && sOrangeX < mgR) { sOrangeX = mgR; sOrangeDir = 1; }
          else if (sOrangeX <= NODES.sLowMagG.x && sOrangeX > mgL) { sOrangeX = mgL; sOrangeDir = -1; }
        }
        if (sBlueState === 0) {
          if (sOrangeX > NODES.sLowBlueG.x && sOrangeX < bgR) { sOrangeX = bgR; sOrangeDir = 1; }
          else if (sOrangeX <= NODES.sLowBlueG.x && sOrangeX > bgL) { sOrangeX = bgL; sOrangeDir = -1; }
        }
      }

      sMagSide = stepSwitchCrossing(hp, NODES.sMagSw, sMagSide, toggleSecretMagSwitch);
      sBlueSide = stepSwitchCrossing(hp, NODES.sBlueSw, sBlueSide, toggleSecretBlueSwitch);

      // Golden Key pickup & Keyhole Gate unlock
      if (!sHasKey && !sKeyUnlocked && Math.hypot(hp.x - NODES.sKeyNode.x, hp.y - NODES.sKeyNode.y) < 16) {
        sHasKey = true;
        spawnSparks(NODES.sKeyNode.x, NODES.sKeyNode.y, getTheme().goldCore, 18);
        window.ChimeAudio.keyPickup();
      }
      if (sHasKey && !sKeyUnlocked && Math.hypot(hp.x - NODES.sKeyGate.x, hp.y - NODES.sKeyGate.y) < 18) {
        sKeyUnlocked = true;
        sHasKey = false;
        spawnSparks(NODES.sKeyGate.x, NODES.sKeyGate.y, getTheme().goldCore, 18);
        window.ChimeAudio.gem();
      }

      // Secret Emerald Pressure Bracket [-562 .. -486]
      sGreenOpen = sOrangeX + ORANGE_HALF > -562 && sOrangeX - ORANGE_HALF < -486;

      // Secret Key Loop Red Patrol collision (fair 11px hit radius, never clips Dash on the entry neck below y=114!)
      if (inSecretRoom()) {
        const rp = getLoopPos(sLoopDist);
        const hitLoopRed = pTrail.some((pt) => pt.y <= 114 && Math.hypot(pt.x - rp.x, pt.y - rp.y) < 11);
        if (hitLoopRed) triggerDissolve(true);
      }

      if (!secretSolved && Math.hypot(hp.x - NODES.sGoal.x, hp.y - NODES.sGoal.y) < 14) {
        secretSolved = true;
        spawnSparks(NODES.sGoal.x, NODES.sGoal.y, getTheme().greenCore, 28);
        window.ChimeAudio.turtle();
        syncSecretBadge();
        if (onSecretSolveCb) onSecretSolveCb();
      }
    }
  }

  function drawSeg(ax, ay, bx, by, style, width = 1.5, dash = null) {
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

    ctx.beginPath();
    ctx.moveTo(0, -spread);
    ctx.lineTo(0, spread);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -spread, 3.8, Math.PI, 0, false);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, spread, 3.8, 0, Math.PI, false);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawPressurePatch(x1, x2, y, activeFrac, th) {
    ctx.save();
    const cx = (x1 + x2) / 2;
    const len = x2 - x1;

    if (activeFrac > 0.02) {
      const halo = ctx.createRadialGradient(cx, y, 4, cx, y, 64);
      halo.addColorStop(0, th.greenGlow);
      halo.addColorStop(1, "rgba(71, 227, 123, 0)");
      ctx.globalAlpha = activeFrac * 0.58;
      ctx.fillStyle = halo;
      ctx.fillRect(cx - 68, y - 68, 136, 136);
      ctx.globalAlpha = 1;
    }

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

  function drawPipLockGate(x, y, openFrac, th, isKeyhole = false) {
    ctx.save();
    ctx.translate(x, y);
    const collapse = Math.max(0, (openFrac - 0.2) / 0.8);
    const scaleY = Math.max(0.02, 1 - collapse);
    const alpha = Math.max(0, 1 - collapse * 0.95);
    if (alpha <= 0.02) {
      ctx.restore();
      return;
    }

    ctx.globalAlpha = alpha;
    ctx.scale(1 + collapse * 0.35, scaleY);
    const strokeC = isKeyhole ? th.goldCore : openFrac > 0.25 ? th.greenCore : th.green;
    ctx.shadowColor = isKeyhole ? th.goldGlow : th.greenGlow;
    ctx.shadowBlur = 8 + openFrac * 14;
    ctx.fillStyle = isKeyhole ? "rgba(245, 184, 50, 0.22)" : openFrac > 0.2 ? "rgba(71, 227, 123, 0.36)" : "rgba(38, 128, 72, 0.32)";
    ctx.strokeStyle = strokeC;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-6, -18, 12, 36);
    ctx.strokeRect(-6, -18, 12, 36);

    if (isKeyhole) {
      ctx.fillStyle = th.goldCore;
      ctx.beginPath();
      ctx.arc(0, -3.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-1.8, -1);
      ctx.lineTo(1.8, -1);
      ctx.lineTo(2.4, 6.5);
      ctx.lineTo(-2.4, 6.5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = openFrac > 0.15 ? th.greenCore : "rgba(71, 227, 123, 0.28)";
      ctx.fillRect(-2.6, -2.8, 5.2, 5.6);
    }
    ctx.restore();
  }

  function drawKeyIcon(x, y, th, pulse) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = th.goldGlow;
    ctx.shadowBlur = 12 + pulse * 5;
    ctx.strokeStyle = th.goldCore;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(-5, 0, 4.2, 0, Math.PI * 2);
    ctx.moveTo(-0.8, 0);
    ctx.lineTo(8.5, 0);
    ctx.moveTo(5, 0);
    ctx.lineTo(5, 3.8);
    ctx.moveTo(8, 0);
    ctx.lineTo(8, 3.2);
    ctx.stroke();
    ctx.restore();
  }

  function drawDiamondGoal(x, y, coreC, centerC, glowC, pulse, collected) {
    ctx.save();
    ctx.translate(x, y);
    const gHalo = ctx.createRadialGradient(0, 0, 2, 0, 0, (collected ? 26 : 34) + pulse * 5);
    gHalo.addColorStop(0, glowC);
    gHalo.addColorStop(1, "rgba(255, 201, 66, 0)");
    ctx.fillStyle = gHalo;
    ctx.fillRect(-42, -42, 84, 84);

    ctx.shadowColor = glowC;
    ctx.shadowBlur = 14;
    ctx.fillStyle = coreC;
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(8.5, 0);
    ctx.lineTo(0, 8.5);
    ctx.lineTo(-8.5, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = centerC;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawStarRibbon(pts, coreColor, haloColor, coreW, auraColor, auraEnd = "rgba(255,255,255,0)") {
    if (pts.length < 2) return;
    const head = pts[pts.length - 1];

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
    const secBlend = Math.min(1, Math.max(0, -camX / W));

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, secBlend > 0.5 ? th.secBg0 : th.bg0);
    bg.addColorStop(0.5, secBlend > 0.5 ? th.secBg1 : th.bg1);
    bg.addColorStop(1, secBlend > 0.5 ? th.secBg2 : th.bg2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const vig = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, W * 0.65);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, th.vignette);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    for (const d of DUST) {
      const a = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(ts * 0.0017 + d.phase));
      ctx.fillStyle = `${th.dust}${a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(-camX, 0);

    const trackColor = solved ? th.trackLit : th.track;

    // ======== MAIN ROOM (0 .. 760) ========
    drawSeg(NODES.start.x, 148, NODES.jL.x, 148, trackColor, 1.5);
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

    drawSeg(NODES.jR.x, 148, NODES.goal.x, 148, trackColor, 1.5);
    drawSeg(NODES.jR.x, 148, NODES.jLow.x, 248, trackColor, 1.5);
    drawSeg(NODES.redL.x, 248, NODES.padR.x, 248, trackColor, 1.5);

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

    if (secretUnlocked) {
      const targetX = NODES.start.x - (NODES.start.x - NODES.sEntry.x) * secretGrowT;
      ctx.save();
      ctx.strokeStyle = th.purple;
      ctx.shadowColor = th.purpleGlow;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(NODES.start.x, 148);
      ctx.lineTo(targetX, 148);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = th.purple;
      ctx.globalAlpha = 0.55 + pulse * 0.4;
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      if (camX > -W * 0.5) ctx.fillText("‹", 22, 141);
      if (camX < -W * 0.5) ctx.fillText("›", -22, 141);
      ctx.restore();
    } else if (leftWallHoldTime > 0.12) {
      const prog = Math.min(1, leftWallHoldTime / 0.8);
      ctx.save();
      ctx.strokeStyle = th.purple;
      ctx.globalAlpha = 0.35 + prog * 0.55;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(NODES.start.x, 148, 5 + prog * 11, 0, Math.PI * 2 * prog);
      ctx.stroke();
      ctx.restore();
    }

    const bridgeY = 148 + blueSpring.pos * 30;
    drawSeg(NODES.jL.x + 4, 148, NODES.jR.x - 4, 148, th.ghost, 1.25, [4, 6]);
    drawSeg(NODES.jL.x + 4, 178, NODES.jR.x - 4, 178, th.ghost, 1.25, [4, 6]);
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

    drawSeg(425, 191, 425, 204, th.notch, 4.2);
    drawLinelightSwitch(NODES.swMid.x, NODES.swMid.y, th.blueCore, th.blueGlow, switchPop);
    drawPressurePatch(400, 438, 248, Math.max(0, Math.min(1, greenSpring.pos)), th);
    drawPipLockGate(NODES.gateNode.x, NODES.gateNode.y, Math.max(0, Math.min(1, greenSpring.pos)), th);
    drawDiamondGoal(NODES.goal.x, NODES.goal.y, th.goldCore, th.goldCenter, th.goldGlow, pulse, solved);

    // Subtle visual guidance toward rightmost golden diamond before solving (expanding beacon ripple + drifting › chevrons!)
    if (!solved) {
      const wave = (ts * 0.00055) % 1;
      ctx.save();
      ctx.strokeStyle = th.goldCore;
      ctx.globalAlpha = (1 - wave) * 0.42;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(NODES.goal.x, NODES.goal.y, 10 + wave * 34, 0, Math.PI * 2);
      ctx.stroke();

      // Gentle flowing directional chevrons drifting right along the goal track
      ctx.strokeStyle = th.goldCore;
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < 3; i++) {
        const phase = (ts * 0.0008 + i * 0.33) % 1;
        const cx = NODES.gateNode.x + 26 + phase * (NODES.goal.x - NODES.gateNode.x - 48);
        const alpha = Math.sin(phase * Math.PI) * 0.48;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(cx - 3.5, 148 - 4);
        ctx.lineTo(cx + 1, 148);
        ctx.lineTo(cx - 3.5, 148 + 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawStarRibbon(
      [{ x: redX - RED_HALF, y: 248 }, { x: redX + RED_HALF, y: 248 }],
      th.redCore, th.redGlow, 3.8, "rgba(255, 68, 76, 0.16)", "rgba(255, 68, 76, 0)"
    );

    // ======== SECRET LEFT ROOM (-760 .. 0) ========
    if (secretUnlocked) {
      const sTrack = secretSolved ? th.trackLit : th.track;
      // Spine segments
      drawSeg(NODES.sEntry.x, 148, NODES.sJ1.x, 148, sTrack, 1.5);
      drawSeg(NODES.sJ3.x, 148, NODES.sGoal.x, 148, sTrack, 1.5);

      // Dedicated Magenta Switch spur
      ctx.save();
      ctx.strokeStyle = sTrack;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(NODES.sJ1.x, 148);
      ctx.lineTo(NODES.sMagC.x, NODES.sMagC.y + 8);
      ctx.lineTo(NODES.sMagC.x - 8, NODES.sMagC.y);
      ctx.lineTo(NODES.sMagTip.x, 64);
      ctx.stroke();
      ctx.restore();

      // Dedicated Blue Switch spur (purely controls Blue Bridge + Lower Blue Gate!)
      ctx.save();
      ctx.strokeStyle = sTrack;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(NODES.sJ2.x, 148);
      ctx.lineTo(NODES.sBlueC.x, NODES.sBlueC.y + 8);
      ctx.lineTo(NODES.sBlueC.x - 8, NODES.sBlueC.y);
      ctx.lineTo(NODES.sBlueTip.x, 64);
      ctx.stroke();
      ctx.restore();

      // Dedicated Spacious Golden Key Loop branching UP from sJ3 (-492, 148)
      drawSeg(NODES.sJ3.x, 148, NODES.sKL4.x, 108, sTrack, 1.5);
      drawSeg(NODES.sKL4.x, 108, NODES.sKL1.x, 44, sTrack, 1.5);
      drawSeg(NODES.sKL1.x, 44, NODES.sKL2.x, 44, sTrack, 1.5);
      drawSeg(NODES.sKL2.x, 44, NODES.sKL3.x, 108, sTrack, 1.5);
      drawSeg(NODES.sKL3.x, 108, NODES.sKL4.x, 108, sTrack, 1.5);

      // Isolated Lower Orange Sync Track
      drawSeg(NODES.sLowL.x, 252, NODES.sLowR.x, 252, sTrack, 1.5);

      ctx.fillStyle = sTrack;
      for (const [dx, dy] of [
        [NODES.sMagTip.x, 64],
        [NODES.sBlueTip.x, 64],
        [NODES.sLowL.x, 252],
        [NODES.sLowR.x, 252],
      ]) {
        ctx.beginPath();
        ctx.arc(dx, dy, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.fillStyle = th.purple;
      ctx.globalAlpha = 0.55;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText("SECRET · SYNC & KEY", -734, 24);
      ctx.restore();

      // Magenta Sliding Bridge (sJ2..sJ1) & Lower Magenta Gate (sLowMagG)
      const sMagBY = 148 + sMagSpring.pos * 28;
      drawSeg(NODES.sJ2.x + 4, 148, NODES.sJ1.x - 4, 148, "rgba(242,104,179,0.24)", 1.25, [4, 6]);
      drawSeg(NODES.sJ2.x + 4, 176, NODES.sJ1.x - 4, 176, "rgba(242,104,179,0.24)", 1.25, [4, 6]);
      ctx.save();
      ctx.shadowColor = th.magGlow;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = th.magCore;
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(NODES.sJ2.x + 2, sMagBY);
      ctx.lineTo(NODES.sJ1.x - 2, sMagBY);
      ctx.stroke();
      ctx.restore();

      const sMagGY = 252 + sMagSpring.pos * 28;
      ctx.save();
      ctx.globalAlpha = Math.max(0.22, 1 - sMagSpring.pos * 0.65);
      ctx.shadowColor = th.magGlow;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = th.magCore;
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(NODES.sLowMagG.x, sMagGY - 11);
      ctx.lineTo(NODES.sLowMagG.x, sMagGY + 11);
      ctx.stroke();
      ctx.restore();

      // Blue Sliding Bridge (sJ3..sJ2) & Lower Blue Gate (sLowBlueG)
      const sBlueBY = 148 + sBlueSpring.pos * 28;
      drawSeg(NODES.sJ3.x + 4, 148, NODES.sJ2.x - 4, 148, th.ghost, 1.25, [4, 6]);
      drawSeg(NODES.sJ3.x + 4, 176, NODES.sJ2.x - 4, 176, th.ghost, 1.25, [4, 6]);
      ctx.save();
      ctx.shadowColor = th.blueGlow;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = th.blueCore;
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(NODES.sJ3.x + 2, sBlueBY);
      ctx.lineTo(NODES.sJ2.x - 2, sBlueBY);
      ctx.stroke();
      ctx.restore();

      const sBlueGY = 252 + sBlueSpring.pos * 28;
      ctx.save();
      ctx.globalAlpha = Math.max(0.22, 1 - sBlueSpring.pos * 0.65);
      ctx.shadowColor = th.blueGlow;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = th.blueCore;
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(NODES.sLowBlueG.x, sBlueGY - 11);
      ctx.lineTo(NODES.sLowBlueG.x, sBlueGY + 11);
      ctx.stroke();
      ctx.restore();

      // Switches, Pressure Bracket, Gates
      drawLinelightSwitch(NODES.sMagSw.x, NODES.sMagSw.y, th.magCore, th.magGlow, sMagPop);
      drawLinelightSwitch(NODES.sBlueSw.x, NODES.sBlueSw.y, th.blueCore, th.blueGlow, sBluePop);
      drawPressurePatch(-562, -486, 252, Math.max(0, Math.min(1, sGreenSpring.pos)), th);
      drawPipLockGate(NODES.sKeyGate.x, NODES.sKeyGate.y, Math.max(0, Math.min(1, sKeyGateSpring.pos)), th, true);
      drawPipLockGate(NODES.sGreenGate.x, NODES.sGreenGate.y, Math.max(0, Math.min(1, sGreenSpring.pos)), th, false);

      // Golden Key
      if (!sKeyUnlocked) {
        if (sHasKey) {
          const hp = headPos();
          drawKeyIcon(hp.x, hp.y - 16, th, pulse);
        } else {
          drawKeyIcon(NODES.sKeyNode.x, NODES.sKeyNode.y, th, pulse);
        }
      }

      // Secret Emerald Diamond Star
      drawDiamondGoal(NODES.sGoal.x, NODES.sGoal.y, th.greenCore, "#ffffff", th.greenGlow, pulse, secretSolved);

      // Orange Synchronous Enemy
      drawStarRibbon(
        [{ x: sOrangeX - ORANGE_HALF, y: 252 }, { x: sOrangeX + ORANGE_HALF, y: 252 }],
        th.orangeCore, th.orangeGlow, 3.8, "rgba(255, 162, 66, 0.18)", "rgba(255, 162, 66, 0)"
      );

      // Spacious Loop Red Patrol
      const rp0 = getLoopPos(sLoopDist - 12);
      const rp1 = getLoopPos(sLoopDist);
      const rp2 = getLoopPos(sLoopDist + 12);
      drawStarRibbon(
        [rp0, rp1, rp2],
        th.redCore, th.redGlow, 3.4, "rgba(255, 68, 76, 0.15)", "rgba(255, 68, 76, 0)"
      );
    }

    // ---- Shared Wake, Player Dash, Sparks & Victory Ripples ----
    for (const wp of wakePts) {
      ctx.fillStyle = `${th.wake}${wp.life * 0.25})`;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (respawnPause <= 0.12) {
      drawStarRibbon(pTrail, th.playerCore, th.playerHalo, 3.8, th.playerAura, "rgba(140, 220, 240, 0)");
    }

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
    if (secretSolved && secretSolveAnim < 1) {
      ctx.save();
      ctx.strokeStyle = th.greenCore;
      ctx.globalAlpha = (1 - secretSolveAnim) * 0.85;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(NODES.sGoal.x, NODES.sGoal.y, 12 + secretSolveAnim * 135, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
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
      x: ((evt.clientX - rect.left) / rect.width) * W + camX,
      y: ((evt.clientY - rect.top) / rect.height) * H,
    };
  }

  function reset(alsoResetSecret = false) {
    blueState = 0;
    blueSpring = { pos: 0, vel: 0 };
    greenOpen = false;
    greenSpring = { pos: 0, vel: 0 };
    swSide = 0;
    redX = 215;
    redDir = 1;
    solved = false;
    solveAnim = 0;

    sMagState = 0;
    sMagSpring = { pos: 0, vel: 0 };
    sMagSide = 0;
    sBlueState = 0;
    sBlueSpring = { pos: 0, vel: 0 };
    sBlueSide = 0;
    sHasKey = false;
    sKeyUnlocked = false;
    sKeyGateSpring = { pos: 0, vel: 0 };
    sGreenOpen = false;
    sGreenSpring = { pos: 0, vel: 0 };
    sOrangeX = -232;
    sOrangeDir = -1;

    if (alsoResetSecret) {
      secretUnlocked = false;
      secretGrowT = 0;
      secretSolved = false;
      secretSolveAnim = 0;
      leftWallHoldTime = 0;
    }

    pSpeed = 0;
    pointerWaypoints = [];
    wakePts = [];
    camX = 0;
    targetCamX = 0;
    initTrailAt("eEntry", 0.42);
    syncSecretBadge();
    setFeedback("引导白光抵达最右侧金色菱形（WASD / 方向键或点击拖曳）");
  }

  function forceSolveVisual() {
    blueState = 0;
    blueSpring = { pos: 0, vel: 0 };
    redX = 419;
    greenOpen = true;
    greenSpring = { pos: 1, vel: 0 };
    solved = true;
    solveAnim = 1;
    pointerWaypoints = [];
    initTrailAt("eGoal", 1);
    setFeedback("✦ 已通关 · 仍可自由探索光轨");
  }

  return {
    init(onSolve, onSecretSolve, alreadyUnlocked, alreadySecret) {
      onSolveCb = onSolve;
      onSecretSolveCb = onSecretSolve;
      if (alreadySecret) {
        secretUnlocked = true;
        secretGrowT = 1;
        secretSolved = true;
        secretSolveAnim = 1;
      }

      canvas = document.getElementById("linelightCanvas");
      if (!canvas) return;
      ctx = canvas.getContext("2d");

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      initTrailAt("eEntry", 0.42);
      if (alreadyUnlocked) forceSolveVisual();
      syncSecretBadge();

      canvas.addEventListener("pointerdown", (e) => {
        isDragging = true;
        canvas.focus();
        const pt = canvasPoint(e);
        pointerWaypoints = computePointerWaypoints(pt.x, pt.y);
      });
      canvas.addEventListener("pointermove", (e) => {
        if (!isDragging) return;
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
      window.addEventListener("blur", () => {
        keys.up = keys.down = keys.left = keys.right = false;
      });

      document.querySelectorAll(".dpad-btn").forEach((btn) => {
        const d = btn.dataset.dir;
        btn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          keys[d] = true;
          lastKeyAxis = d === "up" || d === "down" ? "y" : "x";
        });
        btn.addEventListener("pointerup", () => {
          keys[d] = false;
        });
        btn.addEventListener("pointerleave", () => {
          keys[d] = false;
        });
      });

      document.getElementById("linelightHint")?.addEventListener("click", () => {
        if (inSecretRoom()) {
          if (sOrangeX > NODES.sLowMagG.x) {
            setFeedback("隐藏关提示：先踩品红开关放橙光进入中段，立刻回踩品红开关关门过桥（橙光只在你移动时跟着动！）。");
          } else if (!sGreenOpen) {
            setFeedback("隐藏关提示：踩蓝开关放橙光滑进左下绿夹槽，瞬间回踩蓝开关困住它并接通蓝桥！");
          } else if (!sHasKey && !sKeyUnlocked) {
            setFeedback("隐藏关提示：过蓝桥后向上进入宽敞回路，躲开红光拿走左侧金色钥匙！");
          } else {
            setFeedback("隐藏关提示：钥匙和绿门都就绪，向左直通翡翠星！");
          }
        } else if (redX > NODES.lowGate.x && blueState === 0) {
          setFeedback("提示：红光已被关在绿色感应区里，直接穿过右方绿门即可通关。");
        } else if (blueState === 1) {
          setFeedback("提示：等红光滑进右侧绿色双线感应区，立刻向左回踩蓝色哑铃开关关门困住它。");
        } else {
          setFeedback("提示：先滑过上方蓝色哑铃开关放红光进入右侧绿色感应区，再回踩开关把红光关在里面替你按住门。");
        }
        window.ChimeAudio.tap(5);
      });

      document.getElementById("linelightReset")?.addEventListener("click", () => reset(false));

      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    forceSolveVisual,
    reset,
    _unlockSecret: unlockSecretBranch,
    _enterSecret() {
      unlockSecretBranch();
      initTrailAt("seEntry", 0.9);
      camX = -W;
      targetCamX = -W;
    },
    _solveSecret() {
      unlockSecretBranch();
      sOrangeX = -524;
      sGreenOpen = true;
      sGreenSpring = { pos: 1, vel: 0 };
      sKeyUnlocked = true;
      sKeyGateSpring = { pos: 1, vel: 0 };
      sMagState = 0;
      sBlueState = 0;
      initTrailAt("seGoal", 0);
      camX = -W;
      targetCamX = -W;
      if (!secretSolved) {
        secretSolved = true;
        syncSecretBadge();
        if (onSecretSolveCb) onSecretSolveCb();
      } else {
        syncSecretBadge();
      }
    },
    _clickCanvas(wx, wy) {
      pointerWaypoints = computePointerWaypoints(wx, wy);
    },
    _getState: () => ({ pEdge, pT, head: headPos(), blueState, redX, greenOpen, solved, secretUnlocked, secretSolved, sMagState, sBlueState, sHasKey, sKeyUnlocked, sOrangeX, sGreenOpen, camX }),
  };
})();
