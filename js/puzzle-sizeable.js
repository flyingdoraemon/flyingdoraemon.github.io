/**
 * 碑 II · 真 3D 低多边形可旋转 Sizeable 浮岛（Three.js 本地打包版）
 * 融合原版 Sizeable Level 1-2（Seaside 潮汐/海贝/沉船）+ Level 1-3（Desert 棕榈蒸云吹沙）经典机制，
 * 并在岛屿背面悬崖礁洞藏了一只经典隐藏小乌龟 🐢（点击解锁预留彩蛋槽）！
 *
 * 完整解法链路：
 *   1. 🐚 海贝（侧岸）放大至 L → 贝壳优雅掀开，露出【光柱 #1】
 *   2. 🌴 棕榈树（绿洲旁）缩小至 S → 失去树荫的水洼蒸发升起 ☁️ 浮云 → 浮云放大至 L → 吹散沙丘，露出【光柱 #2】
 *   3. 🌙 月亮（天空）缩小至 S → 潮汐退去 → 露出 ⛵ 沉船 → 沉船缩小至 S → 船底宝箱自动弹开，露出【光柱 #3】
 *   4. 🐢 隐藏彩蛋：把 3D 浮岛旋转到背面 + 退潮（月亮=S），悬崖暗礁平台上会出现低多边形翠绿小乌龟！
 */
window.SizeablePuzzle = (function () {
  const T = window.THREE;

  const OBJ_META = [
    { id: "moon", name: "月亮", icon: "🌙", initSize: 2, scales: [0.46, 0.85, 1.32] },
    { id: "clam", name: "海贝", icon: "🐚", initSize: 0, scales: [0.58, 0.94, 1.36] },
    { id: "palm", name: "棕榈树", icon: "🌴", initSize: 2, scales: [0.44, 0.84, 1.24] },
    { id: "cloud", name: "浮云", icon: "☁️", initSize: 0, scales: [0.52, 0.95, 1.48] },
    { id: "boat", name: "沉船", icon: "⛵", initSize: 2, scales: [0.44, 0.82, 1.18] },
  ];
  const SIZE_LABELS = ["小 (S)", "中 (M)", "大 (L)"];

  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let rafId = null;
  let lastTs = 0;

  // Camera orbit state (360° rotatable like real Sizeable!)
  let targetAzimuth = 0.68;
  let azimuth = 0.68;
  let targetPolar = 0.98;
  let polar = 0.98;
  const CAM_RADIUS = 15.8;

  // Puzzle state
  let sizes = { moon: 2, clam: 0, palm: 2, cloud: 0, boat: 2 };
  let selected = "moon";
  let pillarsFound = { p1: false, p2: false, p3: false };
  let turtleFound = false;
  let solved = false;
  let onSolveCb = null;
  let onTurtleCb = null;

  // 3D dynamic scene references
  const objGroups = {};   // id -> { group, visual, basePos, spring: {cur, vel, squash} }
  const pillarObjs = {};  // p1/p2/p3 -> { mesh, homePos, socketPos, flyT, state }
  let waterMesh = null;
  let oasisWater = null;
  let clamTopPivot = null;
  let chestLidPivot = null;
  let sandPile = null;
  let selectRing = null;
  let turtleGroup = null;
  let altarBeacon = null;
  let altarLight = null;
  const socketPads = [];
  const particles = [];

  // Raycaster & pointer drag
  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  let isDragging = false;
  let dragMoved = 0;
  let prevX = 0;
  let prevY = 0;

  function flatMat(color, opts = {}) {
    return new T.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.78,
      metalness: opts.metalness ?? 0.05,
      flatShading: true,
      ...opts,
    });
  }

  function isCloudSpawned() {
    return sizes.palm === 0;
  }
  function isLowTide() {
    return sizes.moon === 0;
  }
  function isClamOpen() {
    return sizes.clam === 2;
  }
  function isSandBlown() {
    return isCloudSpawned() && sizes.cloud === 2;
  }
  function isBoatShrunk() {
    return isLowTide() && sizes.boat === 0;
  }
  function pillarCount() {
    return Object.values(pillarsFound).filter(Boolean).length;
  }

  function setFeedback(msg) {
    const el = document.getElementById("sizeableFeedback");
    if (el) el.textContent = msg;
  }

  // Spawn cute low-poly 3D pop/sparkle puff particles (signature Sizeable feedback!)
  function spawnBurst(pos, color = 0xffe49c, count = 10, spread = 1.6) {
    const geo = new T.IcosahedronGeometry(0.11, 0);
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
      );
      m.position.copy(pos);
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = (0.7 + Math.random() * 0.9) * spread;
      const vel = new T.Vector3(Math.cos(ang) * spd, 1.4 + Math.random() * 1.4, Math.sin(ang) * spd);
      scene.add(m);
      particles.push({ mesh: m, vel, life: 0, maxLife: 0.55 + Math.random() * 0.25 });
    }
  }

  function buildScene() {
    scene = new T.Scene();

    camera = new T.PerspectiveCamera(29, 16 / 10, 0.1, 100);
    updateCamera(1);

    // Warm Sizeable storybook lighting
    const hemi = new T.HemisphereLight(0xfff7ea, 0x6f94a3, 1.15);
    scene.add(hemi);

    const sunLight = new T.DirectionalLight(0xfff2d6, 1.4);
    sunLight.position.set(8, 13, 9);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 32;
    sunLight.shadow.camera.left = -6.5;
    sunLight.shadow.camera.right = 6.5;
    sunLight.shadow.camera.top = 6.5;
    sunLight.shadow.camera.bottom = -6.5;
    sunLight.shadow.bias = -0.0008;
    scene.add(sunLight);

    const rimLight = new T.DirectionalLight(0xa4d7e6, 0.48);
    rimLight.position.set(-8, 6, -9);
    scene.add(rimLight);

    // ---------- Floating Low-Poly Island Base ----------
    const island = new T.Group();
    scene.add(island);

    // Underside floating rocky island cones (looks great from every 360° angle!)
    const rockDark = flatMat(0x7c706b);
    const rockMid = flatMat(0x9a897d);
    const underMain = new T.Mesh(new T.CylinderGeometry(3.85, 1.55, 2.35, 8), rockDark);
    underMain.position.set(0, -1.62, 0);
    underMain.rotation.y = Math.PI / 8;
    underMain.receiveShadow = true;
    island.add(underMain);

    const underSpire = new T.Mesh(new T.ConeGeometry(1.45, 1.5, 6), rockMid);
    underSpire.position.set(0.3, -3.3, -0.2);
    underSpire.rotation.x = Math.PI;
    island.add(underSpire);

    // Sand / Beach lower terrace (entire island footprint)
    const sandBase = new T.Mesh(new T.BoxGeometry(5.6, 0.46, 5.6), flatMat(0xecd6b1));
    sandBase.position.set(0, -0.44, 0);
    sandBase.receiveShadow = true;
    sandBase.castShadow = true;
    island.add(sandBase);

    // Raised Pastel Grass & Sandstone Upper Terrace (back-left & center-back)
    const upperLawn = new T.Mesh(new T.BoxGeometry(3.55, 0.52, 3.25), flatMat(0x88bc8b));
    upperLawn.position.set(-1.0, 0.03, -0.95);
    upperLawn.receiveShadow = true;
    upperLawn.castShadow = true;
    island.add(upperLawn);

    // Side rocky promontory (right-back, for Sand Mound & Pillar #2)
    const cliffRight = new T.Mesh(new T.BoxGeometry(2.05, 0.65, 2.4), flatMat(0xe5c49c));
    cliffRight.position.set(1.75, 0.08, -1.35);
    cliffRight.receiveShadow = true;
    cliffRight.castShadow = true;
    island.add(cliffRight);

    // Decorative miniature Lighthouse / Pastel Monument Ruin on back-right corner
    const lhBase = new T.Mesh(new T.CylinderGeometry(0.28, 0.36, 1.05, 7), flatMat(0xfbf5eb));
    lhBase.position.set(2.25, 0.92, -2.0);
    lhBase.castShadow = true;
    island.add(lhBase);
    const lhStripe = new T.Mesh(new T.CylinderGeometry(0.3, 0.33, 0.28, 7), flatMat(0xe08979));
    lhStripe.position.set(2.25, 1.02, -2.0);
    island.add(lhStripe);
    const lhRoof = new T.Mesh(new T.ConeGeometry(0.34, 0.42, 7), flatMat(0x6398a0));
    lhRoof.position.set(2.25, 1.64, -2.0);
    lhRoof.castShadow = true;
    island.add(lhRoof);

    // ---------- Stone Ruin Altar + 3 Square Socket Pads (classic Sizeable goal!) ----------
    const altar = new T.Group();
    altar.position.set(-1.25, 0.32, -1.55);
    island.add(altar);

    const altarDeck = new T.Mesh(new T.BoxGeometry(2.15, 0.16, 1.0), flatMat(0xeae0d1));
    altarDeck.receiveShadow = true;
    altarDeck.castShadow = true;
    altar.add(altarDeck);

    // Back miniature arch behind sockets
    const archL = new T.Mesh(new T.BoxGeometry(0.16, 0.85, 0.16), flatMat(0xe19786));
    archL.position.set(-0.62, 0.48, -0.34);
    archL.castShadow = true;
    altar.add(archL);
    const archR = new T.Mesh(new T.BoxGeometry(0.16, 0.85, 0.16), flatMat(0x689ca3));
    archR.position.set(0.62, 0.48, -0.34);
    archR.castShadow = true;
    altar.add(archR);
    const archTop = new T.Mesh(new T.BoxGeometry(1.5, 0.16, 0.2), flatMat(0xf4eadb));
    archTop.position.set(0, 0.94, -0.34);
    archTop.castShadow = true;
    altar.add(archTop);

    altarBeacon = new T.Mesh(
      new T.OctahedronGeometry(0.24, 0),
      new T.MeshStandardMaterial({
        color: 0xffe492,
        emissive: 0xdf9e42,
        emissiveIntensity: 0.15,
        flatShading: true,
      })
    );
    altarBeacon.position.set(0, 1.42, -0.34);
    altar.add(altarBeacon);

    altarLight = new T.PointLight(0xffda7b, 0, 6);
    altarLight.position.set(-1.25, 1.8, -1.85);
    island.add(altarLight);

    const socketWorldPos = [];
    for (let i = 0; i < 3; i++) {
      const sx = -0.62 + i * 0.62;
      const pad = new T.Mesh(
        new T.BoxGeometry(0.42, 0.05, 0.42),
        flatMat(0xd5c4ad, { emissive: 0xdf9e42, emissiveIntensity: 0.08 })
      );
      pad.position.set(sx, 0.1, 0.14);
      pad.receiveShadow = true;
      altar.add(pad);
      socketPads.push(pad);
      socketWorldPos.push(new T.Vector3(-1.25 + sx, 0.88, -1.41));
    }

    // ---------- Central Oasis Puddle (evaporates when Palm = S) ----------
    const oasisRim = new T.Mesh(new T.CylinderGeometry(0.76, 0.82, 0.08, 9), flatMat(0xd8c3a2));
    oasisRim.position.set(-0.35, 0.3, -0.05);
    oasisRim.receiveShadow = true;
    island.add(oasisRim);

    oasisWater = new T.Mesh(
      new T.CylinderGeometry(0.64, 0.64, 0.07, 9),
      new T.MeshStandardMaterial({
        color: 0x62c1ce,
        roughness: 0.2,
        transparent: true,
        opacity: 0.88,
        flatShading: true,
      })
    );
    oasisWater.position.set(-0.35, 0.33, -0.05);
    island.add(oasisWater);

    // ---------- Recessed Cove Water Plane (controlled by MOON size!) ----------
    waterMesh = new T.Mesh(
      new T.BoxGeometry(6.35, 0.55, 6.35),
      new T.MeshStandardMaterial({
        color: 0x5ab2c2,
        roughness: 0.18,
        metalness: 0.06,
        transparent: true,
        opacity: 0.66,
        flatShading: true,
      })
    );
    waterMesh.position.set(0, -0.18, 0);
    island.add(waterMesh);

    // ---------- Back-Cliff Secret Mossy Ledge + HIDDEN 3D GREEN TURTLE 🐢 ----------
    const backLedge = new T.Mesh(new T.BoxGeometry(1.15, 0.24, 0.92), flatMat(0x709975));
    backLedge.position.set(-0.35, -0.58, -3.12);
    backLedge.receiveShadow = true;
    backLedge.castShadow = true;
    island.add(backLedge);

    turtleGroup = buildTurtleMesh();
    turtleGroup.position.set(-0.35, -0.44, -3.12);
    turtleGroup.rotation.y = Math.PI * 0.85;
    island.add(turtleGroup);

    // ---------- Selection Halo Ring ----------
    selectRing = new T.Mesh(
      new T.RingGeometry(0.68, 0.82, 24),
      new T.MeshBasicMaterial({ color: 0xf4bd54, side: T.DoubleSide, transparent: true, opacity: 0.92 })
    );
    selectRing.rotation.x = -Math.PI / 2;
    scene.add(selectRing);

    // ---------- Resizable Object 1: 🌙 MOON ----------
    const moonGroup = new T.Group();
    const moonVisual = new T.Group();
    const moonBody = new T.Mesh(
      new T.IcosahedronGeometry(0.68, 1),
      flatMat(0xfff1c9, { emissive: 0xe6b55d, emissiveIntensity: 0.24 })
    );
    moonVisual.add(moonBody);
    // Tiny cute craters
    const craterMat = flatMat(0xe5cfa0);
    for (const [cx, cy, cz, cr] of [
      [0.34, 0.22, 0.48, 0.14],
      [-0.28, -0.18, 0.54, 0.18],
      [0.12, -0.35, -0.5, 0.15],
    ]) {
      const c = new T.Mesh(new T.IcosahedronGeometry(cr, 0), craterMat);
      c.position.set(cx, cy, cz);
      moonVisual.add(c);
    }
    moonGroup.position.set(3.15, 3.25, -1.65);
    moonGroup.add(moonVisual);
    tagInteractive(moonGroup, "moon");
    scene.add(moonGroup);
    registerObj("moon", moonGroup, moonVisual, OBJ_META[0].scales[sizes.moon]);

    // ---------- Resizable Object 2: 🐚 CLAM SHELL (side-left cove) ----------
    const clamGroup = new T.Group();
    const clamVisual = new T.Group();
    const shellMat = flatMat(0xf2b5b0);
    const shellInner = flatMat(0xfff2e8);
    const bottomShell = new T.Mesh(new T.CylinderGeometry(0.56, 0.42, 0.18, 7), shellMat);
    bottomShell.position.y = 0.09;
    bottomShell.castShadow = true;
    bottomShell.receiveShadow = true;
    clamVisual.add(bottomShell);

    clamTopPivot = new T.Group();
    clamTopPivot.position.set(0, 0.18, -0.42);
    const topShell = new T.Mesh(new T.CylinderGeometry(0.4, 0.56, 0.2, 7), shellMat);
    topShell.position.set(0, 0.1, 0.42);
    topShell.castShadow = true;
    clamTopPivot.add(topShell);
    const pearlGlow = new T.Mesh(new T.SphereGeometry(0.14, 8, 8), shellInner);
    pearlGlow.position.set(0, 0.04, 0.42);
    clamTopPivot.add(pearlGlow);
    clamVisual.add(clamTopPivot);

    clamGroup.position.set(-2.05, -0.21, 1.55);
    clamGroup.rotation.y = 0.65;
    clamGroup.add(clamVisual);
    tagInteractive(clamGroup, "clam");
    scene.add(clamGroup);
    registerObj("clam", clamGroup, clamVisual, OBJ_META[1].scales[sizes.clam]);

    // ---------- Resizable Object 3: 🌴 PALM TREE (next to oasis) ----------
    const palmGroup = new T.Group();
    const palmVisual = new T.Group();
    const trunkMat = flatMat(0x9c6e50);
    for (let i = 0; i < 4; i++) {
      const seg = new T.Mesh(new T.CylinderGeometry(0.13 - i * 0.015, 0.16 - i * 0.015, 0.48, 6), trunkMat);
      seg.position.set(i * 0.07, 0.24 + i * 0.42, 0);
      seg.rotation.z = -0.09 * i;
      seg.castShadow = true;
      palmVisual.add(seg);
    }
    const frondMat = flatMat(0x529c76);
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6;
      const frond = new T.Mesh(new T.ConeGeometry(0.24, 0.95, 4), frondMat);
      frond.position.set(0.22 + Math.cos(ang) * 0.42, 1.82, Math.sin(ang) * 0.42);
      frond.rotation.z = -Math.PI / 2.6;
      frond.rotation.y = -ang;
      frond.castShadow = true;
      palmVisual.add(frond);
    }
    palmGroup.position.set(-1.35, 0.28, 0.05);
    palmGroup.add(palmVisual);
    tagInteractive(palmGroup, "palm");
    scene.add(palmGroup);
    registerObj("palm", palmGroup, palmVisual, OBJ_META[2].scales[sizes.palm]);

    // ---------- Resizable Object 4: ☁️ CLOUD (spawns above oasis when Palm = S) ----------
    const cloudGroup = new T.Group();
    const cloudVisual = new T.Group();
    const cloudMat = flatMat(0xffffff);
    for (const [cx, cy, cz, cr] of [
      [0, 0.1, 0, 0.48],
      [-0.42, -0.04, 0.06, 0.36],
      [0.42, -0.02, -0.04, 0.38],
      [0.12, 0.02, 0.32, 0.3],
    ]) {
      const puff = new T.Mesh(new T.IcosahedronGeometry(cr, 1), cloudMat);
      puff.position.set(cx, cy, cz);
      puff.castShadow = true;
      cloudVisual.add(puff);
    }
    cloudGroup.position.set(0.4, 2.55, -0.85);
    cloudGroup.add(cloudVisual);
    tagInteractive(cloudGroup, "cloud");
    scene.add(cloudGroup);
    registerObj("cloud", cloudGroup, cloudVisual, 0.001);

    // Sand Mound covering Pillar #2 on right cliff
    sandPile = new T.Mesh(new T.ConeGeometry(0.86, 0.85, 7), flatMat(0xebd09d));
    sandPile.position.set(1.5, 0.82, -1.0);
    sandPile.castShadow = true;
    sandPile.receiveShadow = true;
    island.add(sandPile);

    // ---------- Resizable Object 5: ⛵ SHIPWRECK BOAT + TREASURE CHEST (front-right cove) ----------
    // Treasure chest sits underneath boat
    const chestGroup = new T.Group();
    chestGroup.position.set(1.35, -0.18, 1.42);
    const chestBase = new T.Mesh(new T.BoxGeometry(0.56, 0.3, 0.4), flatMat(0x8e5d3c));
    chestBase.position.y = 0.15;
    chestBase.castShadow = true;
    chestGroup.add(chestBase);
    const chestBand = new T.Mesh(new T.BoxGeometry(0.58, 0.08, 0.42), flatMat(0xe5b14e));
    chestBand.position.y = 0.24;
    chestGroup.add(chestBand);
    chestLidPivot = new T.Group();
    chestLidPivot.position.set(0, 0.3, -0.2);
    const chestLid = new T.Mesh(new T.BoxGeometry(0.56, 0.14, 0.4), flatMat(0xa16c47));
    chestLid.position.set(0, 0.07, 0.2);
    chestLid.castShadow = true;
    chestLidPivot.add(chestLid);
    chestGroup.add(chestLidPivot);
    island.add(chestGroup);

    const boatGroup = new T.Group();
    const boatVisual = new T.Group();
    const hull = new T.Mesh(new T.BoxGeometry(1.35, 0.38, 0.72), flatMat(0x9b6447));
    hull.position.y = 0.22;
    hull.castShadow = true;
    boatVisual.add(hull);
    const bow = new T.Mesh(new T.ConeGeometry(0.46, 0.56, 4), flatMat(0x88543a));
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.position.set(0.92, 0.22, 0);
    bow.castShadow = true;
    boatVisual.add(bow);
    const mast = new T.Mesh(new T.CylinderGeometry(0.04, 0.05, 1.25, 6), flatMat(0x6e442f));
    mast.position.set(0.05, 0.9, 0);
    mast.castShadow = true;
    boatVisual.add(mast);
    const sail = new T.Mesh(new T.BoxGeometry(0.05, 0.72, 0.58), flatMat(0xfdf7eb));
    sail.position.set(0.12, 1.02, 0);
    sail.rotation.y = 0.22;
    sail.castShadow = true;
    boatVisual.add(sail);

    boatGroup.position.set(1.35, -0.21, 1.42);
    boatGroup.rotation.y = -0.52;
    boatGroup.add(boatVisual);
    tagInteractive(boatGroup, "boat");
    scene.add(boatGroup);
    registerObj("boat", boatGroup, boatVisual, OBJ_META[4].scales[sizes.boat]);

    // ---------- 3 Collectible Monument Pillars (Sizeable signature glowing pillars!) ----------
    createPillar("p1", new T.Vector3(-2.05, 0.42, 1.55), socketWorldPos[0], 0x9decf5);
    createPillar("p2", new T.Vector3(1.5, 0.85, -1.0), socketWorldPos[1], 0xaef2c2);
    createPillar("p3", new T.Vector3(1.35, 0.42, 1.42), socketWorldPos[2], 0xffe28f);
  }

  function buildTurtleMesh() {
    const g = new T.Group();
    const shell = new T.Mesh(
      new T.DodecahedronGeometry(0.28, 0),
      flatMat(0x3f9965, { emissive: 0x1d4d32, emissiveIntensity: 0.18 })
    );
    shell.scale.set(1.1, 0.72, 1.25);
    shell.position.y = 0.16;
    shell.castShadow = true;
    g.add(shell);

    const skinMat = flatMat(0x7ac787);
    const head = new T.Mesh(new T.IcosahedronGeometry(0.13, 0), skinMat);
    head.position.set(0, 0.18, 0.36);
    g.add(head);

    const eyeMat = new T.MeshBasicMaterial({ color: 0x1b2420 });
    const eyeL = new T.Mesh(new T.SphereGeometry(0.025, 6, 6), eyeMat);
    eyeL.position.set(0.06, 0.22, 0.45);
    const eyeR = eyeL.clone();
    eyeR.position.x = -0.06;
    g.add(eyeL, eyeR);

    for (const [fx, fz] of [
      [-0.22, 0.16],
      [0.22, 0.16],
      [-0.2, -0.18],
      [0.2, -0.18],
    ]) {
      const foot = new T.Mesh(new T.BoxGeometry(0.12, 0.08, 0.16), skinMat);
      foot.position.set(fx, 0.05, fz);
      g.add(foot);
    }

    // Invisible slightly larger hit sphere for effortless clicking
    const hit = new T.Mesh(
      new T.SphereGeometry(0.45, 8, 8),
      new T.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.2;
    g.add(hit);

    g.traverse((ch) => {
      ch.userData.pickType = "turtle";
    });
    return g;
  }

  function createPillar(id, homePos, socketPos, accentHex) {
    const g = new T.Group();
    const body = new T.Mesh(
      new T.CylinderGeometry(0.13, 0.16, 0.72, 6),
      flatMat(0xfdf8ef, { emissive: accentHex, emissiveIntensity: 0.35 })
    );
    body.castShadow = true;
    g.add(body);

    const cap = new T.Mesh(
      new T.OctahedronGeometry(0.14, 0),
      new T.MeshBasicMaterial({ color: accentHex })
    );
    cap.position.y = 0.48;
    g.add(cap);

    const hit = new T.Mesh(
      new T.CylinderGeometry(0.32, 0.32, 1.0, 6),
      new T.MeshBasicMaterial({ visible: false })
    );
    g.add(hit);

    g.position.copy(homePos);
    g.visible = false;
    g.traverse((ch) => {
      ch.userData.pickType = "pillar";
      ch.userData.pillarId = id;
    });
    scene.add(g);

    pillarObjs[id] = {
      group: g,
      homePos: homePos.clone(),
      socketPos: socketPos.clone(),
      flyT: 0,
      flying: false,
      accentHex,
    };
  }

  function tagInteractive(group, id) {
    group.traverse((ch) => {
      ch.userData.pickType = "object";
      ch.userData.objId = id;
    });
  }

  function registerObj(id, group, visual, startScale) {
    visual.scale.setScalar(startScale);
    objGroups[id] = {
      group,
      visual,
      curScale: startScale,
      vel: 0,
      squash: 0,
    };
  }

  function updateCamera(lerpFactor) {
    azimuth += (targetAzimuth - azimuth) * lerpFactor;
    polar += (targetPolar - polar) * lerpFactor;
    const x = CAM_RADIUS * Math.sin(polar) * Math.sin(azimuth);
    const y = CAM_RADIUS * Math.cos(polar) + 0.6;
    const z = CAM_RADIUS * Math.sin(polar) * Math.cos(azimuth);
    camera.position.set(x, y, z);
    camera.lookAt(0, 0.35, 0);
  }

  function selectObject(id) {
    if (id === "cloud" && !isCloudSpawned()) {
      setFeedback("浮云还没有出现呢——试着调整绿洲旁的「棕榈树」大小看看？");
      window.ChimeAudio.softError();
      return;
    }
    selected = id;
    window.ChimeAudio.tap(2);
    const meta = OBJ_META.find((o) => o.id === id);
    if (meta) {
      setFeedback(`已选中「${meta.name}」（${SIZE_LABELS[sizes[id]]}）— 滚动滚轮或点下方 − / + 缩放`);
    }
    renderHud();
  }

  function changeScale(delta) {
    if (!selected) return;
    if (selected === "cloud" && !isCloudSpawned()) return;
    const meta = OBJ_META.find((o) => o.id === selected);
    const cur = sizes[selected];
    const next = Math.max(0, Math.min(2, cur + delta));
    if (next === cur) return;

    sizes[selected] = next;
    const entry = objGroups[selected];
    entry.squash = delta > 0 ? 0.34 : -0.32;
    spawnBurst(entry.group.position.clone().add(new T.Vector3(0, 0.4, 0)), delta > 0 ? 0xffe49c : 0x9ce2ee, 9, 1.3);
    window.ChimeAudio.sizeablePop(delta > 0);

    // Contextual joyful Sizeable feedback
    if (selected === "moon") {
      if (next === 0) setFeedback("月亮缩小，海水哗啦退潮！海湾沉船（以及岛背面暗礁…）露出来了 🌊");
      else if (next === 2) setFeedback("大月亮拉起满潮，海湾重新被碧蓝海水淹没 🌙");
      else setFeedback("潮水处于半潮水位。");
    } else if (selected === "clam") {
      if (next === 2) setFeedback("巨型海贝咔哒张开！里面闪着一根发光石柱，点击拾取！✨");
      else setFeedback(`海贝调整为 ${SIZE_LABELS[next]}。`);
    } else if (selected === "palm") {
      if (next === 0) {
        setFeedback("棕榈树缩小，绿洲水洼受热蒸发——空中升起了一朵「浮云」☁️！");
        spawnBurst(objGroups.cloud.group.position, 0xffffff, 12, 1.6);
      } else {
        setFeedback("棕榈树重新撑起树荫，绿洲水洼恢复清凉。");
      }
    } else if (selected === "cloud") {
      if (next === 2) {
        setFeedback("巨型浮云吹起一阵清风，把悬崖上的沙堆吹散了，露出光柱！✨");
        spawnBurst(sandPile.position, 0xf2d9a2, 14, 2.0);
      } else {
        setFeedback(`浮云调整为 ${SIZE_LABELS[next]}。`);
      }
    } else if (selected === "boat") {
      if (next === 0 && isLowTide()) setFeedback("沉船缩成迷你小舟，船底宝箱弹开露出光柱！✨");
      else if (!isLowTide()) setFeedback("海水太深啦，先想办法让潮水退下去吧（看看天上的月亮🌙）！");
      else setFeedback(`沉船调整为 ${SIZE_LABELS[next]}。`);
    }

    renderHud();
  }

  function collectPillar(id) {
    if (pillarsFound[id]) return;
    pillarsFound[id] = true;
    const p = pillarObjs[id];
    p.flying = true;
    p.flyT = 0;
    spawnBurst(p.group.position, p.accentHex, 14, 1.8);
    window.ChimeAudio.gem();

    const cnt = pillarCount();
    setFeedback(`✦ 收集了光柱 ${cnt} / 3，已飞入圣坛方格底座！`);
    renderHud();

    if (cnt === 3 && !solved) {
      solved = true;
      setFeedback("✦ 三根光柱全部归位，圣坛光柱点亮！");
      if (onSolveCb) onSolveCb();
    }
  }

  function collectTurtle() {
    if (turtleFound) {
      spawnBurst(turtleGroup.position.clone().add(new T.Vector3(0, 0.3, 0)), 0x6ce3a5, 10, 1.4);
      setFeedback("🐢 小乌龟开心地朝你点了点头！");
      return;
    }
    turtleFound = true;
    spawnBurst(turtleGroup.position.clone().add(new T.Vector3(0, 0.3, 0)), 0x6ce3a5, 18, 2.1);
    window.ChimeAudio.turtle();
    setFeedback("🐢 彩蛋达成！你在岛屿背面暗礁找到了 Sizeable 隐藏小乌龟！");
    renderHud();
    if (onTurtleCb) onTurtleCb();
  }

  function renderHud() {
    const pills = document.getElementById("sizeablePills");
    const cloudReady = isCloudSpawned();
    if (pills) {
      pills.innerHTML = OBJ_META.map((o) => {
        const locked = o.id === "cloud" && !cloudReady;
        return `<button class="obj-pill ${selected === o.id ? "selected" : ""} ${locked ? "hidden-pill" : ""}" data-pill="${o.id}" type="button">${o.icon} ${o.name}${locked ? " ?" : ""}</button>`;
      }).join("");
      pills.querySelectorAll("[data-pill]").forEach((btn) => {
        btn.addEventListener("click", () => selectObject(btn.getAttribute("data-pill")));
      });
    }

    const curMeta = OBJ_META.find((o) => o.id === selected);
    const curSize = curMeta ? sizes[curMeta.id] : 1;
    const nameEl = document.getElementById("sizeableSelectedName");
    if (nameEl) nameEl.textContent = curMeta ? `${curMeta.icon} ${curMeta.name}` : "未选中";

    document.querySelectorAll("#sizeableScaleDots span").forEach((d) => {
      d.classList.toggle("active", Number(d.dataset.lvl) === curSize);
    });

    const shrinkBtn = document.getElementById("sizeableShrink");
    const growBtn = document.getElementById("sizeableGrow");
    const disabled = selected === "cloud" && !cloudReady;
    if (shrinkBtn) shrinkBtn.disabled = disabled || curSize <= 0;
    if (growBtn) growBtn.disabled = disabled || curSize >= 2;

    const pEl = document.getElementById("sizeablePillarCount");
    if (pEl) pEl.textContent = `🏛️ 光柱 ${pillarCount()} / 3`;

    const tEl = document.getElementById("sizeableTurtleBadge");
    if (tEl) {
      tEl.textContent = turtleFound ? "🐢 1 / 1 已找到" : "🐢 0 / 1";
      tEl.classList.toggle("found", turtleFound);
    }
  }

  function animate(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const time = ts * 0.001;

    updateCamera(Math.min(1, dt * 8.5));

    // 1. Spring squash-and-stretch scaling for all 5 objects
    for (const meta of OBJ_META) {
      const entry = objGroups[meta.id];
      const target =
        meta.id === "cloud" && !isCloudSpawned()
          ? 0.001
          : meta.scales[sizes[meta.id]];

      // Damped harmonic spring for juicy Sizeable pop!
      const force = (target - entry.curScale) * 140;
      entry.vel = (entry.vel + force * dt) * Math.exp(-10.5 * dt);
      entry.curScale = Math.max(0.001, entry.curScale + entry.vel * dt);
      entry.squash *= Math.exp(-9 * dt);

      const sy = entry.curScale * (1 + entry.squash * 0.35);
      const sxz = entry.curScale * (1 - entry.squash * 0.18);
      entry.visual.scale.set(sxz, sy, sxz);

      // Gentle ambient float for Moon & Cloud
      if (meta.id === "moon") {
        entry.group.position.y = 3.25 + Math.sin(time * 1.4) * 0.12;
        entry.visual.rotation.y += dt * 0.28;
      }
      if (meta.id === "cloud") {
        entry.group.visible = entry.curScale > 0.02;
        entry.group.position.y = 2.55 + Math.sin(time * 1.7 + 1) * 0.1;
      }
      if (meta.id === "boat") {
        // Shift mini boat slightly aside when shrunk so chest is crystal clear
        const targetX = isBoatShrunk() ? 2.08 : 1.35;
        entry.group.position.x += (targetX - entry.group.position.x) * Math.min(1, dt * 6);
        entry.group.position.y = -0.21 + (isLowTide() ? 0 : Math.sin(time * 2.2) * 0.06 + 0.14);
      }
    }

    // 2. Selection Halo follows currently selected object
    if (selected && objGroups[selected]) {
      const targetObj = objGroups[selected];
      selectRing.visible = !(selected === "cloud" && !isCloudSpawned());
      selectRing.position.set(
        targetObj.group.position.x,
        selected === "moon" || selected === "cloud"
          ? targetObj.group.position.y - 0.85
          : targetObj.group.position.y + 0.06,
        targetObj.group.position.z
      );
      const rScale = 0.85 + targetObj.curScale * 0.45 + Math.sin(time * 4) * 0.04;
      selectRing.scale.setScalar(rScale);
    }

    // 3. Water tide height (Moon L -> High Tide, Moon M -> Mid, Moon S -> Low Tide!)
    const targetWaterY = sizes.moon === 2 ? -0.14 : sizes.moon === 1 ? -0.44 : -0.84;
    waterMesh.position.y += (targetWaterY + Math.sin(time * 2) * 0.025 - waterMesh.position.y) * Math.min(1, dt * 4.5);

    // 4. Oasis water evaporation when Palm = S
    const targetOasisScale = isCloudSpawned() ? 0.01 : 1;
    const os = oasisWater.scale.x + (targetOasisScale - oasisWater.scale.x) * Math.min(1, dt * 5);
    oasisWater.scale.set(os, 1, os);

    // 5. Clam top shell hinge animation
    const targetClamRot = isClamOpen() ? -1.15 : 0;
    clamTopPivot.rotation.x += (targetClamRot - clamTopPivot.rotation.x) * Math.min(1, dt * 7);

    // 6. Sand mound blown away when Cloud = L
    const targetSand = isSandBlown() ? 0.001 : 1;
    const ss = sandPile.scale.x + (targetSand - sandPile.scale.x) * Math.min(1, dt * 5.5);
    sandPile.scale.set(ss, ss, ss);
    sandPile.visible = ss > 0.02;

    // 7. Treasure chest lid swings open when Boat shrunk at Low Tide
    const targetLidRot = isBoatShrunk() ? -1.35 : 0;
    chestLidPivot.rotation.x += (targetLidRot - chestLidPivot.rotation.x) * Math.min(1, dt * 7);

    // 8. Pillars visibility, hover spin, and parabolic flight into Altar Sockets!
    const revealMap = {
      p1: isClamOpen(),
      p2: isSandBlown(),
      p3: isBoatShrunk(),
    };
    for (const [id, p] of Object.entries(pillarObjs)) {
      if (pillarsFound[id]) {
        p.group.visible = true;
        if (p.flying) {
          p.flyT = Math.min(1, p.flyT + dt * 1.45);
          const ease = 1 - Math.pow(1 - p.flyT, 3);
          p.group.position.lerpVectors(p.homePos, p.socketPos, ease);
          p.group.position.y += Math.sin(p.flyT * Math.PI) * 1.9;
          p.group.rotation.y += dt * 7;
          if (p.flyT >= 1) {
            p.flying = false;
            p.group.position.copy(p.socketPos);
            p.group.rotation.y = 0;
            spawnBurst(p.socketPos, p.accentHex, 10, 1.2);
          }
        }
      } else {
        p.group.visible = revealMap[id];
        if (p.group.visible) {
          p.group.position.y = p.homePos.y + Math.sin(time * 3.2) * 0.1;
          p.group.rotation.y += dt * 1.4;
        }
      }
    }

    // 9. Altar Beacon & Socket glow
    const pc = pillarCount();
    altarBeacon.rotation.y += dt * (0.6 + pc * 0.8);
    altarBeacon.position.y = 1.42 + Math.sin(time * 2.5) * 0.08;
    altarBeacon.material.emissiveIntensity = pc === 3 ? 0.95 : 0.18 + pc * 0.2;
    altarLight.intensity = pc === 3 ? 2.4 : pc * 0.55;
    socketPads.forEach((pad, idx) => {
      const lit = pillarsFound[`p${idx + 1}`];
      pad.material.emissiveIntensity = lit ? 0.65 : 0.06;
    });

    // 10. Hidden 3D Green Turtle subtle head bob (visible when tide lowers on back cliff!)
    if (turtleGroup) {
      turtleGroup.position.y = -0.44 + (turtleFound ? Math.abs(Math.sin(time * 4)) * 0.12 : Math.sin(time * 2) * 0.02);
      if (turtleFound) turtleGroup.rotation.y += dt * 1.2;
    }

    // 11. 3D Burst Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        scene.remove(pt.mesh);
        particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= 4.8 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      const frac = 1 - pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(frac);
      pt.mesh.material.opacity = frac;
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  function resizeRenderer() {
    if (!renderer || !canvas) return;
    const wrap = document.getElementById("sizeable3DWrap");
    if (!wrap) return;
    const w = wrap.clientWidth || 720;
    const h = wrap.clientHeight || 450;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function handleCanvasClick(evt) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(scene.children, true);
    for (const h of hits) {
      const ud = h.object.userData;
      if (!ud || !ud.pickType) continue;
      if (ud.pickType === "pillar") {
        const p = pillarObjs[ud.pillarId];
        if (p && p.group.visible && !pillarsFound[ud.pillarId]) {
          collectPillar(ud.pillarId);
          return;
        }
      } else if (ud.pickType === "turtle") {
        if (isLowTide() || turtleFound) {
          collectTurtle();
          return;
        } else {
          setFeedback("水下礁石上好像有个绿色小家伙…先把潮水退掉看看？🌙");
          window.ChimeAudio.tap(4);
          return;
        }
      } else if (ud.pickType === "object") {
        if (ud.objId === "cloud" && !isCloudSpawned()) continue;
        selectObject(ud.objId);
        return;
      }
    }
  }

  function giveHint() {
    if (!pillarsFound.p1) {
      selectObject("clam");
      targetAzimuth = -0.55;
      setFeedback("提示：转到左侧海岸看看那只「海贝 🐚」，把它放大到 L 试试！");
    } else if (!isCloudSpawned()) {
      selectObject("palm");
      targetAzimuth = 0.55;
      setFeedback("提示：把绿洲旁的「棕榈树 🌴」缩小到 S，让阳光把水洼蒸发成云！");
    } else if (!pillarsFound.p2) {
      selectObject("cloud");
      targetAzimuth = 0.85;
      setFeedback("提示：把刚升起的「浮云 ☁️」放大到 L，吹散悬崖上的沙堆！");
    } else if (!isLowTide()) {
      selectObject("moon");
      targetAzimuth = 0.68;
      setFeedback("提示：把天上的「月亮 🌙」缩小到 S，潮水退去后会露出海湾沉船！");
    } else if (!pillarsFound.p3) {
      selectObject("boat");
      targetAzimuth = 0.72;
      setFeedback("提示：把海湾里露出的「沉船 ⛵」缩小到 S，点收宝箱里的最后一根光柱！");
    } else if (!turtleFound) {
      targetAzimuth = Math.PI + 0.25;
      setFeedback("彩蛋提示：退潮后把浮岛旋转 180° 到背面悬崖，有一只绿色小乌龟 🐢 在等你！");
    } else {
      setFeedback("✦ 三根光柱和隐藏小乌龟你全找到啦！真正的 Sizeable 大师！");
    }
  }

  function reset() {
    sizes = { moon: 2, clam: 0, palm: 2, cloud: 0, boat: 2 };
    pillarsFound = { p1: false, p2: false, p3: false };
    selected = "moon";
    solved = false;
    for (const p of Object.values(pillarObjs)) {
      p.flying = false;
      p.flyT = 0;
      p.group.position.copy(p.homePos);
      p.group.visible = false;
    }
    setFeedback("拖拽旋转视角，点击物件后用滚轮或下方按钮缩放");
    renderHud();
  }

  function forceSolveVisual() {
    sizes = { moon: 0, clam: 2, palm: 0, cloud: 2, boat: 0 };
    pillarsFound = { p1: true, p2: true, p3: true };
    solved = true;
    for (const p of Object.values(pillarObjs)) {
      p.flying = false;
      p.flyT = 1;
      p.group.position.copy(p.socketPos);
      p.group.visible = true;
    }
    setFeedback("✦ 三根光柱已归位（别忘了转到岛背面找找那只隐藏小乌龟 🐢）！");
    renderHud();
  }

  return {
    init(onSolve, onTurtle, alreadyUnlocked, alreadyTurtle) {
      onSolveCb = onSolve;
      onTurtleCb = onTurtle;
      solved = Boolean(alreadyUnlocked);
      turtleFound = Boolean(alreadyTurtle);

      canvas = document.getElementById("sizeableCanvas");
      if (!canvas || !T) return;

      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;

      buildScene();
      resizeRenderer();
      window.addEventListener("resize", resizeRenderer);

      if (solved) {
        forceSolveVisual();
      } else {
        renderHud();
      }

      // Pointer drag to orbit 360°, click to pick object/pillar/turtle
      canvas.addEventListener("pointerdown", (e) => {
        isDragging = true;
        dragMoved = 0;
        prevX = e.clientX;
        prevY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener("pointermove", (e) => {
        if (!isDragging) return;
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;
        dragMoved += Math.hypot(dx, dy);
        targetAzimuth -= dx * 0.0085;
        targetPolar = Math.max(0.55, Math.min(1.22, targetPolar - dy * 0.005));
      });
      canvas.addEventListener("pointerup", (e) => {
        if (!isDragging) return;
        isDragging = false;
        if (dragMoved < 6) handleCanvasClick(e);
      });

      // Scroll wheel scales selected object directly like real Sizeable!
      let wheelLock = 0;
      canvas.addEventListener(
        "wheel",
        (e) => {
          const now = Date.now();
          e.preventDefault();
          if (now - wheelLock < 200) return;
          wheelLock = now;
          changeScale(e.deltaY < 0 ? 1 : -1);
        },
        { passive: false }
      );

      document.getElementById("orbitLeft")?.addEventListener("click", () => {
        targetAzimuth -= Math.PI / 3;
      });
      document.getElementById("orbitRight")?.addEventListener("click", () => {
        targetAzimuth += Math.PI / 3;
      });
      document.getElementById("sizeableShrink")?.addEventListener("click", () => changeScale(-1));
      document.getElementById("sizeableGrow")?.addEventListener("click", () => changeScale(1));
      document.getElementById("sizeableHint")?.addEventListener("click", giveHint);
      document.getElementById("sizeableReset")?.addEventListener("click", reset);

      if (!rafId) rafId = requestAnimationFrame(animate);
    },
    forceSolveVisual,
    reset,
    // Clean helpers for interactive testing
    _collectPillar: collectPillar,
    _collectTurtle: collectTurtle,
    _orbitToBack() {
      targetAzimuth = Math.PI + 0.25;
      azimuth = targetAzimuth;
    },
  };
})();
