import * as THREE from 'three';
import {
  createABCBlockTexture,
  createConcreteTexture,
  createGrassTexture,
  createNurseryWallpaperTexture,
  createQuiltTexture,
  createRunwayTexture,
  createWaveTexture,
  createWoodFloorTexture,
} from './textures';
import { MapId } from './types';

export interface IslandCollider {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export class SkyWorld {
  public readonly group = new THREE.Group();
  public readonly arenaRadius = 760;
  public readonly waterLevel = 0;
  public islands: IslandCollider[] = [];
  public currentMap: MapId = 'tropical';

  private scene: THREE.Scene;
  private clouds: { mesh: THREE.Object3D; speed: number; baseY: number; phase: number }[] = [];
  public balloons: { mesh: THREE.Object3D; baseY: number; phase: number; speed: number; alive: boolean }[] = [];
  private windmillBlades: THREE.Object3D[] = [];
  private lighthouseBeams: THREE.Object3D[] = [];
  private boats: { mesh: THREE.Object3D; center: THREE.Vector3; radius: number; angle: number; speed: number }[] = [];
  public skyRings: THREE.Mesh[] = [];
  private oceanMesh: THREE.Mesh | null = null;
  private oceanTex: THREE.CanvasTexture | null = null;
  private toyTrain: { mesh: THREE.Object3D; angle: number; radius: number } | null = null;
  private elapsed = 0;

  constructor(scene: THREE.Scene, initialMap: MapId = 'tropical') {
    this.scene = scene;
    this.setupLights(scene);
    scene.add(this.group);
    this.setMap(initialMap);
  }

  private setupLights(scene: THREE.Scene): void {
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x38bdf8, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.45);
    sun.position.set(240, 380, 200);
    scene.add(sun);

    const warmFill = new THREE.DirectionalLight(0xfde68a, 0.45);
    warmFill.position.set(-220, 140, -180);
    scene.add(warmFill);
  }

  public setMap(mapId: MapId): void {
    this.currentMap = mapId;
    // Clear previous map children
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.islands = [];
    this.clouds = [];
    this.balloons = [];
    this.windmillBlades = [];
    this.lighthouseBeams = [];
    this.boats = [];
    this.skyRings = [];
    this.oceanMesh = null;
    this.oceanTex = null;
    this.toyTrain = null;

    if (mapId === 'tropical') {
      this.buildTropicalMap();
    } else if (mapId === 'normandy') {
      this.buildNormandyMap();
    } else {
      this.buildToyRoomMap();
    }
  }

  // =========================================================================
  // MAP 1: TROPICAL SKY ISLAND (열대 하늘섬)
  // =========================================================================
  private buildTropicalMap(): void {
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.FogExp2(0xbbe7ff, 0.00056);

    this.createGradientSkyDome(0x1d7ed6, 0x6cc8ff, 0xdff6ff, true);
    this.createOcean('#0ea5e9', '#bae6fd');
    this.createTropicalIslands();
    this.createIslandRunway();
    this.createFloatingSkyIslands();
    this.createHotAirBalloons();
    this.createClouds(0xffffff, 34);
    this.createRainbowAndRings();
    this.createArenaRing(0xfef08a);
  }

  // =========================================================================
  // MAP 2: WW2 NORMANDY BEACH (노르망디 해변 1944)
  // =========================================================================
  private buildNormandyMap(): void {
    this.scene.background = new THREE.Color(0x64748b);
    this.scene.fog = new THREE.FogExp2(0x94a3b8, 0.00062);

    this.createGradientSkyDome(0x334155, 0x64748b, 0xfdba74, false);
    this.createOcean('#1e4e68', '#cbd5e1');

    // Wide Normandy Beach & Chalk Cliffs along the northern half (z < -180)
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xe7c896, roughness: 0.85 });
    const cliffMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88 });
    const grassMat = new THREE.MeshStandardMaterial({ map: createGrassTexture(), color: 0x84cc16, roughness: 0.78 });
    const bunkerMat = new THREE.MeshStandardMaterial({ map: createConcreteTexture(), roughness: 0.75 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.35 });

    // Sandy D-Day Beach strip
    const beach = new THREE.Mesh(new THREE.BoxGeometry(1650, 8, 220), sandMat);
    beach.position.set(0, 3, -290);
    this.group.add(beach);

    // Coastal Chalk Cliffs behind the beach
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(1650, 56, 460), cliffMat);
    cliff.position.set(0, 26, -590);
    this.group.add(cliff);

    const cliffTop = new THREE.Mesh(new THREE.BoxGeometry(1660, 8, 465), grassMat);
    cliffTop.position.set(0, 56, -590);
    this.group.add(cliffTop);

    // Soft foam shoreline
    const foam = new THREE.Mesh(
      new THREE.PlaneGeometry(1650, 16),
      new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.55 })
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.4, -182);
    this.group.add(foam);

    // Cute Concrete Coastal Bunkers (Pillboxes) on the cliffs
    const bunkerXs = [-460, -230, 0, 230, 460];
    for (const bx of bunkerXs) {
      const bunker = new THREE.Group();
      bunker.position.set(bx, 60, -395);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(18, 22, 14, 8), bunkerMat);
      base.position.y = 7;
      bunker.add(base);

      const roof = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 4, 8), bunkerMat);
      roof.position.y = 15;
      bunker.add(roof);

      const slit = new THREE.Mesh(new THREE.BoxGeometry(22, 3.5, 4), darkMat);
      slit.position.set(0, 9.5, 17);
      bunker.add(slit);

      // Cute rotating radar dish on top of alternating bunkers
      if (Math.abs(bx) !== 230) {
        const dishGroup = new THREE.Group();
        dishGroup.position.set(0, 20, 0);
        const dish = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 1.2), steelMat);
        dishGroup.add(dish);
        bunker.add(dishGroup);
        this.lighthouseBeams.push(dishGroup);
      }

      this.group.add(bunker);
      this.islands.push({ x: bx, z: -420, radius: 65, height: 82 });
    }

    // Normandy Cliffside Stone Church & Village behind the bunkers
    const church = new THREE.Group();
    church.position.set(110, 60, -520);
    const stoneMat = new THREE.MeshStandardMaterial({ map: createConcreteTexture(), color: 0xe7e5e4, roughness: 0.8 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
    const nave = new THREE.Mesh(new THREE.BoxGeometry(28, 22, 46), stoneMat);
    nave.position.y = 11;
    const steeple = new THREE.Mesh(new THREE.BoxGeometry(14, 46, 14), stoneMat);
    steeple.position.set(0, 23, 18);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(10, 24, 4), slateMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 58, 18);
    church.add(nave, steeple, spire);
    this.group.add(church);

    // Czech Hedgehogs (beach X-barriers) along the sand
    for (let i = -540; i <= 540; i += 65) {
      const hh = new THREE.Group();
      hh.position.set(i + (Math.random() - 0.5) * 18, 9, -230 + (Math.random() - 0.5) * 35);
      for (let b = 0; b < 3; b++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 10, 1.5), steelMat);
        bar.rotation.set(b === 0 ? 0.7 : -0.7, b * 1.0, b === 2 ? 0.7 : 0);
        hh.add(bar);
      }
      this.group.add(hh);
    }

    // Cute SD WW2 Battleships anchored in the channel!
    const shipCoords: [number, number, number][] = [
      [-340, 0, 240],
      [260, 0, 310],
      [-60, 0, 460],
    ];
    for (const [sx, , sz] of shipCoords) {
      const ship = this.createSDWarship();
      ship.position.set(sx, 2, sz);
      ship.rotation.y = Math.atan2(-sx, -300 - sz);
      this.group.add(ship);
      this.islands.push({ x: sx, z: sz, radius: 52, height: 42 });
    }

    // Cute SD Landing Craft (Higgins Boats) cruising near shore
    for (let i = 0; i < 6; i++) {
      const lc = this.createSDLandingCraft();
      const bx = -420 + i * 165;
      const bz = -60 + (i % 2) * 80;
      lc.position.set(bx, 1.5, bz);
      this.group.add(lc);
      this.boats.push({
        mesh: lc,
        center: new THREE.Vector3(bx, 0, bz + 30),
        radius: 30,
        angle: i * 1.1,
        speed: 0.2,
      });
    }

    // WW2 Silver Barrage Balloons (저지 기구) floating in the sky!
    const blimpMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.2 });
    const finMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5 });
    const cableMat = new THREE.MeshBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.45 });
    for (let i = 0; i < 8; i++) {
      const blimp = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(10, 18, 8, 14), blimpMat);
      hull.rotation.x = Math.PI / 2;
      blimp.add(hull);
      for (const a of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9, 9), finMat);
        fin.position.set(Math.sin(a) * 8, Math.cos(a) * 8, 12);
        fin.rotation.z = -a;
        blimp.add(fin);
      }
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 130, 5), cableMat);
      cable.position.y = -68;
      blimp.add(cable);

      const bx = -480 + i * 135;
      const bz = -140 + (i % 2) * 190;
      const by = 125 + (i % 3) * 32;
      blimp.position.set(bx, by, bz);
      this.group.add(blimp);
      this.balloons.push({ mesh: blimp, baseY: by, phase: i * 0.9, speed: 0.55, alive: true });
    }

    this.createClouds(0xe2e8f0, 38);
    this.createMapSkyRings([
      [-180, 120, 40],
      [190, 130, -80],
      [0, 145, 180],
    ]);
    this.createArenaRing(0xf97316);
  }

  private createSDWarship(): THREE.Group {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 });
    const redBottom = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 });

    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(14, 62, 8, 14), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1, 0.55, 1);
    hull.position.y = 4;
    g.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(25, 3, 76), redBottom);
    stripe.position.y = 0.8;
    g.add(stripe);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(16, 22, 22), deckMat);
    tower.position.set(0, 18, 4);
    g.add(tower);

    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 14, 10), hullMat);
    funnel.position.set(0, 31, 8);
    g.add(funnel);

    // Twin cute battleship turrets
    for (const tz of [-24, 26]) {
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 5, 10), deckMat);
      turret.position.set(0, 12, tz);
      for (const bx of [-1.8, 1.8]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 13, 6), hullMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 1, tz < 0 ? -7 : 7);
        turret.add(barrel);
      }
      g.add(turret);
    }
    return g;
  }

  private createSDLandingCraft(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 });
    const rampMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 19), mat);
    body.position.y = 2.2;
    g.add(body);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(8.5, 6, 1.2), rampMat);
    ramp.position.set(0, 3.5, -9.8);
    g.add(ramp);
    return g;
  }

  // =========================================================================
  // MAP 3: CUTE KIDS' TOY ROOM (아기 장난감 방)
  // =========================================================================
  private buildToyRoomMap(): void {
    this.scene.background = new THREE.Color(0xfff7ed);
    this.scene.fog = new THREE.FogExp2(0xfffbeb, 0.00032);

    const roomSize = 1660;
    const roomHeight = 440;

    // 1. Warm honey-oak wooden parquet floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomSize, roomSize),
      new THREE.MeshStandardMaterial({ map: createWoodFloorTexture(), roughness: 0.6 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    this.group.add(floor);

    // Cute pastel circular playmat rug in center
    const rugColors = [0xffadad, 0xffd6a5, 0xfdffb6, 0xcaffbf, 0x9bf6ff];
    rugColors.forEach((col, i) => {
      const r = 340 - i * 58;
      const ring = new THREE.Mesh(
        new THREE.CircleGeometry(r, 48),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.4 + i * 0.12;
      this.group.add(ring);
    });

    // 2. Cozy Pastel Nursery Walls (with clouds & stars wallpaper!) & White Ceiling
    const wallMat = new THREE.MeshStandardMaterial({
      map: createNurseryWallpaperTexture(),
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.5 });
    const half = roomSize * 0.5;

    const wallConfigs: [number, number, number, number][] = [
      [0, roomHeight / 2, -half, 0],
      [0, roomHeight / 2, half, Math.PI],
      [-half, roomHeight / 2, 0, Math.PI / 2],
      [half, roomHeight / 2, 0, -Math.PI / 2],
    ];
    for (const [wx, wy, wz, ry] of wallConfigs) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(roomSize, roomHeight), wallMat);
      wall.position.set(wx, wy, wz);
      wall.rotation.y = ry;
      this.group.add(wall);

      const baseboard = new THREE.Mesh(new THREE.BoxGeometry(roomSize, 24, 12), trimMat);
      baseboard.position.set(wx, 12, wz);
      baseboard.rotation.y = ry;
      this.group.add(baseboard);
    }

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(roomSize, roomSize),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = roomHeight;
    this.group.add(ceiling);

    // Giant sunlit bedroom window on the north wall
    const winGroup = new THREE.Group();
    winGroup.position.set(0, 210, -half + 6);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 210),
      new THREE.MeshBasicMaterial({ color: 0xe0f7ff })
    );
    winGroup.add(glass);
    const frameH = new THREE.Mesh(new THREE.BoxGeometry(360, 16, 14), trimMat);
    const frameV = new THREE.Mesh(new THREE.BoxGeometry(16, 225, 14), trimMat);
    winGroup.add(frameH, frameV);
    // Cute pink curtains on sides
    const curtainMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.7 });
    for (const cx of [-195, 195]) {
      const curtain = new THREE.Mesh(new THREE.BoxGeometry(65, 250, 18), curtainMat);
      curtain.position.set(cx, 0, 6);
      winGroup.add(curtain);
    }
    this.group.add(winGroup);

    // 3. GIANT PLUSH TEDDY BEAR sitting in the room!
    const teddy = this.createGiantTeddyBear();
    teddy.position.set(-220, 0, -240);
    teddy.rotation.y = 0.55;
    this.group.add(teddy);
    this.islands.push({ x: -220, z: -240, radius: 95, height: 185 });

    // 4. GIANT COZY BABY BED
    const bed = this.createGiantBed();
    bed.position.set(420, 0, -340);
    bed.rotation.y = -0.35;
    this.group.add(bed);
    this.islands.push({ x: 420, z: -340, radius: 130, height: 120 });

    // 5. GIANT COLORFUL WOODEN ABC BLOCK TOWERS (real painted A/B/C/1/2/3 letters!)
    const blockTowers: [number, number, [string, string][]][] = [
      [190, 140, [['A', '#ef4444'], ['B', '#f59e0b'], ['C', '#0ea5e9']]],
      [-360, 220, [['1', '#22c55e'], ['2', '#a855f7'], ['3', '#f97316'], ['★', '#38bdf8']]],
      [40, -360, [['D', '#ec4899'], ['E', '#eab308']]],
      [-80, 380, [['X', '#3b82f6'], ['Y', '#22c55e'], ['Z', '#ef4444']]],
    ];
    for (const [tx, tz, blocks] of blockTowers) {
      const tower = new THREE.Group();
      tower.position.set(tx, 0, tz);
      blocks.forEach(([letter, hex], idx) => {
        const size = 64 - idx * 6;
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(size, size, size),
          new THREE.MeshStandardMaterial({ map: createABCBlockTexture(letter, hex), roughness: 0.4 })
        );
        cube.position.y = size * 0.5 + idx * 58;
        cube.rotation.y = idx * 0.28;
        tower.add(cube);
      });
      this.group.add(tower);
      this.islands.push({ x: tx, z: tz, radius: 52, height: blocks.length * 62 });
    }

    // Giant Colorful Bookshelf against the West Wall
    const shelf = new THREE.Group();
    shelf.position.set(-half + 42, 0, 180);
    const shelfWood = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(56, 220, 220), shelfWood);
    shelfBack.position.y = 110;
    shelf.add(shelfBack);
    const bookColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15, 0xa855f7, 0xf472b6, 0xf97316];
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 9; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(44, 48 + (b % 3) * 6, 18),
          new THREE.MeshStandardMaterial({ color: bookColors[(row * 5 + b) % bookColors.length], roughness: 0.45 })
        );
        book.position.set(16, 42 + row * 68, -88 + b * 22);
        shelf.add(book);
      }
    }
    this.group.add(shelf);

    // Giant Cute Wall Clock on the East Wall
    const clock = new THREE.Group();
    clock.position.set(half - 8, 250, 0);
    clock.rotation.y = -Math.PI / 2;
    const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(54, 54, 10, 28), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    clockRim.rotation.x = Math.PI / 2;
    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(46, 28), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    clockFace.position.z = 5.5;
    const hand1 = new THREE.Mesh(new THREE.BoxGeometry(4, 30, 2), new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    hand1.position.set(0, 12, 7);
    const hand2 = new THREE.Mesh(new THREE.BoxGeometry(24, 4, 2), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    hand2.position.set(10, 0, 7);
    clock.add(clockRim, clockFace, hand1, hand2);
    this.group.add(clock);

    // 6. GIANT RAINBOW STACKING RINGS TOWER
    const stackGroup = new THREE.Group();
    stackGroup.position.set(360, 0, 240);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(12, 14, 155, 16),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
    );
    pole.position.y = 77;
    stackGroup.add(pole);
    const ringCols = [0xef4444, 0xf97316, 0xfacc15, 0x4ade80, 0x38bdf8, 0xa855f7];
    ringCols.forEach((col, i) => {
      const r = 56 - i * 6.5;
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(r, 11, 14, 28),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.3 })
      );
      torus.rotation.x = Math.PI / 2;
      torus.position.y = 14 + i * 21;
      stackGroup.add(torus);
    });
    const topper = new THREE.Mesh(
      new THREE.SphereGeometry(18, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25 })
    );
    topper.position.y = 152;
    stackGroup.add(topper);
    this.group.add(stackGroup);
    this.islands.push({ x: 360, z: 240, radius: 66, height: 170 });

    // 7. GIANT CUTE TOY TRAIN CHUGGING AROUND THE PLAYMAT!
    const track = new THREE.Mesh(
      new THREE.TorusGeometry(275, 4.5, 8, 64),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 })
    );
    track.rotation.x = Math.PI / 2;
    track.position.y = 2;
    this.group.add(track);

    const train = this.createCuteToyTrain();
    this.group.add(train);
    this.toyTrain = { mesh: train, angle: 0, radius: 275 };

    // 8. GIANT RUBBER DUCK!
    const duck = this.createGiantRubberDuck();
    duck.position.set(-460, 0, -40);
    duck.rotation.y = 1.2;
    this.group.add(duck);
    this.islands.push({ x: -460, z: -40, radius: 64, height: 92 });

    // 9. Floating pastel party balloons near the ceiling!
    const bColors = [0xff6b6b, 0xfacc15, 0x38bdf8, 0xf472b6, 0x4ade80, 0xa855f7];
    const stringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 });
    for (let i = 0; i < 14; i++) {
      const bg = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(16, 16, 14),
        new THREE.MeshStandardMaterial({ color: bColors[i % bColors.length], roughness: 0.2 })
      );
      sphere.scale.y = 1.2;
      bg.add(sphere);
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 75, 5), stringMat);
      str.position.y = -52;
      bg.add(str);

      const ang = (i / 14) * Math.PI * 2;
      const dist = 160 + (i % 3) * 190;
      const by = 225 + (i % 4) * 35;
      bg.position.set(Math.cos(ang) * dist, by, Math.sin(ang) * dist);
      this.group.add(bg);
      this.balloons.push({ mesh: bg, baseY: by, phase: i * 0.7, speed: 0.8, alive: true });
    }

    this.createMapSkyRings([
      [0, 140, 0],
      [-210, 165, 110],
      [230, 150, -90],
    ]);
    this.createArenaRing(0xf472b6);
  }

  private createGiantTeddyBear(): THREE.Group {
    const g = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0xb4723c, roughness: 0.85 });
    const lightFur = new THREE.MeshStandardMaterial({ color: 0xe6b88a, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25 });
    const ribbon = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const blush = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 });

    // Chubby body
    const belly = new THREE.Mesh(new THREE.SphereGeometry(56, 18, 16), fur);
    belly.scale.set(1, 1.12, 0.92);
    belly.position.y = 58;
    g.add(belly);

    const tummyPatch = new THREE.Mesh(new THREE.SphereGeometry(36, 14, 12), lightFur);
    tummyPatch.scale.set(1, 1.1, 0.5);
    tummyPatch.position.set(0, 56, 40);
    g.add(tummyPatch);

    // Big cute head
    const head = new THREE.Mesh(new THREE.SphereGeometry(46, 18, 16), fur);
    head.position.set(0, 134, 6);
    g.add(head);

    // Ears
    for (const sx of [-36, 36]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(17, 12, 12), fur);
      ear.position.set(sx, 170, 4);
      g.add(ear);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(10, 10, 10), lightFur);
      inner.position.set(sx, 170, 12);
      g.add(inner);
    }

    // Snout, nose, shiny eyes, rosy cheeks
    const snout = new THREE.Mesh(new THREE.SphereGeometry(18, 14, 12), lightFur);
    snout.scale.set(1.2, 0.85, 0.9);
    snout.position.set(0, 126, 46);
    g.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(7, 10, 10), dark);
    nose.position.set(0, 132, 59);
    g.add(nose);

    for (const sx of [-18, 18]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(6.5, 10, 10), dark);
      eye.position.set(sx, 144, 44);
      g.add(eye);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(7.5, 10, 10), blush);
      cheek.scale.set(1.2, 0.7, 0.4);
      cheek.position.set(sx * 1.45, 131, 43);
      g.add(cheek);
    }

    // Red bow tie
    const bow = new THREE.Mesh(new THREE.BoxGeometry(34, 12, 10), ribbon);
    bow.position.set(0, 96, 44);
    g.add(bow);

    // Sitting legs & arms
    for (const sx of [-42, 42]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(19, 32, 8, 12), fur);
      leg.rotation.x = Math.PI / 2;
      leg.position.set(sx, 22, 46);
      g.add(leg);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(15, 28, 8, 12), fur);
      arm.rotation.z = sx > 0 ? -0.6 : 0.6;
      arm.position.set(sx * 1.25, 76, 18);
      g.add(arm);
    }
    return g;
  }

  private createGiantBed(): THREE.Group {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
    const quilt = new THREE.MeshStandardMaterial({ map: createQuiltTexture(), roughness: 0.72 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.7 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(170, 42, 230), wood);
    frame.position.y = 21;
    g.add(frame);

    const headboard = new THREE.Mesh(new THREE.BoxGeometry(176, 108, 18), wood);
    headboard.position.set(0, 54, -110);
    g.add(headboard);

    const blanket = new THREE.Mesh(new THREE.BoxGeometry(162, 24, 170), quilt);
    blanket.position.set(0, 48, 22);
    g.add(blanket);

    for (const px of [-38, 38]) {
      const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(18, 28, 8, 12), pillowMat);
      pillow.rotation.z = Math.PI / 2;
      pillow.scale.set(1, 1, 0.55);
      pillow.position.set(px, 54, -76);
      g.add(pillow);
    }
    return g;
  }

  private createCuteToyTrain(): THREE.Group {
    const g = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 28, 14), red);
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 16, -6);
    g.add(boiler);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(22, 26, 20), yellow);
    cab.position.set(0, 21, 14);
    g.add(cab);

    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 3.2, 14, 10), dark);
    chimney.position.set(0, 30, -12);
    g.add(chimney);

    // Trailing blue toy wagon
    const wagon = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 26), blue);
    wagon.position.set(0, 14, 44);
    g.add(wagon);

    return g;
  }

  private createGiantRubberDuck(): THREE.Group {
    const g = new THREE.Group();
    const yellow = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.22 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.2 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(38, 18, 14), yellow);
    body.scale.set(1, 0.78, 1.25);
    body.position.y = 30;
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(24, 16, 14), yellow);
    head.position.set(0, 66, 22);
    g.add(head);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(11, 18, 12), orange);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 62, 48);
    g.add(beak);

    for (const ex of [-11, 11]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(4, 10, 10), dark);
      eye.position.set(ex, 72, 40);
      g.add(eye);
    }
    return g;
  }

  // =========================================================================
  // SHARED HELPERS (Sky Dome, Ocean, Tropical Props, Clouds)
  // =========================================================================
  private createGradientSkyDome(topHex: number, midHex: number, horizonHex: number, withSun: boolean): void {
    const skyGeo = new THREE.SphereGeometry(2200, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(topHex) },
        midColor: { value: new THREE.Color(midHex) },
        horizonColor: { value: new THREE.Color(horizonHex) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.28, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.group.add(new THREE.Mesh(skyGeo, skyMat));

    if (withSun) {
      const sunPos = new THREE.Vector3(560, 480, -720);
      const sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(42, 18, 16),
        new THREE.MeshBasicMaterial({ color: 0xfff59d, fog: false })
      );
      sunDisc.position.copy(sunPos);
      this.group.add(sunDisc);

      const halo1 = new THREE.Mesh(
        new THREE.SphereGeometry(64, 16, 14),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.3, fog: false })
      );
      halo1.position.copy(sunPos);
      this.group.add(halo1);
    }
  }

  private createOcean(waterHex: string, rippleHex: string): void {
    const geo = new THREE.CircleGeometry(2400, 64);
    geo.rotateX(-Math.PI / 2);
    this.oceanTex = createWaveTexture(waterHex, rippleHex, 28);
    const mat = new THREE.MeshStandardMaterial({
      map: this.oceanTex,
      roughness: 0.24,
      metalness: 0.14,
    });
    this.oceanMesh = new THREE.Mesh(geo, mat);
    this.oceanMesh.position.y = this.waterLevel;
    this.group.add(this.oceanMesh);
  }

  private createIslandRunway(): void {
    // Classic GoldWing floating carrier/island airstrip runway!
    const g = new THREE.Group();
    g.position.set(0, 3.2, 60);
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(34, 6, 150),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 })
    );
    g.add(deck);
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 142),
      new THREE.MeshStandardMaterial({ map: createRunwayTexture(), roughness: 0.7 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = 3.2;
    g.add(strip);

    // Cute control tower beside runway
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(10, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
    );
    tower.position.set(22, 10, -18);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 5, 12.6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    glass.position.set(22, 15, -18);
    g.add(tower, glass);
    this.group.add(g);
  }

  private createCuteHouse(roofColor: number): THREE.Group {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(7.5, 5.5, 7.5),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.6 })
    );
    wall.position.y = 2.75;
    g.add(wall);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(6.4, 4.8, 4),
      new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.45 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 7.8;
    g.add(roof);
    return g;
  }

  private createCutePalmTree(): THREE.Group {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 });
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.65 - i * 0.08, 0.82 - i * 0.08, 3.2, 8), trunkMat);
      seg.position.set(i * 0.45, 1.6 + i * 2.9, 0);
      seg.rotation.z = -0.14;
      g.add(seg);
    }
    const topPos = new THREE.Vector3(1.5, 12.2, 0);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 4.2, 4, 8), leafMat);
      frond.position.copy(topPos);
      frond.rotation.y = ang;
      frond.rotation.z = 1.18;
      frond.translateY(-2.4);
      g.add(frond);
    }
    return g;
  }

  private createCuteWindmill(): THREE.Group {
    const g = new THREE.Group();
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 5.2, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.55 })
    );
    tower.position.y = 8;
    g.add(tower);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(3.5, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
    );
    cap.position.y = 15.6;
    g.add(cap);

    const hub = new THREE.Group();
    hub.position.set(0, 14.5, 3.6);
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i / 4) * Math.PI * 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 10, 0.4), frameMat);
      spar.position.y = 5;
      arm.add(spar);
      const sail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.6, 0.16), sailMat);
      sail.position.set(1.3, 5.8, 0.15);
      arm.add(sail);
      hub.add(arm);
    }
    g.add(hub);
    this.windmillBlades.push(hub);
    return g;
  }

  private createCuteSailboat(): THREE.Group {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.6, 4.2, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
    );
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1, 0.55, 1);
    hull.position.y = 0.8;
    g.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.5, 8), new THREE.MeshStandardMaterial({ color: 0x78350f }));
    mast.position.y = 4.2;
    g.add(mast);
    const sail = new THREE.Mesh(new THREE.ConeGeometry(3.2, 6.2, 3), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    sail.scale.set(0.25, 1, 1);
    sail.position.set(0, 4.8, 0.8);
    g.add(sail);
    return g;
  }

  private createTropicalIslands(): void {
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.72 });
    const grassMat = new THREE.MeshStandardMaterial({ map: createGrassTexture(), roughness: 0.62 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });

    const islandSpecs = [
      { x: 0, z: -260, r: 84, h: 36, feature: 'lighthouse' },
      { x: -310, z: -120, r: 68, h: 42, feature: 'windmill' },
      { x: 320, z: -140, r: 74, h: 32, feature: 'village' },
      { x: -240, z: 270, r: 72, h: 38, feature: 'lighthouse' },
      { x: 260, z: 240, r: 64, h: 30, feature: 'windmill' },
      { x: 0, z: 420, r: 88, h: 48, feature: 'village' },
    ];

    for (const spec of islandSpecs) {
      const island = new THREE.Group();
      island.position.set(spec.x, 0, spec.z);

      const foam = new THREE.Mesh(new THREE.RingGeometry(spec.r * 0.96, spec.r * 1.14, 32), foamMat);
      foam.rotation.x = -Math.PI / 2;
      foam.position.y = 0.35;
      island.add(foam);

      const beach = new THREE.Mesh(new THREE.SphereGeometry(spec.r, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), sandMat);
      beach.scale.y = 0.14;
      island.add(beach);

      const hill = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.78, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), grassMat);
      hill.scale.y = spec.h / (spec.r * 0.78);
      hill.position.y = 3;
      island.add(hill);

      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + spec.x * 0.02;
        const palm = this.createCutePalmTree();
        palm.position.set(Math.cos(ang) * spec.r * 0.62, 5.5, Math.sin(ang) * spec.r * 0.62);
        palm.rotation.y = ang;
        island.add(palm);
      }

      if (spec.feature === 'lighthouse') {
        const lh = new THREE.Group();
        lh.position.set(0, spec.h + 1, 0);
        const s1 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 9, 14), whiteMat);
        s1.position.y = 4.5;
        const s2 = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.2, 8, 14), redMat);
        s2.position.y = 13;
        const s3 = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.6, 7, 14), whiteMat);
        s3.position.y = 20.5;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(4.0, 5.5, 14), redMat);
        cap.position.y = 29;
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        lamp.position.y = 25.2;
        lh.add(s1, s2, s3, cap, lamp);
        island.add(lh);
      } else if (spec.feature === 'windmill') {
        const wm = this.createCuteWindmill();
        wm.position.set(0, spec.h + 1, 0);
        island.add(wm);
      } else {
        const roofColors = [0xef4444, 0x3b82f6, 0xf97316];
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2;
          const house = this.createCuteHouse(roofColors[i]);
          house.position.set(Math.cos(ang) * 18, spec.h * 0.72, Math.sin(ang) * 18);
          island.add(house);
        }
      }

      if (spec.r >= 70) {
        const boat = this.createCuteSailboat();
        this.group.add(boat);
        this.boats.push({
          mesh: boat,
          center: new THREE.Vector3(spec.x, 0, spec.z),
          radius: spec.r + 32,
          angle: Math.random() * Math.PI * 2,
          speed: 0.16,
        });
      }

      this.group.add(island);
      this.islands.push({ x: spec.x, z: spec.z, radius: spec.r * 0.78, height: spec.h + 10 });
    }
  }

  private createFloatingSkyIslands(): void {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.85 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.6 });
    const waterMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 });

    const positions: [number, number, number][] = [
      [-180, 155, -240],
      [210, 175, -180],
    ];
    for (const [fx, fy, fz] of positions) {
      const g = new THREE.Group();
      g.position.set(fx, fy, fz);
      const underRock = new THREE.Mesh(new THREE.ConeGeometry(22, 26, 9), rockMat);
      underRock.rotation.x = Math.PI;
      underRock.position.y = -13;
      g.add(underRock);
      const topGrass = new THREE.Mesh(new THREE.SphereGeometry(23, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), grassMat);
      topGrass.scale.y = 0.28;
      g.add(topGrass);
      const house = this.createCuteHouse(0xec4899);
      house.position.set(0, 5.5, 0);
      g.add(house);
      const waterfall = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3.2, 75, 8), waterMat);
      waterfall.position.set(16, -38, 0);
      g.add(waterfall);
      this.group.add(g);
    }
  }

  private createHotAirBalloons(): void {
    const palettes = [
      [0xff6b6b, 0xfef08a],
      [0x38bdf8, 0xffffff],
      [0xa855f7, 0xf472b6],
      [0x4ade80, 0xfacc15],
    ];
    const basketMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const [c1, c2] = palettes[i % palettes.length];
      const envelope = new THREE.Mesh(new THREE.SphereGeometry(9.5, 16, 14), new THREE.MeshStandardMaterial({ color: c1, roughness: 0.4 }));
      envelope.scale.y = 1.18;
      g.add(envelope);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(9.45, 1.35, 10, 20), new THREE.MeshStandardMaterial({ color: c2, roughness: 0.4 }));
      stripe.rotation.x = Math.PI / 2;
      g.add(stripe);
      const basket = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.4, 4.2), basketMat);
      basket.position.y = -14.5;
      g.add(basket);
      const ang = (i / 8) * Math.PI * 2 + 0.4;
      const dist = 210 + (i % 3) * 145;
      const baseY = 95 + (i % 4) * 38;
      g.position.set(Math.cos(ang) * dist, baseY, Math.sin(ang) * dist);
      this.group.add(g);
      this.balloons.push({ mesh: g, baseY, phase: i * 0.8, speed: 0.7, alive: true });
    }
  }

  private createMapSkyRings(coords: [number, number, number][]): void {
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.38,
      roughness: 0.22,
      metalness: 0.45,
    });
    for (const [rx, ry, rz] of coords) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(16, 1.35, 12, 28), ringMat);
      ring.position.set(rx, ry, rz);
      this.group.add(ring);
      this.skyRings.push(ring);
    }
  }

  private createRainbowAndRings(): void {
    const rainbowColors = [0xff6b6b, 0xffa94d, 0xffe066, 0x69db7c, 0x4dabf7, 0x9775fa];
    const rainbowGroup = new THREE.Group();
    rainbowGroup.position.set(0, -20, -340);
    rainbowColors.forEach((col, i) => {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(275 - i * 8, 3.8, 8, 48, Math.PI),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42 })
      );
      rainbowGroup.add(band);
    });
    this.group.add(rainbowGroup);

    const ringMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.25 });
    for (const [rx, ry, rz] of [[0, 110, -80], [-150, 125, 40], [165, 118, 60]] as [number, number, number][]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(16, 1.3, 12, 28), ringMat);
      ring.position.set(rx, ry, rz);
      this.group.add(ring);
      this.skyRings.push(ring);
    }
  }

  private createClouds(color: number, count: number): void {
    const cloudMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, transparent: true, opacity: 0.92 });
    for (let i = 0; i < count; i++) {
      const cloud = new THREE.Group();
      const puffs = 4 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const radius = 11 + Math.random() * 14;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), cloudMat);
        puff.position.set((p - puffs * 0.5) * 14, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 9);
        puff.scale.y = 0.68;
        cloud.add(puff);
      }
      const angle = Math.random() * Math.PI * 2;
      const dist = 110 + Math.random() * 760;
      const baseY = 145 + Math.random() * 200;
      cloud.position.set(Math.cos(angle) * dist, baseY, Math.sin(angle) * dist);
      this.group.add(cloud);
      this.clouds.push({ mesh: cloud, speed: 2.5 + Math.random() * 4.5, baseY, phase: Math.random() * Math.PI * 2 });
    }
  }

  private createArenaRing(color: number): void {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(this.arenaRadius, 2.0, 8, 84),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 68;
    this.group.add(ring);
  }

  public update(dt: number): void {
    this.elapsed += dt;

    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt;
      c.mesh.position.y = c.baseY + Math.sin(this.elapsed * 0.55 + c.phase) * 2.4;
      if (c.mesh.position.x > 960) c.mesh.position.x = -960;
    }

    for (const b of this.balloons) {
      if (!b.alive) continue;
      b.mesh.position.y = b.baseY + Math.sin(this.elapsed * b.speed + b.phase) * 6.5;
      b.mesh.rotation.y += dt * 0.25;
    }

    for (const wm of this.windmillBlades) wm.rotation.z -= dt * 1.1;
    for (const beam of this.lighthouseBeams) beam.rotation.y += dt * 0.9;
    for (const ring of this.skyRings) ring.rotation.y += dt * 0.6;

    for (const boat of this.boats) {
      boat.angle += boat.speed * dt;
      const nx = boat.center.x + Math.cos(boat.angle) * boat.radius;
      const nz = boat.center.z + Math.sin(boat.angle) * boat.radius;
      boat.mesh.position.set(nx, 0.2 + Math.sin(this.elapsed * 2.2 + boat.angle) * 0.35, nz);
      boat.mesh.rotation.y = -boat.angle;
    }

    if (this.toyTrain) {
      this.toyTrain.angle += dt * 0.28;
      const x = Math.cos(this.toyTrain.angle) * this.toyTrain.radius;
      const z = Math.sin(this.toyTrain.angle) * this.toyTrain.radius;
      this.toyTrain.mesh.position.set(x, 0, z);
      this.toyTrain.mesh.rotation.y = -this.toyTrain.angle;
    }

    if (this.oceanMesh) {
      this.oceanMesh.position.y = this.waterLevel + Math.sin(this.elapsed * 1.3) * 0.28;
    }
    if (this.oceanTex) {
      this.oceanTex.offset.x += dt * 0.035;
      this.oceanTex.offset.y += dt * 0.022;
    }
  }

  public getTerrainHeightAt(x: number, z: number): number {
    let h = this.waterLevel;
    if (this.currentMap === 'normandy' && z < -370) {
      h = Math.max(h, 60);
    }
    for (const isl of this.islands) {
      const dx = x - isl.x;
      const dz = z - isl.z;
      const d = Math.hypot(dx, dz);
      if (d < isl.radius) {
        const slope = Math.cos((d / isl.radius) * Math.PI * 0.5);
        h = Math.max(h, isl.height * slope);
      }
    }
    return h;
  }
}
