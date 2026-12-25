/**
 * 碑 II · 完整 1:1 复刻原版《Sizeable》Level 1-5：Seasons（四季岛）
 *
 * 完整还原原版核心交互（拖拽移动 + 磁性吸附 + 悬停滚轮缩放 + 360° 视角旋转）：
 *  - 左键拖拽可移动物件（中号雪球 / 雪人头 / 融化后的黑色礼帽 / 3 根神庙光柱）→ 靠近目标槽位出现半透明吸附虚影，松手磁力吸附！
 *  - 光标悬停在可缩放物件（太阳 / 角落大树 / 3 颗雪球）直接滚动滚轮 → S / M / L 三档弹性缩放！
 *  - 右键拖拽（或左键拖拽空白/地面）→ 360° 自由旋转微缩浮岛！
 *
 * 完整原版 Level 1-5 四季机关逻辑（零多余/不明所以物件）：
 *  1. 【光柱 #1 · 秋日石角】：滚轮放大太阳至【秋 L】→ 前右角季节石块自动降下 → 露出光柱 #1 → 拖回祭坛方框吸附。
 *  2. 【光柱 #2 · 冬雪堆人 & 秋日融化】：
 *     - 太阳缩至【冬 S】，雪地上出现 3 颗独立雪球：带双黑扣底座雪球（放大至 L）+ 带树枝手臂的中雪球（拖放吸附到底座并调为 M）+ 带胡萝卜鼻子的雪人头（拖放吸附到中层并调为 S）！
 *     - 按 L / M / S 叠好后，黑色礼帽「啵」一声落在雪人头顶！
 *     - 将太阳切回【秋 L】→ 雪人融化成蓝绿水洼，留下可拖拽的黑色礼帽 → 拖开/掀开礼帽掉出光柱 #2 → 拖回祭坛方框吸附！
 *  3. 【光柱 #3 · 春鸟筑巢 & 冬树落叶】：
 *     - 将角落大树放大至【L】，太阳调至【春 M】→ 旁边木桩上的蓝色小鸟腾空飞入树冠筑巢！
 *     - 再将太阳切回【冬 S】→ 树叶落尽，鸟巢与光柱 #3 清晰可见 → 拖回祭坛方框吸附！
 *  4. 【隐藏彩蛋 · 春季小乌龟 🐢】：太阳处于【春 M】时，旋转到岛屿背面，春季草皮暗格敞开露出绿色小乌龟（点击旋转消失解锁彩蛋）！
 */
window.SizeablePuzzle = (function () {
  const T = window.THREE;

  const SCALES = {
    sun:      [0.54, 0.90, 1.32], // 0=Winter, 1=Spring, 2=Autumn
    tree:     [0.46, 0.84, 1.26],
    baseSnow: [0.56, 0.86, 1.18],
    midSnow:  [0.56, 0.86, 1.18],
    topSnow:  [0.56, 0.86, 1.18],
  };

  const SEASON_NAMES = ["winter", "spring", "autumn"];
  const SEASON_LABELS = ["❄️ 冬", "🌸 春", "🍁 秋"];
  const SIZE_LABELS = ["S", "M", "L"];

  const BASE_SNOW_POS = new T.Vector3(0.15, 0, 1.15);
  const MID_HOME_POS  = new T.Vector3(-1.42, 0, 1.38);
  const TOP_HOME_POS  = new T.Vector3(-1.55, 0, -0.18);
  const PERCH_POS     = new T.Vector3(2.48, 0.86, -0.22);

  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let rafId = null;
  let lastTs = 0;

  // 360° Damped Orbit Camera
  let targetAzimuth = 0.66;
  let azimuth = 0.66;
  let targetPolar = 0.95;
  let polar = 0.95;
  const CAM_RADIUS = 16.0;

  // Puzzle State (Starts in Spring so scrolling Sun immediately switches to Winter or Autumn!)
  let sizes = { sun: 1, tree: 0, baseSnow: 0, midSnow: 0, topSnow: 2 };
  let midSnapped = false;
  let topSnapped = false;
  let snowmanBuilt = false;
  let hatReady = false;
  let hatMoved = false;
  let hatDropT = 0;
  let hatLanded = false;
  let hatMeltT = 0;
  let hatFlipT = 0;
  let hatFlipStart = new T.Vector3();
  let hatFlipEnd = new T.Vector3();
  let p2PopT = 0;
  let nestBuilt = false;
  let p3Revealed = false;
  let birdFlyT = 0;

  let pillarsPlaced = { p1: false, p2: false, p3: false };
  let socketOwner = [null, null, null]; // which pillar id occupies socket 0, 1, 2
  let turtleFound = false;
  let turtleVanishT = 0;
  let solved = false;
  let onSolveCb = null;
  let onTurtleCb = null;

  // Interaction state
  let hoveredHit = null;
  let draggingItem = null; // { kind: "snow"|"hat"|"pillar", id, mesh, dragPlane, snapPreview }
  let isOrbiting = false;
  let orbitMoved = 0;
  let prevX = 0;
  let prevY = 0;

  // 3D Scene References
  const objGroups = {};
  const pillarObjs = {};
  const seasonGroundMats = [];
  let sunMat = null;
  let treeCanopyGroup = null;
  let treeCanopyMats = [];
  let birdGroup = null;
  let nestGroup = null;
  let pondWaterMesh = null;
  let pondWaterMat = null;
  let pondLevel = 0.92;
  let pondEvaporatedBurst = false;
  let submergedGlint = null;
  let turfDoor = null;
  let snowmanHatOnHead = null;
  let droppedHat = null;
  let snapGhostPillar = null;
  let snapGhostSnow = null;
  let dragShadowMesh = null;
  let turtleGroup = null;
  let turtleHeadGroup = null;
  let altarBeacon = null;
  let altarLight = null;
  let keyLight = null;
  const socketPads = [];
  const socketWorldPos = [];
  const particles = [];
  const weatherFlakes = [];

  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  const tmpVec = new T.Vector3();

  // Seasonal Palettes (Winter / Spring / Autumn)
  const C_GROUND = [new T.Color(0xeef6fc), new T.Color(0x82c47c), new T.Color(0xd9904c)];
  const C_CANOPY = [new T.Color(0xdceaf5), new T.Color(0x5eb36e), new T.Color(0xe0753d)];
  const C_SUN    = [new T.Color(0xdbefff), new T.Color(0xffe178), new T.Color(0xff9d42)];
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

  const seasonIdx = () => sizes.sun;
  const isWinter = () => sizes.sun === 0;
  const isSpring = () => sizes.sun === 1;
  const isAutumn = () => sizes.sun === 2;
  const placedCount = () => Object.values(pillarsPlaced).filter(Boolean).length;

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
    // Dainty, cute low-poly Sizeable-style pastel tortoise (compact silhouette with clear headroom!)
    const g = new T.Group();
    const skinMat = flatMat(0x9be2a0);
    const shellMainMat = flatMat(0x3ca36d);
    const shellTopMat = flatMat(0x57bf82);
    const rimMat = flatMat(0xf4e5bd);

    // Cream-beige scalloped underside shell rim (plastron)
    const rim = new T.Mesh(new T.CylinderGeometry(0.24, 0.25, 0.055, 8), rimMat);
    rim.scale.set(0.95, 1, 1.15);
    rim.position.y = 0.085;
    rim.castShadow = true;
    g.add(rim);

    // Two-tier cute hexagonal faceted dome carapace (authentic Sizeable tortoise silhouette!)
    const shellLower = new T.Mesh(new T.CylinderGeometry(0.18, 0.245, 0.11, 6), shellMainMat);
    shellLower.scale.set(0.95, 1, 1.14);
    shellLower.position.y = 0.165;
    shellLower.castShadow = true;
    g.add(shellLower);

    const shellCrown = new T.Mesh(new T.CylinderGeometry(0.09, 0.175, 0.075, 6), shellTopMat);
    shellCrown.scale.set(0.95, 1, 1.12);
    shellCrown.position.y = 0.255;
    shellCrown.castShadow = true;
    g.add(shellCrown);

    // Cute tiny head & gently upturned neck (sub-group for subtle idle head bob!)
    turtleHeadGroup = new T.Group();
    turtleHeadGroup.position.set(0, 0.11, 0.24);

    const neck = new T.Mesh(new T.CylinderGeometry(0.048, 0.058, 0.11, 6), skinMat);
    neck.rotation.x = 0.55;
    neck.position.set(0, 0.03, 0.03);
    turtleHeadGroup.add(neck);

    const head = new T.Mesh(new T.SphereGeometry(0.092, 10, 8), skinMat);
    head.scale.set(0.96, 0.9, 1.08);
    head.position.set(0, 0.085, 0.095);
    head.castShadow = true;
    turtleHeadGroup.add(head);

    // Glossy little black bead eyes + bright white catchlights + rosy pastel cheeks!
    const eyeMat = new T.MeshBasicMaterial({ color: 0x161c1a });
    const glintMat = new T.MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new T.MeshBasicMaterial({ color: 0xf59ca4 });
    for (const side of [-1, 1]) {
      const eye = new T.Mesh(new T.SphereGeometry(0.022, 8, 8), eyeMat);
      eye.position.set(side * 0.058, 0.105, 0.165);
      const glint = new T.Mesh(new T.SphereGeometry(0.008, 6, 6), glintMat);
      glint.position.set(side * 0.062, 0.114, 0.183);
      const blush = new T.Mesh(new T.SphereGeometry(0.016, 6, 6), blushMat);
      blush.scale.set(1.2, 0.7, 0.6);
      blush.position.set(side * 0.072, 0.076, 0.155);
      turtleHeadGroup.add(eye, glint, blush);
    }
    g.add(turtleHeadGroup);

    // Four cute stubby little rounded legs + tiny pointed tail
    for (const [fx, fz] of [[-0.16, 0.14], [0.16, 0.14], [-0.15, -0.14], [0.15, -0.14]]) {
      const leg = new T.Mesh(new T.CylinderGeometry(0.048, 0.052, 0.085, 7), skinMat);
      leg.position.set(fx, 0.042, fz);
      leg.castShadow = true;
      g.add(leg);
    }
    const tail = new T.Mesh(new T.ConeGeometry(0.036, 0.09, 5), skinMat);
    tail.rotation.x = -Math.PI * 0.42;
    tail.position.set(0, 0.08, -0.28);
    g.add(tail);

    // Generous invisible click collider so tiny cute turtle is effortless to click!
    const hit = new T.Mesh(new T.SphereGeometry(0.45, 8, 8), new T.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, 0.16, 0.05);
    g.add(hit);

    g.scale.setScalar(0.94);
    g.traverse((ch) => { ch.userData.pickType = "turtle"; });
    return g;
  }

  function buildTopHat() {
    const h = new T.Group();
    const hatMat = flatMat(0x282b34);
    const brim = new T.Mesh(new T.CylinderGeometry(0.32, 0.32, 0.06, 10), hatMat);
    brim.position.y = 0.03;
    brim.castShadow = true;
    const crown = new T.Mesh(new T.CylinderGeometry(0.2, 0.22, 0.34, 10), hatMat);
    crown.position.y = 0.22;
    crown.castShadow = true;
    const ribbon = new T.Mesh(new T.CylinderGeometry(0.222, 0.226, 0.08, 10), flatMat(0xd94e45));
    ribbon.position.y = 0.11;
    h.add(brim, crown, ribbon);
    return h;
  }

  function buildScene() {
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(29, 16 / 10, 0.1, 120);
    updateCamera(1);

    const hemi = new T.HemisphereLight(0xfff9f0, 0x678399, 1.18);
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

    // Falling seasonal weather particles (Snowflakes / Blossoms / Maple Leaves)
    const flakeGeo = new T.BoxGeometry(0.11, 0.025, 0.09);
    for (let i = 0; i < 34; i++) {
      const fm = new T.Mesh(
        flakeGeo,
        new T.MeshBasicMaterial({ color: C_FLAKE[1], transparent: true, opacity: 0.85 })
      );
      fm.position.set((Math.random() - 0.5) * 9, 0.2 + Math.random() * 5.6, (Math.random() - 0.5) * 9);
      scene.add(fm);
      weatherFlakes.push({
        mesh: fm,
        vy: 0.36 + Math.random() * 0.26,
        phase: Math.random() * Math.PI * 2,
        sway: 0.6 + Math.random() * 0.6,
      });
    }

    // ---------- Clean Purposeful Seasons Floating Island (Zero Filler Props!) ----------
    const island = new T.Group();
    scene.add(island);

    const underRock = new T.Mesh(new T.CylinderGeometry(3.95, 1.5, 2.35, 8), flatMat(0x7c726c));
    underRock.position.set(0, -2.16, 0);
    underRock.rotation.y = Math.PI / 8;
    island.add(underRock);

    const underTip = new T.Mesh(new T.ConeGeometry(1.4, 1.45, 6), flatMat(0x94877d));
    underTip.position.set(0.2, -3.82, -0.2);
    underTip.rotation.x = Math.PI;
    island.add(underTip);

    // Warm Soil Layer with a real HOLLOW recessed cavity carved INSIDE the back wall (x: -0.05..1.15, z: -2.85..-1.9)
    // ZERO protruding back ledge — completely hidden from default front POV!
    const soilMat = flatMat(0x8e6b52);
    const soilMain = new T.Mesh(new T.BoxGeometry(5.7, 0.72, 4.75), soilMat);
    soilMain.position.set(0, -0.63, 0.475);
    soilMain.receiveShadow = true;
    soilMain.castShadow = true;
    const soilBackL = new T.Mesh(new T.BoxGeometry(2.8, 0.72, 0.95), soilMat);
    soilBackL.position.set(-1.45, -0.63, -2.375);
    soilBackL.receiveShadow = true;
    soilBackL.castShadow = true;
    const soilBackR = new T.Mesh(new T.BoxGeometry(1.7, 0.72, 0.95), soilMat);
    soilBackR.position.set(2.0, -0.63, -2.375);
    soilBackR.receiveShadow = true;
    soilBackR.castShadow = true;
    island.add(soilMain, soilBackL, soilBackR);

    // Main Seasonal Ground
    const gMat1 = flatMat(0x82c47c);
    seasonGroundMats.push(gMat1);
    const mainMeadow = new T.Mesh(new T.BoxGeometry(5.8, 0.28, 5.8), gMat1);
    mainMeadow.position.set(0, -0.14, 0);
    mainMeadow.receiveShadow = true;
    mainMeadow.castShadow = true;
    island.add(mainMeadow);

    // ---------- Back-Left Altar Terrace + 3 Square Monolith Snap Outlines ----------
    const altarTerrace = new T.Mesh(new T.BoxGeometry(2.9, 0.44, 1.55), flatMat(0xe5d9c6));
    altarTerrace.position.set(-1.12, 0.22, -1.78);
    altarTerrace.receiveShadow = true;
    altarTerrace.castShadow = true;
    island.add(altarTerrace);

    altarBeacon = new T.Mesh(
      new T.OctahedronGeometry(0.19, 0),
      new T.MeshStandardMaterial({ color: 0xffe492, emissive: 0xdf9e42, emissiveIntensity: 0.2, flatShading: true })
    );
    altarBeacon.position.set(-1.12, 1.24, -2.28);
    island.add(altarBeacon);

    altarLight = new T.PointLight(0xffda7b, 0, 6.5);
    altarLight.position.set(-1.12, 1.55, -2.0);
    island.add(altarLight);

    for (let i = 0; i < 3; i++) {
      const sx = -1.9 + i * 0.78;
      const sz = -1.74;
      // Recessed square socket border (classic Sizeable square outline!)
      const frame = new T.Mesh(
        new T.BoxGeometry(0.56, 0.05, 0.56),
        flatMat(0xcbbca5, { emissive: 0xdf9e42, emissiveIntensity: 0.1 })
      );
      frame.position.set(sx, 0.46, sz);
      frame.receiveShadow = true;
      island.add(frame);

      const inner = new T.Mesh(
        new T.BoxGeometry(0.42, 0.06, 0.42),
        flatMat(0x7d746a, { emissive: 0xdf9e42, emissiveIntensity: 0.05 })
      );
      inner.position.set(sx, 0.465, sz);
      island.add(inner);

      socketPads.push({ frame, inner });
      socketWorldPos.push(new T.Vector3(sx, 0.86, sz));
    }

    // ---------- Front-Right Seasonal Stone Pond Basin (Winter=Ice / Spring=Water / Large Sun=Evaporated Dry -> Pillar #1!) ----------
    const pondPos = { x: 1.95, z: 1.92 };
    const pondGroup = new T.Group();
    pondGroup.position.set(pondPos.x, 0, pondPos.z);

    // Dry sandy stone pond floor
    const pondBed = new T.Mesh(new T.CylinderGeometry(0.76, 0.82, 0.08, 10), flatMat(0xd6c6ac));
    pondBed.position.y = 0.04;
    pondBed.receiveShadow = true;
    pondGroup.add(pondBed);

    // Low-poly natural stone rim built from 10 angled stones encircling the pond basin
    const rimStoneMat = flatMat(0xbdb4a6);
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10;
      const st = new T.Mesh(new T.BoxGeometry(0.56, 0.34, 0.22), rimStoneMat);
      st.position.set(Math.sin(ang) * 0.78, 0.17, Math.cos(ang) * 0.78);
      st.rotation.y = ang;
      st.castShadow = true;
      st.receiveShadow = true;
      pondGroup.add(st);
    }

    // Dynamic Water / Frozen Ice Volume (Ice in Winter -> Clear Turquoise Water in Spring -> Evaporated Dry under Big Sun!)
    pondWaterMat = new T.MeshStandardMaterial({
      color: 0x42bcd4,
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.78,
      flatShading: true,
    });
    pondWaterMesh = new T.Mesh(new T.CylinderGeometry(0.72, 0.72, 0.26, 10), pondWaterMat);
    pondWaterMesh.position.y = 0.17;
    pondGroup.add(pondWaterMesh);

    // Subtle golden glint visible beneath clear Spring water hinting that Pillar #1 lies at the bottom!
    submergedGlint = new T.Mesh(
      new T.OctahedronGeometry(0.11, 0),
      new T.MeshBasicMaterial({ color: 0xffd778, transparent: true, opacity: 0.65 })
    );
    submergedGlint.position.set(0, 0.13, 0);
    pondGroup.add(submergedGlint);
    island.add(pondGroup);

    // ---------- Inside-Island Recessed Spring Secret Cavity (100% flush with back wall, invisible from front POV!) ----------
    const nookFloor = new T.Mesh(new T.BoxGeometry(1.22, 0.08, 0.95), flatMat(0x7c6f60));
    nookFloor.position.set(0.55, -0.95, -2.375);
    island.add(nookFloor);

    turtleGroup = buildTurtleMesh();
    turtleGroup.position.set(0.55, -0.91, -2.56);
    turtleGroup.rotation.y = Math.PI - 0.16;
    island.add(turtleGroup);

    // Flush soil-colored shutter panel covering the cavity in Winter/Autumn; recedes smoothly inward in Spring!
    turfDoor = new T.Mesh(new T.BoxGeometry(1.22, 0.72, 0.14), flatMat(0x8e6b52));
    turfDoor.position.set(0.55, -0.63, -2.79);
    turfDoor.castShadow = true;
    island.add(turfDoor);

    // ---------- Resizable Object 1: ☀️ SEASON SUN (S=Winter / M=Spring / L=Autumn) ----------
    const sunGroup = new T.Group();
    const sunVisual = new T.Group();
    sunMat = flatMat(0xffe178, { emissive: 0xe8a838, emissiveIntensity: 0.45, roughness: 0.5 });
    const sunCore = new T.Mesh(new T.IcosahedronGeometry(0.68, 1), sunMat);
    sunVisual.add(sunCore);
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8;
      const ray = new T.Mesh(new T.ConeGeometry(0.11, 0.34, 4), sunMat);
      ray.position.set(Math.cos(ang) * 0.92, Math.sin(ang) * 0.92, 0);
      ray.rotation.z = ang - Math.PI / 2;
      sunVisual.add(ray);
    }
    sunGroup.position.set(3.05, 3.18, -1.65);
    sunGroup.add(sunVisual);
    tagInteractive(sunGroup, "object", "sun", false);
    scene.add(sunGroup);
    registerObj("sun", sunGroup, sunVisual, SCALES.sun[sizes.sun]);

    // ---------- Resizable Object 2: 🌳 CORNER TREE + BIRD PERCH POST + NEST ----------
    const perchPost = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 0.82, 6), flatMat(0x8a6448));
    perchPost.position.set(PERCH_POS.x, 0.41, PERCH_POS.z);
    perchPost.castShadow = true;
    const perchTop = new T.Mesh(new T.BoxGeometry(0.32, 0.08, 0.32), flatMat(0xa57c59));
    perchTop.position.set(PERCH_POS.x, 0.84, PERCH_POS.z);
    island.add(perchPost, perchTop);

    const treeGroup = new T.Group();
    const treeVisual = new T.Group();
    const trunkMat = flatMat(0x78523d);
    const trunk = new T.Mesh(new T.CylinderGeometry(0.16, 0.26, 1.55, 6), trunkMat);
    trunk.position.y = 0.77;
    trunk.castShadow = true;
    const b1 = new T.Mesh(new T.CylinderGeometry(0.07, 0.12, 0.8, 5), trunkMat);
    b1.position.set(0.32, 1.38, 0.1);
    b1.rotation.z = -0.62;
    const b2 = new T.Mesh(new T.CylinderGeometry(0.07, 0.11, 0.74, 5), trunkMat);
    b2.position.set(-0.32, 1.32, -0.1);
    b2.rotation.z = 0.65;
    treeVisual.add(trunk, b1, b2);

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
      puff.position.set(cx, cy, cz);
      puff.castShadow = true;
      treeCanopyGroup.add(puff);
    }
    treeVisual.add(treeCanopyGroup);

    nestGroup = new T.Group();
    nestGroup.position.set(0.32, 1.56, 0.12);
    const nestCup = new T.Mesh(new T.CylinderGeometry(0.29, 0.21, 0.16, 8), flatMat(0x9a6d45));
    nestCup.castShadow = true;
    nestGroup.add(nestCup);
    nestGroup.visible = false;
    treeVisual.add(nestGroup);

    treeGroup.position.set(1.75, 0, -1.25);
    treeGroup.add(treeVisual);
    tagInteractive(treeGroup, "object", "tree", false);
    scene.add(treeGroup);
    registerObj("tree", treeGroup, treeVisual, SCALES.tree[sizes.tree]);

    // Cute 3D Blue Bird (visibly waits on wooden perch in Spring, then swoops into Large Tree!)
    birdGroup = new T.Group();
    const bBody = new T.Mesh(new T.IcosahedronGeometry(0.17, 0), flatMat(0x47a8e5));
    bBody.castShadow = true;
    const bWingL = new T.Mesh(new T.BoxGeometry(0.24, 0.05, 0.14), flatMat(0x368cc7));
    bWingL.position.set(-0.14, 0.02, 0);
    const bWingR = bWingL.clone();
    bWingR.position.x = 0.14;
    const bBeak = new T.Mesh(new T.ConeGeometry(0.055, 0.15, 4), flatMat(0xf5b832));
    bBeak.rotation.x = Math.PI / 2;
    bBeak.position.set(0, 0.02, 0.19);
    birdGroup.add(bBody, bWingL, bWingR, bBeak);
    birdGroup.position.copy(PERCH_POS);
    scene.add(birdGroup);

    // ---------- 3 REAL Separate Snowballs (Winter: Resize Base=L, Drag & Snap Mid=M + Top=S!) ----------
    const snowMat = flatMat(0xf8fbff);
    const btnMat = flatMat(0x252830);

    // Snowball 1: Base Snowball with TWO Black Buttons on front (stays on snow ring, scroll to L!)
    const baseSnowG = new T.Group();
    const baseSnowV = new T.Group();
    const s1Ball = new T.Mesh(new T.IcosahedronGeometry(0.45, 1), snowMat);
    s1Ball.position.y = 0.41;
    s1Ball.castShadow = true;
    const bt1 = new T.Mesh(new T.SphereGeometry(0.055, 6, 6), btnMat);
    bt1.position.set(0, 0.48, 0.43);
    const bt2 = bt1.clone();
    bt2.position.y = 0.32;
    baseSnowV.add(s1Ball, bt1, bt2);
    baseSnowG.position.copy(BASE_SNOW_POS);
    baseSnowG.add(baseSnowV);
    tagInteractive(baseSnowG, "object", "baseSnow", false);
    scene.add(baseSnowG);
    registerObj("baseSnow", baseSnowG, baseSnowV, 0.001);

    // Snowball 2: Draggable + Resizable Middle Snowball with stick arms (snap onto Base + size M!)
    const midSnowG = new T.Group();
    const midSnowV = new T.Group();
    const s2Ball = new T.Mesh(new T.IcosahedronGeometry(0.39, 1), snowMat);
    s2Ball.position.y = 0.36;
    s2Ball.castShadow = true;
    const armL = new T.Mesh(new T.CylinderGeometry(0.025, 0.028, 0.44, 5), flatMat(0x744d36));
    armL.position.set(-0.42, 0.4, 0);
    armL.rotation.z = 1.1;
    const armR = armL.clone();
    armR.position.x = 0.42;
    armR.rotation.z = -1.1;
    const midHit = new T.Mesh(new T.SphereGeometry(0.5, 8, 8), new T.MeshBasicMaterial({ visible: false }));
    midHit.position.y = 0.36;
    midSnowV.add(s2Ball, armL, armR, midHit);
    midSnowG.position.copy(MID_HOME_POS);
    midSnowG.add(midSnowV);
    tagInteractive(midSnowG, "object", "midSnow", true);
    scene.add(midSnowG);
    registerObj("midSnow", midSnowG, midSnowV, 0.001);

    // Snowball 3: Draggable + Resizable Head Snowball with Carrot Nose & Eyes (snap onto Mid + size S!)
    const topSnowG = new T.Group();
    const topSnowV = new T.Group();
    const s3Ball = new T.Mesh(new T.IcosahedronGeometry(0.37, 1), snowMat);
    s3Ball.position.y = 0.34;
    s3Ball.castShadow = true;
    const nose = new T.Mesh(new T.ConeGeometry(0.06, 0.24, 5), flatMat(0xf07a2e));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.34, 0.38);
    const eyeL = new T.Mesh(new T.SphereGeometry(0.042, 6, 6), btnMat);
    eyeL.position.set(-0.11, 0.42, 0.32);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    snowmanHatOnHead = buildTopHat();
    snowmanHatOnHead.position.set(0, 0.65, 0);
    snowmanHatOnHead.scale.setScalar(1.3);
    snowmanHatOnHead.visible = false;
    const topHit = new T.Mesh(new T.SphereGeometry(0.5, 8, 8), new T.MeshBasicMaterial({ visible: false }));
    topHit.position.y = 0.36;
    topSnowV.add(s3Ball, nose, eyeL, eyeR, snowmanHatOnHead, topHit);
    topSnowG.position.copy(TOP_HOME_POS);
    topSnowG.add(topSnowV);
    tagInteractive(topSnowG, "object", "topSnow", true);
    scene.add(topSnowG);
    registerObj("topSnow", topSnowG, topSnowV, 0.001);

    // Draggable Black Top Hat left behind when Snowman melts in Spring OR Autumn!
    droppedHat = buildTopHat();
    droppedHat.position.set(BASE_SNOW_POS.x, 0.04, BASE_SNOW_POS.z);
    droppedHat.scale.setScalar(1.22);
    droppedHat.visible = false;
    const hatHit = new T.Mesh(new T.SphereGeometry(0.46, 8, 8), new T.MeshBasicMaterial({ visible: false }));
    hatHit.position.y = 0.22;
    droppedHat.add(hatHit);
    droppedHat.traverse((ch) => {
      ch.userData.pickType = "hat";
      ch.userData.draggable = true;
    });
    scene.add(droppedHat);

    // ---------- Visual Feedback Helpers (Magnetic Snap Ghosts + Drag Shadow — zero hover ring!) ----------
    snapGhostPillar = new T.Mesh(
      new T.CylinderGeometry(0.15, 0.18, 0.74, 6),
      new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.55, wireframe: false })
    );
    snapGhostPillar.visible = false;
    scene.add(snapGhostPillar);

    snapGhostSnow = new T.Mesh(
      new T.RingGeometry(0.28, 0.44, 20),
      new T.MeshBasicMaterial({ color: 0x9ef0ff, side: T.DoubleSide, transparent: true, opacity: 0.88 })
    );
    snapGhostSnow.rotation.x = -Math.PI / 2;
    snapGhostSnow.visible = false;
    scene.add(snapGhostSnow);

    dragShadowMesh = new T.Mesh(
      new T.RingGeometry(0.001, 0.32, 16),
      new T.MeshBasicMaterial({ color: 0x1a1c26, transparent: true, opacity: 0.28, side: T.DoubleSide })
    );
    dragShadowMesh.rotation.x = -Math.PI / 2;
    dragShadowMesh.visible = false;
    scene.add(dragShadowMesh);

    // ---------- 3 Draggable & Snappable Collectible Monument Pillars ----------
    createPillar("p1", new T.Vector3(1.95, 0.44, 1.92), 0xffb36b); // Dry pond basin after Big Sun evaporates water
    createPillar("p2", new T.Vector3(BASE_SNOW_POS.x, 0.52, BASE_SNOW_POS.z), 0x8de9f5); // Under melted Top Hat
    createPillar("p3", new T.Vector3(2.15, 2.34, -1.1), 0xffe28f); // Winter bird nest
  }

  function createPillar(id, homePos, accentHex) {
    const g = new T.Group();
    const body = new T.Mesh(
      new T.CylinderGeometry(0.14, 0.17, 0.72, 6),
      flatMat(0xfdf8ef, { emissive: accentHex, emissiveIntensity: 0.38 })
    );
    body.castShadow = true;
    g.add(body);
    const cap = new T.Mesh(new T.OctahedronGeometry(0.15, 0), new T.MeshBasicMaterial({ color: accentHex }));
    cap.position.y = 0.46;
    g.add(cap);
    const hit = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 1.05, 6), new T.MeshBasicMaterial({ visible: false }));
    g.add(hit);

    g.position.copy(homePos);
    g.visible = false;
    g.traverse((ch) => {
      ch.userData.pickType = "pillar";
      ch.userData.pillarId = id;
      ch.userData.draggable = true;
    });
    scene.add(g);
    pillarObjs[id] = {
      group: g,
      homePos: homePos.clone(),
      restPos: homePos.clone(),
      socketIdx: -1,
      accentHex,
      detached: false,
      bounceT: 0,
    };
  }

  function tagInteractive(group, pickType, id, draggable) {
    group.traverse((ch) => {
      ch.userData.pickType = pickType;
      ch.userData.objId = id;
      ch.userData.draggable = Boolean(draggable);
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
    camera.lookAt(0, 0.42, 0);
  }

  function baseTopY() {
    return SCALES.baseSnow[sizes.baseSnow] * 0.78;
  }

  function midTopY() {
    return baseTopY() + SCALES.midSnow[sizes.midSnow] * 0.68;
  }

  function checkSnowmanComplete() {
    if (
      !snowmanBuilt &&
      isWinter() &&
      sizes.baseSnow === 2 &&
      midSnapped &&
      sizes.midSnow === 1 &&
      topSnapped &&
      sizes.topSnow === 0
    ) {
      snowmanBuilt = true;
      hatDropT = 0.001;
      hatLanded = false;
      snowmanHatOnHead.visible = true;
      window.ChimeAudio.gem();
    }
  }

  function isSnowballVisible(id) {
    if (id === "baseSnow" || id === "midSnow" || id === "topSnow") {
      return isWinter() && !hatReady;
    }
    return true;
  }

  function scaleObject(id, delta) {
    if (!id || !SCALES[id]) return;
    if (!isSnowballVisible(id)) return;
    if ((id === "baseSnow" || id === "midSnow" || id === "topSnow") && snowmanBuilt) return;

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
      // Switching to EITHER Spring (M) OR Autumn (L) melts the built Snowman & leaves the Top Hat!
      if (!isWinter() && snowmanBuilt && !hatReady) {
        hatReady = true;
        hatMeltT = 0.001;
        droppedHat.position.set(BASE_SNOW_POS.x, midTopY() + 0.45, BASE_SNOW_POS.z);
        spawnBurst(new T.Vector3(BASE_SNOW_POS.x, 0.45, BASE_SNOW_POS.z), 0xffffff, 16, 1.5);
        window.ChimeAudio.tap(6);
      }
      if (isSpring() && sizes.tree === 2) {
        window.ChimeAudio.tap(7);
      }
    } else if (id === "tree") {
      if (next === 2 && isSpring()) {
        window.ChimeAudio.tap(7);
      }
    } else {
      checkSnowmanComplete();
    }

    updateHoverPill();
  }

  function revealPillarFromHat(animateFlip = false) {
    if (!hatReady || hatMoved) return;
    hatMoved = true;
    p2PopT = 0.001;
    if (animateFlip) {
      hatFlipStart.copy(droppedHat.position);
      hatFlipEnd.set(BASE_SNOW_POS.x - 0.92, 0.04, BASE_SNOW_POS.z + 0.16);
      hatFlipT = 0.001;
    }
    spawnBurst(new T.Vector3(BASE_SNOW_POS.x, 0.35, BASE_SNOW_POS.z), 0xffe08a, 18, 1.65);
    window.ChimeAudio.gem();
  }

  function placePillarInSocket(pillarId, socketIdx) {
    if (pillarsPlaced[pillarId] || socketOwner[socketIdx]) return;
    pillarsPlaced[pillarId] = true;
    socketOwner[socketIdx] = pillarId;
    const p = pillarObjs[pillarId];
    p.socketIdx = socketIdx;
    p.detached = true;
    p.restPos.copy(socketWorldPos[socketIdx]);
    p.group.position.copy(socketWorldPos[socketIdx]);
    p.group.rotation.y = 0;
    p.bounceT = 1;
    spawnBurst(socketWorldPos[socketIdx], p.accentHex, 16, 1.65);
    window.ChimeAudio.snapClunk();
    syncCounters();

    if (placedCount() === 3 && !solved) {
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
    if (pEl) pEl.textContent = `🏛️ ${placedCount()}/3`;
    const tEl = document.getElementById("sizeableTurtleBadge");
    if (tEl) {
      tEl.hidden = !turtleFound;
      tEl.textContent = "🐢 1/1";
      tEl.classList.toggle("found", turtleFound);
    }
    // Authentic Sizeable Top-Left 3 Monolith Clue Badges!
    for (const id of ["p1", "p2", "p3"]) {
      const badge = document.querySelector(`[data-clue-pillar="${id}"]`);
      if (badge) badge.classList.toggle("is-found", Boolean(pillarsPlaced[id]));
    }
  }

  function isPillarRevealed(id) {
    if (pillarsPlaced[id]) return true;
    const p = pillarObjs[id];
    if (p && p.detached) return true;
    if (id === "p1") return isAutumn() && pondLevel < 0.14;
    if (id === "p2") return hatMoved;
    if (id === "p3") return nestBuilt && isWinter() && sizes.tree === 2;
    return false;
  }

  function updateHoverPill() {
    const pill = document.getElementById("sizeableHoverPill");
    if (pill) pill.hidden = true;
  }

  function setPointerFromEvent(evt) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function raycastAt(evt) {
    setPointerFromEvent(evt);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    for (const h of hits) {
      const ud = h.object.userData;
      if (!ud || !ud.pickType) continue;
      if (ud.pickType === "pillar") {
        const id = ud.pillarId;
        if (!pillarsPlaced[id] && isPillarRevealed(id)) {
          return { type: "pillar", id, draggable: true };
        }
      } else if (ud.pickType === "hat") {
        if (hatReady && droppedHat.visible) return { type: "hat", draggable: true };
      } else if (ud.pickType === "turtle") {
        if (!turtleFound && turtleGroup.visible && isSpring()) return { type: "turtle", draggable: false };
      } else if (ud.pickType === "object") {
        const id = ud.objId;
        if (!isSnowballVisible(id)) continue;
        const canDrag = Boolean(ud.draggable) && !snowmanBuilt;
        return { type: "object", id, draggable: canDrag };
      }
    }
    return null;
  }

  function findNearestFreeSocket(worldPos) {
    let bestIdx = -1;
    let bestD = 1.35; // generous magnetic snap radius!
    for (let i = 0; i < 3; i++) {
      if (socketOwner[i]) continue;
      const d = Math.hypot(worldPos.x - socketWorldPos[i].x, worldPos.z - socketWorldPos[i].z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function clampToIsland(v) {
    v.x = Math.max(-2.65, Math.min(2.65, v.x));
    v.z = Math.max(-2.65, Math.min(2.65, v.z));
    return v;
  }

  function intersectHorizontalPlane(planeY, outVec) {
    const dirY = raycaster.ray.direction.y;
    if (Math.abs(dirY) < 1e-5) return false;
    const t = (planeY - raycaster.ray.origin.y) / dirY;
    if (t < 0) return false;
    outVec.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, t);
    return true;
  }

  function handleDragMove(evt) {
    if (!draggingItem) return;
    setPointerFromEvent(evt);
    raycaster.setFromCamera(pointer, camera);
    if (!intersectHorizontalPlane(draggingItem.planeY, tmpVec)) return;
    clampToIsland(tmpVec);

    if (draggingItem.kind === "pillar") {
      const p = pillarObjs[draggingItem.id];
      p.detached = true;
      p.group.position.set(tmpVec.x, 0.96, tmpVec.z);
      const sIdx = findNearestFreeSocket(tmpVec);
      draggingItem.snapIdx = sIdx;
      if (sIdx >= 0) {
        snapGhostPillar.visible = true;
        snapGhostPillar.position.copy(socketWorldPos[sIdx]);
      } else {
        snapGhostPillar.visible = false;
      }
      dragShadowMesh.visible = true;
      dragShadowMesh.position.set(tmpVec.x, 0.04, tmpVec.z);
    } else if (draggingItem.kind === "snow") {
      const id = draggingItem.id;
      const g = objGroups[id].group;
      const distBase = Math.hypot(tmpVec.x - BASE_SNOW_POS.x, tmpVec.z - BASE_SNOW_POS.z);

      let willSnap = false;
      let snapY = 0;
      if (id === "midSnow" && distBase < 1.25) {
        willSnap = true;
        snapY = baseTopY();
      } else if (id === "topSnow" && midSnapped && distBase < 1.25) {
        willSnap = true;
        snapY = midTopY();
      }

      draggingItem.willSnap = willSnap;
      if (willSnap) {
        g.position.set(BASE_SNOW_POS.x, snapY + 0.14, BASE_SNOW_POS.z);
        snapGhostSnow.visible = true;
        snapGhostSnow.position.set(BASE_SNOW_POS.x, snapY + 0.03, BASE_SNOW_POS.z);
      } else {
        g.position.set(tmpVec.x, 0.28, tmpVec.z);
        snapGhostSnow.visible = false;
      }
      dragShadowMesh.visible = true;
      dragShadowMesh.position.set(g.position.x, 0.04, g.position.z);
    } else if (draggingItem.kind === "hat") {
      droppedHat.position.set(tmpVec.x, 0.26, tmpVec.z);
      const distPuddle = Math.hypot(tmpVec.x - BASE_SNOW_POS.x, tmpVec.z - BASE_SNOW_POS.z);
      if (distPuddle > 0.58) revealPillarFromHat();
      dragShadowMesh.visible = true;
      dragShadowMesh.position.set(tmpVec.x, 0.04, tmpVec.z);
    }
    updateHoverPill();
  }

  function finishDrag(shortClick) {
    if (!draggingItem) return;
    const item = draggingItem;
    draggingItem = null;
    snapGhostPillar.visible = false;
    snapGhostSnow.visible = false;
    dragShadowMesh.visible = false;

    if (item.kind === "pillar") {
      const p = pillarObjs[item.id];
      if (item.snapIdx >= 0) {
        placePillarInSocket(item.id, item.snapIdx);
      } else if (shortClick) {
        // Gentle bounce to hint drag-to-socket
        p.bounceT = 0.6;
        window.ChimeAudio.tap(4);
      } else {
        p.restPos.set(p.group.position.x, 0.44, p.group.position.z);
        p.group.position.copy(p.restPos);
        window.ChimeAudio.tap(2);
      }
    } else if (item.kind === "snow") {
      const id = item.id;
      const g = objGroups[id].group;
      if (item.willSnap) {
        if (id === "midSnow") {
          midSnapped = true;
          g.position.set(BASE_SNOW_POS.x, baseTopY(), BASE_SNOW_POS.z);
        } else if (id === "topSnow") {
          topSnapped = true;
          g.position.set(BASE_SNOW_POS.x, midTopY(), BASE_SNOW_POS.z);
        }
        window.ChimeAudio.snapClunk();
        spawnBurst(g.position.clone().add(new T.Vector3(0, 0.25, 0)), 0xffffff, 10, 1.2);
        checkSnowmanComplete();
      } else {
        if (id === "midSnow") {
          midSnapped = false;
          if (topSnapped) {
            topSnapped = false;
            objGroups.topSnow.group.position.copy(TOP_HOME_POS);
          }
        } else if (id === "topSnow") {
          topSnapped = false;
        }
        g.position.y = 0;
        window.ChimeAudio.tap(2);
      }
    } else if (item.kind === "hat") {
      if (shortClick && !hatMoved) {
        // Clicking the hat plays a playful parabolic flip-off animation revealing Pillar #2 springing out!
        revealPillarFromHat(true);
      } else {
        droppedHat.position.y = 0.04;
      }
    }
    updateHoverPill();
  }

  function animate(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const time = ts * 0.001;
    const sIdx = seasonIdx();
    const lerp = Math.min(1, dt * 5.2);

    updateCamera(Math.min(1, dt * 8.5));

    // 1. Seasonal ground, foliage & Sun colors
    seasonGroundMats.forEach((m) => m.color.lerp(C_GROUND[sIdx], lerp));
    treeCanopyMats.forEach((m, i) => {
      const c = C_CANOPY[sIdx].clone();
      if (i === 1) c.offsetHSL(0.01, 0, 0.05);
      m.color.lerp(c, lerp);
    });
    sunMat.color.lerp(C_SUN[sIdx], lerp);
    sunMat.emissive.lerp(C_SUN[sIdx], lerp);

    // 2. Falling seasonal particles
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

    // 3. Elastic scaling for Sun, Tree, and all 3 separate Snowballs!
    for (const id of Object.keys(SCALES)) {
      const entry = objGroups[id];
      const visibleNow = isSnowballVisible(id);
      const target = visibleNow ? SCALES[id][sizes[id]] : 0.001;

      const force = (target - entry.curScale) * 145;
      entry.vel = (entry.vel + force * dt) * Math.exp(-10.5 * dt);
      entry.curScale = Math.max(0.001, entry.curScale + entry.vel * dt);
      entry.squash *= Math.exp(-9 * dt);
      const sy = entry.curScale * (1 + entry.squash * 0.32);
      const sxz = entry.curScale * (1 - entry.squash * 0.16);
      entry.visual.scale.set(sxz, sy, sxz);

      if (id === "sun") {
        entry.group.position.y = 3.18 + Math.sin(time * 1.4) * 0.1;
        entry.visual.rotation.z = time * 0.35;
      } else if (id === "baseSnow" || id === "midSnow" || id === "topSnow") {
        entry.group.visible = entry.curScale > 0.03;
      }
    }

    // Keep stacked snowballs dynamically aligned even if resized after stacking!
    if (midSnapped && (!draggingItem || draggingItem.id !== "midSnow")) {
      objGroups.midSnow.group.position.set(BASE_SNOW_POS.x, baseTopY(), BASE_SNOW_POS.z);
    }
    if (topSnapped && (!draggingItem || draggingItem.id !== "topSnow")) {
      objGroups.topSnow.group.position.set(BASE_SNOW_POS.x, midTopY(), BASE_SNOW_POS.z);
    }
    if (snowmanHatOnHead) {
      const showHat = snowmanBuilt && isWinter() && !hatReady;
      snowmanHatOnHead.visible = showHat;
      if (showHat) {
        if (hatDropT > 0 && hatDropT < 1) {
          hatDropT = Math.min(1, hatDropT + dt * 1.85);
        }
        // Smooth gravity drop + playful spin + elastic squash-bounce on landing!
        const t = hatDropT >= 1 ? 1 : hatDropT;
        let yOff = 0;
        let sxz = 1.3;
        let sy = 1.3;
        let tiltZ = 0;
        let spinY = 0;
        if (t < 0.72) {
          const f = t / 0.72;
          const easeIn = f * f;
          yOff = (1 - easeIn) * 2.25;
          const grow = 0.25 + 0.75 * Math.min(1, f * 1.6);
          sxz = 1.3 * grow;
          sy = 1.3 * grow;
          tiltZ = (1 - f) * 0.36;
          spinY = (1 - f) * Math.PI * 1.5;
        } else {
          if (!hatLanded) {
            hatLanded = true;
            spawnBurst(new T.Vector3(BASE_SNOW_POS.x, midTopY() + 0.52, BASE_SNOW_POS.z), 0xffffff, 16, 1.45);
            window.ChimeAudio.snapClunk();
          }
          const b = (t - 0.72) / 0.28; // 0..1 landing squash & settle
          const squash = Math.sin(b * Math.PI) * (1 - b * 0.5) * 0.26;
          sxz = 1.3 * (1 + squash * 0.65);
          sy = 1.3 * (1 - squash * 0.85);
          tiltZ = Math.sin(b * Math.PI * 2) * (1 - b) * 0.14;
        }
        snowmanHatOnHead.position.set(0, 0.65 + yOff, 0);
        snowmanHatOnHead.scale.set(sxz, sy, sxz);
        snowmanHatOnHead.rotation.set(0, spinY, tiltZ);
      }
    }

    // 4. Tree foliage, Nest, and bidirectional 3D Blue Bird flight (Perch <-> Large Tree Crown!)
    const canopyTarget = isWinter() ? 0.001 : 1;
    const cs = treeCanopyGroup.scale.x + (canopyTarget - treeCanopyGroup.scale.x) * lerp;
    treeCanopyGroup.scale.setScalar(cs);
    treeCanopyGroup.visible = cs > 0.04;

    const nestWorldPos = new T.Vector3(2.15, 2.3, -1.1);
    const birdWantsTree = isSpring() && sizes.tree === 2;
    if (birdWantsTree && birdFlyT < 1) {
      birdFlyT = Math.min(1, birdFlyT + dt * 1.25);
      if (birdFlyT >= 0.92 && !nestBuilt) {
        nestBuilt = true;
        spawnBurst(nestWorldPos, 0x85d4ff, 12, 1.4);
      }
    } else if (isSpring() && sizes.tree < 2 && birdFlyT > 0) {
      // Shrinking the tree in Spring makes the Blue Bird smoothly swoop right back to its wooden perch!
      birdFlyT = Math.max(0, birdFlyT - dt * 1.35);
    } else if (!isSpring() && sizes.tree < 2) {
      birdFlyT = 0;
    }

    // Once the Winter nest reveals Pillar #3, the bird never reappears in other seasons!
    if (nestBuilt && isWinter() && sizes.tree === 2 && !p3Revealed) {
      p3Revealed = true;
    }

    nestGroup.visible = nestBuilt && sizes.tree === 2;

    birdGroup.visible = isSpring() && !p3Revealed && !pillarsPlaced.p3;
    if (birdGroup.visible) {
      if (birdFlyT > 0.001) {
        const ease = birdFlyT < 0.5
          ? 2 * birdFlyT * birdFlyT
          : 1 - Math.pow(-2 * birdFlyT + 2, 2) / 2;
        birdGroup.position.lerpVectors(PERCH_POS, nestWorldPos, ease);
        birdGroup.position.y += Math.sin(birdFlyT * Math.PI) * 1.35 + (birdFlyT >= 0.99 ? Math.abs(Math.sin(time * 5)) * 0.06 : 0);
        birdGroup.rotation.y = birdFlyT < 0.99 ? (birdWantsTree ? -0.9 : 2.2) : Math.sin(time * 2.2) * 0.5;
      } else {
        birdGroup.position.set(PERCH_POS.x, PERCH_POS.y + Math.abs(Math.sin(time * 3.8)) * 0.05, PERCH_POS.z);
        birdGroup.rotation.y = -0.75 + Math.sin(time * 1.8) * 0.25;
      }
    }

    // 5. Seasonal Pond Physics (Winter = Frozen Ice / Spring = Liquid Water / Large Sun = Evaporates Dry -> Pillar #1!)
    const targetPondLevel = isWinter() ? 1.0 : isSpring() ? 0.9 : 0.0;
    pondLevel += (targetPondLevel - pondLevel) * Math.min(1, dt * 3.8);
    if (isAutumn() && pondLevel < 0.65 && !pondEvaporatedBurst) {
      pondEvaporatedBurst = true;
      // Rising white steam puffs as the blazing sun dries out the pond!
      const steamGeo = new T.IcosahedronGeometry(0.14, 0);
      for (let i = 0; i < 12; i++) {
        const sm = new T.Mesh(steamGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 }));
        sm.position.set(1.95 + (Math.random() - 0.5) * 0.9, 0.25 + Math.random() * 0.2, 1.92 + (Math.random() - 0.5) * 0.9);
        scene.add(sm);
        particles.push({
          mesh: sm,
          vel: new T.Vector3((Math.random() - 0.5) * 0.35, 1.05 + Math.random() * 0.55, (Math.random() - 0.5) * 0.35),
          gravity: -0.4,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.3,
        });
      }
    } else if (!isAutumn()) {
      pondEvaporatedBurst = false;
    }

    pondWaterMesh.visible = pondLevel > 0.03;
    pondWaterMesh.scale.y = Math.max(0.02, pondLevel);
    pondWaterMesh.position.y = 0.06 + pondLevel * 0.13 + (isSpring() ? Math.sin(time * 2.8) * 0.008 : 0);
    const targetPondCol = isWinter() ? new T.Color(0xd6eefc) : new T.Color(0x3cb8d0);
    pondWaterMat.color.lerp(targetPondCol, lerp);
    pondWaterMat.opacity += ((isWinter() ? 0.96 : 0.68) - pondWaterMat.opacity) * lerp;
    pondWaterMat.roughness += ((isWinter() ? 0.32 : 0.12) - pondWaterMat.roughness) * lerp;

    // Faint golden glint peeking under clear Spring water!
    if (submergedGlint) {
      submergedGlint.visible = isSpring() && !pillarsPlaced.p1 && !pillarObjs.p1.detached;
      submergedGlint.rotation.y += dt * 1.6;
      submergedGlint.material.opacity = 0.38 + 0.25 * Math.sin(time * 3.4);
    }

    // Flush Back Soil Shutter (recedes in Spring -> Cute Matte Turtle!)
    turfDoor.position.z += ((isSpring() ? -2.02 : -2.79) - turfDoor.position.z) * lerp;
    const doorScaleTarget = isSpring() ? 0.01 : 1.0;
    const ds = turfDoor.scale.z + (doorScaleTarget - turfDoor.scale.z) * lerp;
    turfDoor.scale.set(1, 1, ds);
    turfDoor.visible = ds > 0.04;

    // 6. Draggable Top Hat (stays visible continuously across Spring & Autumn once snowman melts!)
    droppedHat.visible = hatReady;
    if (droppedHat.visible && (!draggingItem || draggingItem.kind !== "hat")) {
      if (hatFlipT > 0 && hatFlipT < 1) {
        hatFlipT = Math.min(1, hatFlipT + dt * 2.1);
        const ease = 1 - Math.pow(1 - hatFlipT, 3);
        droppedHat.position.lerpVectors(hatFlipStart, hatFlipEnd, ease);
        droppedHat.position.y += Math.sin(hatFlipT * Math.PI) * 0.95;
        droppedHat.rotation.z = -Math.sin(hatFlipT * Math.PI) * 0.95 - ease * 0.22;
        droppedHat.rotation.x = Math.sin(hatFlipT * Math.PI) * 0.35;
      } else if (!hatMoved) {
        if (hatMeltT > 0 && hatMeltT < 1) {
          hatMeltT = Math.min(1, hatMeltT + dt * 1.9);
          const ease = 1 - Math.pow(1 - hatMeltT, 3);
          const startY = midTopY() + 0.45;
          droppedHat.position.y = startY * (1 - ease) + 0.04 * ease;
          droppedHat.rotation.z = Math.sin(hatMeltT * Math.PI * 2) * (1 - hatMeltT) * 0.24;
        } else {
          droppedHat.position.y = 0.04 + Math.abs(Math.sin(time * 3.4)) * 0.045;
          droppedHat.rotation.z = 0;
        }
      }
    }

    // 7. Hidden Turtle Gentle Idle Head-Bob + Spin-Vanish
    if (turtleHeadGroup && !turtleFound && isSpring()) {
      turtleHeadGroup.rotation.x = Math.sin(time * 2.6) * 0.08;
      turtleHeadGroup.rotation.y = Math.sin(time * 1.4) * 0.16;
    }
    if (turtleGroup && turtleVanishT > 0 && turtleVanishT < 1) {
      turtleVanishT = Math.min(1, turtleVanishT + dt * 3.1);
      const s = Math.max(0.001, 0.94 * (1 - turtleVanishT) * (1 + Math.sin(turtleVanishT * Math.PI) * 0.45));
      turtleGroup.scale.setScalar(s);
      turtleGroup.rotation.y += dt * 10;
      if (turtleVanishT >= 1) turtleGroup.visible = false;
    }

    // 9. Pillars Visibility, Pop-out from Hat & Idle Float
    if (p2PopT > 0 && p2PopT < 1) {
      p2PopT = Math.min(1, p2PopT + dt * 1.85);
    }
    for (const [id, p] of Object.entries(pillarObjs)) {
      const beingDragged = draggingItem && draggingItem.kind === "pillar" && draggingItem.id === id;
      if (pillarsPlaced[id]) {
        p.group.visible = true;
        p.group.scale.setScalar(1);
        if (p.bounceT > 0) {
          p.bounceT = Math.max(0, p.bounceT - dt * 3.5);
          p.group.position.y = p.restPos.y + Math.sin(p.bounceT * Math.PI) * 0.24;
        } else {
          p.group.position.copy(p.restPos);
        }
      } else if (beingDragged) {
        p.group.visible = true;
        p.group.scale.setScalar(1);
        p.group.rotation.y += dt * 3.5;
      } else {
        p.group.visible = isPillarRevealed(id);
        if (p.group.visible) {
          const basePos = p.detached ? p.restPos : p.homePos;
          if (id === "p2" && p2PopT > 0 && p2PopT < 1 && !p.detached) {
            // Spring out of the lifted Top Hat with a joyful upward leap, spin, and elastic scale-in!
            const easeOut = 1 - Math.pow(1 - p2PopT, 3);
            const popScale = Math.min(1.16, 0.12 + easeOut * 1.04) - Math.max(0, p2PopT - 0.65) * 0.45;
            const leapY = Math.sin(p2PopT * Math.PI) * 0.85;
            p.group.scale.setScalar(Math.max(0.12, popScale));
            p.group.position.set(basePos.x, 0.14 + (basePos.y - 0.14) * easeOut + leapY, basePos.z);
            p.group.rotation.y += dt * 9.5;
          } else {
            p.group.scale.setScalar(1);
            const bOff = p.bounceT > 0 ? Math.sin(p.bounceT * Math.PI) * 0.22 : 0;
            if (p.bounceT > 0) p.bounceT = Math.max(0, p.bounceT - dt * 3.2);
            p.group.position.set(basePos.x, basePos.y + Math.sin(time * 3.2) * 0.07 + bOff, basePos.z);
            p.group.rotation.y += dt * 1.4;
          }
        }
      }
    }

    // 10. Altar Beacon & Pulsing Empty Square Outlines while holding a Pillar!
    const pc = placedCount();
    const holdingPillar = draggingItem && draggingItem.kind === "pillar";
    altarBeacon.rotation.y += dt * (0.6 + pc * 0.85);
    altarBeacon.position.y = 1.24 + Math.sin(time * 2.5) * 0.07;
    altarBeacon.material.emissiveIntensity = pc === 3 ? 0.95 : 0.18 + pc * 0.24;
    altarLight.intensity = pc === 3 ? 2.4 : pc * 0.55;

    socketPads.forEach((pad, idx) => {
      const filled = Boolean(socketOwner[idx]);
      const pulse = holdingPillar && !filled ? 0.35 + 0.35 * Math.sin(time * 7) : 0.08;
      pad.frame.material.emissiveIntensity = filled ? 0.65 : pulse;
      pad.inner.material.emissiveIntensity = filled ? 0.45 : pulse * 0.6;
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
    if (!pillarsPlaced.p1) {
      targetAzimuth = 0.66;
      msg = "提示：把天上的「太阳」滚轮放大到 L，炽热的大太阳会把前右角的水池晒干蒸发，露出池底的光柱 #1！";
    } else if (!snowmanBuilt) {
      targetAzimuth = 0.58;
      msg = "提示：太阳缩到 S 切冬天❄️：把双扣底座雪球放大到 L，再把树枝中雪球（M）与胡萝卜雪人头（S）依次左键拖放叠上去！";
    } else if (!pillarsPlaced.p2) {
      targetAzimuth = 0.58;
      msg = "提示：切到春天🌸（M）或秋天🍁（L）融化雪人，左键拖开（或点击）留下的黑色礼帽，把光柱 #2 拖进祭坛方框！";
    } else if (!nestBuilt) {
      targetAzimuth = 0.88;
      msg = "提示：把角落大树放大到 L，再把太阳调到春天🌸（M），木桩上的小蓝鸟就会飞进去筑巢！";
    } else if (!pillarsPlaced.p3) {
      targetAzimuth = 0.88;
      msg = "提示：小鸟筑巢完成！把太阳缩到冬天❄️（S）让树叶落尽，把鸟巢里的光柱 #3 拖进祭坛方框！";
    } else if (!turtleFound) {
      targetAzimuth = Math.PI - 0.16;
      msg = "彩蛋提示：把太阳调到春天🌸（M），旋转到岛屿背面土层暗格里看看 🐢";
    } else {
      msg = "✦ Seasons 四季岛三根光柱和隐藏小乌龟已全部集齐！";
    }
    if (hl) {
      hl.textContent = msg;
      hl.hidden = false;
    }
    window.ChimeAudio.tap(5);
  }

  function reset(alsoResetTurtle = false) {
    sizes = { sun: 1, tree: 0, baseSnow: 0, midSnow: 0, topSnow: 2 };
    midSnapped = false;
    topSnapped = false;
    snowmanBuilt = false;
    hatReady = false;
    hatMoved = false;
    hatDropT = 0;
    hatLanded = false;
    hatMeltT = 0;
    hatFlipT = 0;
    p2PopT = 0;
    nestBuilt = false;
    p3Revealed = false;
    pondLevel = 0.9;
    pondEvaporatedBurst = false;
    birdFlyT = 0;
    pillarsPlaced = { p1: false, p2: false, p3: false };
    socketOwner = [null, null, null];
    draggingItem = null;
    solved = false;

    objGroups.midSnow.group.position.copy(MID_HOME_POS);
    objGroups.topSnow.group.position.copy(TOP_HOME_POS);
    droppedHat.position.set(BASE_SNOW_POS.x, 0.04, BASE_SNOW_POS.z);
    droppedHat.rotation.set(0, 0, 0);

    if (alsoResetTurtle && turtleGroup) {
      turtleFound = false;
      turtleVanishT = 0;
      turtleGroup.visible = true;
      turtleGroup.scale.setScalar(0.94);
      turtleGroup.rotation.set(0, Math.PI - 0.16, 0);
    }
    for (const p of Object.values(pillarObjs)) {
      p.socketIdx = -1;
      p.detached = false;
      p.bounceT = 0;
      p.restPos.copy(p.homePos);
      p.group.position.copy(p.homePos);
      p.group.visible = false;
    }
    const hl = document.getElementById("sizeableHintLine");
    if (hl) hl.hidden = true;
    syncSeasonBackdrop();
    syncCounters();
  }

  function forceSolveVisual() {
    sizes = { sun: 2, tree: 2, baseSnow: 2, midSnow: 1, topSnow: 0 };
    midSnapped = true;
    topSnapped = true;
    snowmanBuilt = true;
    hatReady = true;
    hatMoved = true;
    hatDropT = 1;
    hatLanded = true;
    hatMeltT = 1;
    hatFlipT = 1;
    p2PopT = 1;
    nestBuilt = true;
    p3Revealed = true;
    birdFlyT = 1;
    pillarsPlaced = { p1: true, p2: true, p3: true };
    socketOwner = ["p1", "p2", "p3"];
    solved = true;
    ["p1", "p2", "p3"].forEach((id, idx) => {
      const p = pillarObjs[id];
      p.socketIdx = idx;
      p.detached = true;
      p.restPos.copy(socketWorldPos[idx]);
      p.group.position.copy(socketWorldPos[idx]);
      p.group.visible = true;
    });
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

      canvas.addEventListener("contextmenu", (e) => e.preventDefault());

      canvas.addEventListener("pointermove", (e) => {
        if (draggingItem) {
          orbitMoved += Math.hypot(e.clientX - prevX, e.clientY - prevY);
          prevX = e.clientX;
          prevY = e.clientY;
          handleDragMove(e);
          return;
        }
        if (isOrbiting) {
          const dx = e.clientX - prevX;
          const dy = e.clientY - prevY;
          prevX = e.clientX;
          prevY = e.clientY;
          orbitMoved += Math.hypot(dx, dy);
          targetAzimuth -= dx * 0.0085;
          targetPolar = Math.max(0.45, Math.min(1.36, targetPolar - dy * 0.0055));
          return;
        }
        hoveredHit = raycastAt(e);
      });

      canvas.addEventListener("pointerleave", () => {
        if (!draggingItem && !isOrbiting) {
          hoveredHit = null;
        }
      });

      canvas.addEventListener("pointerdown", (e) => {
        prevX = e.clientX;
        prevY = e.clientY;
        orbitMoved = 0;

        // Right-click always orbits (authentic Sizeable controls!)
        if (e.button === 2) {
          isOrbiting = true;
          canvas.setPointerCapture(e.pointerId);
          return;
        }

        const hit = raycastAt(e);
        if (hit && hit.draggable) {
          if (hit.type === "pillar") {
            draggingItem = { kind: "pillar", id: hit.id, planeY: 0.92, snapIdx: -1 };
          } else if (hit.type === "object" && (hit.id === "midSnow" || hit.id === "topSnow")) {
            draggingItem = { kind: "snow", id: hit.id, planeY: 0.28, willSnap: false };
          } else if (hit.type === "hat") {
            draggingItem = { kind: "hat", id: "hat", planeY: 0.22 };
          }
          window.ChimeAudio.tap(4);
          canvas.setPointerCapture(e.pointerId);
          updateHoverPill();
          return;
        }

        isOrbiting = true;
        canvas.setPointerCapture(e.pointerId);
      });

      canvas.addEventListener("pointerup", (e) => {
        if (draggingItem) {
          finishDrag(orbitMoved < 7);
          return;
        }
        if (!isOrbiting) return;
        isOrbiting = false;
        if (orbitMoved < 6) {
          const hit = raycastAt(e);
          if (!hit) return;
          if (hit.type === "turtle") collectTurtle();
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
          hoveredHit = hit;
          const now = Date.now();
          if (now - wheelLock < 180) return;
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
    // Deterministic verification hooks
    _scaleObj: scaleObject,
    _snapMid() {
      midSnapped = true;
      objGroups.midSnow.group.position.set(BASE_SNOW_POS.x, baseTopY(), BASE_SNOW_POS.z);
      checkSnowmanComplete();
    },
    _snapTop() {
      topSnapped = true;
      objGroups.topSnow.group.position.set(BASE_SNOW_POS.x, midTopY(), BASE_SNOW_POS.z);
      checkSnowmanComplete();
    },
    _moveHat() {
      revealPillarFromHat(true);
    },
    _snapPillar(id, idx) {
      placePillarInSocket(id, idx);
    },
    _collectTurtle: collectTurtle,
    _orbitToTurfBack() {
      targetAzimuth = Math.PI - 0.12;
      azimuth = targetAzimuth;
      targetPolar = 1.24;
      polar = targetPolar;
    },
    _getState: () => ({ sizes: { ...sizes }, midSnapped, topSnapped, snowmanBuilt, hatReady, hatMoved, nestBuilt, birdFlyT, pillarsPlaced: { ...pillarsPlaced }, turtleFound, solved }),
  };
})();
