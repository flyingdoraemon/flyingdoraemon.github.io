/**
 * 右上角真实可玩《纪念碑谷》等距浮岛关卡（Hero Sanctuary）
 *
 * 1. 主章 · 碑谷登顶（Main Level）：
 *    - 内置 3 座经典纪念碑谷机关，初始为灰石锁定状态（无法操作），每解开一座碑后光点飞抵右上角依次激活：
 *      · 机关 I（碑 I · Akari 激活）：经典四孔旋转曲柄轮（Rotary Crank Wheel），旋转 90° 接通下层石桥
 *      · 机关 II（碑 II · Sizeable 激活）：经典三圆点滑动升降柱（Dotted Lift Pillar），可承载艾达垂直升降（z=0 ↔ z=2）
 *      · 机关 III（碑 III · Linelight 激活）：埃舍尔视觉错觉旋转塔桥（Escher Pivot），在二维等距投影中将 z=2 与 z=4 高塔严丝合缝拼接！
 *    - 解锁的机关立即可拖拽/点击操作；三座全开后即可操控艾达走过升降柱与埃舍尔不可能桥梁，登顶神圣祭坛！
 *
 * 2. 隐藏章 · 图腾与乌鸦（Secret Bonus Level，找齐全部 3 个隐藏彩蛋后解锁！）：
 *    - 致敬《纪念碑谷》经典图腾伙伴（Totem 四格黄柱）+ 挡路乌鸦（Crow）+ 地面机关按钮 + 暮色埃舍尔桥！
 *    - 拖动图腾摆渡艾达过水渠 → 踩下祭坛按钮吓飞乌鸦并升起隐秘阶梯 → 旋转暮色埃舍尔桥登顶星月祭坛！
 */
window.HeroSanctuary = (function () {
  const W = 480;
  const H = 400;
  const CX = 240;
  const CY = 224;
  const UX = 26;
  const UY = 13;
  const UZ = 26;

  let container = null;
  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTs = 0;

  // Unlocked flags synced from app.js
  let unlocks = {
    akari: false,
    sizeable: false,
    linelight: false,
    bulbShikaku: false,
    turtle: false,
    linelightSecret: false,
  };

  let mode = "main"; // "main" | "secret"
  let mainWon = false;
  let secretWon = false;
  let winAnim = 0;
  let onMainWinCb = null;
  let onSecretWinCb = null;

  // Visual highlight pulse when a light orb lands & activates a mechanism
  let pulseTarget = null; // "m1" | "m2" | "m3" | "secret"
  let pulseT = 0;
  let lockShake = { id: null, t: 0, msg: "", jumpHash: "" };

  // ---------- Main Level State ----------
  const main = {
    rot1: 0, // 0 = disconnected along y, 1 = aligned along x
    rot1Anim: 0,
    liftZ: 0, // 0 or 2
    liftAnim: 0,
    rot3: 0, // 0 = disconnected along y, 1 = Escher optical fusion!
    rot3Anim: 0,
    idaNode: "start",
    path: [],
    walkT: 0,
    walkFrom: null,
    walkTo: null,
    stepCount: 0,
    escherChimed: false,
  };

  // ---------- Secret Bonus Level (Totem & Crow) State ----------
  const sec = {
    totemSlot: 2, // 0, 1, 2 (starts on far side so player drags Totem to ferry Ida!)
    totemAnim: 2,
    btnPressed: false,
    stairAnim: 0,
    crowFlyT: 0, // 0 = perched, >0 = flying away!
    rotE: 0, // 0 or 1 (Escher fusion!)
    rotEAnim: 0,
    idaNode: "start",
    path: [],
    walkT: 0,
    walkFrom: null,
    walkTo: null,
    stepCount: 0,
    escherChimed: false,
  };

  // Dragging state for smooth tactile MV handles
  let dragHandle = null; // { kind, startX, startY, startVal, moved }
  let hoverInfo = null;
  const sparkles = [];

  function proj(x, y, z) {
    return {
      x: CX + (x - y) * UX,
      y: CY + (x + y) * UY - z * UZ,
    };
  }

  function isDusk() {
    return document.documentElement.getAttribute("data-theme") === "dusk";
  }

  function allSecretsFound() {
    return Boolean(unlocks.bulbShikaku && unlocks.turtle && unlocks.linelightSecret);
  }

  function secretCount() {
    return [unlocks.bulbShikaku, unlocks.turtle, unlocks.linelightSecret].filter(Boolean).length;
  }

  function mainCount() {
    return [unlocks.akari, unlocks.sizeable, unlocks.linelight].filter(Boolean).length;
  }

  function spawnSparkles(sx, sy, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 28 + Math.random() * 62;
      sparkles.push({
        x: sx,
        y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 14,
        color,
        life: 1,
        r: 1.8 + Math.random() * 2.1,
      });
    }
  }

  // ---------- Main Level Graph ----------
  function getMainNodes() {
    const lz = main.liftAnim;
    const r1 = main.rot1Anim;
    const r3 = main.rot3Anim;

    // Smoothly rotate bridge arms around their pivot!
    const a1 = r1 * (Math.PI / 2);
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1);
    const b1a = { x: 1 - sin1, y: 2 - cos1, z: 0 };
    const b1b = { x: 1 + sin1, y: 2 + cos1, z: 0 };

    const a3 = r3 * (Math.PI / 2);
    const cos3 = Math.cos(a3), sin3 = Math.sin(a3);
    const m3a = { x: 2 - sin3, y: -2 - cos3, z: 2 };
    const m3b = { x: 2 + sin3, y: -2 + cos3, z: 2 };

    return {
      start: { x: -2, y: 2, z: 0, kind: "floor" },
      s1:    { x: -1, y: 2, z: 0, kind: "floor" },
      b1_a:  { ...b1a, kind: "m1" },
      b1_p:  { x: 1, y: 2, z: 0, kind: "m1" },
      b1_b:  { ...b1b, kind: "m1" },
      lift:  { x: 3, y: 2, z: lz, kind: "m2" },
      u1:    { x: 3, y: 1, z: 2, kind: "floor" },
      u2:    { x: 3, y: 0, z: 2, kind: "floor" },
      u3:    { x: 3, y: -1, z: 2, kind: "floor" },
      m3_b:  { ...m3b, kind: "m3" },
      m3_p:  { x: 2, y: -2, z: 2, kind: "m3" },
      m3_a:  { ...m3a, kind: "m3" },
      t2:    { x: 2, y: 0, z: 4, kind: "summit" },
      t1:    { x: 1, y: 0, z: 4, kind: "summit" },
      goal:  { x: 0, y: 0, z: 4, kind: "goal" },
    };
  }

  function getMainEdges() {
    const edges = [
      ["start", "s1"],
      ["b1_a", "b1_p"],
      ["b1_p", "b1_b"],
      ["u1", "u2"],
      ["u2", "u3"],
      ["m3_b", "m3_p"],
      ["m3_p", "m3_a"],
      ["t2", "t1"],
      ["t1", "goal"],
    ];
    const r1Aligned = main.rot1 === 1 && Math.abs(main.rot1Anim - 1) < 0.08;
    const liftLow = main.liftZ === 0 && Math.abs(main.liftAnim - 0) < 0.1;
    const liftHigh = main.liftZ === 2 && Math.abs(main.liftAnim - 2) < 0.1;
    const r3Aligned = main.rot3 === 1 && Math.abs(main.rot3Anim - 1) < 0.08;

    if (r1Aligned) {
      edges.push(["s1", "b1_a"]);
      if (liftLow) edges.push(["b1_b", "lift"]);
    }
    if (liftHigh) {
      edges.push(["lift", "u1"]);
    }
    if (r3Aligned) {
      edges.push(["u3", "m3_b"]);
      // TRUE ESCHER IMPOSSIBLE OPTICAL EDGE: m3_a (1,-2,2) <-> t2 (2,0,4)!!
      edges.push(["m3_a", "t2"]);
    } else if (main.rot3 === 0 && Math.abs(main.rot3Anim) < 0.08) {
      edges.push(["u3", "m3_b"]);
    }
    return edges;
  }

  // ---------- Secret Bonus Level (Totem & Crow) Graph ----------
  function getSecretNodes() {
    const tx = sec.totemAnim; // 0..2
    const sa = sec.stairAnim; // 0..1
    const aE = sec.rotEAnim * (Math.PI / 2);
    const cosE = Math.cos(aE), sinE = Math.sin(aE);
    const ea = { x: -1 - sinE, y: -1 - cosE, z: 2 };
    const eb = { x: -1 + sinE, y: -1 + cosE, z: 2 };

    return {
      start: { x: -2, y: 2, z: 0, kind: "floor" },
      w1:    { x: -1, y: 2, z: 0, kind: "floor" },
      totem: { x: tx, y: 2, z: 0, kind: "totem" },
      e0:    { x: 3, y: 2, z: 0, kind: "floor" },
      eBtn:  { x: 3, y: 1, z: 0, kind: "button" },
      st1:   { x: 3, y: 0, z: -2.4 + sa * 3.4, kind: "stair", visible: sa > 0.05 },
      st2:   { x: 3, y: -1, z: -1.8 + sa * 3.8, kind: "stair", visible: sa > 0.05 },
      r2:    { x: 2, y: -1, z: 2, kind: "floor" },
      r1:    { x: 1, y: -1, z: 2, kind: "floor" },
      eb:    { ...eb, kind: "escher" },
      ep:    { x: -1, y: -1, z: 2, kind: "escher" },
      ea:    { ...ea, kind: "escher" },
      s0:    { x: -1, y: 1, z: 4, kind: "summit" },
      s1:    { x: -1, y: 0, z: 4, kind: "summit" },
      goal:  { x: -1, y: -1, z: 4, kind: "goal" },
    };
  }

  function getSecretEdges() {
    const edges = [
      ["start", "w1"],
      ["e0", "eBtn"],
      ["r2", "r1"],
      ["eb", "ep"],
      ["ep", "ea"],
      ["s0", "s1"],
      ["s1", "goal"],
    ];
    if (sec.totemSlot === 0 && Math.abs(sec.totemAnim - 0) < 0.09) edges.push(["w1", "totem"]);
    if (sec.totemSlot === 2 && Math.abs(sec.totemAnim - 2) < 0.09) edges.push(["totem", "e0"]);
    if (sec.btnPressed && sec.stairAnim > 0.92) {
      edges.push(["eBtn", "st1"], ["st1", "st2"], ["st2", "r2"]);
    }
    if (sec.rotE === 1 && Math.abs(sec.rotEAnim - 1) < 0.08) {
      edges.push(["r1", "eb"]);
      // TRUE ESCHER OPTICAL EDGE: ea (-2,-1,2) <-> s0 (-1,1,4)!!
      edges.push(["ea", "s0"]);
    }
    return edges;
  }

  function bfsPath(startId, goalId, edges) {
    if (startId === goalId) return [];
    const adj = {};
    for (const [u, v] of edges) {
      (adj[u] = adj[u] || []).push(v);
      (adj[v] = adj[v] || []).push(u);
    }
    const q = [startId];
    const prev = { [startId]: null };
    while (q.length) {
      const u = q.shift();
      if (u === goalId) break;
      for (const nb of adj[u] || []) {
        if (!(nb in prev)) {
          prev[nb] = u;
          q.push(nb);
        }
      }
    }
    if (!(goalId in prev)) return null;
    const out = [];
    let cur = goalId;
    while (cur && cur !== startId) {
      out.push(cur);
      cur = prev[cur];
    }
    out.reverse();
    return out;
  }

  // ---------- Mechanism Triggers ----------
  function triggerLockedFeedback(id, msg, jumpHash) {
    lockShake = { id, t: 1, msg, jumpHash };
    window.ChimeAudio.softError();
    syncCaption();
  }

  function toggleMainM1() {
    if (!unlocks.akari) {
      triggerLockedFeedback("m1", "未激活 · 解开碑 I（纸笔）点亮此曲柄", "#monument-1");
      return;
    }
    if (main.path.length || main.walkTo) return;
    main.rot1 = main.rot1 === 0 ? 1 : 0;
    window.ChimeAudio.mvMechanism();
    const p = proj(1, 2, 0);
    spawnSparkles(p.x, p.y + 44, "#ffe08c", 10);
  }

  function toggleMainM2(forcedZ = null) {
    if (!unlocks.sizeable) {
      triggerLockedFeedback("m2", "未激活 · 解开碑 II（微缩浮岛）点亮升降柱", "#monument-2");
      return;
    }
    if (main.path.length || main.walkTo) return;
    const nextZ = forcedZ !== null ? forcedZ : main.liftZ === 0 ? 2 : 0;
    if (nextZ === main.liftZ) return;
    main.liftZ = nextZ;
    window.ChimeAudio.mvMechanism();
    const p = proj(3, 2, nextZ);
    spawnSparkles(p.x, p.y, "#f4a595", 10);
  }

  function toggleMainM3() {
    if (!unlocks.linelight) {
      triggerLockedFeedback("m3", "未激活 · 解开碑 III（光轨）点亮埃舍尔塔桥", "#monument-3");
      return;
    }
    if (main.path.length || main.walkTo) return;
    main.rot3 = main.rot3 === 0 ? 1 : 0;
    if (main.rot3 === 1) {
      window.ChimeAudio.mvEscherSnap();
      const seam = proj(1, -2, 2);
      spawnSparkles(seam.x - 13, seam.y - 6, "#ffe89e", 16);
    } else {
      window.ChimeAudio.mvMechanism();
    }
  }

  function moveSecretTotem(targetSlot) {
    if (sec.path.length || sec.walkTo) return;
    const clamped = Math.max(0, Math.min(2, targetSlot));
    if (clamped === sec.totemSlot) return;
    sec.totemSlot = clamped;
    window.ChimeAudio.mvMechanism();
    const p = proj(clamped, 2, 0);
    spawnSparkles(p.x, p.y + 12, "#f3c556", 9);
  }

  function toggleSecretEscher() {
    if (sec.path.length || sec.walkTo) return;
    sec.rotE = sec.rotE === 0 ? 1 : 0;
    if (sec.rotE === 1) {
      window.ChimeAudio.mvEscherSnap();
      const seam = proj(-2, -1, 2);
      spawnSparkles(seam.x - 13, seam.y - 6, "#a4f0d0", 16);
    } else {
      window.ChimeAudio.mvMechanism();
    }
  }

  // ---------- Isometric Block & Monument Valley Art Helpers ----------
  function drawIsoBlock(x, y, z, depth, topC, leftC, rightC, strokeC = "rgba(36,38,48,0.14)", opts = {}) {
    const p = proj(x, y, z);
    const h = depth * UZ;
    const topPts = [
      [p.x, p.y - UY],
      [p.x + UX, p.y],
      [p.x, p.y + UY],
      [p.x - UX, p.y],
    ];

    ctx.save();
    // Left face
    ctx.fillStyle = leftC;
    ctx.beginPath();
    ctx.moveTo(topPts[3][0], topPts[3][1]);
    ctx.lineTo(topPts[2][0], topPts[2][1]);
    ctx.lineTo(topPts[2][0], topPts[2][1] + h);
    ctx.lineTo(topPts[3][0], topPts[3][1] + h);
    ctx.closePath();
    ctx.fill();
    if (strokeC) {
      ctx.strokeStyle = strokeC;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    // Right face
    ctx.fillStyle = rightC;
    ctx.beginPath();
    ctx.moveTo(topPts[2][0], topPts[2][1]);
    ctx.lineTo(topPts[1][0], topPts[1][1]);
    ctx.lineTo(topPts[1][0], topPts[1][1] + h);
    ctx.lineTo(topPts[2][0], topPts[2][1] + h);
    ctx.closePath();
    ctx.fill();
    if (strokeC) {
      ctx.strokeStyle = strokeC;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    // Top diamond
    ctx.fillStyle = topC;
    ctx.beginPath();
    ctx.moveTo(topPts[0][0], topPts[0][1]);
    ctx.lineTo(topPts[1][0], topPts[1][1]);
    ctx.lineTo(topPts[2][0], topPts[2][1]);
    ctx.lineTo(topPts[3][0], topPts[3][1]);
    ctx.closePath();
    ctx.fill();
    if (strokeC) {
      ctx.strokeStyle = strokeC;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Optional inlaid geometric dot / arch / stairs
    if (opts.archLeft && h >= 22) {
      const ax = (topPts[3][0] + topPts[2][0]) * 0.5;
      const ay = (topPts[3][1] + topPts[2][1]) * 0.5 + 10;
      ctx.fillStyle = "rgba(22, 28, 42, 0.36)";
      ctx.beginPath();
      ctx.arc(ax, ay + 6, 4.5, Math.PI, 0);
      ctx.lineTo(ax + 4.5, ay + 18);
      ctx.lineTo(ax - 4.5, ay + 18);
      ctx.closePath();
      ctx.fill();
    }

    if (opts.dotsOnLeft) {
      const locked = !opts.unlocked;
      const active = opts.hovered || opts.pulsing;
      for (let i = 0; i < 3; i++) {
        const frac = 0.24 + i * 0.26;
        const dx = topPts[3][0] + (topPts[2][0] - topPts[3][0]) * 0.5;
        const dy = topPts[3][1] + (topPts[2][1] - topPts[3][1]) * 0.5 + h * frac;
        ctx.fillStyle = locked ? "rgba(92,96,108,0.65)" : active ? "#fff6d1" : "#f9e3a8";
        ctx.strokeStyle = locked ? "rgba(60,64,74,0.5)" : "#9a6725";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(dx, dy, active ? 3.5 : 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (opts.buttonTop) {
      const pressed = opts.buttonPressed;
      ctx.fillStyle = pressed ? "#ffe38e" : "#e59a55";
      ctx.strokeStyle = pressed ? "#fff8d6" : "rgba(50,36,24,0.35)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 10, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (opts.goalPedestal) {
      // Sacred Geometry Altar Rings
      ctx.strokeStyle = opts.won ? "#ffe896" : "rgba(223, 158, 66, 0.72)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 13, 6.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 7, 3.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (opts.stairStripes) {
      ctx.strokeStyle = "rgba(42, 34, 48, 0.24)";
      ctx.lineWidth = 1.1;
      for (let i = 1; i <= 3; i++) {
        const f = i / 4;
        const xA = topPts[3][0] + (topPts[0][0] - topPts[3][0]) * f;
        const yA = topPts[3][1] + (topPts[0][1] - topPts[3][1]) * f;
        const xB = topPts[2][0] + (topPts[1][0] - topPts[2][0]) * f;
        const yB = topPts[2][1] + (topPts[1][1] - topPts[2][1]) * f;
        ctx.beginPath();
        ctx.moveTo(xA, yA);
        ctx.lineTo(xB, yB);
        ctx.stroke();
      }
    }

    if (opts.highlightRing) {
      ctx.strokeStyle = opts.highlightColor || "rgba(255, 224, 138, 0.9)";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(topPts[0][0], topPts[0][1]);
      ctx.lineTo(topPts[1][0], topPts[1][1]);
      ctx.lineTo(topPts[2][0], topPts[2][1]);
      ctx.lineTo(topPts[3][0], topPts[3][1]);
      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();
  }

  // Iconic Monument Valley 4-Hole Cross Crank Wheel!
  function drawCrankWheel(cx, cy, angle, unlocked, hovered, pulsing, shakeX = 0) {
    ctx.save();
    ctx.translate(cx + shakeX, cy);

    if (unlocked && (hovered || pulsing)) {
      ctx.fillStyle = "rgba(255, 222, 130, 0.26)";
      ctx.beginPath();
      ctx.arc(0, 0, 21 + (pulsing ? Math.sin(performance.now() * 0.014) * 3 : 0), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(angle);
    const armCol = unlocked ? (hovered ? "#fff7e2" : "#f7ebd2") : "#8d8f99";
    const strokeCol = unlocked ? "#a9712b" : "#51545f";

    // Cross spokes + 4 signature round knob handles!
    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = armCol;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.roundRect(-2.4, -15, 4.8, 30, 2.4);
      ctx.fill();
      ctx.stroke();

      // Round handle end with pin hole
      ctx.beginPath();
      ctx.arc(0, -14.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = unlocked ? "#d8923d" : "#5e616e";
      ctx.beginPath();
      ctx.arc(0, -14.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = armCol;
      ctx.restore();
    }

    // Center golden hub
    ctx.fillStyle = unlocked ? "#efb556" : "#6b6e7b";
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Iconic Monument Valley Totem Companion (4-cube golden ochre column with cute dark eye!)
  function drawTotem(x, y, z, hovered) {
    const p = proj(x, y, z);
    // 4 stacked golden cubes below walkable top surface!
    const topC = hovered ? "#ffe99d" : "#f8d87c";
    const leftC = "#e4a846";
    const rightC = "#c4842f";
    drawIsoBlock(x, y, z, 2.15, topC, leftC, rightC, "rgba(74,48,18,0.28)", {
      highlightRing: hovered,
      highlightColor: "#fff4c2",
    });

    // Horizontal segment bands (4-cube Totem silhouette!)
    ctx.save();
    ctx.strokeStyle = "rgba(96, 58, 16, 0.34)";
    ctx.lineWidth = 1.1;
    for (let i = 1; i <= 3; i++) {
      const dy = i * 13.5;
      ctx.beginPath();
      ctx.moveTo(p.x - UX, p.y + dy);
      ctx.lineTo(p.x, p.y + UY + dy);
      ctx.lineTo(p.x + UX, p.y + dy);
      ctx.stroke();
    }
    // Signature single Totem eye on the front-left face!
    const ex = p.x - UX * 0.48;
    const ey = p.y + UY * 0.5 + 15;
    ctx.fillStyle = "#221e28";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 4.3, 3.2, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex - 1.1, ey - 0.8, 1.1, 0, Math.PI * 2);
    ctx.fill();
    // Side directional grip chevron hint
    ctx.fillStyle = hovered ? "#fff6d1" : "rgba(255,244,200,0.75)";
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("‹ ›", p.x + UX * 0.48, p.y + UY * 0.5 + 28);
    ctx.restore();
  }

  // Iconic Monument Valley Black Crow!
  function drawCrow(sx, sy, flyT, ts) {
    ctx.save();
    const liftY = flyT * 115;
    const driftX = flyT * 78;
    ctx.translate(sx + driftX, sy - liftY);
    ctx.globalAlpha = Math.max(0, 1 - flyT * 1.1);

    const wing = flyT > 0 ? Math.sin(ts * 0.032) * 10 : Math.sin(ts * 0.004) * 1.2;
    // Shadow if perched
    if (flyT < 0.05) {
      ctx.fillStyle = "rgba(20, 20, 30, 0.24)";
      ctx.beginPath();
      ctx.ellipse(0, 2, 7, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rounded dark crow body
    ctx.fillStyle = "#1d202b";
    ctx.beginPath();
    ctx.ellipse(0, -10, 6.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Flapping wings
    ctx.strokeStyle = "#1d202b";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, -10);
    ctx.lineTo(-13, -12 - wing);
    ctx.moveTo(4, -10);
    ctx.lineTo(13, -12 - wing);
    ctx.stroke();
    // Head + sharp beak + white eye
    ctx.beginPath();
    ctx.arc(0, -20, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f2b84b";
    ctx.beginPath();
    ctx.moveTo(4, -21);
    ctx.lineTo(10, -19.5);
    ctx.lineTo(4, -18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(1.8, -20.6, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Iconic Princess Ida (White conical hat + dress + Sacred Geometry Prism when crowned!)
  function drawIda(sx, sy, bob, crowned, ts) {
    ctx.save();
    ctx.translate(sx, sy - bob);

    // Soft foot shadow
    ctx.fillStyle = "rgba(32, 34, 46, 0.22)";
    ctx.beginPath();
    ctx.ellipse(0, bob + 2, 7.2, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slim legs
    ctx.strokeStyle = "#2c2f3c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, -1);
    ctx.lineTo(-2, 2);
    ctx.moveTo(2, -1);
    ctx.lineTo(2, 2);
    ctx.stroke();

    // Crisp white tunic cone
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "rgba(36, 38, 48, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(6.4, -1);
    ctx.lineTo(-6.4, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(0, -20.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iconic Tall White/Rose Conical Hat (lifts off when crowned!)
    const hatLift = crowned ? 10 + Math.sin(ts * 0.004) * 2.5 : 0;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -35 - hatLift);
    ctx.lineTo(4.6, -22.5 - hatLift);
    ctx.lineTo(-4.6, -22.5 - hatLift);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sacred Geometry Spinning Prism on Victory!
    if (crowned) {
      const py = -54 - Math.sin(ts * 0.0032) * 4;
      const rot = ts * 0.0022;
      ctx.save();
      ctx.translate(0, py);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 32);
      glow.addColorStop(0, "rgba(255, 232, 146, 0.85)");
      glow.addColorStop(1, "rgba(255, 232, 146, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(-34, -34, 68, 68);

      ctx.strokeStyle = "#fff6cf";
      ctx.lineWidth = 1.4;
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * 12;
        const qy = Math.sin(a) * 12;
        if (i === 0) ctx.moveTo(px, qy);
        else ctx.lineTo(px, qy);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = "#ffe58a";
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function getIdaScreenPos(st, nodes) {
    if (st.walkFrom && st.walkTo && nodes[st.walkFrom] && nodes[st.walkTo]) {
      const pA = proj(nodes[st.walkFrom].x, nodes[st.walkFrom].y, nodes[st.walkFrom].z);
      const pB = proj(nodes[st.walkTo].x, nodes[st.walkTo].y, nodes[st.walkTo].z);
      const t = st.walkT;
      return {
        x: pA.x + (pB.x - pA.x) * t,
        y: pA.y + (pB.y - pA.y) * t,
        bob: Math.abs(Math.sin(t * Math.PI)) * 5.2,
      };
    }
    const cur = nodes[st.idaNode] || nodes.start;
    const p = proj(cur.x, cur.y, cur.z);
    return { x: p.x, y: p.y, bob: 0 };
  }

  // ---------- Interactive Hit Targets ----------
  function getHandleRects() {
    if (mode === "main") {
      const p1 = proj(1, 2, 0);
      const p2 = proj(3, 2, main.liftAnim);
      const p3 = proj(2, -2, 2);
      return [
        { id: "m1", x: p1.x, y: p1.y + 44, r: 22 },
        // Lift II handle centered cleanly on the 3-dot vertical column face BELOW the walkable top diamond!
        { id: "m2", x: p2.x - 13, y: p2.y + 36, r: 20 },
        { id: "m3", x: p3.x + 76, y: p3.y + 2, r: 22 },
      ];
    }
    const pt = proj(sec.totemAnim, 2, 0);
    const pe = proj(-1, -1, 2);
    return [
      // Totem handle centered strictly on the 4-cube yellow body BELOW its walkable top diamond!
      { id: "totem", x: pt.x, y: pt.y + 34, r: 22 },
      { id: "escher", x: pe.x, y: pe.y + 38, r: 21 },
    ];
  }

  function pickAt(mx, my) {
    // 1. Check walkable top diamonds for Totem & Lift FIRST so clicking their top surface ALWAYS walks Ida onto them!
    const nodes = mode === "main" ? getMainNodes() : getSecretNodes();
    const topPriorityId = mode === "secret" ? "totem" : "lift";
    const priNode = nodes[topPriorityId];
    if (priNode && priNode.visible !== false) {
      const pp = proj(priNode.x, priNode.y, priNode.z);
      if (Math.abs(mx - pp.x) / UX + Math.abs(my - pp.y) / UY <= 1.08) {
        return { type: "tile", id: topPriorityId };
      }
    }

    // 2. Check MV mechanism handles (crank wheels / 3-dot lift column / Totem lower body)
    for (const h of getHandleRects()) {
      if (Math.hypot(mx - h.x, my - h.y) <= h.r) {
        return { type: "handle", id: h.id };
      }
    }

    // 3. Check remaining walkable isometric tiles
    let best = null;
    let bestD = Infinity;
    for (const [id, n] of Object.entries(nodes)) {
      if (n.visible === false) continue;
      const p = proj(n.x, n.y, n.z);
      const nx = Math.abs(mx - p.x) / UX;
      const ny = Math.abs(my - p.y) / UY;
      if (nx + ny <= 1.15) {
        const d = nx + ny;
        if (d < bestD) {
          bestD = d;
          best = { type: "tile", id };
        }
      }
    }
    return best;
  }

  function commandWalk(targetId) {
    const st = mode === "main" ? main : sec;
    const edges = mode === "main" ? getMainEdges() : getSecretEdges();
    const cur = st.walkTo || st.idaNode;
    const path = bfsPath(cur, targetId, edges);
    if (path && path.length > 0) {
      st.path = path;
      if (!st.walkTo) {
        st.walkFrom = st.idaNode;
        st.walkTo = st.path.shift();
        st.walkT = 0;
      }
      const nodes = mode === "main" ? getMainNodes() : getSecretNodes();
      const p = proj(nodes[targetId].x, nodes[targetId].y, nodes[targetId].z);
      spawnSparkles(p.x, p.y, mode === "secret" ? "#9ff2cd" : "#ffe292", 6);
    }
  }

  // ---------- Update Loop ----------
  function update(dt) {
    const lerp = Math.min(1, dt * 7.8);

    // Main level easing
    main.rot1Anim += (main.rot1 - main.rot1Anim) * lerp;
    main.liftAnim += (main.liftZ - main.liftAnim) * lerp;
    main.rot3Anim += (main.rot3 - main.rot3Anim) * lerp;

    // Secret level easing
    sec.totemAnim += (sec.totemSlot - sec.totemAnim) * lerp;
    sec.rotEAnim += (sec.rotE - sec.rotEAnim) * lerp;
    if (sec.btnPressed) {
      sec.stairAnim = Math.min(1, sec.stairAnim + dt * 2.1);
      sec.crowFlyT = Math.min(1.2, sec.crowFlyT + dt * 0.95);
    }

    // Ida walking stepper
    const st = mode === "main" ? main : sec;
    if (st.walkTo) {
      st.walkT += dt * 3.8;
      if (st.walkT >= 1) {
        st.idaNode = st.walkTo;
        st.stepCount++;
        window.ChimeAudio.mvStep(st.stepCount);

        // Secret button trigger
        if (mode === "secret" && st.idaNode === "eBtn" && !sec.btnPressed) {
          sec.btnPressed = true;
          window.ChimeAudio.gem();
          const bp = proj(3, 1, 0);
          spawnSparkles(bp.x, bp.y, "#ffe58c", 18);
          syncCaption();
        }

        // Summit Victory!
        if (st.idaNode === "goal") {
          st.path = [];
          st.walkFrom = null;
          st.walkTo = null;
          st.walkT = 0;
          if (mode === "main" && !mainWon) {
            mainWon = true;
            winAnim = 0;
            window.ChimeAudio.mvCrown();
            const gp = proj(0, 0, 4);
            spawnSparkles(gp.x, gp.y - 36, "#ffe58c", 26);
            if (onMainWinCb) onMainWinCb();
            syncCaption();
          } else if (mode === "secret" && !secretWon) {
            secretWon = true;
            winAnim = 0;
            window.ChimeAudio.mvCrown();
            const gp = proj(-1, -1, 4);
            spawnSparkles(gp.x, gp.y - 36, "#96f2cc", 28);
            if (onSecretWinCb) onSecretWinCb();
            syncCaption();
          }
        } else if (st.path.length > 0) {
          st.walkFrom = st.idaNode;
          st.walkTo = st.path.shift();
          st.walkT = 0;
        } else {
          st.walkFrom = null;
          st.walkTo = null;
          st.walkT = 0;
        }
      }
    }

    if (pulseT > 0) pulseT = Math.max(0, pulseT - dt * 0.72);
    if (lockShake.t > 0) lockShake.t = Math.max(0, lockShake.t - dt * 1.4);
    if (mainWon || secretWon) winAnim = Math.min(1, winAnim + dt * 0.8);

    for (let i = sparkles.length - 1; i >= 0; i--) {
      const sp = sparkles[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= Math.exp(-3 * dt);
      sp.vy *= Math.exp(-3 * dt);
      sp.life -= dt * 1.45;
      if (sp.life <= 0) sparkles.splice(i, 1);
    }
  }

  // ---------- Render ----------
  function render(ts) {
    if (!ctx) return;
    const dusk = isDusk();
    const isSec = mode === "secret";

    ctx.clearRect(0, 0, W, H);

    // 1. Monument Valley Pastel / Twilight Gradient Backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    if (isSec) {
      bg.addColorStop(0, dusk ? "#161a30" : "#25304d");
      bg.addColorStop(0.55, dusk ? "#232a44" : "#445779");
      bg.addColorStop(1, dusk ? "#182230" : "#6c899e");
    } else if (dusk) {
      bg.addColorStop(0, "#1f1d2a");
      bg.addColorStop(0.55, "#262839");
      bg.addColorStop(1, "#1c2832");
    } else {
      bg.addColorStop(0, "#f9efe1");
      bg.addColorStop(0.58, "#efe7df");
      bg.addColorStop(1, "#d9e7e8");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Celestial Sun / Crescent Halo
    const allLit = mainCount() === 3;
    const haloGrad = ctx.createRadialGradient(240, 92, 6, 240, 92, allLit || isSec ? 112 : 80);
    haloGrad.addColorStop(0, isSec ? "rgba(155, 240, 210, 0.34)" : allLit ? "rgba(255, 224, 140, 0.48)" : "rgba(240, 195, 130, 0.22)");
    haloGrad.addColorStop(1, "rgba(255, 224, 140, 0)");
    ctx.fillStyle = haloGrad;
    ctx.fillRect(100, 0, 280, 210);

    ctx.fillStyle = isSec ? "#dffdf1" : allLit ? "#ffe69e" : dusk ? "#6d6678" : "#f5dec0";
    ctx.beginPath();
    ctx.arc(240, 72, isSec ? 20 : 22, 0, Math.PI * 2);
    ctx.fill();

    // Soft clouds / twilight stars
    if (isSec || dusk) {
      ctx.fillStyle = "rgba(255, 252, 240, 0.45)";
      for (const [sx, sy, sr] of [[68, 48, 1.3], [118, 86, 1], [372, 54, 1.4], [412, 92, 1.1], [336, 36, 1.2], [156, 42, 1.1]]) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = "rgba(255, 252, 246, 0.62)";
      ctx.beginPath();
      ctx.roundRect(42, 56, 62, 12, 6);
      ctx.roundRect(368, 66, 74, 12, 6);
      ctx.roundRect(388, 48, 40, 9, 4.5);
      ctx.fill();
    }

    // 2. Monument Valley Reflecting Isometric Water Diamond
    const waterG = ctx.createLinearGradient(60, 230, 420, 380);
    if (isSec) {
      waterG.addColorStop(0, "rgba(70, 126, 152, 0.52)");
      waterG.addColorStop(1, "rgba(38, 82, 108, 0.72)");
    } else {
      waterG.addColorStop(0, dusk ? "rgba(68, 110, 126, 0.46)" : "rgba(136, 188, 194, 0.55)");
      waterG.addColorStop(1, dusk ? "rgba(44, 78, 94, 0.62)" : "rgba(92, 146, 158, 0.68)");
    }
    ctx.fillStyle = waterG;
    ctx.beginPath();
    ctx.moveTo(240, 386);
    ctx.lineTo(442, 286);
    ctx.lineTo(240, 206);
    ctx.lineTo(38, 286);
    ctx.closePath();
    ctx.fill();

    // Gentle animated water ripples
    ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    const rShift = Math.sin(ts * 0.0014) * 6;
    ctx.beginPath();
    ctx.moveTo(126 + rShift, 314); ctx.lineTo(182 + rShift, 314);
    ctx.moveTo(298 - rShift, 328); ctx.lineTo(354 - rShift, 328);
    ctx.stroke();

    if (mode === "main") {
      renderMainLevel(ts, dusk);
    } else {
      renderSecretLevel(ts, dusk);
    }

    // Sparkles
    for (const sp of sparkles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle non-modal inline lock hint pill inside canvas when user taps a locked mechanism
    if (lockShake.msg && lockShake.t > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, lockShake.t * 2.2);
      ctx.font = '600 11px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      const tw = ctx.measureText(lockShake.msg).width + 22;
      ctx.fillStyle = "rgba(22, 24, 34, 0.84)";
      ctx.beginPath();
      ctx.roundRect(W / 2 - tw / 2, H - 38, tw, 24, 12);
      ctx.fill();
      ctx.fillStyle = "#ffe29a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lockShake.msg, W / 2, H - 26);
      ctx.restore();
    }
  }

  function renderMainLevel(ts, dusk) {
    const nodes = getMainNodes();
    const edges = getMainEdges();
    const reachable = new Set();
    const curNode = main.walkTo || main.idaNode;
    for (const id of Object.keys(nodes)) {
      if (id !== curNode && bfsPath(curNode, id, edges)) reachable.add(id);
    }

    const pal = dusk
      ? { top: "#e8dfd2", roseL: "#c47d70", roseR: "#8b5656", tealL: "#5c929a", tealR: "#3b6570", lavL: "#8a7eb0", lavR: "#564d75", lockTop: "#a4a7b2", lockL: "#7b7f8c", lockR: "#585c69" }
      : { top: "#fbf6ee", roseL: "#df9686", roseR: "#b87166", tealL: "#6c9ea4", tealR: "#4e7c85", lavL: "#9589b8", lavR: "#6a608a", lockTop: "#d4d2ce", lockL: "#9ea2ab", lockR: "#797e89" };

    // Architectural palette per block (Back-to-Front Painter Order!)
    // 1. Summit High Tower (z=4) drawn FIRST so Escher Bridge M3 fuses CLEANLY IN FRONT OF t2's vertical wall!
    for (const [id, depth] of [["goal", 5.2], ["t1", 0.65], ["t2", 4.6]]) {
      const n = nodes[id];
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === id && reachable.has(id);
      drawIsoBlock(
        n.x, n.y, n.z, depth,
        id === "goal" && mainWon ? "#fff5cc" : pal.top,
        pal.roseL, pal.tealR,
        "rgba(36,38,48,0.13)",
        {
          goalPedestal: id === "goal",
          won: mainWon,
          archLeft: id === "goal",
          highlightRing: hovTile,
        }
      );
    }

    // 2. Back-Right Mechanism III Support Pillar & Rotating Escher Bridge drawn SECOND -> ZERO clipping on t2 seam!
    const m3Unlocked = unlocks.linelight;
    const m3Pulse = pulseTarget === "m3" && pulseT > 0;
    const m3Hov = hoverInfo && hoverInfo.type === "handle" && hoverInfo.id === "m3";
    const m3Top = m3Unlocked ? (m3Hov || m3Pulse ? "#fff5d6" : pal.top) : pal.lockTop;
    const m3L = m3Unlocked ? pal.lavL : pal.lockL;
    const m3R = m3Unlocked ? pal.lavR : pal.lockR;

    // Sort M3 arms back-to-front by x + y
    const m3List = [
      { id: "m3_a", n: nodes.m3_a, depth: 0.52 },
      { id: "m3_p", n: nodes.m3_p, depth: 2.8 },
      { id: "m3_b", n: nodes.m3_b, depth: 0.52 },
    ].sort((a, b) => (a.n.x + a.n.y) - (b.n.x + b.n.y));
    for (const item of m3List) {
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === item.id && reachable.has(item.id);
      drawIsoBlock(item.n.x, item.n.y, item.n.z, item.depth, m3Top, m3L, m3R, "rgba(36,38,48,0.14)", {
        highlightRing: hovTile || m3Pulse,
      });
    }

    // Golden Escher Optical Fusion Shimmer Seam when M3 is aligned!
    if (main.rot3 === 1 && main.rot3Anim > 0.92) {
      const pA = proj(1, -2, 2);
      const pB = proj(2, 0, 4);
      const mx = (pA.x + pB.x) * 0.5;
      const my = (pA.y + pB.y) * 0.5;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 134, ${0.45 + 0.4 * Math.sin(ts * 0.005)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx - UX * 0.48, my + UY * 0.48);
      ctx.lineTo(mx + UX * 0.48, my - UY * 0.48);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Mid-Right Terrace (u3 -> u2 -> u1)
    for (const [id, depth] of [["u3", 2.9], ["u2", 2.9], ["u1", 2.9]]) {
      const n = nodes[id];
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === id && reachable.has(id);
      drawIsoBlock(n.x, n.y, n.z, depth, pal.top, pal.tealL, pal.tealR, "rgba(36,38,48,0.13)", {
        archLeft: id === "u2",
        highlightRing: hovTile,
      });
    }

    // 4. Mechanism I Support + Rotating Lower Bridge (start -> s1 -> b1)
    const m1Unlocked = unlocks.akari;
    const m1Pulse = pulseTarget === "m1" && pulseT > 0;
    const m1Hov = hoverInfo && hoverInfo.type === "handle" && hoverInfo.id === "m1";
    const m1Top = m1Unlocked ? (m1Hov || m1Pulse ? "#fff5d6" : pal.top) : pal.lockTop;
    const m1L = m1Unlocked ? pal.tealL : pal.lockL;
    const m1R = m1Unlocked ? pal.tealR : pal.lockR;

    for (const id of ["start", "s1"]) {
      const n = nodes[id];
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === id && reachable.has(id);
      drawIsoBlock(n.x, n.y, n.z, 1.5, pal.top, pal.roseL, pal.roseR, "rgba(36,38,48,0.13)", {
        archLeft: id === "start",
        highlightRing: hovTile,
      });
    }

    const m1List = [
      { id: "b1_a", n: nodes.b1_a, depth: 0.48 },
      { id: "b1_p", n: nodes.b1_p, depth: 1.8 },
      { id: "b1_b", n: nodes.b1_b, depth: 0.48 },
    ].sort((a, b) => (a.n.x + a.n.y) - (b.n.x + b.n.y));
    for (const item of m1List) {
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === item.id && reachable.has(item.id);
      drawIsoBlock(item.n.x, item.n.y, item.n.z, item.depth, m1Top, m1L, m1R, "rgba(36,38,48,0.14)", {
        highlightRing: hovTile || m1Pulse,
      });
    }

    // 5. Mechanism II — Classic MV 3-Dot Dotted Sliding Lift Pillar!
    const m2Unlocked = unlocks.sizeable;
    const m2Pulse = pulseTarget === "m2" && pulseT > 0;
    const m2Hov = hoverInfo && hoverInfo.type === "handle" && hoverInfo.id === "m2";
    const m2ShakeX = lockShake.id === "m2" ? Math.sin(lockShake.t * 28) * 3 : 0;
    ctx.save();
    ctx.translate(m2ShakeX, 0);
    const liftHovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === "lift" && reachable.has("lift");
    drawIsoBlock(
      nodes.lift.x, nodes.lift.y, nodes.lift.z, 2.35,
      m2Unlocked ? (m2Hov || m2Pulse ? "#fff5d6" : pal.top) : pal.lockTop,
      m2Unlocked ? pal.roseL : pal.lockL,
      m2Unlocked ? pal.roseR : pal.lockR,
      "rgba(36,38,48,0.16)",
      {
        dotsOnLeft: true,
        unlocked: m2Unlocked,
        hovered: m2Hov,
        pulsing: m2Pulse,
        highlightRing: liftHovTile || m2Pulse,
      }
    );
    ctx.restore();

    // 6. Princess Ida!
    const idaPos = getIdaScreenPos(main, nodes);
    drawIda(idaPos.x, idaPos.y, idaPos.bob, mainWon, ts);

    // 7. Two Iconic Monument Valley Crank Wheels (M1 on lower bridge, M3 cleanly offset on side axle — never covers m3_b!)
    const p1 = proj(1, 2, 0);
    const p3 = proj(2, -2, 2);
    const m1ShakeX = lockShake.id === "m1" ? Math.sin(lockShake.t * 28) * 3 : 0;
    const m3ShakeX = lockShake.id === "m3" ? Math.sin(lockShake.t * 28) * 3 : 0;
    drawCrankWheel(p1.x, p1.y + 44, main.rot1Anim * (Math.PI / 2), m1Unlocked, m1Hov, m1Pulse, m1ShakeX);

    // Side stone axle connecting M3's turret out to Wheel III at (p3.x + 76, p3.y + 2)
    ctx.save();
    ctx.strokeStyle = m3Unlocked ? pal.lavR : pal.lockR;
    ctx.lineWidth = 4.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p3.x + 50, p3.y + 2);
    ctx.lineTo(p3.x + 76 + m3ShakeX, p3.y + 2);
    ctx.stroke();
    ctx.restore();
    drawCrankWheel(p3.x + 76, p3.y + 2, main.rot3Anim * (Math.PI / 2), m3Unlocked, m3Hov, m3Pulse, m3ShakeX);

    // Tiny subtle mechanism numeral tags (I / II / III) so players connect them instantly to the 3 monuments!
    ctx.save();
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    const p2 = proj(3, 2, main.liftAnim);
    for (const [label, x, y, on] of [
      ["I", p1.x, p1.y + 72, m1Unlocked],
      ["II", p2.x - 13, p2.y + 74, m2Unlocked],
      ["III", p3.x + 76, p3.y + 30, m3Unlocked],
    ]) {
      ctx.fillStyle = on ? "rgba(235, 176, 94, 0.92)" : "rgba(130, 134, 148, 0.72)";
      ctx.fillText(label, x, y);
    }
    ctx.restore();
  }

  function renderSecretLevel(ts) {
    const nodes = getSecretNodes();
    const edges = getSecretEdges();
    const reachable = new Set();
    const curNode = sec.walkTo || sec.idaNode;
    for (const id of Object.keys(nodes)) {
      if (nodes[id].visible !== false && id !== curNode && bfsPath(curNode, id, edges)) {
        reachable.add(id);
      }
    }

    const pal = {
      top: "#eef4f2",
      coralL: "#d78b9c",
      coralR: "#965970",
      jadeL: "#5ba99a",
      jadeR: "#3b7570",
      twiL: "#7b82b8",
      twiR: "#4e5382",
    };

    // 1. High Twilight Summit (goal -> s1 -> s0) drawn FIRST so Escher arm ea fuses cleanly in front!
    for (const [id, depth] of [["goal", 5.2], ["s1", 0.6], ["s0", 4.4]]) {
      const n = nodes[id];
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === id && reachable.has(id);
      drawIsoBlock(n.x, n.y, n.z, depth, id === "goal" && secretWon ? "#e4fff3" : pal.top, pal.jadeL, pal.twiR, "rgba(22,26,42,0.2)", {
        goalPedestal: id === "goal",
        won: secretWon,
        archLeft: id === "goal",
        highlightRing: hovTile,
      });
    }

    // 2. Twilight Escher Pivot Bridge (ep, ea, eb) drawn SECOND -> pure Penrose-Escher optical fusion onto s0!
    const esHov = hoverInfo && hoverInfo.type === "handle" && hoverInfo.id === "escher";
    const eList = [
      { id: "ea", n: nodes.ea, depth: 0.48 },
      { id: "ep", n: nodes.ep, depth: 2.8 },
      { id: "eb", n: nodes.eb, depth: 0.48 },
    ].sort((a, b) => (a.n.x + a.n.y) - (b.n.x + b.n.y));
    for (const item of eList) {
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === item.id && reachable.has(item.id);
      drawIsoBlock(item.n.x, item.n.y, item.n.z, item.depth, esHov ? "#fff5d6" : pal.top, pal.twiL, pal.twiR, "rgba(22,26,42,0.22)", {
        highlightRing: hovTile,
      });
    }

    // Emerald Escher optical seam
    if (sec.rotE === 1 && sec.rotEAnim > 0.92) {
      const pA = proj(-2, -1, 2);
      const pB = proj(-1, 1, 4);
      const mx = (pA.x + pB.x) * 0.5;
      const my = (pA.y + pB.y) * 0.5;
      ctx.save();
      ctx.strokeStyle = `rgba(140, 245, 200, ${0.5 + 0.4 * Math.sin(ts * 0.005)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(mx - UX * 0.48, my + UY * 0.48);
      ctx.lineTo(mx + UX * 0.48, my - UY * 0.48);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Upper-Right Bridge (r1, r2) + Rising Coral Staircase (st2, st1)
    for (const id of ["r1", "r2"]) {
      const n = nodes[id];
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === id && reachable.has(id);
      drawIsoBlock(n.x, n.y, n.z, 2.7, pal.top, pal.jadeL, pal.jadeR, "rgba(22,26,42,0.2)", { highlightRing: hovTile });
    }
    if (sec.stairAnim > 0.05) {
      for (const id of ["st2", "st1"]) {
        const n = nodes[id];
        const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === id && reachable.has(id);
        drawIsoBlock(n.x, n.y, n.z, 2.0, "#fceee8", pal.coralL, pal.coralR, "rgba(22,26,42,0.2)", {
          stairStripes: true,
          highlightRing: hovTile,
        });
      }
    }

    // 4. Water Channel Dashed Guide Rails for Totem (x = 0..2, y = 2, z = 0)
    const trA = proj(0, 2, 0);
    const trB = proj(2, 2, 0);
    ctx.save();
    ctx.strokeStyle = "rgba(255, 232, 166, 0.36)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(trA.x, trA.y + 8);
    ctx.lineTo(trB.x, trB.y + 8);
    ctx.stroke();
    ctx.restore();

    // 5. West Start Island, Totem Companion, East Button Island!
    for (const id of ["start", "w1"]) {
      const n = nodes[id];
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === id && reachable.has(id);
      drawIsoBlock(n.x, n.y, n.z, 1.6, pal.top, pal.coralL, pal.coralR, "rgba(22,26,42,0.2)", {
        archLeft: id === "start",
        highlightRing: hovTile,
      });
    }

    const totemHov = hoverInfo && ((hoverInfo.type === "handle" && hoverInfo.id === "totem") || (hoverInfo.type === "tile" && hoverInfo.id === "totem"));
    drawTotem(nodes.totem.x, nodes.totem.y, nodes.totem.z, totemHov);

    for (const id of ["eBtn", "e0"]) {
      const n = nodes[id];
      const hovTile = hoverInfo && hoverInfo.type === "tile" && hoverInfo.id === id && reachable.has(id);
      drawIsoBlock(n.x, n.y, n.z, 1.6, pal.top, pal.jadeL, pal.jadeR, "rgba(22,26,42,0.2)", {
        buttonTop: id === "eBtn",
        buttonPressed: sec.btnPressed,
        highlightRing: hovTile,
      });
    }

    // 6. Blocking Crow perched on r2 until button scares it into the twilight sky!
    if (sec.crowFlyT < 1.15) {
      const cp = proj(2, -1, 2);
      drawCrow(cp.x, cp.y, sec.crowFlyT, ts);
    }

    // 7. Ida!
    const idaPos = getIdaScreenPos(sec, nodes);
    drawIda(idaPos.x, idaPos.y, idaPos.bob, secretWon, ts);

    // 8. Twilight Escher Crank Wheel
    const pe = proj(-1, -1, 2);
    drawCrankWheel(pe.x, pe.y + 38, sec.rotEAnim * (Math.PI / 2), true, esHov, pulseTarget === "secret" && pulseT > 0);
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render(ts);
    rafId = requestAnimationFrame(loop);
  }

  function syncCaption() {
    const labelEl = document.getElementById("stageStatusLabel");
    const capLeft = document.getElementById("stageCaptionLeft");
    const tabs = document.getElementById("mvModeTabs");
    const secTab = document.getElementById("mvTabSecret");
    const resetBtn = document.getElementById("mvResetBtn");
    const mc = mainCount();
    const sc = secretCount();

    if (tabs) {
      const showTabs = allSecretsFound();
      tabs.hidden = !showTabs;
      if (secTab) secTab.classList.toggle("is-active", mode === "secret");
      const mainTab = document.getElementById("mvTabMain");
      if (mainTab) mainTab.classList.toggle("is-active", mode === "main");
    }

    if (resetBtn) resetBtn.hidden = mc === 0 && mode === "main";

    if (mode === "secret") {
      if (capLeft) capLeft.textContent = secretWon ? "✦ 图腾与乌鸦 · 隐藏章已通关！" : "拖动图腾摆渡 · 踩按钮 · 旋埃舍尔桥";
      if (labelEl) labelEl.textContent = "隐藏彩蛋 3 / 3";
      return;
    }

    if (capLeft) {
      if (mc === 0) capLeft.textContent = "解开下方三座碑，逐一激活碑谷机关";
      else if (mc < 3) capLeft.textContent = "亮起的机关已可操作 · 继续解锁其余机关";
      else if (mainWon) capLeft.textContent = "✦ 艾达已登顶神圣祭坛！";
      else capLeft.textContent = "全部机关已激活 · 操作机关并点击石阶引导艾达登顶";
    }
    if (labelEl) {
      labelEl.textContent = sc > 0 ? `机关 ${mc}/3 · 彩蛋 ${sc}/3` : `机关 ${mc} / 3`;
    }
  }

  function canvasPoint(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * W,
      y: ((evt.clientY - rect.top) / rect.height) * H,
    };
  }

  function resetCurrentLevel() {
    if (mode === "main") {
      main.rot1 = 0; main.liftZ = 0; main.rot3 = 0;
      main.idaNode = "start"; main.path = []; main.walkFrom = null; main.walkTo = null; main.walkT = 0;
      mainWon = false;
    } else {
      sec.totemSlot = 2; sec.btnPressed = false; sec.stairAnim = 0; sec.crowFlyT = 0; sec.rotE = 0;
      sec.idaNode = "start"; sec.path = []; sec.walkFrom = null; sec.walkTo = null; sec.walkT = 0;
      secretWon = false;
    }
    syncCaption();
    window.ChimeAudio.tap(3);
  }

  function setMode(nextMode) {
    if (nextMode === "secret" && !allSecretsFound()) return;
    mode = nextMode;
    syncCaption();
    window.ChimeAudio.tap(6);
  }

  return {
    init(el, initialState, { onMainWin, onSecretWin } = {}) {
      container = el;
      unlocks = { ...unlocks, ...initialState };
      onMainWinCb = onMainWin;
      onSecretWinCb = onSecretWin;
      if (!container) return;

      container.innerHTML = `<canvas id="mvCanvas" width="${W}" height="${H}" aria-label="纪念碑谷可交互等距机关小游戏"></canvas>`;
      canvas = container.querySelector("#mvCanvas");
      ctx = canvas.getContext("2d");

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      canvas.addEventListener("pointermove", (e) => {
        const pt = canvasPoint(e);
        if (dragHandle) {
          const dx = pt.x - dragHandle.startX;
          const dy = pt.y - dragHandle.startY;
          if (Math.hypot(dx, dy) > 8) dragHandle.moved = true;

          if (dragHandle.kind === "m2" && unlocks.sizeable) {
            if (dy < -18 && main.liftZ !== 2) toggleMainM2(2);
            else if (dy > 18 && main.liftZ !== 0) toggleMainM2(0);
          } else if (dragHandle.kind === "totem") {
            const deltaSlot = Math.round(dx / 24);
            const target = Math.max(0, Math.min(2, dragHandle.startVal + deltaSlot));
            if (target !== sec.totemSlot) moveSecretTotem(target);
          }
          return;
        }
        hoverInfo = pickAt(pt.x, pt.y);
      });

      canvas.addEventListener("pointerdown", (e) => {
        const pt = canvasPoint(e);
        const hit = pickAt(pt.x, pt.y);
        if (!hit) return;
        if (hit.type === "handle") {
          dragHandle = {
            kind: hit.id,
            startX: pt.x,
            startY: pt.y,
            startVal: hit.id === "totem" ? sec.totemSlot : main.liftZ,
            moved: false,
            clickWalkTile: null,
          };
          canvas.setPointerCapture(e.pointerId);
        } else if (hit.type === "tile" && (hit.id === "totem" || hit.id === "lift")) {
          // Clicking Totem's yellow top (or Lift II's top) walks Ida onto it; dragging it slides it smoothly!
          dragHandle = {
            kind: hit.id === "totem" ? "totem" : "m2",
            startX: pt.x,
            startY: pt.y,
            startVal: hit.id === "totem" ? sec.totemSlot : main.liftZ,
            moved: false,
            clickWalkTile: hit.id,
          };
          canvas.setPointerCapture(e.pointerId);
        } else if (hit.type === "tile") {
          commandWalk(hit.id);
        }
      });

      canvas.addEventListener("pointerup", () => {
        if (!dragHandle) return;
        const h = dragHandle;
        dragHandle = null;
        if (!h.moved) {
          if (h.clickWalkTile) {
            commandWalk(h.clickWalkTile);
            return;
          }
          if (h.kind === "m1") toggleMainM1();
          else if (h.kind === "m2") toggleMainM2();
          else if (h.kind === "m3") toggleMainM3();
          else if (h.kind === "escher") toggleSecretEscher();
          else if (h.kind === "totem") {
            if (sec.idaNode === "totem") moveSecretTotem(sec.totemSlot === 0 ? 2 : 0);
            else if (sec.idaNode === "w1" || sec.idaNode === "start") moveSecretTotem(0);
            else if (sec.idaNode === "e0" || sec.idaNode === "eBtn") moveSecretTotem(2);
            else moveSecretTotem((sec.totemSlot + 1) % 3);
          }
        }
      });

      canvas.addEventListener("pointerleave", () => {
        hoverInfo = null;
      });

      document.getElementById("mvTabMain")?.addEventListener("click", () => setMode("main"));
      document.getElementById("mvTabSecret")?.addEventListener("click", () => setMode("secret"));
      document.getElementById("mvResetBtn")?.addEventListener("click", resetCurrentLevel);

      syncCaption();
      if (!rafId) rafId = requestAnimationFrame(loop);
    },

    update(nextState, pulseId = null) {
      unlocks = { ...unlocks, ...nextState };
      if (pulseId) {
        pulseTarget = pulseId;
        pulseT = 1.6;
        const targets = {
          m1: proj(1, 2, 0),
          m2: proj(3, 2, main.liftAnim),
          m3: proj(2, -2, 2),
          secret: { x: 240, y: 180 },
        };
        const tp = targets[pulseId];
        if (tp) spawnSparkles(tp.x, tp.y + 12, pulseId === "secret" ? "#8ef0c4" : "#ffe28a", 20);
      }
      if (!allSecretsFound() && mode === "secret") mode = "main";
      syncCaption();
    },

    setMode,
    resetMainOnly() {
      main.rot1 = 0; main.rot1Anim = 0; main.liftZ = 0; main.liftAnim = 0; main.rot3 = 0; main.rot3Anim = 0;
      main.idaNode = "start"; main.path = []; main.walkFrom = null; main.walkTo = null; mainWon = false;
      syncCaption();
    },
    resetAll() {
      mode = "main";
      main.rot1 = 0; main.rot1Anim = 0; main.liftZ = 0; main.liftAnim = 0; main.rot3 = 0; main.rot3Anim = 0;
      main.idaNode = "start"; main.path = []; main.walkFrom = null; main.walkTo = null; mainWon = false;
      sec.totemSlot = 2; sec.totemAnim = 2; sec.btnPressed = false; sec.stairAnim = 0; sec.crowFlyT = 0; sec.rotE = 0; sec.rotEAnim = 0;
      sec.idaNode = "start"; sec.path = []; sec.walkFrom = null; sec.walkTo = null; secretWon = false;
      syncCaption();
    },

    // Deterministic verification hooks
    _toggleM1: toggleMainM1,
    _toggleM2: toggleMainM2,
    _toggleM3: toggleMainM3,
    _moveTotem: moveSecretTotem,
    _toggleSecretEscher: toggleSecretEscher,
    _walkTo: commandWalk,
    _getState: () => ({ mode, mainWon, secretWon, mainIda: main.idaNode, secIda: sec.idaNode, rot1: main.rot1, liftZ: main.liftZ, rot3: main.rot3, totemSlot: sec.totemSlot, btnPressed: sec.btnPressed, rotE: sec.rotE }),
  };
})();
