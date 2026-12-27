import * as THREE from "three";

export interface TextureBundle {
  asphaltMap: THREE.CanvasTexture;
  asphaltRough: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  showroomFloorMap: THREE.CanvasTexture;
  showroomFloorRough: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  glassTowerMap: THREE.CanvasTexture;
  glassTowerEmissive: THREE.CanvasTexture;
  modernFacadeMap: THREE.CanvasTexture;
  modernFacadeEmissive: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  brakeDiscMap: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  aniso: number,
  repX = 1,
  repY = 1,
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.anisotropy = aniso;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function createProceduralTextures(maxAniso: number): TextureBundle {
  const all: THREE.Texture[] = [];

  // 1. Crisp High-Contrast Asphalt Albedo + Roughness (with subtle wet patches for reflections!) + Bump
  const [aC, aCtx] = makeCanvas(512, 512);
  const [arC, arCtx] = makeCanvas(512, 512);
  const [abC, abCtx] = makeCanvas(512, 512);
  aCtx.fillStyle = "#1d2129";
  aCtx.fillRect(0, 0, 512, 512);
  arCtx.fillStyle = "#7a7a7a";
  arCtx.fillRect(0, 0, 512, 512);
  abCtx.fillStyle = "#808080";
  abCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 34);
    aCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    aCtx.fillRect(x, y, 2, 2);
    const rv = 70 + Math.floor(Math.random() * 110);
    arCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    arCtx.fillRect(x, y, 2, 2);
    const bv = 90 + Math.floor(Math.random() * 80);
    abCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    abCtx.fillRect(x, y, 2, 2);
  }
  // Smooth darker mirror patches (subtle reflective tire-polished sheen & dampness)
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 34 + Math.random() * 68;
    const g = arCtx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, "rgba(24,24,24,0.85)");
    g.addColorStop(1, "rgba(120,120,120,0)");
    arCtx.fillStyle = g;
    arCtx.beginPath();
    arCtx.arc(x, y, r, 0, Math.PI * 2);
    arCtx.fill();
  }
  const asphaltMap = finalizeTex(aC, true, maxAniso, 1, 1);
  const asphaltRough = finalizeTex(arC, false, maxAniso, 1, 1);
  const asphaltBump = finalizeTex(abC, false, maxAniso, 1, 1);
  all.push(asphaltMap, asphaltRough, asphaltBump);

  // 2. Mirror-Polished Dark Slate Marble Showroom Floor (mega luxury reflections!)
  const [sfC, sfCtx] = makeCanvas(512, 512);
  const [sfrC, sfrCtx] = makeCanvas(512, 512);
  sfCtx.fillStyle = "#141923";
  sfCtx.fillRect(0, 0, 512, 512);
  sfrCtx.fillStyle = "#1c1c1c";
  sfrCtx.fillRect(0, 0, 512, 512);
  // Subtle veined luxury marble tiles
  for (let i = 0; i < 24; i++) {
    sfCtx.strokeStyle = `rgba(180,195,220,${0.03 + Math.random() * 0.05})`;
    sfCtx.lineWidth = 1 + Math.random() * 2.5;
    sfCtx.beginPath();
    let mx = Math.random() * 512;
    let my = Math.random() * 512;
    sfCtx.moveTo(mx, my);
    for (let s = 0; s < 5; s++) {
      mx += (Math.random() - 0.5) * 120;
      my += (Math.random() - 0.5) * 120;
      sfCtx.lineTo(mx, my);
    }
    sfCtx.stroke();
  }
  // Crisp tile seam lines
  sfCtx.strokeStyle = "rgba(255,255,255,0.10)";
  sfCtx.lineWidth = 3;
  sfrCtx.strokeStyle = "rgba(180,180,180,0.8)";
  sfrCtx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    sfCtx.beginPath(); sfCtx.moveTo(p, 0); sfCtx.lineTo(p, 512); sfCtx.stroke();
    sfCtx.beginPath(); sfCtx.moveTo(0, p); sfCtx.lineTo(512, p); sfCtx.stroke();
    sfrCtx.beginPath(); sfrCtx.moveTo(p, 0); sfrCtx.lineTo(p, 512); sfrCtx.stroke();
    sfrCtx.beginPath(); sfrCtx.moveTo(0, p); sfrCtx.lineTo(512, p); sfrCtx.stroke();
  }
  const showroomFloorMap = finalizeTex(sfC, true, maxAniso, 6, 4);
  const showroomFloorRough = finalizeTex(sfrC, false, maxAniso, 6, 4);
  all.push(showroomFloorMap, showroomFloorRough);

  // 3. Crisp Concrete Sidewalk Paving
  const [swC, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = "#9da4ae";
  swCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 140 + Math.floor(Math.random() * 35);
    swCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    swCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  swCtx.strokeStyle = "rgba(50,58,70,0.28)";
  swCtx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) {
    swCtx.beginPath(); swCtx.moveTo(p, 0); swCtx.lineTo(p, 256); swCtx.stroke();
    swCtx.beginPath(); swCtx.moveTo(0, p); swCtx.lineTo(256, p); swCtx.stroke();
  }
  const sidewalkMap = finalizeTex(swC, true, maxAniso, 12, 12);
  all.push(sidewalkMap);

  // 4. Glass Skyscraper Curtain Wall (highly reflective blue-tinted glass + warm lit offices!)
  const [gtC, gtCtx] = makeCanvas(512, 512);
  const [gteC, gteCtx] = makeCanvas(512, 512);
  gtCtx.fillStyle = "#162130";
  gtCtx.fillRect(0, 0, 512, 512);
  gteCtx.fillStyle = "#000000";
  gteCtx.fillRect(0, 0, 512, 512);
  const cols = 8;
  const rows = 16;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = Math.random();
      const px = c * cw + 4;
      const py = r * rh + 4;
      const pw = cw - 8;
      const ph = rh - 8;
      if (lit > 0.72) {
        const warm = Math.random() > 0.35;
        gtCtx.fillStyle = warm ? "#c7b999" : "#9ec5e6";
        gteCtx.fillStyle = warm ? "#ffcf86" : "#7dc4ff";
      } else {
        const b = 36 + Math.floor(Math.random() * 28);
        gtCtx.fillStyle = `rgb(${b},${b + 26},${b + 54})`;
        gteCtx.fillStyle = "#050a14";
      }
      gtCtx.fillRect(px, py, pw, ph);
      gteCtx.fillRect(px, py, pw, ph);
    }
  }
  // Brushed aluminum horizontal mullions
  gtCtx.fillStyle = "#293548";
  for (let r = 0; r < rows; r++) gtCtx.fillRect(0, r * rh, 512, 3);
  for (let c = 0; c < cols; c++) gtCtx.fillRect(c * cw, 0, 3, 512);

  const glassTowerMap = finalizeTex(gtC, true, maxAniso, 1, 2);
  const glassTowerEmissive = finalizeTex(gteC, true, maxAniso, 1, 2);
  all.push(glassTowerMap, glassTowerEmissive);

  // 5. Modern Coastal Condo / Hotel Facade
  const [mfC, mfCtx] = makeCanvas(512, 512);
  const [mfeC, mfeCtx] = makeCanvas(512, 512);
  mfCtx.fillStyle = "#cbd2dc";
  mfCtx.fillRect(0, 0, 512, 512);
  mfeCtx.fillStyle = "#000000";
  mfeCtx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 10; r++) {
    const ry = r * 51.2;
    mfCtx.fillStyle = "#1c2838";
    mfCtx.fillRect(0, ry + 12, 512, 28);
    // Warm balcony window strips
    for (let c = 0; c < 6; c++) {
      if (Math.random() > 0.58) {
        mfeCtx.fillStyle = Math.random() > 0.25 ? "#ffd59a" : "#b8e1ff";
        mfeCtx.fillRect(c * 85 + 8, ry + 14, 68, 22);
      }
    }
    // Concrete balcony lip
    mfCtx.fillStyle = "#dce2ea";
    mfCtx.fillRect(0, ry + 38, 512, 13);
  }
  const modernFacadeMap = finalizeTex(mfC, true, maxAniso, 1, 1);
  const modernFacadeEmissive = finalizeTex(mfeC, true, maxAniso, 1, 1);
  all.push(modernFacadeMap, modernFacadeEmissive);

  // 6. Soft Grounded Radial Contact Shadow Disc
  const [csC, csCtx] = makeCanvas(256, 256);
  const cg = csCtx.createRadialGradient(128, 128, 12, 128, 128, 122);
  cg.addColorStop(0, "rgba(0,0,0,0.82)");
  cg.addColorStop(0.55, "rgba(0,0,0,0.48)");
  cg.addColorStop(1, "rgba(0,0,0,0.0)");
  csCtx.fillStyle = cg;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(csC);
  contactShadow.needsUpdate = true;
  all.push(contactShadow);

  // 7. Drilled Carbon-Ceramic Brake Rotor
  const [bdC, bdCtx] = makeCanvas(256, 256);
  bdCtx.fillStyle = "#525866";
  bdCtx.fillRect(0, 0, 256, 256);
  bdCtx.strokeStyle = "#7a8294";
  for (let r = 34; r < 118; r += 6) {
    bdCtx.beginPath();
    bdCtx.arc(128, 128, r, 0, Math.PI * 2);
    bdCtx.stroke();
  }
  bdCtx.fillStyle = "#181d26";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const rr of [68, 86, 102]) {
      bdCtx.beginPath();
      bdCtx.arc(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr, 3.2, 0, Math.PI * 2);
      bdCtx.fill();
    }
  }
  const brakeDiscMap = finalizeTex(bdC, true, maxAniso, 1, 1);
  all.push(brakeDiscMap);

  // 8. Golden Coastal Sand
  const [sdC, sdCtx] = makeCanvas(256, 256);
  sdCtx.fillStyle = "#c9a574";
  sdCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const d = Math.floor((Math.random() - 0.5) * 28);
    sdCtx.fillStyle = `rgb(${202 + d},${166 + d},${116 + d})`;
    sdCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sandMap = finalizeTex(sdC, true, maxAniso, 18, 8);
  all.push(sandMap);

  return {
    asphaltMap,
    asphaltRough,
    asphaltBump,
    showroomFloorMap,
    showroomFloorRough,
    sidewalkMap,
    glassTowerMap,
    glassTowerEmissive,
    modernFacadeMap,
    modernFacadeEmissive,
    contactShadow,
    brakeDiscMap,
    sandMap,
    dispose() {
      for (const t of all) t.dispose();
    },
  };
}
