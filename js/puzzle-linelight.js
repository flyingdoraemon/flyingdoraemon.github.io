/**
 * 碑 III · 原版手感还原 Linelight 极简光轨协作解谜
 *
 * 画面与手感还原：
 *  - 零画布文字干扰，纯靠色彩编码与光效传达机制（天蓝=开关/桥/门，琥珀=压力感应区/门，珊瑚红=巡逻光，星白=玩家 Dash）
 *  - 严格拓扑图边状态 (edgeId, t) + 连续弧长光带（转 90° 弯时如丝带般自然弯折，绝不瞬移或卡死）
 *  - 键盘智能拐角辅助（距离路口 36px 内按垂直方向键会自动丝滑拐弯）+ 鼠标/触屏任意点拖沿图寻路
 *
 * 经典 Linelight「敌友转换」机制：
 *  1. 右侧琥珀门需要下方琥珀感应区持续被点亮（自己踩上去门开，离开就关）
 *  2. 上方蓝色圆环开关同步切换【上层蓝桥】与【下层蓝门】
 *  3. 滑过蓝开关打开下层蓝门，等红光溜进右侧琥珀感应区后，往回滑过蓝开关把红光关在感应区里替你按住门——同时上层蓝桥重新接通，直达终点！
 */
window.LinelightPuzzle = (function () {
  const W = 760;
  const H = 320;
  const RIBBON_LEN = 38;
  const PLAYER_MAX_SPEED = 225;
  const CORNER_ASSIST_PX = 38;

  const NODES = {
    start:    { x: 68,  y: 148 },
    jL:       { x: 205, y: 148 },
    swCorner: { x: 205, y: 68  },
    swMid:    { x: 280, y: 68  }, // Blue Toggle Switch
    swTip:    { x: 355, y: 68  },
    jR:       { x: 425, y: 148 },
    gateNode: { x: 556, y: 148 }, // Amber Pressure Gate
    goal:     { x: 690, y: 148 },
    redL:     { x: 135, y: 246 },
    lowGate:  { x: 338, y: 246 }, // Lower Blue Gate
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

  // Ambient drifting cosmic dust motes (signature Linelight atmosphere)
  const DUST = Array.from({ length: 26 }, (_, i) => ({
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

  // Game State
  let blueState = 0; // 0 = Upper Bridge ON & Lower Gate CLOSED; 1 = Upper Bridge OFF & Lower Gate OPEN
  let blueAnim = 0;  // smooth 0..1 interpolation
  let amberOpen = false;
  let amberAnim = 0; // smooth 0..1 interpolation
  let switchArmed = true;
  let switchPulse = 0;

  // Player topological head state + continuous ribbon polyline
  let pEdge = "eEntry";
  let pT = 0.28;
  let pSpeed = 0;
  let pTrail = []; // [{x,y}, ...] newest at end, trimmed to RIBBON_LEN

  // Red enemy gliding smoothly on bottom rail y = 246
  let redX = 215;
  let redDir = 1;
  const RED_SPEED = 96;
  const RED_HALF = 19;

  let solved = false;
  let solveAnim = 0;
  let dissolveAnim = 0;
  let dissolvePos = { x: 68, y: 148 };
  let onSolveCb = null;

  // Controls
  const keys = { up: false, down: false, left: false, right: false };
  let pointerWaypoints = []; // array of { edgeId, t } targets along graph
  let isDragging = false;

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
    // Lower Blue Gate specifically blocks crossing lowGate when blueState===0
    if (nodeId === "lowGate" && blueState === 0) {
      if (fromEdgeId === "eLowL" || toEdge.id === "eLowL") return false;
    }
    return true;
  }

  function initTrailAtHead() {
    const pos = headPos();
    pTrail = [
      { x: Math.max(NODES.start.x, pos.x - RIBBON_LEN), y: pos.y },
      { x: pos.x, y: pos.y },
    ];
  }

  function pushTrailPoint(x, y) {
    const last = pTrail[pTrail.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.35) {
      pTrail.push({ x, y });
    }
    // Trim tail strictly to exact RIBBON_LEN arc length so Dash bends fluidly around corners!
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

  function setStatusUI(chip, fb) {
    const c = document.getElementById("linelightStatusChip");
    const f = document.getElementById("linelightFeedback");
    if (c && chip) c.textContent = chip;
    if (f && fb) f.textContent = fb;
  }

  // Advance player along current edge by signed distance deltaPx; seamlessly turns at junctions!
  function advancePlayer(dirX, dirY, dt) {
    const e = EDGE_MAP[pEdge];
    const dot = dirX * e.dx + dirY * e.dy;

    let moveSign = 0;
    if (Math.abs(dot) > 0.15) {
      moveSign = dot > 0 ? 1 : -1;
    } else {
      // Corner Assist! Player holds perpendicular key near a junction -> glide into that junction smoothly
      const distToA = pT * e.len;
      const distToB = (1 - pT) * e.len;

      const hasTurnAt = (nodeId) =>
        edgesAtNode(nodeId).some((cand) => {
          if (cand.id === e.id || !canEnterNode(e.id, nodeId, cand)) return false;
          const d = edgeDirFromNode(cand, nodeId);
          return d.dx * dirX + d.dy * dirY > 0.5;
        });

      if (distToA <= CORNER_ASSIST_PX && hasTurnAt(e.a)) {
        moveSign = -1;
      } else if (distToB <= CORNER_ASSIST_PX && hasTurnAt(e.b)) {
        moveSign = 1;
      } else {
        pSpeed *= Math.exp(-16 * dt);
        return false;
      }
    }

    pSpeed = Math.min(PLAYER_MAX_SPEED, pSpeed + 1450 * dt);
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
        // Reached junction node!
        const hitNode = nextT < 0 ? curE.a : curE.b;
        const used = (nextT < 0 ? pT : 1 - pT) * curE.len;
        pT = nextT < 0 ? 0 : 1;
        const jPos = headPos();
        pushTrailPoint(jPos.x, jPos.y);
        remaining -= used;

        // Pick best outgoing passable edge aligned with input vector (dirX, dirY)
        let bestEdge = null;
        let bestScore = 0.25;
        for (const cand of edgesAtNode(hitNode)) {
          if (cand.id === curE.id || !canEnterNode(curE.id, hitNode, cand)) continue;
          const cd = edgeDirFromNode(cand, hitNode);
          const sc = cd.dx * dirX + cd.dy * dirY;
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
          // Gently stop flush against dead-end / closed gate
          pSpeed = 0;
          remaining = 0;
        }
      }
    }
    return true;
  }

  // Dijkstra along currently-passable graph for smooth click/drag autopilot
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
    if (bestProj.edgeId === pEdge) {
      return [{ edgeId: pEdge, t: bestProj.t }];
    }

    const adj = {};
    const link = (u, v, w, viaEdge) => {
      (adj[u] = adj[u] || []).push({ to: v, w, viaEdge });
      (adj[v] = adj[v] || []).push({ to: u, w, viaEdge });
    };
    for (const e of passable) {
      link(e.a, e.b, e.len, e.id);
    }

    const curE = EDGE_MAP[pEdge];
    link("__S", curE.a, pT * curE.len, curE.id);
    link("__S", curE.b, (1 - pT) * curE.len, curE.id);

    const endE = EDGE_MAP[bestProj.edgeId];
    link("__E", endE.a, bestProj.t * endE.len, endE.id);
    link("__E", endE.b, (1 - bestProj.t) * endE.len, endE.id);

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
          prev[nb.to] = { node: u, edgeId: nb.viaEdge };
          q.push(nb.to);
        }
      }
    }

    if (distMap["__E"] === undefined) return [];
    const nodesSeq = [];
    let cur = "__E";
    while (cur && cur !== "__S") {
      nodesSeq.push(cur);
      cur = prev[cur]?.node;
    }
    nodesSeq.reverse();

    const wps = [];
    for (const nid of nodesSeq) {
      if (nid === "__E") wps.push({ edgeId: bestProj.edgeId, t: bestProj.t, x: bestProj.x, y: bestProj.y });
      else wps.push({ nodeId: nid, x: NODES[nid].x, y: NODES[nid].y });
    }
    return wps;
  }

  function stepPointerWaypoints(dt) {
    if (!pointerWaypoints.length) {
      pSpeed *= Math.exp(-16 * dt);
      return;
    }
    const wp = pointerWaypoints[0];
    const hp = headPos();
    const targetX = wp.x !== undefined ? wp.x : NODES[EDGE_MAP[wp.edgeId].a].x + (NODES[EDGE_MAP[wp.edgeId].b].x - NODES[EDGE_MAP[wp.edgeId].a].x) * wp.t;
    const targetY = wp.y !== undefined ? wp.y : NODES[EDGE_MAP[wp.edgeId].a].y + (NODES[EDGE_MAP[wp.edgeId].b].y - NODES[EDGE_MAP[wp.edgeId].a].y) * wp.t;

    const dx = targetX - hp.x;
    const dy = targetY - hp.y;
    const d = Math.hypot(dx, dy);
    if (d < 3.2) {
      pointerWaypoints.shift();
      return;
    }
    const moved = advancePlayer(dx / d, dy / d, dt);
    if (!moved) pointerWaypoints = [];
  }

  function toggleBlueSwitch() {
    blueState = blueState === 0 ? 1 : 0;
    switchPulse = 1;
    window.ChimeAudio.linelightSwitch(blueState === 1);

    // Fair generous boundary nudge if Red is right across the closing gate x=338
    if (blueState === 0 && Math.abs(redX - NODES.lowGate.x) < RED_HALF + 8) {
      redX = redX >= NODES.lowGate.x - 8 ? NODES.lowGate.x + RED_HALF + 5 : NODES.lowGate.x - RED_HALF - 5;
    }

    if (blueState === 1) {
      setStatusUI("● 蓝门已开启 · 观察下方红光动向", "下层蓝门开了！等红光进入右侧琥珀感应区后，再往回滑过蓝开关～");
    } else if (redX > NODES.lowGate.x) {
      setStatusUI("✦ 红光已锁定在感应区 · 琥珀门常开！", "漂亮！红光正在帮你按住琥珀门，上层蓝桥也接通了，冲向终点！");
    } else {
      setStatusUI("● 上层蓝桥已接通", "红光还在左侧巡逻，可以再去踩蓝开关放它进右侧琥珀区。");
    }
  }

  function triggerDissolve() {
    dissolvePos = headPos();
    dissolveAnim = 1;
    pEdge = "eEntry";
    pT = 0.28;
    pSpeed = 0;
    pointerWaypoints = [];
    initTrailAtHead();
    window.ChimeAudio.softError();
    setStatusUI(null, "碰到了红色光段～已轻柔回到起点，红光的位置为你保留着。");
  }

  function update(dt) {
    // Ambient dust drift
    for (const d of DUST) {
      d.x = (d.x + d.vx * dt) % W;
    }

    blueAnim += ((blueState === 1 ? 1 : 0) - blueAnim) * Math.min(1, dt * 8);
    amberAnim += ((amberOpen ? 1 : 0) - amberAnim) * Math.min(1, dt * 9);
    if (switchPulse > 0) switchPulse = Math.max(0, switchPulse - dt * 2.4);
    if (dissolveAnim > 0) dissolveAnim = Math.max(0, dissolveAnim - dt * 2.2);
    if (solved && solveAnim < 1) solveAnim = Math.min(1, solveAnim + dt * 1.4);

    // 1. Update Red Enemy along bottom rail y = 246
    const minLeft = NODES.redL.x + RED_HALF + 2;
    const maxRight = NODES.padR.x - RED_HALF - 2;
    const gateLeftLimit = NODES.lowGate.x - RED_HALF - 4;
    const gateRightLimit = NODES.lowGate.x + RED_HALF + 4;

    if (!solved) {
      redX += redDir * RED_SPEED * dt;
      if (blueState === 0) {
        // Gate at 338 is CLOSED: Red bounces within whichever compartment it's in!
        if (redX < NODES.lowGate.x) {
          if (redX <= minLeft) { redX = minLeft; redDir = 1; }
          if (redX >= gateLeftLimit) { redX = gateLeftLimit; redDir = -1; }
        } else {
          if (redX <= gateRightLimit) { redX = gateRightLimit; redDir = 1; }
          if (redX >= maxRight) { redX = maxRight; redDir = -1; }
        }
      } else {
        // Gate at 338 is OPEN: Red freely patrols entire lower rail!
        if (redX <= minLeft) { redX = minLeft; redDir = 1; }
        if (redX >= maxRight) { redX = maxRight; redDir = -1; }
      }
    }

    // 2. Update Player Dash
    if (!solved) {
      const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        pointerWaypoints = [];
        const len = Math.hypot(kx, ky);
        advancePlayer(kx / len, ky / len, dt);
      } else {
        stepPointerWaypoints(dt);
      }

      const hp = headPos();

      // Blue Toggle Switch check (re-arms once stepped > 24px away)
      const dSw = Math.hypot(hp.x - NODES.swMid.x, hp.y - NODES.swMid.y);
      if (dSw < 11 && switchArmed) {
        switchArmed = false;
        toggleBlueSwitch();
      } else if (dSw > 24) {
        switchArmed = true;
      }

      // Amber Pressure Pad check (x in [348..525], y = 246): lit if EITHER Red OR Dash sits on it!
      const redOnPad = redX + RED_HALF > 350 && redX - RED_HALF < 525;
      const playerOnPad = pTrail.some((pt) => Math.abs(pt.y - 246) < 4 && pt.x >= 348 && pt.x <= 526);
      const nextAmber = redOnPad || playerOnPad;
      if (nextAmber !== amberOpen) {
        amberOpen = nextAmber;
        if (amberOpen && !redOnPad && playerOnPad) {
          setStatusUI("● 琥珀门开了…但你一离开就会关上", "发现了吗？你需要另一个光段留在下方琥珀区替你按住门！");
          window.ChimeAudio.tap(6);
        }
      }

      // Exact Ribbon-to-Red collision (ONLY when a ribbon point is actually on y=246 overlapping Red!)
      const hitRed = pTrail.some(
        (pt) => Math.abs(pt.y - 246) < 5 && Math.abs(pt.x - redX) < RED_HALF + 3
      );
      if (hitRed) {
        triggerDissolve();
      }

      // Goal check
      if (Math.hypot(hp.x - NODES.goal.x, hp.y - NODES.goal.y) < 12) {
        solved = true;
        pEdge = "eGoal";
        pT = 1;
        pointerWaypoints = [];
        setStatusUI("✦ 光轨已贯通！", "精妙的配合！下方「个人经历与 GitHub 项目」已为你展开。");
        if (onSolveCb) onSolveCb();
      }
    }
  }

  function drawPolylineGlow(pts, coreColor, glowColor, coreW) {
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
    // Wide outer atmospheric halo
    ctx.strokeStyle = glowColor;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = coreW * 3.4;
    strokePath();
    // Medium glow
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = coreW * 1.9;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 16;
    strokePath();
    // Crisp luminous core
    ctx.globalAlpha = 1;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = coreW;
    ctx.shadowBlur = 10;
    strokePath();
    ctx.restore();
  }

  function render(ts) {
    if (!ctx) return;
    const pulse = 0.5 + 0.5 * Math.sin(ts * 0.004);
    const hp = headPos();

    // 1. Deep cosmic Linelight twilight background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#131426");
    bg.addColorStop(0.52, "#1c1f38");
    bg.addColorStop(1, "#121728");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle soft ambient aura following Dash (signature Linelight polish)
    const aura = ctx.createRadialGradient(hp.x, hp.y, 6, hp.x, hp.y, 175);
    aura.addColorStop(0, "rgba(130, 210, 255, 0.12)");
    aura.addColorStop(1, "rgba(130, 210, 255, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    // Drifting ambient stardust
    ctx.fillStyle = "rgba(210, 225, 255, 0.18)";
    for (const d of DUST) {
      const a = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(ts * 0.0018 + d.phase));
      ctx.fillStyle = `rgba(210, 225, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Faint Color-Coded Circuit Wires (pure wordless visual clues!)
    ctx.save();
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 1.4;
    // Blue wire: Switch -> Upper Bridge & Lower Blue Gate
    ctx.strokeStyle = "rgba(92, 203, 255, 0.28)";
    ctx.beginPath();
    ctx.moveTo(NODES.swMid.x, NODES.swMid.y + 12);
    ctx.lineTo(NODES.swMid.x, 112);
    ctx.lineTo(315, 112);
    ctx.lineTo(315, 148);
    ctx.moveTo(315, 112);
    ctx.lineTo(338, 112);
    ctx.lineTo(338, 246);
    ctx.stroke();

    // Amber wire: Amber Pressure Pad -> Amber Gate
    ctx.strokeStyle = amberOpen ? "rgba(247, 196, 95, 0.65)" : "rgba(247, 196, 95, 0.25)";
    ctx.beginPath();
    ctx.moveTo(525, 246);
    ctx.lineTo(556, 246);
    ctx.lineTo(556, 166);
    ctx.stroke();
    ctx.restore();

    // 3. Base Track Lines
    for (const e of EDGES) {
      const A = NODES[e.a], B = NODES[e.b];
      ctx.save();
      ctx.lineCap = "round";

      if (e.kind === "blueBridge") {
        // Ghost dashed guide
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = "rgba(92, 203, 255, 0.22)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Retracting/extending sky-blue bridge
        const fillFrac = 1 - blueAnim;
        if (fillFrac > 0.02) {
          const mid = (A.x + B.x) / 2;
          const half = ((B.x - A.x) / 2) * fillFrac;
          ctx.shadowColor = "#5CCBFF";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#7AD8FF";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(mid - half, A.y);
          ctx.lineTo(mid + half, B.y);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = solved ? "rgba(155, 232, 255, 0.55)" : "rgba(182, 202, 234, 0.3)";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Amber Pressure Zone Outline (authentic Linelight colored track patch!)
    ctx.save();
    ctx.strokeStyle = amberOpen ? "#FFD77A" : "rgba(247, 196, 95, 0.55)";
    ctx.fillStyle = amberOpen ? "rgba(247, 196, 95, 0.16)" : "rgba(247, 196, 95, 0.05)";
    ctx.lineWidth = 2;
    if (amberOpen) {
      ctx.shadowColor = "#F7C45F";
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.roundRect(352, 236, 174, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 5. White-Only Subtle Thick Notch on Vertical Drop (Linelight visual boundary cue)
    ctx.save();
    ctx.strokeStyle = "rgba(218, 228, 245, 0.42)";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(425, 192);
    ctx.lineTo(425, 204);
    ctx.stroke();
    ctx.restore();

    // 6. Lower Blue Gate Bar (slides open vertically in State B)
    ctx.save();
    const gateOpenOffset = blueAnim * 18;
    const gateAlpha = 1 - blueAnim * 0.78;
    ctx.strokeStyle = `rgba(92, 203, 255, ${gateAlpha})`;
    ctx.fillStyle = `rgba(92, 203, 255, ${gateAlpha * 0.28})`;
    ctx.shadowColor = "#5CCBFF";
    ctx.shadowBlur = 10 * gateAlpha;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(NODES.lowGate.x - 5, NODES.lowGate.y - 16 - gateOpenOffset, 10, 32, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 7. Amber Gate Rectangle (authentic Linelight colored lock rectangle with indicator pip!)
    ctx.save();
    const ambSlide = amberAnim * 20;
    const ambAlpha = 1 - amberAnim * 0.65;
    ctx.strokeStyle = `rgba(247, 196, 95, ${0.45 + ambAlpha * 0.55})`;
    ctx.fillStyle = amberOpen ? "rgba(247, 196, 95, 0.14)" : "rgba(247, 196, 95, 0.22)";
    ctx.shadowColor = "#F7C45F";
    ctx.shadowBlur = amberOpen ? 16 : 8;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(NODES.gateNode.x - 11, NODES.gateNode.y - 19 - ambSlide, 22, 38, 6);
    ctx.fill();
    ctx.stroke();
    // Indicator pip inside Amber Gate
    ctx.fillStyle = amberOpen ? "#FFF3C2" : "rgba(247, 196, 95, 0.35)";
    ctx.beginPath();
    ctx.arc(NODES.gateNode.x, NODES.gateNode.y - ambSlide, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 8. Blue Toggle Switch Ring ○ (with expanding ripple on toggle)
    ctx.save();
    if (switchPulse > 0) {
      ctx.strokeStyle = `rgba(92, 203, 255, ${switchPulse * 0.8})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(NODES.swMid.x, NODES.swMid.y, 11 + (1 - switchPulse) * 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowColor = "#5CCBFF";
    ctx.shadowBlur = 14;
    ctx.fillStyle = blueState === 1 ? "#7AD8FF" : "#181d33";
    ctx.strokeStyle = "#5CCBFF";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(NODES.swMid.x, NODES.swMid.y, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 9. Goal Star-Prism ◈
    ctx.save();
    ctx.translate(NODES.goal.x, NODES.goal.y);
    ctx.strokeStyle = `rgba(255, 228, 148, ${0.2 + pulse * 0.25})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 22 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(ts * 0.0007);
    ctx.shadowColor = "#FFE38C";
    ctx.shadowBlur = 18;
    ctx.fillStyle = solved ? "#FFF6D6" : "rgba(255, 227, 140, 0.28)";
    ctx.strokeStyle = "#FFE38C";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(13, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 10. Red Light Bar (glowing crimson-coral ribbon)
    drawPolylineGlow(
      [
        { x: redX - RED_HALF, y: 246 },
        { x: redX + RED_HALF, y: 246 },
      ],
      "#FF948E",
      "#FF4757",
      6
    );

    // 11. Player Dash (True continuous flexible white starlight ribbon!)
    drawPolylineGlow(pTrail, "#FFFFFF", "#8CE4FF", 6);

    // Dissolve ring on collision
    if (dissolveAnim > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 118, 112, ${dissolveAnim * 0.85})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(dissolvePos.x, dissolvePos.y, 8 + (1 - dissolveAnim) * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Solve celebration wave
    if (solved && solveAnim < 1) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 238, 178, ${(1 - solveAnim) * 0.9})`;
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
    pT = 0.28;
    pSpeed = 0;
    redX = 215;
    redDir = 1;
    solved = false;
    solveAnim = 0;
    pointerWaypoints = [];
    initTrailAtHead();
    setStatusUI("● 观察光轨与颜色对应关系", "方向键 / WASD 或直接点击拖曳轨道");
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
    setStatusUI("✦ 光轨已贯通！", "已展开「个人经历与 GitHub 项目」，可随时点「重置」亲自解开这道合作谜题。");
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

      initTrailAtHead();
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
        });
        btn.addEventListener("pointerup", () => { keys[d] = false; });
        btn.addEventListener("pointerleave", () => { keys[d] = false; });
      });

      document.getElementById("linelightHint")?.addEventListener("click", () => {
        if (redX > NODES.lowGate.x && blueState === 0) {
          setStatusUI(null, "提示：红光已经被你关在琥珀感应区里啦！直接向右穿过琥珀门抵达终点 ◈！");
        } else if (blueState === 1) {
          setStatusUI(null, "提示：盯着下方红光——等它完全滑进右侧琥珀框里，立刻向左回踩蓝色开关把门关上！");
        } else {
          setStatusUI(null, "提示：自己没法同时踩感应区和过门～先向上拐向右滑过「蓝色开关 ○」打开下方蓝门，引红光进琥珀区再关门困住它！");
        }
        window.ChimeAudio.tap(5);
      });

      document.getElementById("linelightReset")?.addEventListener("click", reset);

      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    forceSolveVisual,
    reset,
    // Helpers for automated verification
    _getState: () => ({ pEdge, pT, blueState, redX, amberOpen, solved }),
    _clickCanvas(nx, ny) {
      pointerWaypoints = computePointerWaypoints(nx, ny);
    },
  };
})();
