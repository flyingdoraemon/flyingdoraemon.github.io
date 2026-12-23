/**
 * 碑 II · 1:1 复刻原版 Sizeable Level 2-4：Sakura（樱花岛 · 第 10 关）
 *
 * 原版完整机制还原（纯悬停滚轮缩放 + 360° 拖拽旋转视角 + 点击拾取）：
 *  1. 🥁 铜锣(L) + 🪙 铙钹(L) + 🔔 后方铜钟(S) 降低锣架使锣钹共鸣撞击 → 🐉 青石龙苏醒喷火焚烧樱花树 → 露【光柱 #1】
 *  2. 🔔 右侧铜钟(S) 降下锣架后方暗墙石块 → 墙内露出原版位置【隐藏小乌龟 🐢】（点击后弹跳消失）
 *  3. 🔔 左侧铜钟(L) 升起和风屋社前方的草坪石台 → 岛屿底层石基下露出【光柱 #2】
 *  4. 🔔 左侧铜钟(M) + 🔔 右侧铜钟(M) 调齐石阶连通屋社门口 → 和风移门向两侧滑开，露出屋内【光柱 #3】
 */
window.SizeablePuzzle = (function () {
  const T = window.THREE;

  const SCALES = {
    gong:      [0.56, 0.92, 1.34],
    cymbal:    [0.56, 0.92, 1.34],
    bellBack:  [0.54, 0.90, 1.28],
    bellLeft:  [0.54, 0.90, 1.28],
    bellRight: [0.54, 0.90, 1.28],
  };

  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let rafId = null;
  let lastTs = 0;

  // 360° Damped Orbit Camera
  let targetAzimuth = 0.62;
  let azimuth = 0.62;
  let targetPolar = 0.96;
  let polar = 0.96;
  const CAM_RADIUS = 16.2;

  // Authentic Level 2-4 Sakura state
  let sizes = { gong: 0, cymbal: 0, bellBack: 2, bellLeft: 0, bellRight: 2 };
  let hoveredObj = null;
  let hoveredPick = null;
  let dragonFired = false;
  let treeBurnProgress = 0; // 0 = lush sakura, 1 = burned away
  let fireTimer = 0;
  let pillarsFound = { p1: false, p2: false, p3: false };
  let turtleFound = false;
  let turtleVanishT = 0;
  let solved = false;
  let onSolveCb = null;
  let onTurtleCb = null;

  // Dynamic 3D scene references
  const objGroups = {};
  const pillarObjs = {};
  let gongPlatform = null;
  let leftLawnBlock = null;
  let rightStepBlock = null;
  let backWallBlock = null;
  let sakuraTree = null;
  let dragonEyes = [];
  let dragonMouthPos = new T.Vector3(1.1, 1.35, -0.55);
  let doorLeft = null;
  let doorRight = null;
  let pathGlowStrips = [];
  let hoverRing = null;
  let turtleGroup = null;
  let altarBeacon = null;
  let altarLight = null;
  const socketPads = [];
  const particles = [];
  const petals = [];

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
      metalness: opts.metalness ?? 0.06,
      flatShading: true,
      ...opts,
    });
  }

  function isDragonTriggered() {
    return dragonFired || (sizes.gong === 2 && sizes.cymbal === 2 && sizes.bellBack === 0);
  }
  function isTurtleWallLowered() {
    return sizes.bellRight === 0;
  }
  function isFrontLawnLifted() {
    return sizes.bellLeft === 2;
  }
  function isPathAligned() {
    return sizes.bellLeft === 1 && sizes.bellRight === 1;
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
      const vel = new T.Vector3(Math.cos(ang) * spd, 1.3 + Math.random() * 1.1, Math.sin(ang) * spd);
      scene.add(m);
      particles.push({ mesh: m, vel, gravity: 4.5, life: 0, maxLife: 0.52 + Math.random() * 0.22 });
    }
  }

  function spawnFireParticle() {
    const col = Math.random() > 0.4 ? 0xff7b2e : 0xffd257;
    const m = new T.Mesh(
      new T.IcosahedronGeometry(0.12 + Math.random() * 0.07, 0),
      new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 })
    );
    m.position.copy(dragonMouthPos);
    const target = new T.Vector3(1.85, 0.95, 1.35);
    const dir = target.sub(dragonMouthPos).normalize();
    const vel = dir.multiplyScalar(3.6 + Math.random() * 0.8);
    vel.x += (Math.random() - 0.5) * 0.5;
    vel.y += (Math.random() - 0.5) * 0.45;
    vel.z += (Math.random() - 0.5) * 0.5;
    scene.add(m);
    particles.push({ mesh: m, vel, gravity: -0.6, life: 0, maxLife: 0.65 });
  }

  function buildBellMesh(frameColor, bellColor) {
    const group = new T.Group();
    // Miniature Japanese wooden bell frame (does not scale, bell hangs inside!)
    const postMat = flatMat(frameColor);
    const postL = new T.Mesh(new T.BoxGeometry(0.1, 0.98, 0.1), postMat);
    postL.position.set(-0.34, 0.49, 0); postL.castShadow = true;
    const postR = postL.clone(); postR.position.x = 0.34;
    const beam = new T.Mesh(new T.BoxGeometry(0.92, 0.12, 0.16), postMat);
    beam.position.set(0, 0.98, 0); beam.castShadow = true;
    const cap = new T.Mesh(new T.BoxGeometry(1.06, 0.08, 0.24), flatMat(0x3a4354));
    cap.position.set(0, 1.07, 0);
    group.add(postL, postR, beam, cap);

    // Scalable Bronze Bell hanging from top beam
    const visual = new T.Group();
    visual.position.set(0, 0.62, 0);
    const bellMat = flatMat(bellColor, { metalness: 0.28, roughness: 0.45 });
    const body = new T.Mesh(new T.CylinderGeometry(0.16, 0.26, 0.44, 8), bellMat);
    body.castShadow = true;
    const crown = new T.Mesh(new T.SphereGeometry(0.16, 8, 6), bellMat);
    crown.position.y = 0.2;
    const rim = new T.Mesh(new T.TorusGeometry(0.25, 0.035, 6, 10), flatMat(0xf0c76e, { metalness: 0.35 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.21;
    visual.add(body, crown, rim);
    group.add(visual);
    return { group, visual };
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
    const hit = new T.Mesh(new T.SphereGeometry(0.4, 8, 8), new T.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.15;
    g.add(hit);

    g.traverse((ch) => { ch.userData.pickType = "turtle"; });
    return g;
  }

  function buildScene() {
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(29, 16 / 10, 0.1, 120);
    updateCamera(1);

    // Warm Japanese dusk-blush Sakura lighting
    const hemi = new T.HemisphereLight(0xffeef4, 0x5c5b7a, 1.2);
    scene.add(hemi);

    const key = new T.DirectionalLight(0xfff1dc, 1.38);
    key.position.set(8, 14, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 34;
    key.shadow.camera.left = -6.8;
    key.shadow.camera.right = 6.8;
    key.shadow.camera.top = 6.8;
    key.shadow.camera.bottom = -6.8;
    key.shadow.bias = -0.0008;
    scene.add(key);

    const rim = new T.DirectionalLight(0xf6b8cf, 0.55);
    rim.position.set(-8, 6, -9);
    scene.add(rim);

    // Drifting Low-Poly Sakura Petals!
    const petalGeo = new T.BoxGeometry(0.11, 0.018, 0.07);
    const petalColors = [0xffb7d1, 0xffd2e3, 0xf79ebe];
    for (let i = 0; i < 30; i++) {
      const pm = new T.Mesh(
        petalGeo,
        new T.MeshBasicMaterial({ color: petalColors[i % 3], transparent: true, opacity: 0.85 })
      );
      pm.position.set(
        (Math.random() - 0.5) * 9,
        0.5 + Math.random() * 5.2,
        (Math.random() - 0.5) * 9
      );
      scene.add(pm);
      petals.push({
        mesh: pm,
        vy: 0.32 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
        sway: 0.5 + Math.random() * 0.6,
      });
    }

    // ---------- Floating Japanese Garden Island Base ----------
    const island = new T.Group();
    scene.add(island);

    const underRock = new T.Mesh(new T.CylinderGeometry(4.0, 1.55, 2.35, 8), flatMat(0x5d5768));
    underRock.position.set(0, -1.78, 0);
    underRock.rotation.y = Math.PI / 8;
    island.add(underRock);

    const underTip = new T.Mesh(new T.ConeGeometry(1.42, 1.45, 6), flatMat(0x746d82));
    underTip.position.set(-0.2, -3.45, 0.15);
    underTip.rotation.x = Math.PI;
    island.add(underTip);

    // Solid Dark-Slate Foundation Slab
    const baseSlab = new T.Mesh(new T.BoxGeometry(5.8, 0.52, 5.8), flatMat(0x7e8392));
    baseSlab.position.set(0, -0.5, 0);
    baseSlab.receiveShadow = true;
    baseSlab.castShadow = true;
    island.add(baseSlab);

    // Fixed Back-Left Terrace supporting Japanese Shrine House
    const houseTerrace = new T.Mesh(new T.BoxGeometry(2.7, 0.72, 2.55), flatMat(0x88ba87));
    houseTerrace.position.set(-1.55, 0.12, -1.6);
    houseTerrace.receiveShadow = true;
    houseTerrace.castShadow = true;
    island.add(houseTerrace);

    // Front Entry Courtyard (fixed stone garden with stepping stone leading into Left Lawn)
    const frontDeck = new T.Mesh(new T.BoxGeometry(2.9, 0.36, 1.75), flatMat(0xe7dfd1));
    frontDeck.position.set(-1.45, -0.06, 2.02);
    frontDeck.receiveShadow = true;
    frontDeck.castShadow = true;
    island.add(frontDeck);

    // Fixed Right-Front Terrace (holds large Sakura Tree & Dragon)
    const rightFrontTerrace = new T.Mesh(new T.BoxGeometry(2.7, 0.42, 2.8), flatMat(0x91bf8c));
    rightFrontTerrace.position.set(1.5, -0.03, 1.45);
    rightFrontTerrace.receiveShadow = true;
    rightFrontTerrace.castShadow = true;
    island.add(rightFrontTerrace);

    // ---------- Japanese Shrine House (Shoji sliding doors open when Bells align path!) ----------
    const house = new T.Group();
    house.position.set(-1.62, 0.48, -1.65);
    island.add(house);

    // House floor & warm glowing interior room
    const hFloor = new T.Mesh(new T.BoxGeometry(2.05, 0.12, 1.7), flatMat(0x9b6b4c));
    hFloor.position.y = 0.06; hFloor.receiveShadow = true;
    house.add(hFloor);

    const wallCream = flatMat(0xf8efe2);
    const woodRed = flatMat(0xb84942);
    const roofSlate = flatMat(0x3a4359);

    const wBack = new T.Mesh(new T.BoxGeometry(1.9, 1.15, 0.12), wallCream);
    wBack.position.set(0, 0.68, -0.74); wBack.castShadow = true;
    const wLeft = new T.Mesh(new T.BoxGeometry(0.12, 1.15, 1.56), wallCream);
    wLeft.position.set(-0.9, 0.68, 0); wLeft.castShadow = true;
    const wRight = wLeft.clone(); wRight.position.x = 0.9;
    house.add(wBack, wLeft, wRight);

    // Warm interior golden glow back panel
    const innerGlow = new T.Mesh(
      new T.PlaneGeometry(1.65, 1.0),
      new T.MeshBasicMaterial({ color: 0xffe4a6, side: T.DoubleSide })
    );
    innerGlow.position.set(0, 0.64, -0.66);
    house.add(innerGlow);

    // Corner crimson pillars
    for (const [px, pz] of [[-0.92, 0.74], [0.92, 0.74], [-0.92, -0.74], [0.92, -0.74]]) {
      const col = new T.Mesh(new T.BoxGeometry(0.14, 1.24, 0.14), woodRed);
      col.position.set(px, 0.72, pz); col.castShadow = true;
      house.add(col);
    }

    // Two Sliding Shoji Doors on front face (z = +0.74)
    const shojiMat = flatMat(0xfff9f0);
    const buildShoji = () => {
      const d = new T.Group();
      const pane = new T.Mesh(new T.BoxGeometry(0.84, 1.06, 0.06), shojiMat);
      const frame = new T.Mesh(new T.BoxGeometry(0.88, 1.1, 0.04), woodRed);
      const barH = new T.Mesh(new T.BoxGeometry(0.84, 0.04, 0.08), woodRed);
      const barV = new T.Mesh(new T.BoxGeometry(0.04, 1.06, 0.08), woodRed);
      d.add(frame, pane, barH, barV);
      return d;
    };
    doorLeft = buildShoji();
    doorLeft.position.set(-0.44, 0.64, 0.73);
    doorRight = buildShoji();
    doorRight.position.set(0.44, 0.64, 0.73);
    house.add(doorLeft, doorRight);

    // Tiered Japanese Pagoda Roof
    const roof1 = new T.Mesh(new T.ConeGeometry(1.75, 0.56, 4), roofSlate);
    roof1.rotation.y = Math.PI / 4;
    roof1.position.set(0, 1.54, 0); roof1.castShadow = true;
    const roofRidge = new T.Mesh(new T.BoxGeometry(1.42, 0.14, 0.18), flatMat(0xd99e4c));
    roofRidge.position.set(0, 1.84, 0);
    house.add(roof1, roofRidge);

    // ---------- 3 Altar Square Pillar Sockets (front-left courtyard) ----------
    const altar = new T.Group();
    altar.position.set(-1.7, 0.14, 2.22);
    island.add(altar);

    altarBeacon = new T.Mesh(
      new T.OctahedronGeometry(0.18, 0),
      new T.MeshStandardMaterial({ color: 0xffe492, emissive: 0xdf9e42, emissiveIntensity: 0.2, flatShading: true })
    );
    altarBeacon.position.set(0, 0.85, 0.45);
    altar.add(altarBeacon);

    altarLight = new T.PointLight(0xffda7b, 0, 6);
    altarLight.position.set(-1.7, 1.2, 2.4);
    island.add(altarLight);

    const socketWorldPos = [];
    for (let i = 0; i < 3; i++) {
      const sx = -0.62 + i * 0.62;
      const pad = new T.Mesh(
        new T.BoxGeometry(0.42, 0.06, 0.42),
        flatMat(0xd1c2ad, { emissive: 0xdf9e42, emissiveIntensity: 0.08 })
      );
      pad.position.set(sx, 0, 0);
      pad.receiveShadow = true;
      altar.add(pad);
      socketPads.push(pad);
      socketWorldPos.push(new T.Vector3(-1.7 + sx, 0.54, 2.22));
    }

    // ---------- Movable Terrain Block A (controlled by LEFT BELL!) ----------
    // At bellLeft=L -> rises high, revealing Pillar #2 hidden at island base underneath!
    // At bellLeft=M -> aligns flush as stepping path leading straight to Shrine House doors!
    leftLawnBlock = new T.Group();
    leftLawnBlock.position.set(-1.45, -0.1, 0.42);
    const lawnTop = new T.Mesh(new T.BoxGeometry(2.35, 0.55, 1.4), flatMat(0x8bc08b));
    lawnTop.receiveShadow = true; lawnTop.castShadow = true;
    const stoneStepA = new T.Mesh(new T.BoxGeometry(0.75, 0.08, 1.28), flatMat(0xebe3d6, { emissive: 0xdf9e42, emissiveIntensity: 0 }));
    stoneStepA.position.set(-0.15, 0.3, 0);
    pathGlowStrips.push(stoneStepA);
    leftLawnBlock.add(lawnTop, stoneStepA);
    island.add(leftLawnBlock);

    // ---------- Movable Terrain Block B (controlled by RIGHT BELL!) ----------
    // At bellRight=M -> aligns flush connecting front courtyard & left path to Shrine porch!
    rightStepBlock = new T.Group();
    rightStepBlock.position.set(-0.22, 0.4, 1.22);
    const stepBase = new T.Mesh(new T.BoxGeometry(0.92, 0.48, 0.92), flatMat(0x95c391));
    stepBase.receiveShadow = true; stepBase.castShadow = true;
    const stoneStepB = new T.Mesh(new T.BoxGeometry(0.68, 0.08, 0.68), flatMat(0xebe3d6, { emissive: 0xdf9e42, emissiveIntensity: 0 }));
    stoneStepB.position.y = 0.26;
    pathGlowStrips.push(stoneStepB);
    rightStepBlock.add(stepBase, stoneStepB);
    island.add(rightStepBlock);

    // ---------- Movable Back Wall Block behind Gong (controlled by RIGHT BELL = S -> reveals Turtle 🐢!) ----------
    // Secret alcove recess behind gong mechanism (authentic Sakura Level 2-4 turtle spot!)
    const turtleAlcove = new T.Mesh(new T.BoxGeometry(1.05, 0.14, 0.9), flatMat(0x5b6172));
    turtleAlcove.position.set(1.65, -0.18, -2.35);
    island.add(turtleAlcove);

    turtleGroup = buildTurtleMesh();
    turtleGroup.position.set(1.65, -0.1, -2.35);
    turtleGroup.rotation.y = Math.PI; // facing outward toward back of island!
    island.add(turtleGroup);

    backWallBlock = new T.Mesh(new T.BoxGeometry(1.22, 1.15, 0.98), flatMat(0x8b92a3));
    backWallBlock.position.set(1.65, 0.38, -2.35);
    backWallBlock.castShadow = true;
    backWallBlock.receiveShadow = true;
    island.add(backWallBlock);

    // ---------- Gong Mechanism Platform (controlled by BACK BELL = S -> lowers Gong onto Cymbal!) ----------
    // Static Cymbal pedestal on island floor (x=1.65, z=-1.15)
    const cymbalStand = new T.Mesh(new T.CylinderGeometry(0.18, 0.28, 0.42, 7), flatMat(0x8d553a));
    cymbalStand.position.set(1.65, -0.02, -1.15);
    cymbalStand.castShadow = true;
    island.add(cymbalStand);

    // Object: 🪙 CYMBAL (bottom brass disc)
    const cymbalGroup = new T.Group();
    const cymbalVisual = new T.Group();
    const cymDisc = new T.Mesh(new T.CylinderGeometry(0.42, 0.46, 0.08, 12), flatMat(0xe8be5a, { metalness: 0.35, roughness: 0.4 }));
    const cymKnob = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), flatMat(0xf7d882, { metalness: 0.4 }));
    cymKnob.position.y = 0.06;
    cymDisc.castShadow = true;
    cymbalVisual.add(cymDisc, cymKnob);
    cymbalGroup.position.set(1.65, 0.24, -1.15);
    cymbalGroup.add(cymbalVisual);
    tagInteractive(cymbalGroup, "cymbal");
    scene.add(cymbalGroup);
    registerObj("cymbal", cymbalGroup, cymbalVisual, SCALES.cymbal[sizes.cymbal]);

    // Movable Gong Overhead Frame (descends smoothly when bellBack = S!)
    gongPlatform = new T.Group();
    gongPlatform.position.set(1.65, 1.35, -1.15);
    const gPostL = new T.Mesh(new T.BoxGeometry(0.12, 1.25, 0.12), flatMat(0xb84942));
    gPostL.position.set(-0.68, 0.1, 0); gPostL.castShadow = true;
    const gPostR = gPostL.clone(); gPostR.position.x = 0.68;
    const gBeam = new T.Mesh(new T.BoxGeometry(1.58, 0.14, 0.16), flatMat(0xb84942));
    gBeam.position.set(0, 0.72, 0); gBeam.castShadow = true;
    gongPlatform.add(gPostL, gPostR, gBeam);
    scene.add(gongPlatform);

    // Object: 🥁 GONG (hanging inside movable gongPlatform!)
    const gongGroup = new T.Group();
    const gongVisual = new T.Group();
    const gongDisc = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.1, 14), flatMat(0xf0bd4f, { metalness: 0.4, roughness: 0.35 }));
    gongDisc.rotation.x = Math.PI / 2;
    const gongBoss = new T.Mesh(new T.SphereGeometry(0.15, 8, 8), flatMat(0xffe188, { metalness: 0.45 }));
    gongBoss.position.z = 0.06;
    gongDisc.castShadow = true;
    gongVisual.add(gongDisc, gongBoss);
    gongGroup.position.set(0, 0.14, 0);
    gongGroup.add(gongVisual);
    tagInteractive(gongGroup, "gong");
    gongPlatform.add(gongGroup);
    registerObj("gong", gongGroup, gongVisual, SCALES.gong[sizes.gong]);

    // ---------- Emerald Stone Dragon Statue (wakes & breathes fire at Sakura Tree!) ----------
    const dragon = new T.Group();
    dragon.position.set(0.88, 0.2, -0.35);
    dragon.rotation.y = 0.48;
    const dMat = flatMat(0x4b947a);
    const dBelly = flatMat(0xe5c77e);
    const dPed = new T.Mesh(new T.BoxGeometry(0.75, 0.32, 0.75), flatMat(0x7c8291));
    dPed.position.y = 0.16; dPed.castShadow = true;
    const dBody = new T.Mesh(new T.CylinderGeometry(0.2, 0.28, 0.95, 6), dMat);
    dBody.position.set(0, 0.68, 0); dBody.castShadow = true;
    const dHead = new T.Mesh(new T.BoxGeometry(0.36, 0.3, 0.48), dMat);
    dHead.position.set(0, 1.18, 0.18); dHead.castShadow = true;
    const dHornL = new T.Mesh(new T.ConeGeometry(0.05, 0.26, 4), dBelly);
    dHornL.position.set(-0.12, 1.42, 0.06); dHornL.rotation.x = -0.3;
    const dHornR = dHornL.clone(); dHornR.position.x = 0.12;
    const eyeMat = new T.MeshBasicMaterial({ color: 0x263832 });
    const dEyeL = new T.Mesh(new T.SphereGeometry(0.045, 6, 6), eyeMat.clone());
    dEyeL.position.set(-0.14, 1.24, 0.36);
    const dEyeR = new T.Mesh(new T.SphereGeometry(0.045, 6, 6), eyeMat.clone());
    dEyeR.position.set(0.14, 1.24, 0.36);
    dragonEyes = [dEyeL, dEyeR];
    dragon.add(dPed, dBody, dHead, dHornL, dHornR, dEyeL, dEyeR);
    island.add(dragon);
    dragonMouthPos.set(1.06, 1.38, -0.05);

    // ---------- Large Low-Poly Sakura Cherry Tree (burned by Dragon -> Pillar #1!) ----------
    sakuraTree = new T.Group();
    sakuraTree.position.set(1.85, 0.18, 1.35);
    const barkMat = flatMat(0x6e4a3d);
    const trunk = new T.Mesh(new T.CylinderGeometry(0.18, 0.28, 1.35, 6), barkMat);
    trunk.position.y = 0.67; trunk.castShadow = true;
    const branch1 = new T.Mesh(new T.CylinderGeometry(0.08, 0.14, 0.78, 5), barkMat);
    branch1.position.set(0.32, 1.3, 0.12); branch1.rotation.z = -0.6;
    const branch2 = new T.Mesh(new T.CylinderGeometry(0.08, 0.13, 0.75, 5), barkMat);
    branch2.position.set(-0.32, 1.25, -0.15); branch2.rotation.z = 0.65;
    sakuraTree.add(trunk, branch1, branch2);

    const blossomMat1 = flatMat(0xffb8d0);
    const blossomMat2 = flatMat(0xf493b8);
    for (const [bx, by, bz, br, mat] of [
      [0, 1.85, 0, 0.78, blossomMat1],
      [0.62, 1.62, 0.22, 0.56, blossomMat2],
      [-0.58, 1.58, -0.25, 0.58, blossomMat1],
      [0.18, 1.56, -0.48, 0.5, blossomMat2],
      [-0.18, 1.66, 0.45, 0.52, blossomMat1],
    ]) {
      const puff = new T.Mesh(new T.IcosahedronGeometry(br, 1), mat);
      puff.position.set(bx, by, bz); puff.castShadow = true;
      sakuraTree.add(puff);
    }
    island.add(sakuraTree);

    // ---------- 3 Hanging Bronze Bells (Back / Left / Right — authentic Sakura terrain controls!) ----------
    const bBack = buildBellMesh(0xb84942, 0xc79248); // Crimson frame -> Gong platform
    bBack.group.position.set(0.22, 0.36, -2.55);
    tagInteractive(bBack.group, "bellBack");
    scene.add(bBack.group);
    registerObj("bellBack", bBack.group, bBack.visual, SCALES.bellBack[sizes.bellBack]);

    const bLeft = buildBellMesh(0x528f78, 0xd4a455); // Jade frame -> Left front lawn
    bLeft.group.position.set(-2.55, 0.12, 1.02);
    bLeft.group.rotation.y = Math.PI / 2;
    tagInteractive(bLeft.group, "bellLeft");
    scene.add(bLeft.group);
    registerObj("bellLeft", bLeft.group, bLeft.visual, SCALES.bellLeft[sizes.bellLeft]);

    const bRight = buildBellMesh(0x5d7ca6, 0xd4a455); // Indigo frame -> Right step + Back wall turtle
    bRight.group.position.set(2.55, 0.18, 0.18);
    bRight.group.rotation.y = Math.PI / 2;
    tagInteractive(bRight.group, "bellRight");
    scene.add(bRight.group);
    registerObj("bellRight", bRight.group, bRight.visual, SCALES.bellRight[sizes.bellRight]);

    // Hover Highlight Ring
    hoverRing = new T.Mesh(
      new T.RingGeometry(0.54, 0.66, 22),
      new T.MeshBasicMaterial({ color: 0xffd27a, side: T.DoubleSide, transparent: true, opacity: 0.9 })
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    scene.add(hoverRing);

    // ---------- 3 Collectible Pillars (authentic Sakura locations!) ----------
    // Pillar #1: Inside burned Sakura Tree
    createPillar("p1", new T.Vector3(1.85, 0.72, 1.35), socketWorldPos[0], 0xffb3cf);
    // Pillar #2: Under lifted Left Front Lawn block at island base
    createPillar("p2", new T.Vector3(-1.45, 0.16, 0.42), socketWorldPos[1], 0x9decf5);
    // Pillar #3: Inside Japanese Shrine House behind sliding Shoji doors
    createPillar("p3", new T.Vector3(-1.62, 1.05, -1.55), socketWorldPos[2], 0xffe28f);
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
    const cur = sizes[id];
    const next = Math.max(0, Math.min(2, cur + delta));
    if (next === cur) return;

    sizes[id] = next;
    const entry = objGroups[id];
    entry.squash = delta > 0 ? 0.34 : -0.32;
    const wp = new T.Vector3();
    entry.visual.getWorldPosition(wp);
    spawnBurst(wp, delta > 0 ? 0xffe49c : 0xffb7d1, 9, 1.3);
    window.ChimeAudio.sizeablePop(delta > 0);

    // Check Dragon Awakening (Gong L + Cymbal L + Back Bell S)!
    if (!dragonFired && sizes.gong === 2 && sizes.cymbal === 2 && sizes.bellBack === 0) {
      dragonFired = true;
      spawnBurst(new T.Vector3(1.65, 0.72, -1.15), 0xffe178, 18, 2.0);
      window.ChimeAudio.gem();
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
        if (!turtleFound && turtleGroup.visible && isTurtleWallLowered()) return { type: "turtle" };
        continue;
      } else if (ud.pickType === "object") {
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

    // 1. Drifting cherry blossom petals
    for (const pt of petals) {
      pt.mesh.position.y -= pt.vy * dt;
      pt.mesh.position.x += Math.sin(time * pt.sway + pt.phase) * 0.28 * dt;
      pt.mesh.rotation.x += dt * 1.1;
      pt.mesh.rotation.z += dt * 0.85;
      if (pt.mesh.position.y < -1.8) {
        pt.mesh.position.y = 4.6 + Math.random() * 1.2;
        pt.mesh.position.x = (Math.random() - 0.5) * 8.5;
        pt.mesh.position.z = (Math.random() - 0.5) * 8.5;
      }
    }

    // 2. Elastic scaling for Gong, Cymbal, and 3 Bronze Bells
    for (const id of Object.keys(SCALES)) {
      const entry = objGroups[id];
      const target = SCALES[id][sizes[id]];
      const force = (target - entry.curScale) * 145;
      entry.vel = (entry.vel + force * dt) * Math.exp(-10.5 * dt);
      entry.curScale = Math.max(0.05, entry.curScale + entry.vel * dt);
      entry.squash *= Math.exp(-9 * dt);
      const sy = entry.curScale * (1 + entry.squash * 0.32);
      const sxz = entry.curScale * (1 - entry.squash * 0.16);
      entry.visual.scale.set(sxz, sy, sxz);
    }

    // 3. Hover ring
    if (hoveredObj && objGroups[hoveredObj]) {
      const wp = new T.Vector3();
      objGroups[hoveredObj].visual.getWorldPosition(wp);
      hoverRing.visible = true;
      hoverRing.position.set(wp.x, wp.y - 0.38, wp.z);
      hoverRing.scale.setScalar(0.75 + objGroups[hoveredObj].curScale * 0.35 + Math.sin(time * 5) * 0.03);
    } else {
      hoverRing.visible = false;
    }

    // 4. Three Bells smoothly elevate/lower island terrain blocks!
    const lerp = Math.min(1, dt * 5.2);
    // Back Bell controls Gong Overhead Platform (S = 0.72 strikes Cymbal!, M = 1.15, L = 1.55)
    const gongTargetY = [0.74, 1.15, 1.56][sizes.bellBack];
    gongPlatform.position.y += (gongTargetY - gongPlatform.position.y) * lerp;

    // Left Bell controls Front Lawn Block (S = -0.18 low, M = 0.22 aligned with house porch!, L = 1.38 lifted revealing Pillar #2!)
    const leftTargetY = [-0.18, 0.22, 1.38][sizes.bellLeft];
    leftLawnBlock.position.y += (leftTargetY - leftLawnBlock.position.y) * lerp;

    // Right Bell controls Stepping Block B (S = -0.25, M = 0.22 aligned!, L = 0.65) AND Back Turtle Wall (S = -0.78 lowered!)
    const rightStepTargetY = [-0.24, 0.22, 0.66][sizes.bellRight];
    rightStepBlock.position.y += (rightStepTargetY - rightStepBlock.position.y) * lerp;

    const wallTargetY = sizes.bellRight === 0 ? -0.76 : 0.38;
    backWallBlock.position.y += (wallTargetY - backWallBlock.position.y) * lerp;

    // 5. Dragon Fire Breath & Sakura Tree Burn Animation!
    if (dragonFired) {
      dragonEyes.forEach((e) => e.material.color.setHex(0xffcb47));
      if (treeBurnProgress < 1) {
        treeBurnProgress = Math.min(1, treeBurnProgress + dt * 0.85);
        fireTimer += dt;
        if (fireTimer > 0.055) {
          fireTimer = 0;
          spawnFireParticle();
        }
        const s = Math.max(0.001, 1 - treeBurnProgress);
        sakuraTree.scale.set(s, s * (1 + treeBurnProgress * 0.2), s);
        sakuraTree.visible = s > 0.02;
      }
    }

    // 6. Japanese House Shoji Sliding Doors open when stone pathway connects (bellLeft=M & bellRight=M)!
    const aligned = isPathAligned();
    const targetDoorOffset = aligned ? 0.62 : 0;
    doorLeft.position.x += (-0.44 - targetDoorOffset - doorLeft.position.x) * lerp;
    doorRight.position.x += (0.44 + targetDoorOffset - doorRight.position.x) * lerp;
    pathGlowStrips.forEach((st) => {
      st.material.emissiveIntensity += ((aligned ? 0.52 : 0) - st.material.emissiveIntensity) * lerp;
    });

    // 7. Vanishing Hidden Turtle pop-out animation (authentic Sizeable!)
    if (turtleGroup && turtleVanishT > 0 && turtleVanishT < 1) {
      turtleVanishT = Math.min(1, turtleVanishT + dt * 3.1);
      const s = Math.max(0.001, (1 - turtleVanishT) * (1 + Math.sin(turtleVanishT * Math.PI) * 0.45));
      turtleGroup.scale.setScalar(s);
      turtleGroup.rotation.y += dt * 10;
      if (turtleVanishT >= 1) turtleGroup.visible = false;
    }

    // 8. Pillars Reveal & Flight
    const revealMap = {
      p1: dragonFired && treeBurnProgress > 0.72,
      p2: isFrontLawnLifted() && leftLawnBlock.position.y > 0.85,
      p3: aligned,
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

    // 9. Altar Beacon
    const pc = pillarCount();
    altarBeacon.rotation.y += dt * (0.6 + pc * 0.8);
    altarBeacon.position.y = 0.85 + Math.sin(time * 2.5) * 0.07;
    altarBeacon.material.emissiveIntensity = pc === 3 ? 0.95 : 0.18 + pc * 0.22;
    altarLight.intensity = pc === 3 ? 2.4 : pc * 0.55;
    socketPads.forEach((pad, idx) => {
      pad.material.emissiveIntensity = pillarsFound[`p${idx + 1}`] ? 0.65 : 0.06;
    });

    // 10. Burst & Fire Particles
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
      targetAzimuth = 0.95;
      msg = "提示：把铜锣和铙钹都放大到 L，再把后方红色架子的铜钟缩小到 S，让锣钹相撞唤醒石龙！";
    } else if (!pillarsFound.p2) {
      targetAzimuth = -0.62;
      msg = "提示：把左侧绿色钟架上的铜钟放大到 L，升起屋前草坪石台看看底部。";
    } else if (!pillarsFound.p3) {
      targetAzimuth = 0.45;
      msg = "提示：把左侧和右侧两口铜钟都调到中等大小 M，把门前的石阶接平即可打开和风屋社移门！";
    } else if (!turtleFound) {
      targetAzimuth = Math.PI - 0.35;
      msg = "彩蛋提示：把右侧蓝色钟架上的铜钟缩小到 S，旋转到岛屿背面看看锣架后方的暗墙 🐢";
    } else {
      msg = "✦ Sakura 樱花岛三根光柱与墙后小乌龟已全部收集！";
    }
    if (hl) {
      hl.textContent = msg;
      hl.hidden = false;
    }
    window.ChimeAudio.tap(5);
  }

  function reset(alsoResetTurtle = false) {
    sizes = { gong: 0, cymbal: 0, bellBack: 2, bellLeft: 0, bellRight: 2 };
    dragonFired = false;
    treeBurnProgress = 0;
    if (sakuraTree) {
      sakuraTree.visible = true;
      sakuraTree.scale.setScalar(1);
    }
    dragonEyes.forEach((e) => e.material.color.setHex(0x263832));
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
    syncCounters();
  }

  function forceSolveVisual() {
    sizes = { gong: 2, cymbal: 2, bellBack: 0, bellLeft: 1, bellRight: 1 };
    dragonFired = true;
    treeBurnProgress = 1;
    if (sakuraTree) sakuraTree.visible = false;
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
      renderer.toneMappingExposure = 1.06;

      buildScene();
      if (turtleFound && turtleGroup) {
        turtleVanishT = 1;
        turtleGroup.visible = false;
      }
      resizeRenderer();
      window.addEventListener("resize", resizeRenderer);

      if (solved) forceSolveVisual();
      else syncCounters();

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
    _collectPillar: collectPillar,
    _collectTurtle: collectTurtle,
    _orbitToBackWall() {
      targetAzimuth = Math.PI - 0.35;
      azimuth = targetAzimuth;
      targetPolar = 0.98;
      polar = targetPolar;
    },
  };
})();
