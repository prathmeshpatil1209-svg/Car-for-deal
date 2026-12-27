import { clamp } from "./math";

export type CarModelId = "apex" | "veloce" | "brawler" | "monarch" | "zenith";
export type PaintFinish = "metallic" | "gloss" | "pearl" | "chrome" | "satin";

export interface CarSpec {
  id: CarModelId;
  name: string;
  classLabel: string;
  basePrice: number;
  maxSpeedMs: number;
  accel: number;
  handling: number;
  braking: number;
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelBaseHalf: number;
  trackHalf: number;
  defaultColor: string;
  defaultRimColor: string;
  description: string;
}

export interface PaintSwatch {
  name: string;
  hex: string;
}

export interface OwnedCar {
  uid: string;
  modelId: CarModelId;
  color: string;
  finish: PaintFinish;
  rimColor: string;
  condition: number; // 0..100
  cleanliness: number; // 0..100
  engineLvl: number; // 0..3
  turboLvl: number; // 0..3
  handlingLvl: number; // 0..3
  paidPrice: number;
  listedForSale: boolean;
  askingPrice: number;
}

export interface MarketListing {
  uid: string;
  modelId: CarModelId;
  zoneId: "market" | "harbor";
  slotX: number;
  slotZ: number;
  slotYaw: number;
  color: string;
  finish: PaintFinish;
  rimColor: string;
  condition: number;
  cleanliness: number;
  engineLvl: number;
  turboLvl: number;
  handlingLvl: number;
  price: number;
  minPrice: number;
  sellerName: string;
  sold: boolean;
}

export interface BuyerOffer {
  id: string;
  carUid: string;
  buyerName: string;
  offerPrice: number;
  patience: number; // 1..2 counter rounds left
  mood: "eager" | "fair" | "lowball";
}

export interface DealershipSave {
  cash: number;
  totalSales: number;
  totalProfit: number;
  ownedCars: OwnedCar[];
  activeCarUid: string;
}

export const CAR_SPECS: Record<CarModelId, CarSpec> = {
  apex: {
    id: "apex",
    name: "Apex V10",
    classLabel: "Hypercar",
    basePrice: 185000,
    maxSpeedMs: 92,
    accel: 39,
    handling: 1.18,
    braking: 54,
    length: 4.56,
    width: 2.06,
    height: 1.16,
    wheelRadius: 0.36,
    wheelBaseHalf: 1.38,
    trackHalf: 0.96,
    defaultColor: "#f9571f",
    defaultRimColor: "#d4d9e2",
    description: "Mid-engine V10 wedge with swan-neck aero wing",
  },
  veloce: {
    id: "veloce",
    name: "Veloce GT",
    classLabel: "Grand Tourer",
    basePrice: 68000,
    maxSpeedMs: 78,
    accel: 31,
    handling: 1.06,
    braking: 46,
    length: 4.62,
    width: 1.98,
    height: 1.28,
    wheelRadius: 0.36,
    wheelBaseHalf: 1.40,
    trackHalf: 0.93,
    defaultColor: "#1d5be6",
    defaultRimColor: "#e2e8f0",
    description: "Sleek European fastback built for coastal cruising",
  },
  brawler: {
    id: "brawler",
    name: "Brawler SS",
    classLabel: "Muscle Coupe",
    basePrice: 48000,
    maxSpeedMs: 75,
    accel: 34,
    handling: 0.96,
    braking: 44,
    length: 4.74,
    width: 2.04,
    height: 1.34,
    wheelRadius: 0.38,
    wheelBaseHalf: 1.42,
    trackHalf: 0.96,
    defaultColor: "#c8141a",
    defaultRimColor: "#1f2937",
    description: "Widebody V8 fastback with sculpted hood scoop",
  },
  monarch: {
    id: "monarch",
    name: "Monarch X",
    classLabel: "Luxury SUV",
    basePrice: 92000,
    maxSpeedMs: 68,
    accel: 28,
    handling: 0.92,
    braking: 43,
    length: 4.86,
    width: 2.12,
    height: 1.72,
    wheelRadius: 0.44,
    wheelBaseHalf: 1.48,
    trackHalf: 0.99,
    defaultColor: "#12161f",
    defaultRimColor: "#cbd5e1",
    description: "Executive twin-turbo SUV with commanding stance",
  },
  zenith: {
    id: "zenith",
    name: "Zenith R",
    classLabel: "Street Tuner",
    basePrice: 54000,
    maxSpeedMs: 81,
    accel: 35,
    handling: 1.15,
    braking: 48,
    length: 4.48,
    width: 1.98,
    height: 1.25,
    wheelRadius: 0.35,
    wheelBaseHalf: 1.34,
    trackHalf: 0.93,
    defaultColor: "#0a8f5c",
    defaultRimColor: "#e5b84b",
    description: "Lightweight widebody street coupe with high-downforce wing",
  },
};

export const PAINT_SWATCHES: PaintSwatch[] = [
  { name: "Papaya", hex: "#f9571f" },
  { name: "Rosso", hex: "#c8141a" },
  { name: "Sapphire", hex: "#1554e8" },
  { name: "Emerald", hex: "#088554" },
  { name: "Pearl White", hex: "#eef2f7" },
  { name: "Obsidian", hex: "#111622" },
  { name: "Solar Gold", hex: "#efb414" },
  { name: "Amethyst", hex: "#6f2dbd" },
  { name: "Silver Ice", hex: "#b8c2d0" },
  { name: "Teal Frost", hex: "#0ea5a5" },
];

export const RIM_SWATCHES: PaintSwatch[] = [
  { name: "Alloy Silver", hex: "#d6dce6" },
  { name: "Gloss Black", hex: "#181d27" },
  { name: "Champagne Gold", hex: "#d4af52" },
  { name: "Bronze", hex: "#9b6b43" },
  { name: "Gunmetal", hex: "#5b6472" },
];

export const FINISH_OPTIONS: Array<{ id: PaintFinish; label: string; price: number }> = [
  { id: "metallic", label: "Metallic", price: 1500 },
  { id: "gloss", label: "Gloss", price: 800 },
  { id: "pearl", label: "Pearl", price: 2400 },
  { id: "chrome", label: "Chrome", price: 4800 },
  { id: "satin", label: "Satin", price: 1800 },
];

export const WASH_COST = 450;
export const PAINT_COST = 1200;

export function getRepairCost(car: OwnedCar): number {
  const dmg = Math.max(0, 100 - car.condition);
  if (dmg <= 0.5) return 0;
  return Math.round(dmg * (CAR_SPECS[car.modelId].basePrice * 0.0022));
}

export function getUpgradeCost(car: OwnedCar, kind: "engine" | "turbo" | "handling"): number {
  const lvl = kind === "engine" ? car.engineLvl : kind === "turbo" ? car.turboLvl : car.handlingLvl;
  if (lvl >= 3) return 0;
  const base = CAR_SPECS[car.modelId].basePrice;
  return Math.round((lvl + 1) * Math.max(2500, base * 0.075));
}

export function computeCarValue(car: Pick<OwnedCar, "modelId" | "condition" | "cleanliness" | "finish" | "engineLvl" | "turboLvl" | "handlingLvl">): number {
  const spec = CAR_SPECS[car.modelId];
  const condFactor = 0.56 + (clamp(car.condition, 0, 100) / 100) * 0.44;
  const cleanFactor = 0.90 + (clamp(car.cleanliness, 0, 100) / 100) * 0.14;
  const finishBonus = car.finish === "chrome" ? 1.14 : car.finish === "pearl" ? 1.09 : car.finish === "metallic" ? 1.05 : 1.0;
  const upgradeSum = car.engineLvl + car.turboLvl + car.handlingLvl;
  const upgradeBonus = 1 + upgradeSum * 0.085;
  return Math.round(spec.basePrice * condFactor * cleanFactor * finishBonus * upgradeBonus / 100) * 100;
}

export function computeEffectiveStats(car: OwnedCar): { maxSpeedMs: number; accel: number; handling: number; braking: number; hp: number } {
  const spec = CAR_SPECS[car.modelId];
  const maxSpeedMs = spec.maxSpeedMs + car.engineLvl * 5 + car.turboLvl * 4;
  const accel = spec.accel + car.engineLvl * 3.5 + car.turboLvl * 4.5;
  const handling = spec.handling + car.handlingLvl * 0.09;
  const braking = spec.braking + car.handlingLvl * 4;
  const baseHp = spec.id === "apex" ? 780 : spec.id === "monarch" ? 610 : spec.id === "veloce" ? 540 : spec.id === "zenith" ? 485 : 505;
  const hp = baseHp + car.engineLvl * 65 + car.turboLvl * 85;
  return { maxSpeedMs, accel, handling, braking, hp };
}

export function createInitialSave(): DealershipSave {
  const starter: OwnedCar = {
    uid: "car-starter-1",
    modelId: "veloce",
    color: "#1554e8",
    finish: "metallic",
    rimColor: "#d6dce6",
    condition: 94,
    cleanliness: 96,
    engineLvl: 0,
    turboLvl: 0,
    handlingLvl: 0,
    paidPrice: 58000,
    listedForSale: false,
    askingPrice: 74000,
  };
  return {
    cash: 65000,
    totalSales: 0,
    totalProfit: 0,
    ownedCars: [starter],
    activeCarUid: starter.uid,
  };
}

export function createInitialListings(): MarketListing[] {
  return [
    {
      uid: "mkt-apex-1",
      modelId: "apex",
      zoneId: "market",
      slotX: 214,
      slotZ: -64,
      slotYaw: 0,
      color: "#f9571f",
      finish: "pearl",
      rimColor: "#181d27",
      condition: 95,
      cleanliness: 98,
      engineLvl: 1,
      turboLvl: 0,
      handlingLvl: 1,
      price: 178000,
      minPrice: 158000,
      sellerName: "Marco Conti",
      sold: false,
    },
    {
      uid: "mkt-monarch-1",
      modelId: "monarch",
      zoneId: "market",
      slotX: 234,
      slotZ: -64,
      slotYaw: 0,
      color: "#111622",
      finish: "chrome",
      rimColor: "#d6dce6",
      condition: 92,
      cleanliness: 90,
      engineLvl: 0,
      turboLvl: 0,
      handlingLvl: 0,
      price: 84000,
      minPrice: 73000,
      sellerName: "Elena Park",
      sold: false,
    },
    {
      uid: "mkt-brawler-1",
      modelId: "brawler",
      zoneId: "market",
      slotX: 254,
      slotZ: -64,
      slotYaw: 0,
      color: "#c8141a",
      finish: "metallic",
      rimColor: "#d4af52",
      condition: 82,
      cleanliness: 74,
      engineLvl: 1,
      turboLvl: 0,
      handlingLvl: 0,
      price: 39500,
      minPrice: 33500,
      sellerName: "Devon Cole",
      sold: false,
    },
    {
      uid: "mkt-zenith-1",
      modelId: "zenith",
      zoneId: "market",
      slotX: 274,
      slotZ: -64,
      slotYaw: 0,
      color: "#088554",
      finish: "metallic",
      rimColor: "#d4af52",
      condition: 88,
      cleanliness: 82,
      engineLvl: 0,
      turboLvl: 1,
      handlingLvl: 0,
      price: 46500,
      minPrice: 40000,
      sellerName: "Kenji Sato",
      sold: false,
    },
    // Underpriced Street Meet flips!
    {
      uid: "harb-brawler-2",
      modelId: "brawler",
      zoneId: "harbor",
      slotX: -252,
      slotZ: -210,
      slotYaw: Math.PI * 0.12,
      color: "#efb414",
      finish: "gloss",
      rimColor: "#181d27",
      condition: 72,
      cleanliness: 60,
      engineLvl: 0,
      turboLvl: 0,
      handlingLvl: 0,
      price: 32000,
      minPrice: 26500,
      sellerName: "Rico Vance",
      sold: false,
    },
    {
      uid: "harb-zenith-2",
      modelId: "zenith",
      zoneId: "harbor",
      slotX: -228,
      slotZ: -210,
      slotYaw: -Math.PI * 0.12,
      color: "#6f2dbd",
      finish: "pearl",
      rimColor: "#d6dce6",
      condition: 78,
      cleanliness: 68,
      engineLvl: 1,
      turboLvl: 0,
      handlingLvl: 0,
      price: 41000,
      minPrice: 34500,
      sellerName: "Tara Singh",
      sold: false,
    },
  ];
}

export function negotiatePurchase(listing: MarketListing, bidPrice: number): { accepted: boolean; counterPrice: number; message: string } {
  const bid = Math.round(bidPrice);
  if (bid >= listing.price) {
    return { accepted: true, counterPrice: listing.price, message: `${listing.sellerName} accepted your full offer!` };
  }
  if (bid >= listing.minPrice) {
    const acceptChance = (bid - listing.minPrice) / Math.max(listing.price - listing.minPrice, 1);
    if (acceptChance >= 0.35 || bid >= listing.minPrice * 1.05) {
      return { accepted: true, counterPrice: bid, message: `${listing.sellerName}: "Deal! She's yours for $${bid.toLocaleString()}."` };
    }
    const counter = Math.round((bid + listing.price) * 0.5 / 500) * 500;
    return { accepted: false, counterPrice: counter, message: `${listing.sellerName}: "Meet me halfway at $${counter.toLocaleString()}."` };
  }
  const counter = Math.round((listing.minPrice + listing.price) * 0.5 / 500) * 500;
  return { accepted: false, counterPrice: counter, message: `${listing.sellerName}: "Too low — lowest I'll go is $${counter.toLocaleString()}."` };
}

const BUYER_NAMES = ["Aria Chen", "Lucas Meyer", "Nikhil Rao", "Chloe Brooks", "Samir Patel", "Zoe Grant", "Omar Ali"];

export function generateBuyerOffers(car: OwnedCar, count = 2): BuyerOffer[] {
  const fairVal = computeCarValue(car);
  const offers: BuyerOffer[] = [];
  for (let i = 0; i < count; i++) {
    const name = BUYER_NAMES[Math.floor(Math.random() * BUYER_NAMES.length)];
    const r = Math.random();
    let mult = 1.04 + r * 0.14;
    let mood: BuyerOffer["mood"] = "fair";
    if (mult > 1.13) mood = "eager";
    if (i === 1 && r < 0.45) {
      mult = 0.94 + r * 0.08;
      mood = "lowball";
    }
    const offerPrice = Math.round((fairVal * mult) / 500) * 500;
    offers.push({
      id: `offer-${Date.now()}-${i}-${Math.floor(Math.random() * 999)}`,
      carUid: car.uid,
      buyerName: name,
      offerPrice,
      patience: 2,
      mood,
    });
  }
  return offers;
}

export function counterBuyerOffer(offer: BuyerOffer, car: OwnedCar, askPrice: number): { accepted: boolean; nextOffer: BuyerOffer | null; message: string } {
  const fairVal = computeCarValue(car);
  const ratio = askPrice / Math.max(fairVal, 1);
  if (ratio <= 1.20) {
    return {
      accepted: true,
      nextOffer: { ...offer, offerPrice: askPrice },
      message: `${offer.buyerName}: "Fair deal! Buying for $${askPrice.toLocaleString()}."`,
    };
  }
  if (offer.patience <= 1 || ratio > 1.38) {
    return {
      accepted: false,
      nextOffer: null,
      message: `${offer.buyerName} walked away — asking price was too high.`,
    };
  }
  const bump = Math.round((offer.offerPrice + Math.min(askPrice, fairVal * 1.22)) * 0.5 / 500) * 500;
  return {
    accepted: false,
    nextOffer: { ...offer, offerPrice: bump, patience: offer.patience - 1 },
    message: `${offer.buyerName}: "Best I can stretch to is $${bump.toLocaleString()}."`,
  };
}

const SAVE_KEY = "horizon_automarket_save_v1";

export function loadSave(): DealershipSave {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(SAVE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as DealershipSave;
      if (parsed && Array.isArray(parsed.ownedCars) && parsed.ownedCars.length > 0 && typeof parsed.cash === "number") {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt save
  }
  return createInitialSave();
}

export function persistSave(save: DealershipSave): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    }
  } catch {
    // ignore storage errors
  }
}
