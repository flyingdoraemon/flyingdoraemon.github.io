/**
 * 碑 II · 真 3D 可旋转 Sizeable 浮岛（忠实还原原版交互与 Seaside/Desert 关卡机制）
 *
 * 交互方式（还原原版）：
 *  - 光标悬停在物体上直接滚轮放大/缩小（无需先选中，触屏可轻点循环缩放）
 *  - 拖拽空白处 360° 自由旋转浮岛
 *  - 点击发光石柱 / 隐藏小乌龟直接拾取
 *
 * 忠实细节：
 *  - 暗色星空夜幕 + 银灰陨石坑月球（直观联想潮汐）
 *  - 原版 Seaside 小乌龟藏在「月球背面」，转视角绕到月球后方即可找到 🐢
 *  - 珍珠稳稳托在海贝下壳中心，上壳掀开露出珍珠与光柱 #1
 *  - 清晰凹陷绿洲水坑 + 棕榈树缩小后持续蒸发水汽粒子上升成云 + 浮云放大后吹出白色风流吹散沙丘露光柱 #2
 *  - 宝箱完全绑定在沉船内部，其他状态下绝不提前显示；仅退潮（月亮=S）后缩小沉船至 S 时弹出宝箱，再放大宝箱开盖得光柱 #3！
 */
window.SizeablePuzzle = (function () {
  const T = window.THREE;

  const SCALES = {
    moon:  [0.44, 0.82, 1.24],
    clam:  [0.58, 0.94, 1.36],
    palm:  [0.42, 0.82, 1.22],
    cloud: [0.52, 0.94, 1.46],
    boat:  [0.42, 0.82, 1.16],
    chest: [0.68, 1.02, 1.42],
  };

  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let rafId = null;
  let lastTs = 0;

  // Camera orbit
  let targetAzimuth = 0.66;
  let azimuth = 0.66;
  let targetPolar = 0.97;
  let polar = 0.97;
  const CAM_RADIUS = 15.8;

  // Puzzle state
  let sizes = { moon: 2, clam: 0, palm: 2, cloud: 0, boat: 2, chest: 0 };
  let hoveredObj = null;
  let hoveredPick = null; // "pillar" | "turtle" | null
  let chestRevealed = false;
  let pillarsFound = { p1: false, p2: false, p3: false };
  let turtleFound = false;
  let turtleVanishT = 0; // 0 = intact, 0..1 vanishing pop, 1 = gone
  let solved = false;
  let onSolveCb = null;
  let onTurtleCb = null;

  // Scene refs
  const objGroups = {};
  const pillarObjs = {};
  let waterMesh = null;
  let oasisWater = null;
  let oasisRipple1 = null;
  let oasisRipple2 = null;
  let clamTopPivot = null;
  let chestLidPivot = null;
  let sandPile = null;
  let hoverRing = null;
  let turtleGroup = null;
  let altarBeacon = null;
  let altarLight = null;
  const socketPads = [];
  const particles = [];
  const windStreaks = [];
  let steamTimer = 0;
  let windTimer = 0;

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
  function isChestActive() {
    return chestRevealed && isLowTide();
  }
  function isChestOpen() {
    return isChestActive() && sizes.chest === 2;
  }
  function pillarCount() {
    return Object.values(pillarsFound).filter(Boolean).length;
  }

  function spawnBurst(pos, color = 0xffe49c, count = 10, spread = 1.4) {
    const geo = new T.IcosahedronGeometry(0.1, 0);
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 }));
      m.position.copy(pos);
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = (0.65 + Math.random() * 0.85) * spread;
      const vel = new T.Vector3(Math.cos(ang) * spd, 1.3 + Math.random() * 1.2, Math.sin(ang) * spd);
      scene.add(m);
      particles.push({ mesh: m, vel, gravity: 4.5, life: 0, maxLife: 0.52 + Math.random() * 0.22 });
    }
  }

  // Rising white steam particles from oasis to cloud during evaporation
  function spawnSteamPuff() {
    const m = new T.Mesh(
      new T.IcosahedronGeometry(0.11 + Math.random() * 0.06, 0),
      new T.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.65 })
    );
    m.position.set(
      -0.35 + (Math.random() - 0.5) * 0.7,
      0.34,
      -0.05 + (Math.random() - 0.5) * 0.7
    );
    const vel = new T.Vector3(0.32 + (Math.random() - 0.5) * 0.22, 1.35 + Math.random() * 0.45, -0.32);
    scene.add(m);
    particles.push({ mesh: m, vel, gravity: -0.25, life: 0, maxLife: 1.45 });
  }

  // Blowing wind ribbon & sand grains from Cloud -> Sand Mound
  function spawnWindGust() {
    const streak = new T.Mesh(
      new T.BoxGeometry(0.75, 0.045, 0.045),
      new T.MeshBasicMaterial({ color: 0xeef8ff, transparent: true, opacity: 0.65 })
    );
    const base = objGroups.cloud.group.position;
    streak.position.set(
      base.x + 0.1 + (Math.random() - 0.5) * 0.35,
      base.y - 0.35 + (Math.random() - 0.5) * 0.45,
      base.z + (Math.random() - 0.5) * 0.45
    );
    streak.rotation.z = -0.68;
    const vel = new T.Vector3(1.9, -1.65, -0.22);
    scene.add(streak);
    windStreaks.push({ mesh: streak, vel, life: 0, maxLife: 0.72 });

    // Also scatter warm sand grains while mound is blowing away
    if (sandPile.scale.x > 0.06) {
      const grain = new T.Mesh(
        new T.IcosahedronGeometry(0.08, 0),
        new T.MeshBasicMaterial({ color: 0xf1d49c, transparent: true, opacity: 0.85 })
      );
      grain.position.set(1.5 + (Math.random() - 0.5) * 0.5, 0.65 + Math.random() * 0.4, -1.0 + (Math.random() - 0.5) * 0.5);
      scene.add(grain);
      particles.push({
        mesh: grain,
        vel: new T.Vector3(2.2 + Math.random(), 0.7 + Math.random() * 0.8, -0.5 + Math.random()),
        gravity: 2.2,
        life: 0,
        maxLife: 0.65,
      });
    }
  }

  function buildTurtleMesh() {
    const g = new T.Group();
    const shell = new T.Mesh(
      new T.DodecahedronGeometry(0.22, 0),
      flatMat(0x3ba368, { emissive: 0x1d5235, emissiveIntensity: 0.25 })
    );
    shell.scale.set(1.1, 0.7, 1.25);
    shell.position.y = 0.12;
    g.add(shell);

    const skinMat = flatMat(0x7dd18a);
    const head = new T.Mesh(new T.IcosahedronGeometry(0.105, 0), skinMat);
    head.position.set(0, 0.13, 0.29);
    g.add(head);

    const eyeMat = new T.MeshBasicMaterial({ color: 0x121a16 });
    const eyeL = new T.Mesh(new T.SphereGeometry(0.022, 6, 6), eyeMat);
    eyeL.position.set(0.05, 0.16, 0.36);
    const eyeR = eyeL.clone();
    eyeR.position.x = -0.05;
    g.add(eyeL, eyeR);

    for (const [fx, fz] of [[-0.17, 0.12], [0.17, 0.12], [-0.16, -0.14], [0.16, -0.14]]) {
      const foot = new T.Mesh(new T.BoxGeometry(0.095, 0.06, 0.13), skinMat);
      foot.position.set(fx, 0.04, fz);
      g.add(foot);
    }

    const hit = new T.Mesh(new T.SphereGeometry(0.38, 8, 8), new T.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.14;
    g.add(hit);

    g.traverse((ch) => {
      ch.userData.pickType = "turtle";
    });
    return g;
  }

  function buildScene() {
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(29, 16 / 10, 0.1, 120);
    updateCamera(1);

    // Night-moonlight atmospheric lighting (crisp silver moonlight + warm island fill)
    const hemi = new T.HemisphereLight(0xdbe8ff, 0x4b5f78, 1.15);
    scene.add(hemi);

    const moonKey = new T.DirectionalLight(0xeef4ff, 1.32);
    moonKey.position.set(8, 13, 8);
    moonKey.castShadow = true;
    moonKey.shadow.mapSize.set(1024, 1024);
    moonKey.shadow.camera.near = 2;
    moonKey.shadow.camera.far = 32;
    moonKey.shadow.camera.left = -6.5;
    moonKey.shadow.camera.right = 6.5;
    moonKey.shadow.camera.top = 6.5;
    moonKey.shadow.camera.bottom = -6.5;
    moonKey.shadow.bias = -0.0008;
    scene.add(moonKey);

    const warmFill = new T.DirectionalLight(0xffdcb2, 0.55);
    warmFill.position.set(-7, 6, -8);
    scene.add(warmFill);

    // Subtle 3D Night Sky Starfield (makes dark backdrop clearly read as night/Moon!)
    const starGeo = new T.OctahedronGeometry(0.06, 0);
    const starMat = new T.MeshBasicMaterial({ color: 0xfff8e2, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 48; i++) {
      const s = new T.Mesh(starGeo, starMat);
      const theta = (i * 2.39996) % (Math.PI * 2);
      const phi = 0.25 + ((i * 0.37) % 1.05);
      const rad = 18 + (i % 5) * 2.4;
      s.position.set(
        rad * Math.sin(phi) * Math.cos(theta),
        rad * Math.cos(phi) + 2,
        rad * Math.sin(phi) * Math.sin(theta)
      );
      s.scale.setScalar(0.55 + (i % 3) * 0.35);
      scene.add(s);
    }

    // ---------- Floating Low-Poly Island ----------
    const island = new T.Group();
    scene.add(island);

    const underMain = new T.Mesh(new T.CylinderGeometry(3.85, 1.5, 2.3, 8), flatMat(0x5e5864));
    underMain.position.set(0, -1.62, 0);
    underMain.rotation.y = Math.PI / 8;
    underMain.receiveShadow = true;
    island.add(underMain);

    const underSpire = new T.Mesh(new T.ConeGeometry(1.4, 1.45, 6), flatMat(0x736c79));
    underSpire.position.set(0.25, -3.28, -0.15);
    underSpire.rotation.x = Math.PI;
    island.add(underSpire);

    // Beach / Seafloor Slab
    const sandBase = new T.Mesh(new T.BoxGeometry(5.6, 0.46, 5.6), flatMat(0xe5cda5));
    sandBase.position.set(0, -0.44, 0);
    sandBase.receiveShadow = true;
    sandBase.castShadow = true;
    island.add(sandBase);

    // Upper Grass Lawn around recessed Oasis Pond (4 border slabs leaving a REAL sunken pond pit!)
    const lawnMat = flatMat(0x7db383);
    // Back lawn strip
    const lBack = new T.Mesh(new T.BoxGeometry(3.55, 0.52, 1.65), lawnMat);
    lBack.position.set(-1.0, 0.03, -1.75);
    lBack.receiveShadow = true; lBack.castShadow = true;
    // Left lawn strip
    const lLeft = new T.Mesh(new T.BoxGeometry(1.68, 0.52, 1.6), lawnMat);
    lLeft.position.set(-1.94, 0.03, -0.12);
    lLeft.receiveShadow = true; lLeft.castShadow = true;
    // Front lawn strip
    const lFront = new T.Mesh(new T.BoxGeometry(3.55, 0.52, 0.45), lawnMat);
    lFront.position.set(-1.0, 0.03, 0.46);
    lFront.receiveShadow = true; lFront.castShadow = true;
    // Right thin divider strip
    const lRight = new T.Mesh(new T.BoxGeometry(0.44, 0.52, 1.6), lawnMat);
    lRight.position.set(0.56, 0.03, -0.12);
    lRight.receiveShadow = true; lRight.castShadow = true;
    island.add(lBack, lLeft, lFront, lRight);

    // Sunken Oasis Pond Basin (unmistakable turquoise pond with sandy floor + white shoreline + ripples!)
    const oasisFloor = new T.Mesh(new T.BoxGeometry(1.52, 0.16, 1.35), flatMat(0xc8ae84));
    oasisFloor.position.set(-0.38, -0.14, -0.32);
    oasisFloor.receiveShadow = true;
    island.add(oasisFloor);

    const oasisInnerRim = new T.Mesh(
      new T.RingGeometry(0.56, 0.64, 16),
      new T.MeshBasicMaterial({ color: 0xeef8fa, side: T.DoubleSide, transparent: true, opacity: 0.55 })
    );
    oasisInnerRim.rotation.x = -Math.PI / 2;
    oasisInnerRim.position.set(-0.38, 0.19, -0.32);
    island.add(oasisInnerRim);

    oasisWater = new T.Group();
    oasisWater.position.set(-0.38, 0.14, -0.32);
    const pondSurface = new T.Mesh(
      new T.BoxGeometry(1.42, 0.12, 1.24),
      new T.MeshStandardMaterial({
        color: 0x3eb8d0,
        emissive: 0x165568,
        emissiveIntensity: 0.25,
        roughness: 0.15,
        transparent: true,
        opacity: 0.88,
        flatShading: true,
      })
    );
    oasisWater.add(pondSurface);

    oasisRipple1 = new T.Mesh(
      new T.RingGeometry(0.18, 0.23, 14),
      new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, transparent: true, opacity: 0.55 })
    );
    oasisRipple1.rotation.x = -Math.PI / 2;
    oasisRipple1.position.y = 0.07;
    oasisWater.add(oasisRipple1);

    oasisRipple2 = new T.Mesh(
      new T.RingGeometry(0.36, 0.4, 14),
      new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, transparent: true, opacity: 0.35 })
    );
    oasisRipple2.rotation.x = -Math.PI / 2;
    oasisRipple2.position.y = 0.07;
    oasisWater.add(oasisRipple2);
    island.add(oasisWater);

    // Side Sandstone Cliff (Right-Back, holds Sand Mound & Lighthouse)
    const cliffRight = new T.Mesh(new T.BoxGeometry(2.05, 0.65, 2.4), flatMat(0xdfc097));
    cliffRight.position.set(1.75, 0.08, -1.35);
    cliffRight.receiveShadow = true;
    cliffRight.castShadow = true;
    island.add(cliffRight);

    // Miniature Lighthouse
    const lhBase = new T.Mesh(new T.CylinderGeometry(0.26, 0.34, 1.05, 7), flatMat(0xf8f3ea));
    lhBase.position.set(2.25, 0.92, -2.02);
    lhBase.castShadow = true;
    island.add(lhBase);
    const lhStripe = new T.Mesh(new T.CylinderGeometry(0.28, 0.31, 0.28, 7), flatMat(0xde8273));
    lhStripe.position.set(2.25, 1.02, -2.02);
    island.add(lhStripe);
    const lhRoof = new T.Mesh(new T.ConeGeometry(0.32, 0.4, 7), flatMat(0x5b8f98));
    lhRoof.position.set(2.25, 1.64, -2.02);
    lhRoof.castShadow = true;
    island.add(lhRoof);

    // ---------- Altar + 3 Pillar Square Sockets ----------
    const altar = new T.Group();
    altar.position.set(-1.25, 0.32, -1.78);
    island.add(altar);

    const altarDeck = new T.Mesh(new T.BoxGeometry(2.1, 0.16, 0.96), flatMat(0xe8dfd0));
    altarDeck.receiveShadow = true; altarDeck.castShadow = true;
    altar.add(altarDeck);

    const archL = new T.Mesh(new T.BoxGeometry(0.15, 0.82, 0.15), flatMat(0xdf9584));
    archL.position.set(-0.6, 0.46, -0.32); archL.castShadow = true;
    const archR = new T.Mesh(new T.BoxGeometry(0.15, 0.82, 0.15), flatMat(0x669aa2));
    archR.position.set(0.6, 0.46, -0.32); archR.castShadow = true;
    const archTop = new T.Mesh(new T.BoxGeometry(1.46, 0.15, 0.18), flatMat(0xf4eadb));
    archTop.position.set(0, 0.92, -0.32); archTop.castShadow = true;
    altar.add(archL, archR, archTop);

    altarBeacon = new T.Mesh(
      new T.OctahedronGeometry(0.22, 0),
      new T.MeshStandardMaterial({ color: 0xffe492, emissive: 0xdf9e42, emissiveIntensity: 0.15, flatShading: true })
    );
    altarBeacon.position.set(0, 1.38, -0.32);
    altar.add(altarBeacon);

    altarLight = new T.PointLight(0xffda7b, 0, 6);
    altarLight.position.set(-1.25, 1.75, -2.05);
    island.add(altarLight);

    const socketWorldPos = [];
    for (let i = 0; i < 3; i++) {
      const sx = -0.6 + i * 0.6;
      const pad = new T.Mesh(
        new T.BoxGeometry(0.4, 0.05, 0.4),
        flatMat(0xd3c2ab, { emissive: 0xdf9e42, emissiveIntensity: 0.08 })
      );
      pad.position.set(sx, 0.1, 0.14);
      pad.receiveShadow = true;
      altar.add(pad);
      socketPads.push(pad);
      socketWorldPos.push(new T.Vector3(-1.25 + sx, 0.88, -1.64));
    }

    // ---------- Sea Tide Water Plane (driven by Moon!) ----------
    waterMesh = new T.Mesh(
      new T.BoxGeometry(6.35, 0.56, 6.35),
      new T.MeshStandardMaterial({
        color: 0x3fa4b8,
        emissive: 0x103645,
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.08,
        transparent: true,
        opacity: 0.68,
        flatShading: true,
      })
    );
    waterMesh.position.set(0, -0.14, 0);
    island.add(waterMesh);

    // Hover Highlight Ring (only appears when cursor hovers a scalable object!)
    hoverRing = new T.Mesh(
      new T.RingGeometry(0.68, 0.8, 24),
      new T.MeshBasicMaterial({ color: 0xf7ca6a, side: T.DoubleSide, transparent: true, opacity: 0.88 })
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    scene.add(hoverRing);

    // ---------- Object 1: 🌙 SILVER CRATERED MOON + HIDDEN TURTLE ON ITS BACK SIDE! ----------
    const moonGroup = new T.Group();
    const moonVisual = new T.Group();
    const moonBody = new T.Mesh(
      new T.IcosahedronGeometry(0.68, 1),
      flatMat(0xe4eaf4, { emissive: 0x8ea6cc, emissiveIntensity: 0.28, roughness: 0.85 })
    );
    moonVisual.add(moonBody);

    const craterMat = flatMat(0xa5b1c5);
    for (const [cx, cy, cz, cr] of [
      [0.34, 0.22, 0.48, 0.15],
      [-0.28, -0.18, 0.54, 0.19],
      [0.14, 0.42, -0.35, 0.14],
      [-0.44, 0.24, -0.28, 0.16],
    ]) {
      const c = new T.Mesh(new T.IcosahedronGeometry(cr, 0), craterMat);
      c.position.set(cx, cy, cz);
      moonVisual.add(c);
    }

    // Authentic Sizeable Level 1-2 (Seaside) Hidden Turtle clinging to the BACK side of the Moon!
    turtleGroup = buildTurtleMesh();
    turtleGroup.position.set(-0.34, -0.04, -0.56);
    turtleGroup.rotation.set(-Math.PI / 2, 0.2, 0.48);
    moonVisual.add(turtleGroup);

    moonGroup.position.set(3.05, 3.15, -1.55);
    moonGroup.add(moonVisual);
    tagInteractive(moonGroup, "moon", true); // preserve turtle's pickType!
    scene.add(moonGroup);
    registerObj("moon", moonGroup, moonVisual, SCALES.moon[sizes.moon]);

    // ---------- Object 2: 🐚 CLAM SHELL (Pearl FIXED on bottom shell!) ----------
    const clamGroup = new T.Group();
    const clamVisual = new T.Group();
    const shellMat = flatMat(0xf0b1ac);
    const bottomShell = new T.Mesh(new T.CylinderGeometry(0.56, 0.42, 0.18, 7), shellMat);
    bottomShell.position.y = 0.09;
    bottomShell.castShadow = true;
    bottomShell.receiveShadow = true;
    clamVisual.add(bottomShell);

    // Pearl properly nestled on the BOTTOM shell!
    const pearl = new T.Mesh(
      new T.SphereGeometry(0.14, 10, 10),
      new T.MeshStandardMaterial({ color: 0xfff8f0, emissive: 0xffe0c4, emissiveIntensity: 0.25, roughness: 0.25 })
    );
    pearl.position.set(0, 0.22, 0.02);
    clamVisual.add(pearl);

    clamTopPivot = new T.Group();
    clamTopPivot.position.set(0, 0.18, -0.42);
    const topShell = new T.Mesh(new T.CylinderGeometry(0.4, 0.56, 0.2, 7), shellMat);
    topShell.position.set(0, 0.1, 0.42);
    topShell.castShadow = true;
    clamTopPivot.add(topShell);
    clamVisual.add(clamTopPivot);

    clamGroup.position.set(-2.05, -0.21, 1.55);
    clamGroup.rotation.y = 0.65;
    clamGroup.add(clamVisual);
    tagInteractive(clamGroup, "clam");
    scene.add(clamGroup);
    registerObj("clam", clamGroup, clamVisual, SCALES.clam[sizes.clam]);

    // ---------- Object 3: 🌴 PALM TREE ----------
    const palmGroup = new T.Group();
    const palmVisual = new T.Group();
    const trunkMat = flatMat(0x9a6b4e);
    for (let i = 0; i < 4; i++) {
      const seg = new T.Mesh(new T.CylinderGeometry(0.12 - i * 0.015, 0.15 - i * 0.015, 0.48, 6), trunkMat);
      seg.position.set(i * 0.07, 0.24 + i * 0.42, 0);
      seg.rotation.z = -0.09 * i;
      seg.castShadow = true;
      palmVisual.add(seg);
    }
    const frondMat = flatMat(0x4f9973);
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6;
      const frond = new T.Mesh(new T.ConeGeometry(0.24, 0.94, 4), frondMat);
      frond.position.set(0.22 + Math.cos(ang) * 0.42, 1.82, Math.sin(ang) * 0.42);
      frond.rotation.z = -Math.PI / 2.6;
      frond.rotation.y = -ang;
      frond.castShadow = true;
      palmVisual.add(frond);
    }
    palmGroup.position.set(-1.55, 0.28, -0.22);
    palmGroup.add(palmVisual);
    tagInteractive(palmGroup, "palm");
    scene.add(palmGroup);
    registerObj("palm", palmGroup, palmVisual, SCALES.palm[sizes.palm]);

    // ---------- Object 4: ☁️ CLOUD (evaporated from oasis) ----------
    const cloudGroup = new T.Group();
    const cloudVisual = new T.Group();
    const cloudMat = flatMat(0xf5f9ff, { emissive: 0x3b4d68, emissiveIntensity: 0.15 });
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
    cloudGroup.position.set(0.32, 2.52, -0.82);
    cloudGroup.add(cloudVisual);
    tagInteractive(cloudGroup, "cloud");
    scene.add(cloudGroup);
    registerObj("cloud", cloudGroup, cloudVisual, 0.001);

    // Sand Mound on right cliff
    sandPile = new T.Mesh(new T.ConeGeometry(0.86, 0.85, 7), flatMat(0xe8cb96));
    sandPile.position.set(1.5, 0.82, -1.0);
    sandPile.castShadow = true;
    sandPile.receiveShadow = true;
    island.add(sandPile);

    // ---------- Object 5: ⛵ SHIPWRECK BOAT ----------
    const boatGroup = new T.Group();
    const boatVisual = new T.Group();
    const hull = new T.Mesh(new T.BoxGeometry(1.32, 0.38, 0.7), flatMat(0x9a6448));
    hull.position.y = 0.22; hull.castShadow = true;
    boatVisual.add(hull);
    const bow = new T.Mesh(new T.ConeGeometry(0.45, 0.54, 4), flatMat(0x845238));
    bow.rotation.z = -Math.PI / 2; bow.rotation.x = Math.PI / 4;
    bow.position.set(0.9, 0.22, 0); bow.castShadow = true;
    boatVisual.add(bow);
    const mast = new T.Mesh(new T.CylinderGeometry(0.04, 0.05, 1.22, 6), flatMat(0x6c432e));
    mast.position.set(0.05, 0.88, 0); mast.castShadow = true;
    boatVisual.add(mast);
    const sail = new T.Mesh(new T.BoxGeometry(0.05, 0.7, 0.56), flatMat(0xfdf7eb));
    sail.position.set(0.12, 1.0, 0); sail.rotation.y = 0.22; sail.castShadow = true;
    boatVisual.add(sail);

    boatGroup.position.set(1.35, -0.22, 1.42);
    boatGroup.rotation.set(0.08, -0.52, 0.16);
    boatGroup.add(boatVisual);
    tagInteractive(boatGroup, "boat");
    scene.add(boatGroup);
    registerObj("boat", boatGroup, boatVisual, SCALES.boat[sizes.boat]);

    // ---------- Object 6: 🧰 BOUND CHEST (100% hidden until Low Tide + Boat shrunk to S, then scale Chest -> L to open!) ----------
    const chestGroup = new T.Group();
    const chestVisual = new T.Group();
    const chestBase = new T.Mesh(new T.BoxGeometry(0.56, 0.3, 0.4), flatMat(0x8c5a3a));
    chestBase.position.y = 0.15; chestBase.castShadow = true;
    chestVisual.add(chestBase);
    const chestBand = new T.Mesh(new T.BoxGeometry(0.58, 0.08, 0.42), flatMat(0xe5b14e));
    chestBand.position.y = 0.24;
    chestVisual.add(chestBand);
    chestLidPivot = new T.Group();
    chestLidPivot.position.set(0, 0.3, -0.2);
    const chestLid = new T.Mesh(new T.BoxGeometry(0.56, 0.14, 0.4), flatMat(0xa36d47));
    chestLid.position.set(0, 0.07, 0.2); chestLid.castShadow = true;
    chestLidPivot.add(chestLid);
    chestVisual.add(chestLidPivot);

    chestGroup.position.set(1.22, -0.2, 1.38);
    chestGroup.add(chestVisual);
    chestGroup.visible = false;
    tagInteractive(chestGroup, "chest");
    scene.add(chestGroup);
    registerObj("chest", chestGroup, chestVisual, 0.001);

    // ---------- 3 Collectible Pillars ----------
    createPillar("p1", new T.Vector3(-2.05, 0.48, 1.55), socketWorldPos[0], 0x9decf5);
    createPillar("p2", new T.Vector3(1.5, 0.85, -1.0), socketWorldPos[1], 0xaef2c2);
    createPillar("p3", new T.Vector3(1.22, 0.56, 1.38), socketWorldPos[2], 0xffe28f);
  }

  function createPillar(id, homePos, socketPos, accentHex) {
    const g = new T.Group();
    const body = new T.Mesh(
      new T.CylinderGeometry(0.13, 0.16, 0.72, 6),
      flatMat(0xfdf8ef, { emissive: accentHex, emissiveIntensity: 0.38 })
    );
    body.castShadow = true;
    g.add(body);
    const cap = new T.Mesh(new T.OctahedronGeometry(0.14, 0), new T.MeshBasicMaterial({ color: accentHex }));
    cap.position.y = 0.48;
    g.add(cap);
    const hit = new T.Mesh(new T.CylinderGeometry(0.32, 0.32, 1.0, 6), new T.MeshBasicMaterial({ visible: false }));
    g.add(hit);

    g.position.copy(homePos);
    g.visible = false;
    g.traverse((ch) => {
      ch.userData.pickType = "pillar";
      ch.userData.pillarId = id;
    });
    scene.add(g);

    pillarObjs[id] = { group: g, homePos: homePos.clone(), socketPos: socketPos.clone(), flyT: 0, flying: false, accentHex };
  }

  function tagInteractive(group, id, keepExisting = false) {
    group.traverse((ch) => {
      if (keepExisting && ch.userData.pickType) return;
      ch.userData.pickType = "object";
      ch.userData.objId = id;
    });
  }

  function registerObj(id, group, visual, startScale) {
    visual.scale.setScalar(startScale);
    objGroups[id] = { group, visual, curScale: startScale, vel: 0, squash: 0 };
  }

  function updateCamera(lerpFactor) {
    azimuth += (targetAzimuth - azimuth) * lerpFactor;
    polar += (targetPolar - polar) * lerpFactor;
    camera.position.set(
      CAM_RADIUS * Math.sin(polar) * Math.sin(azimuth),
      CAM_RADIUS * Math.cos(polar) + 0.55,
      CAM_RADIUS * Math.sin(polar) * Math.cos(azimuth)
    );
    camera.lookAt(0, 0.35, 0);
  }

  function scaleObject(id, delta) {
    if (!id || !SCALES[id]) return;
    if (id === "cloud" && !isCloudSpawned()) return;
    if (id === "chest" && !isChestActive()) return;

    const cur = sizes[id];
    const next = Math.max(0, Math.min(2, cur + delta));
    if (next === cur) return;

    sizes[id] = next;
    const entry = objGroups[id];
    entry.squash = delta > 0 ? 0.34 : -0.32;
    spawnBurst(entry.group.position.clone().add(new T.Vector3(0, 0.35, 0)), delta > 0 ? 0xffe49c : 0x9ce2ee, 9, 1.3);
    window.ChimeAudio.sizeablePop(delta > 0);

    // Pop out the bound Treasure Chest ONLY when Low Tide + Boat reaches S!
    if (id === "boat" && next === 0 && isLowTide() && !chestRevealed) {
      chestRevealed = true;
      sizes.chest = 0;
      objGroups.chest.squash = 0.45;
      spawnBurst(objGroups.chest.group.position.clone().add(new T.Vector3(0, 0.3, 0)), 0xffe08a, 14, 1.6);
      window.ChimeAudio.tap(6);
    }
    // Also reveal chest if boat was already S and player drains the tide afterward!
    if (id === "moon" && next === 0 && sizes.boat === 0 && !chestRevealed) {
      chestRevealed = true;
      sizes.chest = 0;
      objGroups.chest.squash = 0.45;
      spawnBurst(objGroups.chest.group.position.clone().add(new T.Vector3(0, 0.3, 0)), 0xffe08a, 14, 1.6);
    }

    if (id === "palm" && next === 0) {
      spawnBurst(objGroups.cloud.group.position, 0xffffff, 12, 1.5);
    }
    updateHoverPill();
  }

  function collectPillar(id) {
    if (pillarsFound[id]) return;
    pillarsFound[id] = true;
    const p = pillarObjs[id];
    p.flying = true;
    p.flyT = 0;
    spawnBurst(p.group.position, p.accentHex, 14, 1.7);
    window.ChimeAudio.gem();
    syncCounters();

    if (pillarCount() === 3 && !solved) {
      solved = true;
      const hl = document.getElementById("sizeableHintLine");
      if (hl) hl.hidden = true;
      if (onSolveCb) onSolveCb();
    }
  }

  function collectTurtle() {
    if (turtleFound) return;
    turtleFound = true;
    turtleVanishT = 0.01; // trigger authentic Sizeable pop-and-disappear animation!
    const worldPos = new T.Vector3();
    turtleGroup.getWorldPosition(worldPos);
    spawnBurst(worldPos, 0x6ce3a5, 18, 2.0);
    window.ChimeAudio.turtle();
    syncCounters();
    if (onTurtleCb) onTurtleCb();
  }

  function syncCounters() {
    const pEl = document.getElementById("sizeablePillarCount");
    if (pEl) pEl.textContent = `🏛️ ${pillarCount()}/3`;
    const tEl = document.getElementById("sizeableTurtleBadge");
    if (tEl) {
      tEl.textContent = turtleFound ? "🐢 1/1" : "🐢 0/1";
      tEl.classList.toggle("found", turtleFound);
    }
  }

  function updateHoverPill() {
    const pill = document.getElementById("sizeableHoverPill");
    if (!pill) return;
    if (hoveredPick === "pillar") {
      pill.textContent = "点击拾取光柱";
      pill.hidden = false;
    } else if (hoveredPick === "turtle") {
      pill.textContent = "🐢 点击！";
      pill.hidden = false;
    } else if (hoveredObj) {
      const lbl = ["S", "M", "L"][sizes[hoveredObj]];
      pill.textContent = `滚轮缩放 · ${lbl}`;
      pill.hidden = false;
    } else {
      pill.hidden = true;
    }
  }

  function raycastAt(evt) {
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
        if (p && p.group.visible && !pillarsFound[ud.pillarId]) return { type: "pillar", id: ud.pillarId };
      } else if (ud.pickType === "turtle") {
        if (!turtleFound && turtleGroup.visible) return { type: "turtle" };
        continue;
      } else if (ud.pickType === "object") {
        if (ud.objId === "cloud" && !isCloudSpawned()) continue;
        if (ud.objId === "chest" && !isChestActive()) continue;
        return { type: "object", id: ud.objId };
      }
    }
    return null;
  }

  function animate(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const time = ts * 0.001;

    updateCamera(Math.min(1, dt * 8.5));

    // 1. Damped elastic scaling for all objects
    for (const id of Object.keys(SCALES)) {
      const entry = objGroups[id];
      const hidden = (id === "cloud" && !isCloudSpawned()) || (id === "chest" && !isChestActive());
      const target = hidden ? 0.001 : SCALES[id][sizes[id]];

      const force = (target - entry.curScale) * 145;
      entry.vel = (entry.vel + force * dt) * Math.exp(-10.5 * dt);
      entry.curScale = Math.max(0.001, entry.curScale + entry.vel * dt);
      entry.squash *= Math.exp(-9 * dt);

      const sy = entry.curScale * (1 + entry.squash * 0.34);
      const sxz = entry.curScale * (1 - entry.squash * 0.17);
      entry.visual.scale.set(sxz, sy, sxz);

      if (id === "moon") {
        entry.group.position.y = 3.15 + Math.sin(time * 1.2) * 0.1;
      } else if (id === "cloud") {
        entry.group.visible = entry.curScale > 0.025;
        entry.group.position.y = 2.52 + Math.sin(time * 1.6 + 1) * 0.09;
      } else if (id === "chest") {
        entry.group.visible = entry.curScale > 0.025;
      } else if (id === "boat") {
        // Sunken shipwreck rests tilted on the seabed (NOT floating on water!); shifts aside when shrunk at low tide
        const targetX = isChestActive() && sizes.boat === 0 ? 2.15 : 1.35;
        entry.group.position.x += (targetX - entry.group.position.x) * Math.min(1, dt * 6);
        entry.group.position.y = -0.22;
      }
    }

    // Vanishing turtle pop-out animation (authentic Sizeable: disappears once clicked!)
    if (turtleGroup && turtleVanishT > 0 && turtleVanishT < 1) {
      turtleVanishT = Math.min(1, turtleVanishT + dt * 3.1);
      const s = Math.max(0.001, (1 - turtleVanishT) * (1 + Math.sin(turtleVanishT * Math.PI) * 0.45));
      turtleGroup.scale.setScalar(s);
      turtleGroup.rotation.z += dt * 10;
      if (turtleVanishT >= 1) {
        turtleGroup.visible = false;
      }
    }

    // 2. Hover Highlight Ring
    if (hoveredObj && objGroups[hoveredObj]) {
      const targetObj = objGroups[hoveredObj];
      hoverRing.visible = targetObj.group.visible;
      hoverRing.position.set(
        targetObj.group.position.x,
        hoveredObj === "moon" || hoveredObj === "cloud"
          ? targetObj.group.position.y - 0.88
          : targetObj.group.position.y + 0.06,
        targetObj.group.position.z
      );
      hoverRing.scale.setScalar(0.82 + targetObj.curScale * 0.44 + Math.sin(time * 5) * 0.035);
    } else {
      hoverRing.visible = false;
    }

    // 3. Tide height
    const targetWaterY = sizes.moon === 2 ? -0.13 : sizes.moon === 1 ? -0.44 : -0.84;
    waterMesh.position.y += (targetWaterY + Math.sin(time * 2) * 0.022 - waterMesh.position.y) * Math.min(1, dt * 4.5);

    // 4. Oasis pond ripples & evaporation steam animation!
    const evaporating = isCloudSpawned();
    const targetOasisScale = evaporating ? 0.02 : 1;
    const os = oasisWater.scale.x + (targetOasisScale - oasisWater.scale.x) * Math.min(1, dt * 2.8);
    oasisWater.scale.set(os, 1, os);
    oasisWater.visible = os > 0.04;
    if (!evaporating) {
      const r1 = 0.75 + ((time * 0.55) % 1) * 0.8;
      oasisRipple1.scale.setScalar(r1);
      oasisRipple1.material.opacity = (1 - ((time * 0.55) % 1)) * 0.55;
      const r2 = 0.75 + (((time * 0.55) + 0.5) % 1) * 0.8;
      oasisRipple2.scale.setScalar(r2);
      oasisRipple2.material.opacity = (1 - (((time * 0.55) + 0.5) % 1)) * 0.45;
    } else {
      steamTimer += dt;
      if (steamTimer > 0.14) {
        steamTimer = 0;
        spawnSteamPuff();
      }
    }

    // 5. Cloud wind-blowing stream animation when Cloud = L!
    if (isSandBlown()) {
      windTimer += dt;
      if (windTimer > 0.12) {
        windTimer = 0;
        spawnWindGust();
      }
    }

    // 6. Clam top shell hinge, Sand mound erosion, Chest lid opening
    clamTopPivot.rotation.x += ((isClamOpen() ? -1.18 : 0) - clamTopPivot.rotation.x) * Math.min(1, dt * 7);

    const targetSand = isSandBlown() ? 0.001 : 1;
    const ss = sandPile.scale.x + (targetSand - sandPile.scale.x) * Math.min(1, dt * 3.2);
    sandPile.scale.set(ss, ss, ss);
    sandPile.visible = ss > 0.02;

    chestLidPivot.rotation.x += ((isChestOpen() ? -1.35 : 0) - chestLidPivot.rotation.x) * Math.min(1, dt * 7);

    // 7. Pillars reveal & flight
    const revealMap = { p1: isClamOpen(), p2: isSandBlown() && ss < 0.25, p3: isChestOpen() };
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

    // 8. Altar Beacon
    const pc = pillarCount();
    altarBeacon.rotation.y += dt * (0.6 + pc * 0.8);
    altarBeacon.position.y = 1.38 + Math.sin(time * 2.5) * 0.08;
    altarBeacon.material.emissiveIntensity = pc === 3 ? 0.95 : 0.18 + pc * 0.2;
    altarLight.intensity = pc === 3 ? 2.4 : pc * 0.55;
    socketPads.forEach((pad, idx) => {
      pad.material.emissiveIntensity = pillarsFound[`p${idx + 1}`] ? 0.65 : 0.06;
    });

    // 9. Particles & Wind Streaks
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        scene.remove(pt.mesh);
        particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      const frac = 1 - pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(Math.max(0.05, frac));
      pt.mesh.material.opacity = frac * 0.85;
    }

    for (let i = windStreaks.length - 1; i >= 0; i--) {
      const ws = windStreaks[i];
      ws.life += dt;
      if (ws.life >= ws.maxLife) {
        scene.remove(ws.mesh);
        windStreaks.splice(i, 1);
        continue;
      }
      ws.mesh.position.addScaledVector(ws.vel, dt);
      const frac = 1 - ws.life / ws.maxLife;
      ws.mesh.material.opacity = Math.sin(frac * Math.PI) * 0.72;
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

  function giveHint() {
    const hl = document.getElementById("sizeableHintLine");
    let msg = "";
    if (!pillarsFound.p1) {
      targetAzimuth = -0.5;
      msg = "提示：把光标移到左侧海岸的贝壳上，滚轮放大试试。";
    } else if (!isCloudSpawned()) {
      targetAzimuth = 0.52;
      msg = "提示：把绿洲水坑旁的棕榈树缩小，看看水坑会发生什么。";
    } else if (!pillarsFound.p2) {
      targetAzimuth = 0.82;
      msg = "提示：把蒸发升起的浮云放大，吹散悬崖上的沙堆。";
    } else if (!isLowTide()) {
      targetAzimuth = 0.66;
      msg = "提示：把夜空里的月亮缩小，让海湾退潮。";
    } else if (!chestRevealed) {
      targetAzimuth = 0.72;
      msg = "提示：退潮后把沉船缩到最小，船底会掉出藏着的东西。";
    } else if (!pillarsFound.p3) {
      targetAzimuth = 0.72;
      msg = "提示：把刚掉出来的宝箱放大打开它！";
    } else if (!turtleFound) {
      targetAzimuth = -2.25;
      msg = "彩蛋提示：旋转视角绕到月亮背面看看 🐢";
    } else {
      msg = "✦ 全部三根光柱和月球背面的小乌龟都找到啦！";
    }
    if (hl) {
      hl.textContent = msg;
      hl.hidden = false;
    }
    window.ChimeAudio.tap(5);
  }

  function reset(alsoResetTurtle = false) {
    sizes = { moon: 2, clam: 0, palm: 2, cloud: 0, boat: 2, chest: 0 };
    chestRevealed = false;
    pillarsFound = { p1: false, p2: false, p3: false };
    solved = false;
    if (alsoResetTurtle && turtleGroup) {
      turtleFound = false;
      turtleVanishT = 0;
      turtleGroup.visible = true;
      turtleGroup.scale.setScalar(1);
      turtleGroup.rotation.set(-Math.PI / 2, 0.2, 0.48);
    }
    for (const p of Object.values(pillarObjs)) {
      p.flying = false;
      p.flyT = 0;
      p.group.position.copy(p.homePos);
      p.group.visible = false;
    }
    const hl = document.getElementById("sizeableHintLine");
    if (hl) hl.hidden = true;
    syncCounters();
  }

  function forceSolveVisual() {
    sizes = { moon: 0, clam: 2, palm: 0, cloud: 2, boat: 0, chest: 2 };
    chestRevealed = true;
    pillarsFound = { p1: true, p2: true, p3: true };
    solved = true;
    for (const p of Object.values(pillarObjs)) {
      p.flying = false;
      p.flyT = 1;
      p.group.position.copy(p.socketPos);
      p.group.visible = true;
    }
    syncCounters();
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
      renderer.toneMappingExposure = 1.05;

      buildScene();
      if (turtleFound && turtleGroup) {
        turtleVanishT = 1;
        turtleGroup.visible = false;
      }
      resizeRenderer();
      window.addEventListener("resize", resizeRenderer);

      if (solved) forceSolveVisual();
      else syncCounters();

      // Hover detection under cursor (no "select first" step!)
      canvas.addEventListener("pointermove", (e) => {
        if (isDragging) {
          const dx = e.clientX - prevX;
          const dy = e.clientY - prevY;
          prevX = e.clientX;
          prevY = e.clientY;
          dragMoved += Math.hypot(dx, dy);
          targetAzimuth -= dx * 0.0085;
          targetPolar = Math.max(0.42, Math.min(1.38, targetPolar - dy * 0.0055));
          return;
        }
        const hit = raycastAt(e);
        hoveredObj = hit && hit.type === "object" ? hit.id : null;
        hoveredPick = hit && (hit.type === "pillar" || hit.type === "turtle") ? hit.type : null;
        canvas.classList.toggle("hover-scalable", Boolean(hoveredObj));
        canvas.classList.toggle("hover-pickable", Boolean(hoveredPick));
        updateHoverPill();
      });

      canvas.addEventListener("pointerleave", () => {
        hoveredObj = null;
        hoveredPick = null;
        canvas.classList.remove("hover-scalable", "hover-pickable");
        updateHoverPill();
      });

      canvas.addEventListener("pointerdown", (e) => {
        isDragging = true;
        dragMoved = 0;
        prevX = e.clientX;
        prevY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      });

      canvas.addEventListener("pointerup", (e) => {
        if (!isDragging) return;
        isDragging = false;
        if (dragMoved < 6) {
          const hit = raycastAt(e);
          if (!hit) return;
          if (hit.type === "pillar") collectPillar(hit.id);
          else if (hit.type === "turtle") collectTurtle();
          else if (hit.type === "object" && e.pointerType === "touch") {
            // Touch-device fallback: tap cycles size smoothly
            const cur = sizes[hit.id];
            scaleObject(hit.id, cur < 2 ? 1 : -2);
          }
        }
      });

      // Direct scroll-wheel scaling on whatever object is under cursor!
      let wheelLock = 0;
      canvas.addEventListener(
        "wheel",
        (e) => {
          const hit = raycastAt(e);
          if (!hit || hit.type !== "object") return;
          e.preventDefault();
          hoveredObj = hit.id;
          const now = Date.now();
          if (now - wheelLock < 185) return;
          wheelLock = now;
          scaleObject(hit.id, e.deltaY < 0 ? 1 : -1);
        },
        { passive: false }
      );

      document.getElementById("orbitLeft")?.addEventListener("click", () => {
        targetAzimuth -= Math.PI / 3;
      });
      document.getElementById("orbitRight")?.addEventListener("click", () => {
        targetAzimuth += Math.PI / 3;
      });
      document.getElementById("sizeableHint")?.addEventListener("click", giveHint);
      document.getElementById("sizeableReset")?.addEventListener("click", reset);

      if (!rafId) rafId = requestAnimationFrame(animate);
    },
    forceSolveVisual,
    reset,
    _scaleObj: scaleObject,
    _collectPillar: collectPillar,
    _collectTurtle: collectTurtle,
    _orbitToMoonBack() {
      targetAzimuth = -2.25;
      azimuth = targetAzimuth;
      targetPolar = 1.08;
      polar = targetPolar;
    },
  };
})();
