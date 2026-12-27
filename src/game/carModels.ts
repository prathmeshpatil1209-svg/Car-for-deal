import * as THREE from "three";
import { CAR_SPECS, type CarModelId, type PaintFinish } from "./dealership";

export interface CarRig {
  root: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshPhysicalMaterial;
  tailMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  rotorMat: THREE.MeshStandardMaterial;
  wheels: THREE.Group[];
  frontPivots: THREE.Group[];
  headlightBeamLeft?: THREE.Mesh;
  headlightBeamRight?: THREE.Mesh;
  applyAppearance: (color: string, finish: PaintFinish, rimColor: string, cleanliness: number) => void;
  setLights: (headPower: number, braking: boolean, brakeHeat: number) => void;
  dispose: () => void;
}

interface ProfileDef {
  // Side profile points in (z, y) going counterclockwise starting from rear bottom -> front bottom -> nose -> hood -> roof -> rear deck -> back
  bodyPts: Array<[number, number]>;
  cabinPts: Array<[number, number]>;
  roofZ0: number;
  roofZ1: number;
  roofY: number;
  hoodY: number;
  rearDeckY: number;
  noseZ: number;
  tailZ: number;
  noseY: number;
  tailY: number;
  bodyHalfW: number;
  cabinHalfW: number;
  bevel: number;
}

function getProfileDef(modelId: CarModelId): ProfileDef {
  if (modelId === "apex") {
    // Low wide exotic mid-engine hypercar (wedge nose, swoopy cab-forward roof, muscular rear haunch)
    return {
      bodyPts: [
        [-2.24, 0.24], [-1.85, 0.20], [1.95, 0.20], [2.28, 0.26],
        [2.24, 0.44], [1.92, 0.62], [1.38, 0.74], [0.85, 0.80],
        [-0.35, 0.85], [-1.20, 0.94], [-1.88, 0.93], [-2.22, 0.82],
        [-2.28, 0.50],
      ],
      cabinPts: [
        [-1.32, 0.86], [1.14, 0.76], [0.36, 1.15], [-0.46, 1.16], [-1.18, 0.96],
      ],
      roofZ0: -0.44,
      roofZ1: 0.32,
      roofY: 1.165,
      hoodY: 0.69,
      rearDeckY: 0.94,
      noseZ: 2.28,
      tailZ: -2.28,
      noseY: 0.44,
      tailY: 0.74,
      bodyHalfW: 0.89,
      cabinHalfW: 0.69,
      bevel: 0.13,
    };
  }
  if (modelId === "monarch") {
    // Tall luxury performance SUV
    return {
      bodyPts: [
        [-2.36, 0.32], [2.28, 0.32], [2.42, 0.42], [2.38, 0.90],
        [2.16, 1.06], [1.35, 1.16], [0.80, 1.18], [-2.18, 1.18],
        [-2.38, 1.04], [-2.40, 0.56],
      ],
      cabinPts: [
        [-2.14, 1.14], [1.22, 1.12], [0.58, 1.70], [-1.96, 1.70], [-2.18, 1.38],
      ],
      roofZ0: -1.94,
      roofZ1: 0.56,
      roofY: 1.71,
      hoodY: 1.10,
      rearDeckY: 1.18,
      noseZ: 2.40,
      tailZ: -2.40,
      noseY: 0.78,
      tailY: 0.96,
      bodyHalfW: 0.90,
      cabinHalfW: 0.78,
      bevel: 0.12,
    };
  }
  if (modelId === "brawler") {
    // Widebody American muscle fastback
    return {
      bodyPts: [
        [-2.32, 0.25], [2.26, 0.25], [2.38, 0.36], [2.34, 0.70],
        [2.12, 0.84], [1.35, 0.92], [-1.72, 0.96], [-2.26, 0.94],
        [-2.36, 0.74], [-2.36, 0.44],
      ],
      cabinPts: [
        [-1.62, 0.92], [0.96, 0.90], [0.30, 1.31], [-0.62, 1.32], [-1.52, 1.00],
      ],
      roofZ0: -0.60,
      roofZ1: 0.28,
      roofY: 1.325,
      hoodY: 0.90,
      rearDeckY: 0.96,
      noseZ: 2.38,
      tailZ: -2.36,
      noseY: 0.60,
      tailY: 0.78,
      bodyHalfW: 0.90,
      cabinHalfW: 0.73,
      bevel: 0.12,
    };
  }
  if (modelId === "zenith") {
    // Compact JDM street tuner coupe
    return {
      bodyPts: [
        [-2.18, 0.23], [2.10, 0.23], [2.22, 0.34], [2.16, 0.54],
        [1.86, 0.68], [1.22, 0.80], [-1.55, 0.90], [-2.12, 0.88],
        [-2.20, 0.66], [-2.20, 0.42],
      ],
      cabinPts: [
        [-1.44, 0.86], [1.02, 0.78], [0.30, 1.24], [-0.52, 1.25], [-1.36, 0.94],
      ],
      roofZ0: -0.50,
      roofZ1: 0.28,
      roofY: 1.255,
      hoodY: 0.76,
      rearDeckY: 0.90,
      noseZ: 2.22,
      tailZ: -2.20,
      noseY: 0.48,
      tailY: 0.74,
      bodyHalfW: 0.86,
      cabinHalfW: 0.69,
      bevel: 0.12,
    };
  }
  // Veloce GT (sleek luxury European Grand Tourer)
  return {
    bodyPts: [
      [-2.24, 0.23], [2.16, 0.23], [2.30, 0.34], [2.22, 0.54],
      [1.88, 0.69], [1.25, 0.81], [-0.20, 0.86], [-1.58, 0.92],
      [-2.16, 0.88], [-2.28, 0.64], [-2.28, 0.42],
    ],
    cabinPts: [
      [-1.50, 0.88], [1.06, 0.79], [0.32, 1.25], [-0.54, 1.26], [-1.38, 0.96],
    ],
    roofZ0: -0.52,
    roofZ1: 0.30,
    roofY: 1.265,
    hoodY: 0.76,
    rearDeckY: 0.92,
    noseZ: 2.30,
    tailZ: -2.28,
    noseY: 0.48,
    tailY: 0.74,
    bodyHalfW: 0.87,
    cabinHalfW: 0.70,
    bevel: 0.13,
  };
}

// Extrude a (z, y) side silhouette along X so the front faces +Z, rear faces -Z, top faces +Y.
// Three.js ExtrudeGeometry guarantees watertight outward-facing smooth normals!
function extrudeSideProfile(
  pts: Array<[number, number]>,
  halfWidth: number,
  bevelSize: number,
  bevelThickness: number,
  curveSegments = 10,
  archCutouts?: Array<{ z: number; r: number }>,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Map shape.x = -z so after rotateY(+Math.PI/2), local X becomes +Z!
  // Check: rotateY(+90deg): (x, y, z_local) -> (z_local, y, -x)
  // So if shape.x = -worldZ, then after rotateY(+90deg), worldZ = -shape.x = worldZ!
  // And shape extrudes along local Z from -halfWidth..+halfWidth -> becomes world X!
  shape.moveTo(-pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(-pts[i][0], pts[i][1]);
  }
  shape.closePath();

  // Optional circular wheel arch cutout holes punched right into the side silhouette
  if (archCutouts) {
    for (const ac of archCutouts) {
      const hole = new THREE.Path();
      hole.absarc(-ac.z, ac.r * 0.92, ac.r, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  }

  const extrudeDepth = Math.max(0.2, (halfWidth - bevelThickness) * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: bevelSize > 0.001,
    bevelThickness,
    bevelSize,
    bevelSegments: 5,
    curveSegments,
  });
  // Center extrusion depth around 0 before rotating so body is symmetrical left/right
  geo.translate(0, 0, -extrudeDepth * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Smoothly sculpt gentle side curvature along the car's width? Better: use sculpted wheel-arch flares directly around wheels!
function buildFenderFlare(radius: number, width: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.TorusGeometry(radius + 0.045, 0.068, 12, 28, Math.PI * 1.12);
  geo.rotateZ(-0.06 * Math.PI);
  geo.rotateY(Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(width, 1.0, 1.06);
  return m;
}

function makeWheelGroup(
  radius: number,
  width: number,
  rimMat: THREE.MeshPhysicalMaterial,
  tireMat: THREE.MeshStandardMaterial,
  barrelMat: THREE.MeshStandardMaterial,
  rotorMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshPhysicalMaterial,
  isRightSide: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const sign = isRightSide ? 1 : -1;

  // Rounded tire carcass
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28, 1, false);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  g.add(tire);

  // Sidewall shoulder torus for soft realistic rubber edge
  const swGeo = new THREE.TorusGeometry(radius - 0.048, 0.05, 8, 28);
  swGeo.rotateY(Math.PI / 2);
  const swOuter = new THREE.Mesh(swGeo, tireMat);
  swOuter.position.x = sign * (width * 0.41);
  g.add(swOuter);

  // Recessed dark inner wheel barrel (kept behind spokes & brake rotor!)
  const rimR = radius * 0.69;
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.70, 24);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, barrelMat);
  g.add(barrel);

  // Metallic deep-dish rim lip ring
  const lipGeo = new THREE.TorusGeometry(rimR - 0.008, 0.024, 10, 28);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.x = sign * (width * 0.49);
  g.add(lip);

  // Center hub nut
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.28, 0.06, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = sign * (width * 0.45);
  g.add(hub);

  // 5 Twin-Spoke forged star blades
  const spokeGeo = new THREE.BoxGeometry(0.036, rimR * 0.92, 0.042);
  for (let i = 0; i < 5; i++) {
    const baseAngle = (i / 5) * Math.PI * 2;
    for (const spread of [-0.14, 0.14]) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      const a = baseAngle + spread;
      sp.position.set(sign * (width * 0.46), Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46);
      sp.rotation.x = a;
      g.add(sp);
    }
  }

  // Drilled carbon-ceramic brake disc
  const discGeo = new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.03, 24);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, rotorMat);
  disc.position.x = sign * (width * 0.36);
  g.add(disc);

  // Racing brake caliper
  const calGeo = new THREE.BoxGeometry(0.072, rimR * 0.46, rimR * 0.24);
  const cal = new THREE.Mesh(calGeo, caliperMat);
  cal.position.set(sign * (width * 0.39), rimR * 0.34, -rimR * 0.40);
  g.add(cal);

  return g;
}

export function buildCarRig(
  modelId: CarModelId,
  color: string,
  finish: PaintFinish,
  rimColor: string,
  cleanliness: number,
  shadowTex: THREE.CanvasTexture,
  brakeTex: THREE.CanvasTexture,
  withHeadlightBeams = true,
): CarRig {
  const spec = CAR_SPECS[modelId];
  const pr = getProfileDef(modelId);
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  // HIGH-GLOSS CLEARCOAT AUTOMOTIVE PAINT
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: 0.84,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    reflectivity: 1.0,
    envMapIntensity: 1.75,
  });
  // Dark mirror-tinted automotive glass (solid, opaque-looking reflection with subtle depth!)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#0b1220"),
    metalness: 0.35,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.9,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#141922"),
    metalness: 0.32,
    roughness: 0.38,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#e8edf5"),
    metalness: 1.0,
    roughness: 0.07,
    envMapIntensity: 1.9,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(rimColor),
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 0.85,
    envMapIntensity: 1.7,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#14161c"),
    roughness: 0.86,
    metalness: 0.06,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#090c12"),
    roughness: 0.65,
    metalness: 0.5,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#94a3b8"),
    map: brakeTex,
    metalness: 0.88,
    roughness: 0.34,
    emissive: new THREE.Color("#ff4a00"),
    emissiveIntensity: 0,
  });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#e11d2a"),
    metalness: 0.4,
    roughness: 0.22,
    clearcoat: 0.9,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#fffcf2"),
    emissive: new THREE.Color("#fff6dc"),
    emissiveIntensity: 2.2,
    roughness: 0.08,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#ff1f29"),
    emissive: new THREE.Color("#ff1522"),
    emissiveIntensity: 1.8,
    roughness: 0.1,
  });
  const plateMat = new THREE.MeshStandardMaterial({ color: "#f1f5f9", roughness: 0.4 });
  mats.push(
    bodyMat, glassMat, carbonMat, chromeMat, rimMat, tireMat,
    barrelMat, rotorMat, caliperMat, headMat, tailMat, plateMat,
  );

  // 1. Solid Watertight Beveled Main Body Shell (100% outward-facing normals!)
  // Width slightly narrower than outer tires so flared arches wrap gracefully OVER the wheels!
  const mainBodyHalfW = Math.min(pr.bodyHalfW, spec.trackHalf - 0.13);
  const bodyGeo = extrudeSideProfile(pr.bodyPts, mainBodyHalfW, 0.06, pr.bevel, 10);
  geos.push(bodyGeo);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // 2. Sculpted Widebody Side Shoulder / Fender Haunches bridging between the axles
  const waistLen = spec.wheelBaseHalf * 1.18;
  const waistGeo = new THREE.BoxGeometry(spec.width * 0.96, modelId === "monarch" ? 0.56 : 0.36, waistLen);
  const waistMesh = new THREE.Mesh(waistGeo, bodyMat);
  waistMesh.position.set(0, modelId === "monarch" ? 0.78 : 0.53, 0);
  waistMesh.castShadow = true;
  waistMesh.receiveShadow = true;
  root.add(waistMesh);
  geos.push(waistGeo);

  // 3. Sculpted Dark-Tinted Greenhouse Glass Canopy + Gloss Painted Roof Panel + Flush A/C Pillars
  const cabinGeo = extrudeSideProfile(pr.cabinPts, pr.cabinHalfW, 0.035, 0.08, 8);
  geos.push(cabinGeo);
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.castShadow = true;
  root.add(cabinMesh);

  const roofLen = pr.roofZ1 - pr.roofZ0;
  const roofGeo = new THREE.BoxGeometry(pr.cabinHalfW * 1.88, 0.06, roofLen);
  const roofMesh = new THREE.Mesh(roofGeo, bodyMat);
  roofMesh.position.set(0, pr.roofY + 0.015, (pr.roofZ0 + pr.roofZ1) * 0.5);
  roofMesh.castShadow = true;
  root.add(roofMesh);
  geos.push(roofGeo);

  // Sleek shark-fin roof antenna
  const finGeo = new THREE.ConeGeometry(0.038, 0.14, 4);
  const fin = new THREE.Mesh(finGeo, carbonMat);
  fin.position.set(0, pr.roofY + 0.08, pr.roofZ0 + 0.22);
  fin.rotation.x = -0.32;
  root.add(fin);
  geos.push(finGeo);

  // Gloss B-pillars separating front and rear side glass
  const bPillarGeo = new THREE.BoxGeometry(pr.cabinHalfW * 2.02, (pr.roofY - pr.hoodY) * 0.72, 0.09);
  const bPillar = new THREE.Mesh(bPillarGeo, carbonMat);
  bPillar.position.set(0, (pr.roofY + pr.hoodY) * 0.52, -0.14);
  root.add(bPillar);
  geos.push(bPillarGeo);

  // 4. Sculpted Fender Arch Flares & Deep Dark Wheel Wells around every wheel
  const archWellGeo = new THREE.CylinderGeometry(spec.wheelRadius + 0.055, spec.wheelRadius + 0.055, 0.34, 20);
  archWellGeo.rotateZ(Math.PI / 2);
  geos.push(archWellGeo);

  const flareGeo = new THREE.TorusGeometry(spec.wheelRadius + 0.055, 0.068, 12, 24, Math.PI * 1.06);
  flareGeo.rotateZ(-0.03 * Math.PI);
  flareGeo.rotateY(Math.PI / 2);
  geos.push(flareGeo);

  const wCoords: Array<[number, number, boolean]> = [
    [spec.trackHalf, spec.wheelBaseHalf, true],
    [-spec.trackHalf, spec.wheelBaseHalf, true],
    [spec.trackHalf, -spec.wheelBaseHalf, false],
    [-spec.trackHalf, -spec.wheelBaseHalf, false],
  ];
  for (const [wx, wz] of wCoords) {
    const well = new THREE.Mesh(archWellGeo, barrelMat);
    well.position.set(wx > 0 ? wx - 0.14 : wx + 0.14, spec.wheelRadius + 0.02, wz);
    root.add(well);

    const flare = new THREE.Mesh(flareGeo, bodyMat);
    flare.position.set(wx > 0 ? wx + 0.01 : wx - 0.01, spec.wheelRadius + 0.02, wz);
    flare.scale.set(1.25, 1.0, 1.06);
    flare.castShadow = true;
    root.add(flare);
  }

  // Subtle unused helper suppression check: buildFenderFlare kept inline above for geometry disposal
  void buildFenderFlare;

  // 5. Carbon Front Splitter, Side Skirts, Rear Diffuser & Quad Chrome Exhausts
  const splitterGeo = new THREE.BoxGeometry(spec.width * 0.94, 0.055, 0.34);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, modelId === "monarch" ? 0.30 : 0.21, pr.noseZ - 0.02);
  splitter.castShadow = true;
  root.add(splitter);
  geos.push(splitterGeo);

  const skirtGeo = new THREE.BoxGeometry(0.14, 0.08, spec.wheelBaseHalf * 1.32);
  geos.push(skirtGeo);
  for (const s of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(s * (spec.width * 0.46), modelId === "monarch" ? 0.32 : 0.23, 0);
    root.add(skirt);
  }

  const diffGeo = new THREE.BoxGeometry(spec.width * 0.88, 0.18, 0.26);
  const diff = new THREE.Mesh(diffGeo, carbonMat);
  diff.position.set(0, modelId === "monarch" ? 0.38 : 0.29, pr.tailZ + 0.04);
  root.add(diff);
  geos.push(diffGeo);

  // Quad Chrome Exhaust Tips
  const exGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.20, 16);
  exGeo.rotateX(Math.PI / 2);
  geos.push(exGeo);
  for (const ex of [-0.52, -0.37, 0.37, 0.52]) {
    const tip = new THREE.Mesh(exGeo, chromeMat);
    tip.position.set(ex, modelId === "monarch" ? 0.38 : 0.30, pr.tailZ - 0.05);
    root.add(tip);
  }

  // Front Bumper Grille / Intake
  const grilleGeo = new THREE.BoxGeometry(spec.width * 0.56, modelId === "monarch" ? 0.32 : 0.18, 0.12);
  const grille = new THREE.Mesh(grilleGeo, modelId === "monarch" ? chromeMat : carbonMat);
  grille.position.set(0, modelId === "monarch" ? 0.62 : 0.36, pr.noseZ + 0.01);
  root.add(grille);
  geos.push(grilleGeo);

  // Lower Side Intake Vents (behind front wheel arch!)
  const ventGeo = new THREE.BoxGeometry(0.08, 0.18, 0.42);
  geos.push(ventGeo);
  for (const s of [-1, 1]) {
    const vent = new THREE.Mesh(ventGeo, carbonMat);
    vent.position.set(s * (spec.width * 0.46), modelId === "monarch" ? 0.72 : 0.48, 0.52);
    root.add(vent);
  }

  // 6. Wing Mirrors on Stalks
  const mirCapGeo = new THREE.BoxGeometry(0.22, 0.09, 0.15);
  const mirStalkGeo = new THREE.BoxGeometry(0.11, 0.05, 0.06);
  geos.push(mirCapGeo, mirStalkGeo);
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(mirCapGeo, bodyMat);
    cap.position.set(s * (pr.cabinHalfW + 0.18), pr.hoodY + 0.14, 0.56);
    const stalk = new THREE.Mesh(mirStalkGeo, carbonMat);
    stalk.position.set(s * (pr.cabinHalfW + 0.08), pr.hoodY + 0.10, 0.56);
    root.add(cap, stalk);
  }

  // 7. Model-Specific Iconic Silhouette Details
  if (modelId === "apex" || modelId === "zenith") {
    const wingY = pr.rearDeckY + (modelId === "apex" ? 0.28 : 0.24);
    const bladeGeo = new THREE.BoxGeometry(spec.width * 0.94, 0.048, 0.32);
    const blade = new THREE.Mesh(bladeGeo, carbonMat);
    blade.position.set(0, wingY, pr.tailZ + 0.20);
    blade.rotation.x = 0.1;
    blade.castShadow = true;
    root.add(blade);
    geos.push(bladeGeo);

    const endGeo = new THREE.BoxGeometry(0.036, 0.20, 0.38);
    const strutGeo = new THREE.BoxGeometry(0.055, wingY - pr.rearDeckY + 0.06, 0.16);
    geos.push(endGeo, strutGeo);
    for (const s of [-1, 1]) {
      const end = new THREE.Mesh(endGeo, bodyMat);
      end.position.set(s * (spec.width * 0.47), wingY - 0.02, pr.tailZ + 0.20);
      const strut = new THREE.Mesh(strutGeo, carbonMat);
      strut.position.set(s * 0.52, pr.rearDeckY + (wingY - pr.rearDeckY) * 0.46, pr.tailZ + 0.26);
      root.add(end, strut);
    }
  } else if (modelId === "brawler") {
    const scoopGeo = new THREE.BoxGeometry(0.56, 0.10, 0.92);
    const scoop = new THREE.Mesh(scoopGeo, carbonMat);
    scoop.position.set(0, pr.hoodY + 0.04, 1.15);
    root.add(scoop);
    const duckGeo = new THREE.BoxGeometry(spec.width * 0.86, 0.11, 0.22);
    const duck = new THREE.Mesh(duckGeo, bodyMat);
    duck.position.set(0, pr.rearDeckY + 0.05, pr.tailZ + 0.14);
    duck.rotation.x = -0.35;
    root.add(duck);
    geos.push(scoopGeo, duckGeo);
  } else if (modelId === "monarch") {
    const railGeo = new THREE.BoxGeometry(0.055, 0.06, 2.30);
    geos.push(railGeo);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, chromeMat);
      rail.position.set(s * 0.66, pr.roofY + 0.06, -0.70);
      root.add(rail);
    }
  } else {
    // Veloce GT sleek carbon rear lip spoiler
    const lipGeo = new THREE.BoxGeometry(spec.width * 0.78, 0.055, 0.16);
    const lip = new THREE.Mesh(lipGeo, carbonMat);
    lip.position.set(0, pr.rearDeckY + 0.02, pr.tailZ + 0.14);
    root.add(lip);
    geos.push(lipGeo);
  }

  // 8. Recessed Flush LED Blade Headlights & Full-Width Crimson Taillight Bar
  const hlGeo = new THREE.BoxGeometry(0.42, 0.068, 0.16);
  const hlHouseGeo = new THREE.BoxGeometry(0.48, 0.105, 0.18);
  geos.push(hlGeo, hlHouseGeo);
  for (const s of [-1, 1]) {
    const house = new THREE.Mesh(hlHouseGeo, carbonMat);
    house.position.set(s * (spec.width * 0.31), pr.noseY + 0.06, pr.noseZ - 0.12);
    house.rotation.y = s * -0.18;
    const hl = new THREE.Mesh(hlGeo, headMat);
    hl.position.set(s * (spec.width * 0.31), pr.noseY + 0.06, pr.noseZ - 0.08);
    hl.rotation.y = s * -0.18;
    root.add(house, hl);
  }

  // Dark rear fascia housing behind taillight bar + crisp LED lightbar
  const fasciaGeo = new THREE.BoxGeometry(spec.width * 0.86, 0.18, 0.12);
  const fascia = new THREE.Mesh(fasciaGeo, carbonMat);
  fascia.position.set(0, pr.tailY - 0.02, pr.tailZ - 0.055);
  root.add(fascia);
  geos.push(fasciaGeo);

  const tlGeo = new THREE.BoxGeometry(spec.width * 0.80, 0.062, 0.09);
  const tl = new THREE.Mesh(tlGeo, tailMat);
  tl.position.set(0, pr.tailY, pr.tailZ - 0.09);
  root.add(tl);
  geos.push(tlGeo);

  // Rear License Plate (cleanly clear of rear bevel!)
  const plateGeo = new THREE.BoxGeometry(0.48, 0.14, 0.04);
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(0, pr.tailY - 0.22, pr.tailZ - 0.09);
  root.add(plate);
  geos.push(plateGeo);

  // 9. Soft Grounded Contact Shadow Disc
  const shGeo = new THREE.PlaneGeometry(spec.width * 1.42, spec.length * 1.24);
  shGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shMesh = new THREE.Mesh(shGeo, shMat);
  shMesh.position.y = 0.025;
  root.add(shMesh);
  geos.push(shGeo);
  mats.push(shMat);

  // 10. Optional Projected Headlight Ground Glow Cones (dusk & storm)
  let headlightBeamLeft: THREE.Mesh | undefined;
  let headlightBeamRight: THREE.Mesh | undefined;
  if (withHeadlightBeams) {
    const beamGeo = new THREE.PlaneGeometry(2.6, 15.5);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#fff3cf"),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    headlightBeamLeft = new THREE.Mesh(beamGeo, beamMat);
    headlightBeamRight = new THREE.Mesh(beamGeo, beamMat);
    headlightBeamLeft.position.set(-0.68, 0.05, pr.noseZ + 8.0);
    headlightBeamRight.position.set(0.68, 0.05, pr.noseZ + 8.0);
    root.add(headlightBeamLeft, headlightBeamRight);
    geos.push(beamGeo);
    mats.push(beamMat);
  }

  // 11. 4 Detailed Forged Twin-Spoke Articulated Wheels (cleanly tucked into arches!)
  const wheels: THREE.Group[] = [];
  const frontPivots: THREE.Group[] = [];
  for (const [wx, wz, isFront] of wCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, spec.wheelRadius, wz);
    const wg = makeWheelGroup(
      spec.wheelRadius,
      0.27,
      rimMat,
      tireMat,
      barrelMat,
      rotorMat,
      caliperMat,
      wx > 0,
    );
    pivot.add(wg);
    root.add(pivot);
    wheels.push(wg);
    if (isFront) frontPivots.push(pivot);
  }

  function applyAppearance(nextColor: string, nextFinish: PaintFinish, nextRim: string, nextClean: number): void {
    const dirt = Math.max(0, (100 - nextClean) / 100);
    const col = new THREE.Color(nextColor);
    if (dirt > 0.05) {
      col.lerp(new THREE.Color("#574b3e"), dirt * 0.28);
    }
    bodyMat.color.copy(col);

    if (nextFinish === "chrome") {
      bodyMat.metalness = 1.0;
      bodyMat.roughness = 0.05 + dirt * 0.22;
      bodyMat.clearcoat = 1.0;
      bodyMat.clearcoatRoughness = 0.025 + dirt * 0.25;
      bodyMat.envMapIntensity = 2.1;
    } else if (nextFinish === "pearl") {
      bodyMat.metalness = 0.78;
      bodyMat.roughness = 0.16 + dirt * 0.26;
      bodyMat.clearcoat = 1.0;
      bodyMat.clearcoatRoughness = 0.035 + dirt * 0.24;
      bodyMat.iridescence = 0.85;
      bodyMat.iridescenceIOR = 1.35;
      bodyMat.envMapIntensity = 1.85;
    } else if (nextFinish === "metallic") {
      bodyMat.metalness = 0.86;
      bodyMat.roughness = 0.15 + dirt * 0.28;
      bodyMat.clearcoat = 1.0;
      bodyMat.clearcoatRoughness = 0.04 + dirt * 0.24;
      bodyMat.iridescence = 0.0;
      bodyMat.envMapIntensity = 1.75;
    } else if (nextFinish === "gloss") {
      bodyMat.metalness = 0.24;
      bodyMat.roughness = 0.12 + dirt * 0.28;
      bodyMat.clearcoat = 1.0;
      bodyMat.clearcoatRoughness = 0.025 + dirt * 0.24;
      bodyMat.iridescence = 0.0;
      bodyMat.envMapIntensity = 1.65;
    } else {
      bodyMat.metalness = 0.62;
      bodyMat.roughness = 0.36 + dirt * 0.22;
      bodyMat.clearcoat = 0.35;
      bodyMat.clearcoatRoughness = 0.28;
      bodyMat.iridescence = 0.0;
      bodyMat.envMapIntensity = 1.25;
    }
    bodyMat.needsUpdate = true;
    rimMat.color.set(nextRim);
  }

  function setLights(headPower: number, braking: boolean, brakeHeat: number): void {
    headMat.emissiveIntensity = 1.4 + headPower * 2.4;
    tailMat.emissiveIntensity = braking ? 4.8 : 1.5 + headPower * 1.1;
    rotorMat.emissiveIntensity = brakeHeat * 2.4;
    if (headlightBeamLeft && headlightBeamRight) {
      (headlightBeamLeft.material as THREE.MeshBasicMaterial).opacity = Math.min(0.16, headPower * 0.075);
    }
  }

  applyAppearance(color, finish, rimColor, cleanliness);

  return {
    root,
    bodyMat,
    rimMat,
    tailMat,
    headMat,
    rotorMat,
    wheels,
    frontPivots,
    headlightBeamLeft,
    headlightBeamRight,
    applyAppearance,
    setLights,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
