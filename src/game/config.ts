import { norm3, type Vec3 } from "./math";

export type GamePhase = "title" | "countdown" | "racing" | "paused" | "finished";
export type GameMode = "race" | "roam";
export type TimeKey = "golden" | "noon" | "dusk" | "storm";
export type GfxKey = "balanced" | "high" | "ultra";
export type SteerMode = "arrows" | "wheel" | "tilt";

export interface PaintPreset {
  name: string;
  c: Vec3;
  s: Vec3;
  flake: Vec3;
}

export interface TimePreset {
  label: string;
  sunDir: Vec3;
  sunColor: Vec3;
  sunPower: number;
  skyZenith: Vec3;
  skyHorizon: Vec3;
  skyGlow: Vec3;
  fogColor: Vec3;
  fogDensity: number;
  ambSky: Vec3;
  ambGround: Vec3;
  cloudColor: Vec3;
  cloudShade: Vec3;
  exposure: number;
  lampGlow: number;
  starAmount: number;
  wetness: number;
  rainAmount: number;
  waterDeep: Vec3;
  waterShallow: Vec3;
  bloomStrength: number;
  bloomThreshold: number;
  godRayStrength: number;
  gradeWarmth: Vec3;
  gradeShadow: Vec3;
  headlightPower: number;
}

export interface GfxPreset {
  label: string;
  dprCap: number;
  maxParticles: number;
  fogScale: number;
  drawDist: number;
  shadowSize: number;
  bloomEnabled: boolean;
}

export const PAINTS: PaintPreset[] = [
  { name: "Papaya", c: [0.98, 0.34, 0.06], s: [0.06, 0.07, 0.09], flake: [1.0, 0.68, 0.25] },
  { name: "Rosso", c: [0.88, 0.07, 0.09], s: [0.96, 0.96, 0.98], flake: [1.0, 0.35, 0.28] },
  { name: "Azure", c: [0.04, 0.44, 0.98], s: [0.98, 0.62, 0.14], flake: [0.42, 0.85, 1.0] },
  { name: "Emerald", c: [0.03, 0.58, 0.34], s: [0.94, 0.78, 0.26], flake: [0.35, 1.0, 0.62] },
  { name: "Pearl", c: [0.93, 0.94, 0.97], s: [0.96, 0.24, 0.10], flake: [0.82, 0.90, 1.0] },
  { name: "Obsidian", c: [0.07, 0.08, 0.11], s: [0.98, 0.38, 0.08], flake: [0.36, 0.44, 0.62] },
  { name: "Solar", c: [0.98, 0.72, 0.05], s: [0.08, 0.09, 0.11], flake: [1.0, 0.95, 0.45] },
  { name: "Amethyst", c: [0.42, 0.12, 0.84], s: [0.96, 0.82, 0.42], flake: [0.82, 0.48, 1.0] },
];

export const TIMES: Record<TimeKey, TimePreset> = {
  golden: {
    label: "Golden",
    sunDir: norm3([0.78, 0.21, -0.58]),
    sunColor: [1.0, 0.64, 0.28],
    sunPower: 2.15,
    skyZenith: [0.03, 0.13, 0.48],
    skyHorizon: [1.0, 0.44, 0.14],
    skyGlow: [1.0, 0.68, 0.26],
    fogColor: [0.80, 0.44, 0.23],
    fogDensity: 0.00054,
    ambSky: [0.34, 0.44, 0.70],
    ambGround: [0.24, 0.14, 0.09],
    cloudColor: [1.0, 0.76, 0.46],
    cloudShade: [0.24, 0.18, 0.34],
    exposure: 0.96,
    lampGlow: 1.05,
    starAmount: 0.0,
    wetness: 0.22,
    rainAmount: 0.0,
    waterDeep: [0.01, 0.10, 0.26],
    waterShallow: [0.03, 0.36, 0.42],
    bloomStrength: 0.46,
    bloomThreshold: 0.92,
    godRayStrength: 0.38,
    gradeWarmth: [1.04, 1.0, 0.95],
    gradeShadow: [0.96, 0.97, 1.04],
    headlightPower: 0.55,
  },
  noon: {
    label: "Noon",
    sunDir: norm3([0.40, 0.78, -0.48]),
    sunColor: [1.0, 0.95, 0.84],
    sunPower: 1.85,
    skyZenith: [0.025, 0.20, 0.76],
    skyHorizon: [0.44, 0.74, 0.98],
    skyGlow: [1.0, 0.96, 0.82],
    fogColor: [0.48, 0.72, 0.93],
    fogDensity: 0.00046,
    ambSky: [0.38, 0.58, 0.88],
    ambGround: [0.20, 0.18, 0.14],
    cloudColor: [1.0, 0.99, 0.96],
    cloudShade: [0.38, 0.52, 0.72],
    exposure: 0.90,
    lampGlow: 0.08,
    starAmount: 0.0,
    wetness: 0.08,
    rainAmount: 0.0,
    waterDeep: [0.01, 0.16, 0.42],
    waterShallow: [0.02, 0.52, 0.60],
    bloomStrength: 0.28,
    bloomThreshold: 1.08,
    godRayStrength: 0.16,
    gradeWarmth: [1.02, 1.01, 0.99],
    gradeShadow: [0.96, 0.99, 1.03],
    headlightPower: 0.15,
  },
  dusk: {
    label: "Dusk",
    sunDir: norm3([-0.74, 0.075, 0.66]),
    sunColor: [1.0, 0.34, 0.16],
    sunPower: 1.65,
    skyZenith: [0.012, 0.022, 0.12],
    skyHorizon: [0.84, 0.20, 0.20],
    skyGlow: [1.0, 0.42, 0.18],
    fogColor: [0.22, 0.09, 0.18],
    fogDensity: 0.00066,
    ambSky: [0.18, 0.18, 0.44],
    ambGround: [0.10, 0.06, 0.09],
    cloudColor: [0.98, 0.36, 0.28],
    cloudShade: [0.09, 0.06, 0.18],
    exposure: 1.06,
    lampGlow: 2.2,
    starAmount: 1.0,
    wetness: 0.48,
    rainAmount: 0.0,
    waterDeep: [0.01, 0.04, 0.15],
    waterShallow: [0.04, 0.14, 0.28],
    bloomStrength: 0.62,
    bloomThreshold: 0.80,
    godRayStrength: 0.32,
    gradeWarmth: [1.06, 0.96, 1.02],
    gradeShadow: [0.94, 0.94, 1.08],
    headlightPower: 1.25,
  },
  storm: {
    label: "Storm",
    sunDir: norm3([0.52, 0.34, -0.78]),
    sunColor: [0.68, 0.82, 1.0],
    sunPower: 0.92,
    skyZenith: [0.01, 0.02, 0.06],
    skyHorizon: [0.12, 0.19, 0.30],
    skyGlow: [0.46, 0.68, 0.98],
    fogColor: [0.07, 0.11, 0.18],
    fogDensity: 0.00084,
    ambSky: [0.16, 0.24, 0.42],
    ambGround: [0.05, 0.07, 0.11],
    cloudColor: [0.42, 0.54, 0.74],
    cloudShade: [0.04, 0.06, 0.11],
    exposure: 1.18,
    lampGlow: 2.95,
    starAmount: 0.0,
    wetness: 0.96,
    rainAmount: 1.0,
    waterDeep: [0.005, 0.03, 0.09],
    waterShallow: [0.02, 0.11, 0.19],
    bloomStrength: 0.78,
    bloomThreshold: 0.68,
    godRayStrength: 0.18,
    gradeWarmth: [0.94, 1.0, 1.08],
    gradeShadow: [0.90, 0.96, 1.10],
    headlightPower: 1.9,
  },
};

export const GFX_PRESETS: Record<GfxKey, GfxPreset> = {
  balanced: {
    label: "Balanced",
    dprCap: 1.0,
    maxParticles: 200,
    fogScale: 1.12,
    drawDist: 1120,
    shadowSize: 1024,
    bloomEnabled: false,
  },
  high: {
    label: "High",
    dprCap: 1.5,
    maxParticles: 360,
    fogScale: 1.0,
    drawDist: 1450,
    shadowSize: 1536,
    bloomEnabled: true,
  },
  ultra: {
    label: "Ultra",
    dprCap: 2.0,
    maxParticles: 540,
    fogScale: 0.90,
    drawDist: 1750,
    shadowSize: 2048,
    bloomEnabled: true,
  },
};

export const CAM_NAMES = ["Chase Close", "Chase Far", "Hood Cam", "Bumper Cam"];

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  timeKey: TimeKey;
  gfx: GfxKey;
  paintIdx: number;
  steerMode: SteerMode;
  autoGas: boolean;
  steerSens: number;
  camMode: number;
  touchVisible: boolean;
  muted: boolean;
  gamepadName: string | null;
  pos: number;
  lap: number;
  totalLaps: number;
  raceTime: number;
  bestLap: number | null;
  driftScore: number;
  driftBank: number;
  driftCombo: number;
  driftActive: boolean;
  countdownText: string;
  countdownVisible: boolean;
  countdownAccent: boolean;
  toastText: string;
  toastColor: string;
  toastVisible: boolean;
  fps: number;
  speedKmh: number;
  gear: number;
  isFullscreen: boolean;
}
