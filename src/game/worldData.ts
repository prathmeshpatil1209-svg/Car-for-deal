import { clamp, lerp, smoothstep } from "./math";

export const WORLD_HALF = 560;
export const ROAD_WIDTH = 22;
export const ROAD_HALF = ROAD_WIDTH * 0.5;

// City boulevard coordinates (drivable flat coastal city grid + outer scenic highway)
export const ROAD_XS = [-320, -160, 0, 160, 320] as const;
export const ROAD_ZS = [-280, -140, 0, 140, 280] as const;

export type ZoneId = "showroom" | "market" | "garage" | "harbor" | "pier" | "lighthouse";

export interface WorldZone {
  id: ZoneId;
  label: string;
  shortLabel: string;
  x: number;
  z: number;
  radius: number;
  color: string;
  description: string;
}

export const WORLD_ZONES: WorldZone[] = [
  {
    id: "showroom",
    label: "Your Showroom",
    shortLabel: "SHOWROOM",
    x: 0,
    z: 74,
    radius: 26,
    color: "#ff7a2f",
    description: "Display, switch, and sell your cars for profit",
  },
  {
    id: "market",
    label: "Luxury Car Market",
    shortLabel: "MARKET",
    x: 240,
    z: -62,
    radius: 30,
    color: "#22d3ee",
    description: "Inspect, negotiate, and buy cars for sale",
  },
  {
    id: "garage",
    label: "Custom Paint & Tune",
    shortLabel: "GARAGE",
    x: -240,
    z: 72,
    radius: 24,
    color: "#a855f7",
    description: "Wash, repair, repaint, and upgrade performance",
  },
  {
    id: "harbor",
    label: "Street Auto Meet",
    shortLabel: "STREET MEET",
    x: -240,
    z: -210,
    radius: 28,
    color: "#facc15",
    description: "Find underpriced street builds and flips",
  },
  {
    id: "pier",
    label: "Sunset Beach Pier",
    shortLabel: "BEACH PIER",
    x: 0,
    z: 356,
    radius: 28,
    color: "#38bdf8",
    description: "Coastal boardwalk and ocean overlook",
  },
  {
    id: "lighthouse",
    label: "Lighthouse Point",
    shortLabel: "LIGHTHOUSE",
    x: 422,
    z: 214,
    radius: 26,
    color: "#f97316",
    description: "Scenic coastal cliff view across the skyline",
  },
];

export interface BuildingDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: "tower" | "modern" | "hotel" | "shop" | "palm_park";
  hue: number;
}

export interface AabbCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// Deterministic hash for city layout
function seededHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function isOnRoad(x: number, z: number, extraMargin = 0): boolean {
  if (Math.abs(x) < 46 && z > 32 && z < 116) return false;
  const half = ROAD_HALF + extraMargin;
  if (Math.abs(x) <= 320 + half && Math.abs(z - 0) <= 280 + half) {
    for (const rx of ROAD_XS) {
      if (Math.abs(x - rx) <= half) return true;
    }
    for (const rz of ROAD_ZS) {
      if (Math.abs(z - rz) <= half) return true;
    }
  }
  return false;
}

export function getNearestRoadSpot(x: number, z: number): { x: number; z: number; yaw: number } {
  let bestDist = Infinity;
  let bx = 0;
  let bz = 140;
  let byaw = Math.PI * 0.5;

  for (const rz of ROAD_ZS) {
    const cx = clamp(x, -320, 320);
    const d = Math.hypot(x - cx, z - rz);
    if (d < bestDist) {
      bestDist = d;
      bx = cx;
      bz = rz + 4.5;
      byaw = Math.PI * 0.5;
    }
  }
  for (const rx of ROAD_XS) {
    const cz = clamp(z, -280, 280);
    const d = Math.hypot(x - rx, z - cz);
    if (d < bestDist) {
      bestDist = d;
      bx = rx + 4.5;
      bz = cz;
      byaw = 0;
    }
  }
  return { x: bx, z: bz, yaw: byaw };
}

export function getZoneAt(x: number, z: number): WorldZone | null {
  for (const zone of WORLD_ZONES) {
    if (Math.hypot(x - zone.x, z - zone.z) <= zone.radius) return zone;
  }
  return null;
}

// Smooth ground height: flat across city & oceanfront plaza, rolling cliffs/hills far outside
export function groundHeightAt(x: number, z: number): number {
  const cityMaskX = smoothstep(370, 500, Math.abs(x));
  const northMask = smoothstep(-320, -450, z);
  const coastDrop = smoothstep(335, 420, z); // Beach slopes down into ocean south of z=335
  const eastDrop = smoothstep(465, 535, x);

  let h = 0;
  // Scenic mountains along the northern/western backdrop
  if (northMask > 0 || (cityMaskX > 0 && x < -370)) {
    const n1 = Math.sin(x * 0.0085 + 1.2) * Math.cos(z * 0.0075 - 0.6) * 0.5 + 0.5;
    const n2 = Math.sin(x * 0.021 - z * 0.015) * 0.5 + 0.5;
    const m = Math.max(northMask, x < -370 ? cityMaskX : 0);
    h += m * (26 + n1 * 62 + n2 * 22);
  }
  // Gentle coastal slope into sea
  const oceanFactor = Math.max(coastDrop, eastDrop * (1 - smoothstep(140, 260, Math.hypot(x - 422, z - 214))));
  if (oceanFactor > 0) {
    h = lerp(h, -4.5, clamp(oceanFactor, 0, 1));
  }
  // Lighthouse rocky point elevation
  const lhD = Math.hypot(x - 422, z - 214);
  if (lhD < 58) {
    const bump = (1 - smoothstep(18, 58, lhD)) * 2.2;
    h = Math.max(h, bump);
  }
  // Keep pier boardwalk flat above water
  if (Math.abs(x) < 16 && z >= 292 && z <= 430) {
    h = 0.0;
  }
  return h;
}

export interface CityLayout {
  buildings: BuildingDef[];
  colliders: AabbCollider[];
}

// Build city blocks cleanly between roads, keeping Showroom, Market, Garage, Street Meet open!
export function generateCityLayout(): CityLayout {
  const buildings: BuildingDef[] = [];
  const colliders: AabbCollider[] = [];

  const blocksX = [
    [-240, 128],
    [-80, 128],
    [80, 128],
    [240, 128],
  ] as const;
  const blocksZ = [
    [-210, 108],
    [-70, 108],
    [70, 108],
    [210, 108],
  ] as const;

  let seed = 1;
  for (let bzIdx = 0; bzIdx < blocksZ.length; bzIdx++) {
    const [bz, bLenZ] = blocksZ[bzIdx];
    for (let bxIdx = 0; bxIdx < blocksX.length; bxIdx++) {
      const [bx, bLenX] = blocksX[bxIdx];
      seed++;

      // Skip reserved interactive lots
      // Showroom lot (bx = -80..80, bz = 70) -> leave both center blocks open facing Z=140 boulevard!
      if (bx === -80 && bz === 70) continue;
      if (bx === 80 && bz === 70) continue;
      // Luxury Market lot (240, -70)
      if (bx === 240 && bz === -70) continue;
      // Tuning Garage lot (-240, 70)
      if (bx === -240 && bz === 70) continue;
      // Street Auto Meet lot (-240, -210)
      if (bx === -240 && bz === -210) continue;

      // Beachfront park / resort hotels along Z = 210
      if (bz === 210) {
        if (bx === -80 || bx === 80) {
          // Open palm plaza facing the beach
          buildings.push({ x: bx, z: bz, w: 0, d: 0, h: 0, kind: "palm_park", hue: 0 });
          continue;
        }
        const h = 24 + seededHash(seed * 3) * 28;
        const w = 68;
        const d = 54;
        buildings.push({ x: bx, z: bz - 6, w, d, h, kind: "hotel", hue: seededHash(seed * 5) });
        colliders.push({
          minX: bx - w * 0.5,
          maxX: bx + w * 0.5,
          minZ: bz - 6 - d * 0.5,
          maxZ: bz - 6 + d * 0.5,
        });
        continue;
      }

      // Downtown skyscrapers & sleek modern glass towers (Z = -210 & -70)
      const subOffsets = [
        [-30, -22],
        [30, -22],
        [-30, 24],
        [30, 24],
      ];
      const useTwin = seededHash(seed * 11) > 0.45;
      if (useTwin) {
        const w = 44 + seededHash(seed * 13) * 10;
        const d = 64 + seededHash(seed * 17) * 14;
        for (const sx of [-28, 28]) {
          const isTall = bz === -210 || Math.abs(bx) === 80;
          const h = isTall ? 56 + seededHash(seed * 19 + sx) * 78 : 28 + seededHash(seed * 23 + sx) * 34;
          buildings.push({
            x: bx + sx,
            z: bz,
            w: w * 0.92,
            d: d * 0.92,
            h,
            kind: h > 55 ? "tower" : "modern",
            hue: seededHash(seed * 29 + sx),
          });
          colliders.push({
            minX: bx + sx - w * 0.46,
            maxX: bx + sx + w * 0.46,
            minZ: bz - d * 0.46,
            maxZ: bz + d * 0.46,
          });
        }
      } else {
        for (let k = 0; k < subOffsets.length; k++) {
          const [ox, oz] = subOffsets[k];
          const s = seed * 31 + k * 7;
          const w = Math.min(bLenX * 0.36, 40 + seededHash(s) * 8);
          const d = Math.min(bLenZ * 0.34, 34 + seededHash(s + 1) * 8);
          const isCore = Math.abs(bx) === 80 && bz === -70;
          const h = isCore ? 66 + seededHash(s + 2) * 86 : 22 + seededHash(s + 3) * 52;
          buildings.push({
            x: bx + ox,
            z: bz + oz,
            w,
            d,
            h,
            kind: h > 52 ? "tower" : h > 26 ? "modern" : "shop",
            hue: seededHash(s + 4),
          });
          colliders.push({
            minX: bx + ox - w * 0.5,
            maxX: bx + ox + w * 0.5,
            minZ: bz + oz - d * 0.5,
            maxZ: bz + oz + d * 0.5,
          });
        }
      }
    }
  }

  // Showroom glass pavilion collider (north side behind the display plaza so players drive freely onto the apron!)
  colliders.push({
    minX: -28,
    maxX: 28,
    minZ: 28,
    maxZ: 44,
  });

  // Tuning garage side walls (bay opening faces south toward Z=140 boulevard!)
  colliders.push({ minX: -259, maxX: -255, minZ: 44, maxZ: 74 });
  colliders.push({ minX: -225, maxX: -221, minZ: 44, maxZ: 74 });
  colliders.push({ minX: -259, maxX: -221, minZ: 42, maxZ: 46 });

  return { buildings, colliders };
}

export interface TrafficLane {
  axis: "x" | "z";
  coord: number;
  dir: 1 | -1;
  min: number;
  max: number;
  startPos: number;
  color: string;
}

export const TRAFFIC_DEFS: TrafficLane[] = [
  { axis: "x", coord: 145, dir: 1, min: -310, max: 310, startPos: -120, color: "#1e293b" },
  { axis: "x", coord: 135, dir: -1, min: -310, max: 310, startPos: 190, color: "#cbd5e1" },
  { axis: "x", coord: 5, dir: 1, min: -310, max: 310, startPos: -240, color: "#991b1b" },
  { axis: "x", coord: -5, dir: -1, min: -310, max: 310, startPos: 80, color: "#0369a1" },
  { axis: "x", coord: 285, dir: 1, min: -310, max: 310, startPos: 40, color: "#eab308" },
  { axis: "x", coord: -135, dir: -1, min: -310, max: 310, startPos: 220, color: "#e2e8f0" },
  { axis: "z", coord: 165, dir: -1, min: -270, max: 270, startPos: 120, color: "#334155" },
  { axis: "z", coord: -155, dir: 1, min: -270, max: 270, startPos: -100, color: "#0f766e" },
  { axis: "z", coord: 325, dir: -1, min: -270, max: 270, startPos: 40, color: "#f8fafc" },
  { axis: "z", coord: -315, dir: 1, min: -270, max: 270, startPos: -190, color: "#b91c1c" },
];
