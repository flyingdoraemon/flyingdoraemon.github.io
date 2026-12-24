/**
 * 碑 II · 1:1 复刻原版 Sizeable Level 1-5：Seasons（四季岛）
 *
 * 极度直观的三物件四季机关（光标悬停滚轮直接缩放 + 360° 旋转视角）：
 *  - ☀️ 太阳：S=冬❄️ / M=春🌸 / L=秋🍁（滚轮一滚，全岛地表、树叶、池塘冰面与飘落粒子即时变季！）
 *    1. 调至【秋 L】：角落阶梯石柱降下 → 露出【光柱 #1】
 *    2. 调至【冬 S】→ 滚轮放大雪球至 L 堆成戴礼帽的大雪人 → 再调至【秋 L】雪人融化留下黑色礼帽 → 点击礼帽掉出【光柱 #2】
 *    3. 滚轮放大角落【大树】至 L → 调至【春 M】招来蓝色小鸟筑巢 → 调至【冬 S】树叶落光，点击鸟巢中的【光柱 #3】
 *    4. 🐢 隐藏小乌龟（原版位置：春季草皮暗格）：太阳处于【春 M】时旋转到岛屿侧背面，草皮暗格敞开露出绿色小乌龟（点击消失）！
 */
window.SizeablePuzzle = (function () {
  const T = window.THREE;

  const SCALES = {
    sun:     [0.54, 0.90, 1.32], // 0=Winter, 1=Spring, 2=Autumn
    tree:    [0.48, 0.85, 1.26],
    snowman: [0.58, 0.92, 1.24],
  };

  const SEASON_NAMES = ["winter", "spring", "autumn"];
  const SEASON_LABELS = ["❄️ 冬", "🌸 春", "🍁 秋"];

  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let rafId = null;
  let lastTs = 0;

  // 360° Damped Orbit Camera
  let targetAzimuth = 0.68;
  let azimuth = 0.68;
  let targetPolar = 0.96;
  let polar = 0.96;
  const CAM_RADIUS = 15.8;

  // Puzzle state (starts in Spring so the very first scroll on Sun switches to Winter or Autumn!)
  let sizes = { sun: 1, tree: 0, snowman: 0 };
  let hoveredObj = null;
  let hoveredPick = null;
  let snowmanBuilt = false;
  let hatReady = false;
  let hatOpened = false;
  let nestBuilt = false;
  let pillarsFound = { p1: false, p2: false, p3: false };
  let turtleFound = false;
  let turtleVanishT = 0;
  let solved = false;
  let onSolveCb = null;
  let onTurtleCb = null;

  // 3D refs
  const objGroups = {};
  const pillarObjs = {};
  const seasonGroundMats = [];
  let pondMat = null;
  let sunMat = null;
  let treeCanopyGroup = null;
  let treeCanopyMats = [];
  let birdGroup = null;
  let nestGroup = null;
  let cornerBlock = null;
  let turfDoor = null;
  let snowmanMid = null;
  let snowmanTop = null;
  let snowmanHatOnHead = null;
  let puddleMesh = null;
  let droppedHat = null;
  let hoverRing = null;
  let turtleGroup = null;
  let altarBeacon = null;
  let altarLight = null;
  let keyLight = null;
  const socketPads = [];
  const particles = [];
  const weatherFlakes = [];

  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  let isDragging = false;
  let dragMoved = 0;
  let prevX = 0;
  let prevY = 0;

  // Color targets per season (Winter / Spring / Autumn)
  const C_GROUND = [new T.Color(0xeef6fc), new T.Color(0x7ec27b), new T.Color(0xd9904c)];
  const C_CANOPY = [new T.Color(0xdceaf5), new T.Color(0x5eb36e), new T.Color(0xe0753d)];
  const C_POND   = [new T.Color(0xc5e4f5), new T.Color(0x47bcd0), new T.Color(0x4f9fb5)];
  const C_SUN    = [new T.Color(0xdbefff), new T.Color(0xffe178), new T.Color(0xff9f45)];
  const C_FLAKE  = [0xffffff, 0xffc6da, 0xe86b35];

  function flatMat(color, opts = {}) {
    return new T.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.78,
      metalness: opts.metalness ?? 0.05,
      flatShading: true,
      ...opts,
    });
  }

  const seasonIdx = () => sizes.sun; // 0=Winter, 1=Spring, 2=Autumn
  const isWinter = () => sizes.sun === 0;
  const isSpring = () => sizes.sun === 1;
  const isAutumn = () => sizes.sun === 2;
  const pillarCount = () => Object.values(pillarsFound).filter(Boolean).length;

  function syncSeasonBackdrop() {
    const wrap = document.getElementById("sizeable3DWrap");
    if (wrap) wrap.setAttribute("data-season", SEASON_NAMES[seasonIdx()]);
  }

  function spawnBurst(pos, color = 0xffe49c, count = 11, spread = 1.4) {
    const geo = new T.IcosahedronGeometry(0.1, 0);
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 }));
      m.position.copy(pos);
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = (0.65 + Math.random() * 0.85) * spread;
      const vel = new T.Vector3(Math.cos(ang) * spd, 1.3 + Math.random() * 1.1, Math.sin(ang) * spd);
      scene.add(m);
      particles.push({ mesh: m, vel, gravity: 4.5, life: 0, maxLife: 0.52 + Math.random() * 0.22 });
    }
  }

  function buildTurtleMesh() {
    const g = new T.Group();
    const shell = new T.Mesh(
      new T.DodecahedronGeometry(0.24, 0),
      flatMat(0x3ba368, { emissive: 0x1d5235, emissiveIntensity: 0.22 })
    );
    shell.scale.set(1.1, 0.72, 1.24);
    shell.position.y = 0.14;
    shell.castShadow = true;
    g.add(shell);

    const skinMat = flatMat(0x7dd18a);
    const head = new T.Mesh(new T.IcosahedronGeometry(0.11, 0), skinMat);
    head.position.set(0, 0.15, 0.31);
    g.add(head);

    const eyeMat = new T.MeshBasicMaterial({ color: 0x121a16 });
    const eyeL = new T.Mesh(new T.SphereGeometry(0.022, 6, 6), eyeMat);
    eyeL.position.set(0.05, 0.18, 0.38);
    const eyeR = eyeL.clone(); eyeR.position.x = -0.05;
    g.add(eyeL, eyeR);

    for (const [fx, fz] of [[-0.18, 0.14], [0.18, 0.14], [-0.16, -0.15], [0.16, -0.15]]) {
      const foot = new T.Mesh(new T.BoxGeometry(0.1, 0.06, 0.14), skinMat);
      foot.position.set(fx, 0.04, fz);
      g.add(foot);
    }
    const hit = new T.Mesh(new T.SphereGeometry(0.42, 8, 8), new T.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.15;
    g.add(hit);
    g.traverse((ch) => { ch.userData.pickType = "turtle"; });
    return g;
  }

  function buildTopHat() {
    const h = new T.Group();
    const hatMat = flatMat(0x282b34);
    const brim = new T.Mesh(new T.CylinderGeometry(0.32, 0.32, 0.06, 10), hatMat);
    brim.position.y = 0.03; brim.castShadow = true;
    const crown = new T.Mesh(new T.CylinderGeometry(0.2, 0.22, 0.34, 10), hatMat);
    crown.position.y = 0.22; crown.castShadow = true;
    const ribbon = new T.Mesh(new T.CylinderGeometry(0.222, 0.226, 0.08, 10), flatMat(0xd94e45));
    ribbon.position.y = 0.11;
    h.add(brim, crown, ribbon);
    return h;
  }

  function buildScene() {
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(29, 16 / 10, 0.1, 120);
    updateCamera(1);

    const hemi = new T.HemisphereLight(0xfff9f0, 0x678399, 1.15);
    scene.add(hemi);

    keyLight = new T.DirectionalLight(0xfff4df, 1.38);
    keyLight.position.set(8, 14, 9);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 34;
    keyLight.shadow.camera.left = -6.8;
    keyLight.shadow.camera.right = 6.8;
    keyLight.shadow.camera.top = 6.8;
    keyLight.shadow.camera.bottom = -6.8;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    const rim = new T.DirectionalLight(0xb2d8f0, 0.48);
    rim.position.set(-8, 6, -9);
    scene.add(rim);

    // Seasonal Falling Weather Particles (Snowflakes / Blossoms / Maple Leaves!)
    const flakeGeo = new T.BoxGeometry(0.11, 0.025, 0.09);
    for (let i = 0; i < 36; i++) {
      const fm = new T.Mesh(
        flakeGeo,
        new T.MeshBasicMaterial({ color: C_FLAKE[1], transparent: true, opacity: 0.85 })
      );
      fm.position.set((Math.random() - 0.5) * 9, 0.2 + Math.random() * 5.6, (Math.random() - 0.5) * 9);
      scene.add(fm);
      weatherFlakes.push({
        mesh: fm,
        vy: 0.36 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
        sway: 0.6 + Math.random() * 0.6,
      });
    }

    // ---------- Floating Seasons Island ----------
    const island = new T.Group();
    scene.add(island);

    const underRock = new T.Mesh(new T.CylinderGeometry(3.95, 1.5, 2.35, 8), flatMat(0x7c726c));
    underRock.position.set(0, -1.78, 0);
    underRock.rotation.y = Math.PI / 8;
    island.add(underRock);

    const underTip = new T.Mesh(new T.ConeGeometry(1.4, 1.45, 6), flatMat(0x94877d));
    underTip.position.set(0.2, -3.45, -0.2);
    underTip.rotation.x = Math.PI;
    island.add(underTip);

    // Warm Earth Middle Layer
    const soilSlab = new T.Mesh(new T.BoxGeometry(5.65, 0.62, 5.65), flatMat(0x8e6b52));
    soilSlab.position.set(0, -0.58, 0);
    soilSlab.receiveShadow = true;
    soilSlab.castShadow = true;
    island.add(soilSlab);

    // Seasonal Top Meadow Turf (color transitions smoothly Winter/Spring/Autumn!)
    const gMat1 = flatMat(0x7ec27b);
    seasonGroundMats.push(gMat1);
    const mainMeadow = new T.Mesh(new T.BoxGeometry(5.75, 0.28, 5.75), gMat1);
    mainMeadow.position.set(0, -0.14, 0);
    mainMeadow.receiveShadow = true;
    mainMeadow.castShadow = true;
    island.add(mainMeadow);

    // Raised Stone Garden Terrace (Back-Left for Altar & Cozy Cabin)
    const gMat2 = flatMat(0x7ec27b);
    seasonGroundMats.push(gMat2);
    const backTerrace = new T.Mesh(new T.BoxGeometry(3.2, 0.48, 2.4), gMat2);
    backTerrace.position.set(-1.1, 0.24, -1.55);
    backTerrace.receiveShadow = true;
    backTerrace.castShadow = true;
    island.add(backTerrace);

    // Cozy Miniature Seasonal Cabin on Back-Left
    const cabin = new T.Group();
    cabin.position.set(-2.0, 0.48, -1.85);
    const cWalls = new T.Mesh(new T.BoxGeometry(1.05, 0.78, 0.92), flatMat(0xf5e9d7));
    cWalls.position.y = 0.39; cWalls.castShadow = true;
    const cRoof = new T.Mesh(new T.ConeGeometry(0.88, 0.56, 4), flatMat(0xc46354));
    cRoof.rotation.y = Math.PI / 4; cRoof.position.y = 1.04; cRoof.castShadow = true;
    const cWin = new T.Mesh(new T.BoxGeometry(0.26, 0.26, 0.04), new T.MeshBasicMaterial({ color: 0xffe49c }));
    cWin.position.set(0, 0.42, 0.46);
    cabin.add(cWalls, cRoof, cWin);
    island.add(cabin);

    // Small Garden Pond (freezes into pale ice in Winter!)
    pondMat = new T.MeshStandardMaterial({
      color: 0x47bcd0,
      roughness: 0.16,
      metalness: 0.08,
      flatShading: true,
    });
    const pondRim = new T.Mesh(new T.CylinderGeometry(0.92, 0.98, 0.08, 10), flatMat(0xc4b59e));
    pondRim.position.set(-1.45, 0.01, 1.35);
    const pondMesh = new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 0.09, 10), pondMat);
    pondMesh.position.set(-1.45, 0.02, 1.35);
    island.add(pondRim, pondMesh);

    // ---------- Altar + 3 Square Pillar Sockets ----------
    const altar = new T.Group();
    altar.position.set(-0.4, 0.52, -1.78);
    island.add(altar);

    const altarDeck = new T.Mesh(new T.BoxGeometry(2.05, 0.14, 0.86), flatMat(0xe8dfd0));
    altarDeck.receiveShadow = true; altarDeck.castShadow = true;
    altar.add(altarDeck);

    altarBeacon = new T.Mesh(
      new T.OctahedronGeometry(0.2, 0),
      new T.MeshStandardMaterial({ color: 0xffe492, emissive: 0xdf9e42, emissiveIntensity: 0.18, flatShading: true })
    );
    altarBeacon.position.set(0, 0.86, -0.35);
    altar.add(altarBeacon);

    altarLight = new T.PointLight(0xffda7b, 0, 6);
    altarLight.position.set(-0.4, 1.4, -2.0);
    island.add(altarLight);

    const socketWorldPos = [];
    for (let i = 0; i < 3; i++) {
      const sx = -0.6 + i * 0.6;
      const pad = new T.Mesh(
        new T.BoxGeometry(0.4, 0.05, 0.4),
        flatMat(0xd1c2ad, { emissive: 0xdf9e42, emissiveIntensity: 0.08 })
      );
      pad.position.set(sx, 0.09, 0.06);
      pad.receiveShadow = true;
      altar.add(pad);
      socketPads.push(pad);
      socketWorldPos.push(new T.Vector3(-0.4 + sx, 0.96, -1.72));
    }

    // ---------- Corner Lowering Block (Autumn Sun=L lowers it -> Pillar #1!) ----------
    const cornerBase = new T.Mesh(new T.BoxGeometry(1.15, 0.12, 1.15), flatMat(0xc9b9a3));
    cornerBase.position.set(2.02, 0.04, 1.98);
    island.add(cornerBase);

    cornerBlock = new T.Mesh(new T.BoxGeometry(1.22, 1.05, 1.22), flatMat(0xb8aea2));
    cornerBlock.position.set(2.02, 0.56, 1.98);
    cornerBlock.castShadow = true;
    cornerBlock.receiveShadow = true;
    island.add(cornerBlock);

    // ---------- Spring Turf Secret Nook on Back Side (Spring Sun=M opens -> Hidden Turtle 🐢!) ----------
    const nookFloor = new T.Mesh(new T.BoxGeometry(1.15, 0.16, 0.95), flatMat(0x5b6a5d));
    nookFloor.position.set(0.35, -0.52, -3.12);
    island.add(nookFloor);

    turtleGroup = buildTurtleMesh();
    turtleGroup.position.set(0.35, -0.42, -3.12);
    turtleGroup.rotation.y = Math.PI;
    island.add(turtleGroup);

    const doorMat = flatMat(0x7ec27b);
    seasonGroundMats.push(doorMat);
    turfDoor = new T.Mesh(new T.BoxGeometry(1.24, 0.72, 1.02), doorMat);
    turfDoor.position.set(0.35, -0.18, -3.12);
    turfDoor.castShadow = true;
    island.add(turfDoor);

    // ---------- Object 1: ☀️ SEASON SUN (S=Winter / M=Spring / L=Autumn) ----------
    const sunGroup = new T.Group();
    const sunVisual = new T.Group();
    sunMat = flatMat(0xffe178, { emissive: 0xe8a838, emissiveIntensity: 0.45, roughness: 0.5 });
    const sunCore = new T.Mesh(new T.IcosahedronGeometry(0.68, 1), sunMat);
    sunVisual.add(sunCore);
    // Crisp low-poly sun rays ring
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8;
      const ray = new T.Mesh(new T.ConeGeometry(0.11, 0.34, 4), sunMat);
      ray.position.set(Math.cos(ang) * 0.92, Math.sin(ang) * 0.92, 0);
      ray.rotation.z = ang - Math.PI / 2;
      sunVisual.add(ray);
    }
    sunGroup.position.set(3.05, 3.15, -1.65);
    sunGroup.add(sunVisual);
    tagInteractive(sunGroup, "sun");
    scene.add(sunGroup);
    registerObj("sun", sunGroup, sunVisual, SCALES.sun[sizes.sun]);

    // ---------- Object 2: 🌳 CORNER TREE + SPRING BLUE BIRD & NEST (Pillar #3 in Winter!) ----------
    const treeGroup = new T.Group();
    const treeVisual = new T.Group();
    const trunkMat = flatMat(0x78523d);
    const trunk = new T.Mesh(new T.CylinderGeometry(0.16, 0.26, 1.55, 6), trunkMat);
    trunk.position.y = 0.77; trunk.castShadow = true;
    const b1 = new T.Mesh(new T.CylinderGeometry(0.07, 0.12, 0.78, 5), trunkMat);
    b1.position.set(0.32, 1.38, 0.1); b1.rotation.z = -0.62;
    const b2 = new T.Mesh(new T.CylinderGeometry(0.07, 0.11, 0.74, 5), trunkMat);
    b2.position.set(-0.32, 1.32, -0.1); b2.rotation.z = 0.65;
    treeVisual.add(trunk, b1, b2);

    // Seasonal foliage canopy (hidden in Winter so Nest + Pillar #3 clearly show!)
    treeCanopyGroup = new T.Group();
    const cMat1 = flatMat(0x5eb36e);
    const cMat2 = flatMat(0x74c67f);
    treeCanopyMats = [cMat1, cMat2];
    for (const [cx, cy, cz, cr, m] of [
      [0, 1.98, 0, 0.76, cMat1],
      [0.58, 1.72, 0.2, 0.54, cMat2],
      [-0.56, 1.68, -0.22, 0.56, cMat1],
      [0.14, 1.66, -0.46, 0.48, cMat2],
      [-0.14, 1.74, 0.44, 0.5, cMat1],
    ]) {
      const puff = new T.Mesh(new T.IcosahedronGeometry(cr, 1), m);
      puff.position.set(cx, cy, cz); puff.castShadow = true;
      treeCanopyGroup.add(puff);
    }
    treeVisual.add(treeCanopyGroup);

    // Bird Nest nestled cleanly in branch fork (appears when Tree=L in Spring!)
    nestGroup = new T.Group();
    nestGroup.position.set(0.32, 1.56, 0.12);
    const nestCup = new T.Mesh(new T.CylinderGeometry(0.28, 0.2, 0.16, 8), flatMat(0x9a6d45));
    nestCup.castShadow = true;
    nestGroup.add(nestCup);
    nestGroup.visible = false;
    treeVisual.add(nestGroup);

    // Cute 3D Blue Bird perched on the nest in Spring!
    birdGroup = new T.Group();
    birdGroup.position.set(0.32, 1.78, 0.12);
    const bBody = new T.Mesh(new T.IcosahedronGeometry(0.16, 0), flatMat(0x47a8e5));
    const bBeak = new T.Mesh(new T.ConeGeometry(0.05, 0.14, 4), flatMat(0xf5b832));
    bBeak.rotation.x = Math.PI / 2; bBeak.position.set(0, 0.02, 0.18);
    birdGroup.add(bBody, bBeak);
    birdGroup.visible = false;
    treeVisual.add(birdGroup);

    treeGroup.position.set(1.72, 0.0, -1.25);
    treeGroup.add(treeVisual);
    tagInteractive(treeGroup, "tree");
    scene.add(treeGroup);
    registerObj("tree", treeGroup, treeVisual, SCALES.tree[sizes.tree]);

    // ---------- Object 3: ⛄ WINTER SNOWBALL -> SNOWMAN -> AUTUMN MELT HAT (Pillar #2!) ----------
    const snowGroup = new T.Group();
    const snowVisual = new T.Group();
    const snowMat = flatMat(0xf8fbff);
    const btnMat = flatMat(0x252830);

    // Base snowball with 2 cute front buttons (visible in Winter!)
    const sBase = new T.Mesh(new T.IcosahedronGeometry(0.46, 1), snowMat);
    sBase.position.y = 0.42; sBase.castShadow = true;
    const btn1 = new T.Mesh(new T.SphereGeometry(0.05, 6, 6), btnMat);
    btn1.position.set(0, 0.48, 0.44);
    const btn2 = btn1.clone(); btn2.position.y = 0.34;
    snowVisual.add(sBase, btn1, btn2);

    // Middle torso snowball (pops on at size M/L!)
    snowmanMid = new T.Group();
    const sMid = new T.Mesh(new T.IcosahedronGeometry(0.34, 1), snowMat);
    sMid.position.y = 0.98; sMid.castShadow = true;
    const armL = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.45, 5), flatMat(0x744d36));
    armL.position.set(-0.42, 1.02, 0); armL.rotation.z = 1.1;
    const armR = armL.clone(); armR.position.x = 0.42; armR.rotation.z = -1.1;
    snowmanMid.add(sMid, armL, armR);
    snowmanMid.visible = false;
    snowVisual.add(snowmanMid);

    // Head + Carrot Nose + Top Hat (pops on at size L!)
    snowmanTop = new T.Group();
    const sHead = new T.Mesh(new T.IcosahedronGeometry(0.24, 1), snowMat);
    sHead.position.y = 1.44; sHead.castShadow = true;
    const nose = new T.Mesh(new T.ConeGeometry(0.05, 0.22, 5), flatMat(0xf07a2e));
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.44, 0.28);
    const seL = new T.Mesh(new T.SphereGeometry(0.032, 6, 6), btnMat);
    seL.position.set(-0.08, 1.5, 0.21);
    const seR = seL.clone(); seR.position.x = 0.08;
    snowmanHatOnHead = buildTopHat();
    snowmanHatOnHead.position.set(0, 1.64, 0);
    snowmanTop.add(sHead, nose, seL, seR, snowmanHatOnHead);
    snowmanTop.visible = false;
    snowVisual.add(snowmanTop);

    snowGroup.position.set(0.35, 0.0, 0.95);
    snowGroup.add(snowVisual);
    tagInteractive(snowGroup, "snowman");
    scene.add(snowGroup);
    registerObj("snowman", snowGroup, snowVisual, 0.001);

    // Melted Snowman Puddle + Clickable Dropped Top Hat (appears in Autumn after building snowman!)
    puddleMesh = new T.Mesh(
      new T.CylinderGeometry(0.72, 0.72, 0.04, 12),
      new T.MeshStandardMaterial({ color: 0x62c5d8, roughness: 0.15, transparent: true, opacity: 0.85 })
    );
    puddleMesh.position.set(0.35, 0.02, 0.95);
    puddleMesh.visible = false;
    island.add(puddleMesh);

    droppedHat = buildTopHat();
    droppedHat.position.set(0.35, 0.04, 0.95);
    droppedHat.scale.setScalar(1.25);
    droppedHat.visible = false;
    const hatHit = new T.Mesh(new T.SphereGeometry(0.45, 8, 8), new T.MeshBasicMaterial({ visible: false }));
    hatHit.position.y = 0.2;
    droppedHat.add(hatHit);
    droppedHat.traverse((ch) => { ch.userData.pickType = "hat"; });
    island.add(droppedHat);

    // Hover Highlight Ring
    hoverRing = new T.Mesh(
      new T.RingGeometry(0.62, 0.74, 24),
      new T.MeshBasicMaterial({ color: 0xffd27a, side: T.DoubleSide, transparent: true, opacity: 0.92 })
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    scene.add(hoverRing);

    // ---------- 3 Collectible Monument Pillars ----------
    createPillar("p1", new T.Vector3(2.02, 0.56, 1.98), socketWorldPos[0], 0xffb36b); // Autumn corner
    createPillar("p2", new T.Vector3(0.35, 0.52, 0.95), socketWorldPos[1], 0x9decf5); // Melted snowman hat
    createPillar("p3", new T.Vector3(2.12, 2.28, -1.1), socketWorldPos[2], 0xffe28f); // Winter bird nest
  }

  function createPillar(id, homePos, socketPos, accentHex) {
    const g = new T.Group();
    const body = new T.Mesh(
      new T.CylinderGeometry(0.13, 0.16, 0.7, 6),
      flatMat(0xfdf8ef, { emissive: accentHex, emissiveIntensity: 0.38 })
    );
    body.castShadow = true;
    g.add(body);
    const cap = new T.Mesh(new T.OctahedronGeometry(0.14, 0), new T.MeshBasicMaterial({ color: accentHex }));
    cap.position.y = 0.46;
    g.add(cap);
    const hit = new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 1.0, 6), new T.MeshBasicMaterial({ visible: false }));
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

  function tagInteractive(group, id) {
    group.traverse((ch) => {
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
      CAM_RADIUS * Math.cos(polar) + 0.65,
      CAM_RADIUS * Math.sin(polar) * Math.cos(azimuth)
    );
    camera.lookAt(0, 0.4, 0);
  }

  function scaleObject(id, delta) {
    if (!id || !SCALES[id]) return;
    if (id === "snowman" && (!isWinter() || hatReady)) return;

    const cur = sizes[id];
    const next = Math.max(0, Math.min(2, cur + delta));
    if (next === cur) return;

    sizes[id] = next;
    const entry = objGroups[id];
    entry.squash = delta > 0 ? 0.34 : -0.32;
    const wp = new T.Vector3();
    entry.visual.getWorldPosition(wp);
    spawnBurst(wp, delta > 0 ? 0xffe49c : 0xa5e4f5, 10, 1.35);
    window.ChimeAudio.sizeablePop(delta > 0);

    if (id === "sun") {
      syncSeasonBackdrop();
      // Autumn melts the built snowman into a puddle + clickable Top Hat!
      if (isAutumn() && snowmanBuilt && !hatReady) {
        hatReady = true;
        spawnBurst(new T.Vector3(0.35, 0.4, 0.95), 0x8cdcf5, 14, 1.6);
        window.ChimeAudio.tap(6);
      }
      // Spring with large Tree invites the Blue Bird to build a Nest!
      if (isSpring() && sizes.tree === 2 && !nestBuilt) {
        nestBuilt = true;
        spawnBurst(new T.Vector3(2.12, 2.15, -1.1), 0x85d4ff, 12, 1.4);
        window.ChimeAudio.tap(7);
      }
    } else if (id === "snowman") {
      if (next === 2) {
        snowmanBuilt = true;
        spawnBurst(new T.Vector3(0.35, 1.45, 0.95), 0xffffff, 14, 1.5);
        window.ChimeAudio.gem();
      }
    } else if (id === "tree") {
      if (next === 2 && isSpring() && !nestBuilt) {
        nestBuilt = true;
        spawnBurst(new T.Vector3(2.12, 2.15, -1.1), 0x85d4ff, 12, 1.4);
        window.ChimeAudio.tap(7);
      }
    }

    updateHoverPill();
  }

  function clickDroppedHat() {
    if (!hatReady || hatOpened) return;
    hatOpened = true;
    spawnBurst(droppedHat.position.clone().add(new T.Vector3(0, 0.25, 0)), 0xffe08a, 14, 1.5);
    window.ChimeAudio.tap(7);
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
    turtleVanishT = 0.01;
    const wp = new T.Vector3();
    turtleGroup.getWorldPosition(wp);
    spawnBurst(wp, 0x6ce3a5, 18, 2.0);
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
    } else if (hoveredPick === "hat") {
      pill.textContent = "点击掀开礼帽";
      pill.hidden = false;
    } else if (hoveredPick === "turtle") {
      pill.textContent = "🐢 点击！";
      pill.hidden = false;
    } else if (hoveredObj === "sun") {
      pill.textContent = `滚轮切季节 · ${SEASON_LABELS[sizes.sun]}`;
      pill.hidden = false;
    } else if (hoveredObj) {
      pill.textContent = `滚轮缩放 · ${["S", "M", "L"][sizes[hoveredObj]]}`;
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
      } else if (ud.pickType === "hat") {
        if (hatReady && !hatOpened && droppedHat.visible) return { type: "hat" };
      } else if (ud.pickType === "turtle") {
        if (!turtleFound && turtleGroup.visible && isSpring()) return { type: "turtle" };
      } else if (ud.pickType === "object") {
        if (ud.objId === "snowman" && (!isWinter() || hatReady)) continue;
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
    const sIdx = seasonIdx();
    const lerp = Math.min(1, dt * 5.2);

    updateCamera(Math.min(1, dt * 8.5));

    // 1. Smooth seasonal color transitions across the ENTIRE island!
    seasonGroundMats.forEach((m) => m.color.lerp(C_GROUND[sIdx], lerp));
    treeCanopyMats.forEach((m, i) => {
      const c = C_CANOPY[sIdx].clone();
      if (i === 1) c.offsetHSL(0.01, 0, 0.05);
      m.color.lerp(c, lerp);
    });
    pondMat.color.lerp(C_POND[sIdx], lerp);
    sunMat.color.lerp(C_SUN[sIdx], lerp);
    sunMat.emissive.lerp(C_SUN[sIdx], lerp);

    // 2. Seasonal falling weather particles (Snow / Blossoms / Maple Leaves)
    const flakeColor = C_FLAKE[sIdx];
    for (const fl of weatherFlakes) {
      fl.mesh.material.color.setHex(flakeColor);
      fl.mesh.position.y -= fl.vy * dt;
      fl.mesh.position.x += Math.sin(time * fl.sway + fl.phase) * 0.35 * dt;
      fl.mesh.rotation.x += dt * 1.1;
      fl.mesh.rotation.z += dt * 0.9;
      if (fl.mesh.position.y < -1.8) {
        fl.mesh.position.y = 4.8 + Math.random() * 1.2;
        fl.mesh.position.x = (Math.random() - 0.5) * 8.5;
        fl.mesh.position.z = (Math.random() - 0.5) * 8.5;
      }
    }

    // 3. Elastic scaling for Sun, Tree, and Winter Snowman
    for (const id of Object.keys(SCALES)) {
      const entry = objGroups[id];
      const hidden = id === "snowman" && (!isWinter() || hatReady);
      const target = hidden ? 0.001 : SCALES[id][sizes[id]];

      const force = (target - entry.curScale) * 145;
      entry.vel = (entry.vel + force * dt) * Math.exp(-10.5 * dt);
      entry.curScale = Math.max(0.001, entry.curScale + entry.vel * dt);
      entry.squash *= Math.exp(-9 * dt);
      const sy = entry.curScale * (1 + entry.squash * 0.32);
      const sxz = entry.curScale * (1 - entry.squash * 0.16);
      entry.visual.scale.set(sxz, sy, sxz);

      if (id === "sun") {
        entry.group.position.y = 3.15 + Math.sin(time * 1.4) * 0.1;
        entry.visual.rotation.z = time * 0.35;
      } else if (id === "snowman") {
        entry.group.visible = entry.curScale > 0.03;
        snowmanMid.visible = sizes.snowman >= 1;
        snowmanTop.visible = sizes.snowman >= 2;
      }
    }

    // 4. Tree seasonal foliage & Nest / Blue Bird
    const canopyTarget = isWinter() ? 0.001 : 1;
    const cs = treeCanopyGroup.scale.x + (canopyTarget - treeCanopyGroup.scale.x) * lerp;
    treeCanopyGroup.scale.setScalar(cs);
    treeCanopyGroup.visible = cs > 0.04;

    nestGroup.visible = nestBuilt;
    birdGroup.visible = nestBuilt && isSpring();
    if (birdGroup.visible) {
      birdGroup.position.y = 1.78 + Math.abs(Math.sin(time * 5)) * 0.09;
      birdGroup.rotation.y = Math.sin(time * 2.2) * 0.5;
    }

    // 5. Autumn lowers Corner Block -> Pillar #1; Spring lowers Back Turf Door -> Hidden Turtle!
    const cornerTargetY = isAutumn() ? -0.46 : 0.56;
    cornerBlock.position.y += (cornerTargetY - cornerBlock.position.y) * lerp;

    const turfTargetY = isSpring() ? -0.82 : -0.18;
    turfDoor.position.y += (turfTargetY - turfDoor.position.y) * lerp;

    // 6. Melted Snowman Puddle & Clickable Top Hat
    puddleMesh.visible = hatReady && !isWinter();
    droppedHat.visible = hatReady && !hatOpened;
    if (droppedHat.visible) {
      droppedHat.position.y = 0.05 + Math.abs(Math.sin(time * 3.5)) * 0.08;
      droppedHat.rotation.y = Math.sin(time * 1.8) * 0.25;
    }

    // 7. Hover ring
    if (hoveredObj && objGroups[hoveredObj] && objGroups[hoveredObj].group.visible) {
      const targetObj = objGroups[hoveredObj];
      hoverRing.visible = true;
      hoverRing.position.set(
        targetObj.group.position.x,
        hoveredObj === "sun" ? targetObj.group.position.y - 0.95 : targetObj.group.position.y + 0.06,
        targetObj.group.position.z
      );
      hoverRing.scale.setScalar(0.8 + targetObj.curScale * 0.42 + Math.sin(time * 5) * 0.035);
    } else {
      hoverRing.visible = false;
    }

    // 8. Vanishing Hidden Turtle pop-out animation (authentic Sizeable!)
    if (turtleGroup && turtleVanishT > 0 && turtleVanishT < 1) {
      turtleVanishT = Math.min(1, turtleVanishT + dt * 3.1);
      const s = Math.max(0.001, (1 - turtleVanishT) * (1 + Math.sin(turtleVanishT * Math.PI) * 0.45));
      turtleGroup.scale.setScalar(s);
      turtleGroup.rotation.y += dt * 10;
      if (turtleVanishT >= 1) turtleGroup.visible = false;
    }

    // 9. Pillars Reveal & Flight
    const revealMap = {
      p1: isAutumn() && cornerBlock.position.y < -0.1,
      p2: hatOpened,
      p3: nestBuilt && isWinter() && sizes.tree === 2,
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
          p.group.position.y = p.homePos.y + Math.sin(time * 3.2) * 0.08;
          p.group.rotation.y += dt * 1.4;
        }
      }
    }

    // 10. Altar Beacon
    const pc = pillarCount();
    altarBeacon.rotation.y += dt * (0.6 + pc * 0.8);
    altarBeacon.position.y = 0.86 + Math.sin(time * 2.5) * 0.07;
    altarBeacon.material.emissiveIntensity = pc === 3 ? 0.95 : 0.18 + pc * 0.22;
    altarLight.intensity = pc === 3 ? 2.4 : pc * 0.55;
    socketPads.forEach((pad, idx) => {
      pad.material.emissiveIntensity = pillarsFound[`p${idx + 1}`] ? 0.65 : 0.06;
    });

    // 11. Burst Particles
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
      pt.mesh.material.opacity = frac * 0.9;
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
      targetAzimuth = 0.68;
      msg = "提示：把天上的「太阳」滚轮放大到 L 切换到秋天，看看前右角的石块！";
    } else if (!snowmanBuilt) {
      targetAzimuth = 0.62;
      msg = "提示：把「太阳」缩小到 S 切到冬天，把雪地上的雪球放大到 L 堆成大雪人！";
    } else if (!pillarsFound.p2) {
      targetAzimuth = 0.62;
      msg = "提示：切回秋天（太阳放大到 L）让雪人融化，点击留下的黑色礼帽！";
    } else if (!nestBuilt) {
      targetAzimuth = 0.85;
      msg = "提示：把角落的大树放大到 L，再把太阳调到春天（M）招来小鸟筑巢！";
    } else if (!pillarsFound.p3) {
      targetAzimuth = 0.85;
      msg = "提示：鸟巢搭好啦！再把太阳缩到冬天（S）让树叶落光，就能拿到鸟巢里的光柱！";
    } else if (!turtleFound) {
      targetAzimuth = Math.PI - 0.15;
      msg = "彩蛋提示：把太阳调到春天（M），旋转视角到岛屿背面草皮暗格看看 🐢";
    } else {
      msg = "✦ Seasons 四季岛三根光柱和隐藏小乌龟已全部找到！";
    }
    if (hl) {
      hl.textContent = msg;
      hl.hidden = false;
    }
    window.ChimeAudio.tap(5);
  }

  function reset(alsoResetTurtle = false) {
    sizes = { sun: 1, tree: 0, snowman: 0 };
    snowmanBuilt = false;
    hatReady = false;
    hatOpened = false;
    nestBuilt = false;
    pillarsFound = { p1: false, p2: false, p3: false };
    solved = false;
    if (alsoResetTurtle && turtleGroup) {
      turtleFound = false;
      turtleVanishT = 0;
      turtleGroup.visible = true;
      turtleGroup.scale.setScalar(1);
      turtleGroup.rotation.set(0, Math.PI, 0);
    }
    for (const p of Object.values(pillarObjs)) {
      p.flying = false;
      p.flyT = 0;
      p.group.position.copy(p.homePos);
      p.group.visible = false;
    }
    const hl = document.getElementById("sizeableHintLine");
    if (hl) hl.hidden = true;
    syncSeasonBackdrop();
    syncCounters();
  }

  function forceSolveVisual() {
    sizes = { sun: 2, tree: 2, snowman: 2 };
    snowmanBuilt = true;
    hatReady = true;
    hatOpened = true;
    nestBuilt = true;
    pillarsFound = { p1: true, p2: true, p3: true };
    solved = true;
    for (const p of Object.values(pillarObjs)) {
      p.flying = false;
      p.flyT = 1;
      p.group.position.copy(p.socketPos);
      p.group.visible = true;
    }
    syncSeasonBackdrop();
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
      renderer.toneMappingExposure = 1.06;

      buildScene();
      if (turtleFound && turtleGroup) {
        turtleVanishT = 1;
        turtleGroup.visible = false;
      }
      resizeRenderer();
      window.addEventListener("resize", resizeRenderer);

      if (solved) forceSolveVisual();
      else {
        syncSeasonBackdrop();
        syncCounters();
      }

      canvas.addEventListener("pointermove", (e) => {
        if (isDragging) {
          const dx = e.clientX - prevX;
          const dy = e.clientY - prevY;
          prevX = e.clientX;
          prevY = e.clientY;
          dragMoved += Math.hypot(dx, dy);
          targetAzimuth -= dx * 0.0085;
          targetPolar = Math.max(0.45, Math.min(1.36, targetPolar - dy * 0.0055));
          return;
        }
        const hit = raycastAt(e);
        hoveredObj = hit && hit.type === "object" ? hit.id : null;
        hoveredPick = hit && (hit.type === "pillar" || hit.type === "turtle" || hit.type === "hat") ? hit.type : null;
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
          else if (hit.type === "hat") clickDroppedHat();
          else if (hit.type === "turtle") collectTurtle();
          else if (hit.type === "object" && e.pointerType === "touch") {
            const cur = sizes[hit.id];
            scaleObject(hit.id, cur < 2 ? 1 : -2);
          }
        }
      });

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

      document.getElementById("orbitLeft")?.addEventListener("click", () => { targetAzimuth -= Math.PI / 3; });
      document.getElementById("orbitRight")?.addEventListener("click", () => { targetAzimuth += Math.PI / 3; });
      document.getElementById("sizeableHint")?.addEventListener("click", giveHint);
      document.getElementById("sizeableReset")?.addEventListener("click", () => reset(false));

      if (!rafId) rafId = requestAnimationFrame(animate);
    },
    forceSolveVisual,
    reset,
    _scaleObj: scaleObject,
    _clickHat: clickDroppedHat,
    _collectPillar: collectPillar,
    _collectTurtle: collectTurtle,
    _orbitToTurfBack() {
      targetAzimuth = Math.PI - 0.15;
      azimuth = targetAzimuth;
      targetPolar = 1.04;
      polar = targetPolar;
    },
  };
})();
