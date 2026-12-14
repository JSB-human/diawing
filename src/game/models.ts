import * as THREE from 'three';
import { AircraftMeshBundle, AircraftSpec, PlaneCustomization, SkinId } from './types';

const SKIN_PALETTES: Record<SkinId, { primary: number; secondary: number; accent: number } | null> = {
  default: null,
  gold: { primary: 0xfacc15, secondary: 0xfffbeb, accent: 0xf59e0b },
  pink: { primary: 0xf472b6, secondary: 0xfdf2f8, accent: 0xec4899 },
  camo: { primary: 0x4d7c0f, secondary: 0x365314, accent: 0xd97706 },
  black: { primary: 0x1e293b, secondary: 0x0f172a, accent: 0x38bdf8 },
};

function makeCuteMat(color: number, roughness = 0.32, metalness = 0.08): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
}

function createChubbyFuselageGeometry(length = 4.6, maxRadius = 0.92): THREE.LatheGeometry {
  // Smooth chubby SD bean/teardrop profile along Y, then rotated to -Z forward
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = nose (-Z), 1 = tail (+Z)
    const y = (t - 0.5) * length;
    let r: number;
    if (t < 0.25) {
      // Cute rounded chubby nose
      const u = t / 0.25;
      r = maxRadius * Math.sin(u * Math.PI * 0.5) * 0.96;
    } else if (t < 0.6) {
      // Plump middle belly
      const u = (t - 0.25) / 0.35;
      r = maxRadius * (0.96 + Math.sin(u * Math.PI) * 0.09);
    } else {
      // Softly tapered tail
      const u = (t - 0.6) / 0.4;
      r = maxRadius * (0.96 * Math.pow(1 - u, 0.72) + 0.14 * (1 - u));
    }
    pts.push(new THREE.Vector2(Math.max(0.02, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 18);
  // Rotate so t=0 (y = -length/2) points to -Z (forward)
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createRoundedWingMesh(
  span: number,
  chord: number,
  thickness: number,
  sweep: number,
  mat: THREE.Material
): THREE.Mesh {
  const half = span * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-half, -chord * 0.35 + sweep);
  shape.quadraticCurveTo(-half - 0.28, sweep, -half, chord * 0.42 + sweep);
  shape.lineTo(-0.5, chord * 0.5);
  shape.lineTo(0.5, chord * 0.5);
  shape.lineTo(half, chord * 0.42 + sweep);
  shape.quadraticCurveTo(half + 0.28, sweep, half, -chord * 0.35 + sweep);
  shape.lineTo(0.5, -chord * 0.5);
  shape.lineTo(-0.5, -chord * 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
}

function addWingRoundels(
  parent: THREE.Group,
  xOffset: number,
  yOffset: number,
  zOffset: number,
  outerColor: number,
  innerColor: number
): void {
  const outerMat = makeCuteMat(outerColor, 0.3, 0.05);
  const innerMat = makeCuteMat(innerColor, 0.25, 0.1);
  for (const side of [-1, 1]) {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 16), outerMat);
    outer.position.set(side * xOffset, yOffset, zOffset);
    parent.add(outer);

    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 14), innerMat);
    inner.position.set(side * xOffset, yOffset + 0.01, zOffset);
    parent.add(inner);
  }
}

export function createSDAircraftMesh(
  spec: AircraftSpec,
  isEnemy = false,
  custom?: PlaneCustomization
): AircraftMeshBundle {
  const root = new THREE.Group();

  const skinOverride = !isEnemy && custom ? SKIN_PALETTES[custom.skin] : null;
  const primary = isEnemy ? 0xe63946 : (skinOverride?.primary ?? spec.primaryColor);
  const secondary = isEnemy ? 0x1e293b : (skinOverride?.secondary ?? spec.secondaryColor);
  const accent = isEnemy ? 0xff9f1c : (skinOverride?.accent ?? spec.accentColor);

  const matPrimary = makeCuteMat(primary, 0.28, 0.12);
  const matSecondary = makeCuteMat(secondary, 0.34, 0.08);
  const matAccent = makeCuteMat(accent, 0.25, 0.18);
  const matWhite = makeCuteMat(0xffffff, 0.3, 0.05);
  const matDark = makeCuteMat(0x1e293b, 0.5, 0.2);
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    roughness: 0.08,
    metalness: 0.22,
    transparent: true,
    opacity: 0.72,
  });

  // 1. Chubby smooth SD fuselage
  const fuselage = new THREE.Mesh(createChubbyFuselageGeometry(4.7, 0.94), matPrimary);
  root.add(fuselage);

  // Cute contrasting belly stripe / nose band
  const noseBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.12, 10, 20),
    matAccent
  );
  noseBand.position.set(0, 0, -1.65);
  root.add(noseBand);

  // Cute rosy cheeks / decal dots OR fierce-cute Shark-Mouth nose art!
  if (!isEnemy && custom?.sharkMouth) {
    const redMouth = makeCuteMat(0xef4444, 0.3, 0.05);
    const toothMat = makeCuteMat(0xffffff, 0.2, 0.05);
    const eyeMat = makeCuteMat(0x0f172a, 0.2, 0.1);
    for (const side of [-1, 1]) {
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 1.05), redMouth);
      mouth.position.set(side * 0.72, -0.14, -1.45);
      mouth.rotation.y = side * 0.18;
      root.add(mouth);
      for (let t = 0; t < 4; t++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 4), toothMat);
        tooth.position.set(side * 0.77, -0.04, -1.12 - t * 0.22);
        tooth.rotation.x = Math.PI;
        root.add(tooth);
      }
      // Cute fierce shark eye above mouth
      const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), toothMat);
      eyeW.scale.set(0.5, 0.9, 1.2);
      eyeW.position.set(side * 0.75, 0.25, -1.35);
      root.add(eyeW);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), eyeMat);
      pupil.position.set(side * 0.81, 0.25, -1.42);
      root.add(pupil);
    }
  } else {
    const cheekMat = makeCuteMat(isEnemy ? 0xfef08a : 0xffffff, 0.25, 0.1);
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), cheekMat);
      cheek.scale.set(0.5, 1, 1.3);
      cheek.position.set(side * 0.78, 0.12, -1.35);
      root.add(cheek);
    }
  }

  // 2. Oversized SD Bubble Canopy + Cute Pilot with Goggles & Scarf
  const canopyGeo = new THREE.SphereGeometry(0.76, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
  canopyGeo.scale(0.95, 0.95, 1.42);
  const canopy = new THREE.Mesh(canopyGeo, matGlass);
  canopy.position.set(0, 0.68, -0.2);
  root.add(canopy);

  // Canopy rim frame
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.07, 8, 18), matSecondary);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.95, 1.38, 1);
  rim.position.set(0, 0.68, -0.2);
  root.add(rim);

  // Pilot head + aviator helmet
  const pilotHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 12, 12),
    makeCuteMat(isEnemy ? 0x334155 : 0xffe4c4, 0.45, 0.02)
  );
  pilotHead.position.set(0, 0.92, -0.25);
  root.add(pilotHead);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.41, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    makeCuteMat(isEnemy ? 0x111827 : 0x7c2d12, 0.4, 0.08)
  );
  helmet.position.set(0, 0.94, -0.23);
  root.add(helmet);

  // Cute round aviator goggles
  for (const gx of [-0.14, 0.14]) {
    const lensFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), matAccent);
    lensFrame.rotation.x = Math.PI / 2;
    lensFrame.position.set(gx, 0.98, -0.58);
    root.add(lensFrame);

    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.09, 12),
      makeCuteMat(isEnemy ? 0xef4444 : 0x38bdf8, 0.1, 0.3)
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(gx, 0.98, -0.59);
    root.add(lens);
  }

  // Cute fluttering pilot scarf trailing behind canopy!
  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.08, 0.95),
    makeCuteMat(isEnemy ? 0xfacc15 : 0xff4d6d, 0.5, 0.05)
  );
  scarf.position.set(0.18, 0.88, 0.62);
  scarf.rotation.y = 0.25;
  scarf.rotation.x = 0.12;
  root.add(scarf);

  // Adorable Cat Ears accessory on top of canopy!
  if (!isEnemy && custom?.catEars) {
    const earOuterMat = makeCuteMat(primary, 0.3, 0.08);
    const earInnerMat = makeCuteMat(0xf9a8d4, 0.4, 0.05);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.52, 4), earOuterMat);
      ear.position.set(side * 0.42, 1.48, -0.2);
      ear.rotation.z = side * -0.22;
      ear.rotation.y = Math.PI / 4;
      root.add(ear);

      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 4), earInnerMat);
      inner.position.set(side * 0.42, 1.46, -0.28);
      inner.rotation.z = side * -0.22;
      inner.rotation.y = Math.PI / 4;
      root.add(inner);
    }
  }

  // 3. Wings by Aircraft Style (pillowy beveled shapes + roundels + nav lights)
  let wingSpan = 5.6;
  let swingWings: { left: THREE.Object3D; right: THREE.Object3D } | undefined;

  if (spec.wingStyle === 'biplane') {
    wingSpan = 5.6;
    const lowerWing = createRoundedWingMesh(5.4, 1.3, 0.14, 0, matPrimary);
    lowerWing.position.set(0, -0.1, -0.45);
    root.add(lowerWing);

    const upperWing = createRoundedWingMesh(5.8, 1.35, 0.14, 0, matSecondary);
    upperWing.position.set(0, 1.32, -0.5);
    root.add(upperWing);

    addWingRoundels(root, 1.95, 1.36, -0.5, 0x1d3557, 0xfacc15);

    // Brass struts
    const strutMat = makeCuteMat(0xd97706, 0.35, 0.4);
    for (const sx of [-1.75, 1.75]) {
      const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.42, 8), strutMat);
      s1.position.set(sx, 0.62, -0.72);
      root.add(s1);
      const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.42, 8), strutMat);
      s2.position.set(sx, 0.62, -0.22);
      root.add(s2);
    }

    // Cute fixed landing wheels
    for (const wx of [-0.75, 0.75]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.68, 6), matDark);
      leg.position.set(wx * 0.85, -0.95, -0.7);
      leg.rotation.z = wx > 0 ? -0.25 : 0.25;
      root.add(leg);

      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12), matDark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, -1.25, -0.7);
      root.add(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 10), matAccent);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, -1.25, -0.7);
      root.add(hub);
    }
  } else if (spec.wingStyle === 'straight') {
    wingSpan = 5.9;
    const wing = createRoundedWingMesh(5.9, 1.45, 0.16, 0.12, matPrimary);
    wing.position.set(0, -0.04, -0.32);
    root.add(wing);

    addWingRoundels(root, 2.05, 0.06, -0.28, 0xffffff, 0x264653);

    // Cute twin wingtip guns
    for (const sx of [-1.5, 1.5]) {
      const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 8), matDark);
      gun.rotation.x = Math.PI / 2;
      gun.position.set(sx, -0.05, -1.15);
      root.add(gun);
    }

    // Ventral radiator scoop
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 1.2), matSecondary);
    scoop.position.set(0, -0.88, 0.1);
    root.add(scoop);
  } else if (spec.wingStyle === 'elliptical') {
    wingSpan = 6.1;
    const ellip = new THREE.Mesh(new THREE.SphereGeometry(3.05, 18, 12), matPrimary);
    ellip.scale.set(1, 0.075, 0.34);
    ellip.position.set(0, -0.04, -0.25);
    root.add(ellip);
    addWingRoundels(root, 2.0, 0.18, -0.25, 0x1d3557, 0xef4444);
  } else if (spec.wingStyle === 'swing') {
    // F-14 Tomcat REAL animated Swing-Wings!
    wingSpan = 6.4;
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-0.7, 0.04, -0.2);
    const leftWing = createRoundedWingMesh(2.9, 1.05, 0.16, 0.2, matPrimary);
    leftWing.position.set(-1.35, 0, 0.2);
    leftPivot.add(leftWing);
    root.add(leftPivot);

    const rightPivot = new THREE.Group();
    rightPivot.position.set(0.7, 0.04, -0.2);
    const rightWing = createRoundedWingMesh(2.9, 1.05, 0.16, 0.2, matPrimary);
    rightWing.position.set(1.35, 0, 0.2);
    rightPivot.add(rightWing);
    root.add(rightPivot);

    swingWings = { left: leftPivot, right: rightPivot };
  } else if (spec.wingStyle === 'flyingwing') {
    // Legendary Golden Flying Wing (GW-X GoldWing)
    wingSpan = 6.8;
    const shape = new THREE.Shape();
    shape.moveTo(0, -2.2);
    shape.lineTo(3.5, 0.55);
    shape.lineTo(2.8, 1.6);
    shape.lineTo(1.2, 1.05);
    shape.lineTo(0, 1.55);
    shape.lineTo(-1.2, 1.05);
    shape.lineTo(-2.8, 1.6);
    shape.lineTo(-3.5, 0.55);
    shape.closePath();
    const fwGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelSize: 0.08,
      bevelThickness: 0.08,
      bevelSegments: 2,
    });
    fwGeo.rotateX(Math.PI / 2);
    const fw = new THREE.Mesh(fwGeo, matPrimary);
    fw.position.set(0, 0.05, 0.1);
    root.add(fw);

    const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.2), glowMat);
      strip.position.set(side * 1.75, 0.18, 0.25);
      strip.rotation.y = side * -0.45;
      root.add(strip);
    }
  } else if (spec.wingStyle === 'swept') {
    wingSpan = 5.8;
    const wing = createRoundedWingMesh(5.8, 1.38, 0.16, 0.72, matPrimary);
    wing.position.set(0, -0.02, -0.22);
    root.add(wing);

    addWingRoundels(root, 1.85, 0.08, 0.2, 0xffffff, 0xf59e0b);

    // Sabre iconic open mouth nose intake
    const intake = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.13, 10, 18), matAccent);
    intake.position.set(0, -0.02, -2.28);
    root.add(intake);
    const darkHole = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), matDark);
    darkHole.rotation.y = Math.PI;
    darkHole.position.set(0, -0.02, -2.32);
    root.add(darkHole);

    // Cute wingtip fuel pods
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.95, 6, 10), matAccent);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 2.95, -0.04, 0.42);
      root.add(pod);
    }
  } else if (spec.wingStyle === 'delta') {
    wingSpan = 6.0;
    const wing = createRoundedWingMesh(6.0, 1.9, 0.18, 0.95, matPrimary);
    wing.position.set(0, -0.02, -0.15);
    root.add(wing);

    addWingRoundels(root, 1.9, 0.09, 0.45, 0xffffff, 0xff006e);

    // Side jet intakes + underwing mini missile pods
    for (const side of [-1, 1]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 1.45), matSecondary);
      intake.position.set(side * 0.88, 0.02, -0.75);
      root.add(intake);

      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.85, 6, 10), matWhite);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 1.9, -0.28, 0.15);
      root.add(pod);
    }
  } else {
    // Stealth F-22 Dia Raptor SD
    wingSpan = 6.2;
    const wing = createRoundedWingMesh(6.2, 1.95, 0.16, 0.65, matPrimary);
    wing.position.set(0, 0.02, -0.15);
    root.add(wing);

    // Glowing cyan stealth trim strips
    const neonMat = new THREE.MeshBasicMaterial({ color: isEnemy ? 0xff4d6d : 0x7dd3fc });
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.16), neonMat);
      strip.position.set(side * 1.65, 0.14, 0.2);
      strip.rotation.y = side * -0.25;
      root.add(strip);
    }
  }

  // Wingtip navigation lights (Red left, Green right)
  const navLeft = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 })
  );
  navLeft.position.set(-wingSpan * 0.5, 0.05, 0.1);
  root.add(navLeft);

  const navRight = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x34c759 })
  );
  navRight.position.set(wingSpan * 0.5, 0.05, 0.1);
  root.add(navRight);

  // 4. Cute rounded tail stabilizers
  const hTail = createRoundedWingMesh(2.5, 0.72, 0.12, 0.18, matSecondary);
  hTail.position.set(0, 0.16, 2.05);
  root.add(hTail);

  const buildVTail = (xPos: number, tiltZ: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.85, 0);
    shape.quadraticCurveTo(0.95, 1.25, 0.35, 1.32);
    shape.lineTo(-0.25, 0.2);
    shape.closePath();
    const vGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelSize: 0.04,
      bevelThickness: 0.04,
      bevelSegments: 2,
    });
    vGeo.rotateY(Math.PI / 2);
    const vTail = new THREE.Mesh(vGeo, matAccent);
    vTail.position.set(xPos, 0.25, 2.45);
    vTail.rotation.z = tiltZ;
    root.add(vTail);
  };

  if (spec.wingStyle === 'stealth' || spec.wingStyle === 'delta' || spec.wingStyle === 'swing') {
    buildVTail(-0.62, 0.28);
    buildVTail(0.5, -0.28);
  } else if (spec.wingStyle !== 'flyingwing') {
    buildVTail(-0.06, 0);
  }

  // 5. Propeller or Jet Afterburner
  let propeller: THREE.Object3D | undefined;
  const afterburners: THREE.Mesh[] = [];

  if (spec.aircraftClass === 'prop') {
    const propGroup = new THREE.Group();
    propGroup.position.set(0, 0, -2.42);

    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 14), matAccent);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -0.15;
    propGroup.add(spinner);

    const bladeMat = makeCuteMat(0x78350f, 0.4, 0.1);
    const tipMat = makeCuteMat(0xfacc15, 0.3, 0.1);
    const bladeCount = spec.wingStyle === 'straight' ? 3 : 2;
    for (let i = 0; i < bladeCount; i++) {
      const holder = new THREE.Group();
      holder.rotation.z = (i / bladeCount) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.95, 4, 8), bladeMat);
      blade.position.y = 0.56;
      holder.add(blade);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 6), tipMat);
      tip.position.y = 1.05;
      holder.add(tip);
      propGroup.add(holder);
    }

    // Soft translucent motion disc for prop blur feel
    const blurDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.12, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
      })
    );
    propGroup.add(blurDisc);

    root.add(propGroup);
    propeller = propGroup;
  } else {
    const outerFlameColor =
      spec.wingStyle === 'stealth' || spec.wingStyle === 'flyingwing' ? 0x38bdf8 : 0xff7b00;
    const innerFlameColor =
      spec.wingStyle === 'stealth' || spec.wingStyle === 'flyingwing' ? 0xe0f2fe : 0xfef08a;

    const nozzleOffsets =
      spec.wingStyle === 'stealth' ||
      spec.wingStyle === 'delta' ||
      spec.wingStyle === 'swing' ||
      spec.wingStyle === 'flyingwing'
        ? [-0.36, 0.36]
        : [0];

    for (const nx of nozzleOffsets) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.52, 12), matDark);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(nx, 0.02, 2.45);
      root.add(nozzle);

      const flameGroup = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 1.35, 10),
        new THREE.MeshBasicMaterial({
          color: outerFlameColor,
          transparent: true,
          opacity: 0.85,
        })
      );
      flameGroup.rotation.x = Math.PI / 2;
      flameGroup.position.set(nx, 0.02, 3.25);

      const coreFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.85, 8),
        new THREE.MeshBasicMaterial({
          color: innerFlameColor,
          transparent: true,
          opacity: 0.95,
        })
      );
      coreFlame.position.y = -0.15;
      flameGroup.add(coreFlame);

      root.add(flameGroup);
      afterburners.push(flameGroup);
    }
  }

  return {
    root,
    propeller,
    afterburners,
    swingWings,
    wingtipLeft: new THREE.Vector3(-wingSpan * 0.5, 0, 0.1),
    wingtipRight: new THREE.Vector3(wingSpan * 0.5, 0, 0.1),
  };
}

export interface BossMeshBundle {
  root: THREE.Group;
  rotors: THREE.Object3D[];
  coreMesh: THREE.Mesh;
  turretMeshes: THREE.Mesh[];
  turretLocalOffsets: THREE.Vector3[];
}

export function createSkyFortressBoss(): BossMeshBundle {
  const root = new THREE.Group();
  const rotors: THREE.Object3D[] = [];
  const turretMeshes: THREE.Mesh[] = [];
  const turretLocalOffsets: THREE.Vector3[] = [];

  const hullMat = makeCuteMat(0x334155, 0.38, 0.22);
  const armorMat = makeCuteMat(0xef4444, 0.34, 0.16);
  const goldMat = makeCuteMat(0xf59e0b, 0.26, 0.35);
  const creamMat = makeCuteMat(0xfef3c7, 0.4, 0.08);
  const darkMat = makeCuteMat(0x0f172a, 0.55, 0.2);

  // Chubby rounded airship-battleship hull
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(11, 18, 10, 18), hullMat);
  body.rotation.x = Math.PI / 2;
  body.scale.set(1.15, 0.72, 1);
  root.add(body);

  // Golden armor trim ring around hull
  const belt = new THREE.Mesh(new THREE.TorusGeometry(11.8, 0.9, 10, 28), goldMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 1.48, 1);
  root.add(belt);

  // Cute glowing portholes along sides
  const portMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (const side of [-1, 1]) {
    for (let z = -10; z <= 10; z += 5) {
      const port = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), portMat);
      port.position.set(side * 11.8, 1.2, z);
      root.add(port);
    }
  }

  // Cute rounded command bridge + visor + flag
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(5.2, 5.5, 8, 14), armorMat);
  bridge.rotation.x = Math.PI / 2;
  bridge.position.set(0, 7.6, -2);
  root.add(bridge);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  visor.scale.set(1.1, 0.65, 0.6);
  visor.position.set(0, 8.2, -7.8);
  root.add(visor);

  // Cute red boss flag on mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 7, 8), goldMat);
  mast.position.set(0, 14.5, -2);
  root.add(mast);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, 5.4), armorMat);
  flag.position.set(0, 16.4, 0.8);
  root.add(flag);

  // Rounded side rotor wings
  for (const side of [-1, 1]) {
    const wing = createRoundedWingMesh(22, 12, 1.6, 0, armorMat);
    wing.position.set(side * 19, 0.8, 1.5);
    root.add(wing);
  }

  // 4 Giant Cute Helicarrier Rotors
  const rotorPositions: [number, number, number][] = [
    [-24, 3.2, -3.5],
    [24, 3.2, -3.5],
    [-24, 3.2, 7.5],
    [24, 3.2, 7.5],
  ];
  for (const [rx, ry, rz] of rotorPositions) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.0, 0.72, 10, 20), creamMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(rx, ry - 0.5, rz);
    root.add(ring);

    const rotor = new THREE.Group();
    rotor.position.set(rx, ry, rz);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 10), goldMat);
    const b1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 8.2, 4, 8), goldMat);
    b1.rotation.z = Math.PI / 2;
    const b2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 8.2, 4, 8), goldMat);
    b2.rotation.x = Math.PI / 2;
    rotor.add(hub, b1, b2);
    root.add(rotor);
    rotors.push(rotor);
  }

  // Glowing Crystal Energy Core with orbiting ring
  const coreMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(4.4, 1),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  coreMesh.position.set(0, -1.2, -19.5);
  const coreHalo = new THREE.Mesh(
    new THREE.TorusGeometry(5.6, 0.4, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  coreMesh.add(coreHalo);
  root.add(coreMesh);

  // 4 Cute Dome Defense Turrets with twin stubby cannons
  const turretCoords: [number, number, number][] = [
    [-13.5, 4.0, -5],
    [13.5, 4.0, -5],
    [-12, 4.0, 10],
    [12, 4.0, 10],
  ];
  for (const [tx, ty, tz] of turretCoords) {
    const turret = new THREE.Mesh(new THREE.SphereGeometry(2.7, 14, 12), goldMat);
    turret.position.set(tx, ty, tz);
    for (const bx of [-0.75, 0.75]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 4.2, 10), darkMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(bx, 0.45, -2.5);
      turret.add(barrel);
    }
    root.add(turret);
    turretMeshes.push(turret);
    turretLocalOffsets.push(new THREE.Vector3(tx, ty, tz));
  }

  return { root, rotors, coreMesh, turretMeshes, turretLocalOffsets };
}

export function createPickupMesh(type: 'repair' | 'homing' | 'triple' | 'boost'): THREE.Group {
  const group = new THREE.Group();
  const colorMap = {
    repair: 0x22c55e,
    homing: 0xf97316,
    triple: 0xa855f7,
    boost: 0x38bdf8,
  };
  const color = colorMap[type];

  const outer = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.7, 1),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    })
  );
  group.add(outer);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(3.8, 0.28, 10, 22),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })
  );
  group.add(ring);

  return group;
}

export function createAirMineMesh(): THREE.Group {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.1, 1),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    })
  );
  group.add(core);

  const spikeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const dirs: [number, number, number][] = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  ];
  for (const [dx, dy, dz] of dirs) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.4, 6), spikeMat);
    spike.position.set(dx * 2.4, dy * 2.4, dz * 2.4);
    spike.lookAt(dx * 5, dy * 5, dz * 5);
    spike.rotateX(Math.PI / 2);
    group.add(spike);
  }
  return group;
}
