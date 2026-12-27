import test from "node:test";
import assert from "node:assert/strict";
import {
  CAR_SPECS,
  computeCarValue,
  computeEffectiveStats,
  counterBuyerOffer,
  createInitialListings,
  createInitialSave,
  generateBuyerOffers,
  negotiatePurchase,
} from "./dealership";
import { computeFriendlySteer, createDrivenCarState, stepOpenWorldCar, type DrivingInput } from "./driving";
import { generateCityLayout, getNearestRoadSpot, getZoneAt, groundHeightAt, isOnRoad, WORLD_ZONES } from "./worldData";

function baseInput(overrides: Partial<DrivingInput> = {}): DrivingInput {
  return {
    gas: 0,
    brake: 0,
    left: 0,
    right: 0,
    analogSteer: 0,
    analogActive: false,
    handbrake: 0,
    nitro: 0,
    autoGas: false,
    steerSens: 1.0,
    ...overrides,
  };
}

test("open-world city layout leaves interactive zones clear of building colliders", () => {
  const layout = generateCityLayout();
  assert.ok(layout.buildings.length > 15);
  assert.equal(isOnRoad(0, 140), true);
  assert.equal(isOnRoad(0, 74), false);

  for (const zone of WORLD_ZONES) {
    assert.equal(getZoneAt(zone.x, zone.z)?.id, zone.id);
    for (const c of layout.colliders) {
      const inside = zone.x > c.minX && zone.x < c.maxX && zone.z > c.minZ && zone.z < c.maxZ;
      assert.equal(inside, false, `zone ${zone.id} center overlaps collider`);
    }
  }
  const near = getNearestRoadSpot(12, 128);
  assert.ok(isOnRoad(near.x, near.z));
  assert.ok(Number.isFinite(groundHeightAt(0, 0)));
});

test("dealership economy: upgrades, finish, and condition boost resale value", () => {
  const save = createInitialSave();
  assert.equal(save.cash, 65000);
  const car = save.ownedCars[0];
  const baseVal = computeCarValue(car);

  const upgraded = { ...car, engineLvl: 2, turboLvl: 2, finish: "chrome" as const, condition: 100, cleanliness: 100 };
  const upgradedVal = computeCarValue(upgraded);
  assert.ok(upgradedVal > baseVal * 1.35, `expected resale boost (${upgradedVal} > ${baseVal})`);

  const stats0 = computeEffectiveStats(car);
  const stats1 = computeEffectiveStats(upgraded);
  assert.ok(stats1.hp > stats0.hp);
  assert.ok(stats1.maxSpeedMs > stats0.maxSpeedMs);
});

test("negotiation math accepts fair bids and counters lowballs", () => {
  const listings = createInitialListings();
  const apex = listings[0];
  const full = negotiatePurchase(apex, apex.price);
  assert.equal(full.accepted, true);

  const low = negotiatePurchase(apex, apex.minPrice * 0.6);
  assert.equal(low.accepted, false);
  assert.ok(low.counterPrice >= apex.minPrice);

  const save = createInitialSave();
  const offers = generateBuyerOffers(save.ownedCars[0], 2);
  assert.equal(offers.length, 2);
  const fairVal = computeCarValue(save.ownedCars[0]);
  const deal = counterBuyerOffer(offers[0], save.ownedCars[0], fairVal * 1.12);
  assert.equal(deal.accepted, true);
});

test("open-world car accelerates smoothly, steers, collides safely, and survives idle", () => {
  const layout = generateCityLayout();
  const car = createDrivenCarState(0, 140, Math.PI * 0.5);
  const spec = CAR_SPECS.veloce;
  const stats = { maxSpeedMs: spec.maxSpeedMs, accel: spec.accel, handling: spec.handling, braking: spec.braking };

  for (let i = 0; i < 60; i++) {
    stepOpenWorldCar(car, baseInput(), stats, layout.colliders, 1 / 60, 0.2);
  }
  assert.ok(car.speed < 0.2);

  for (let i = 0; i < 150; i++) {
    stepOpenWorldCar(car, baseInput({ gas: 1 }), stats, layout.colliders, 1 / 60, 0.2);
  }
  assert.ok(car.speed > 28, `expected fast cruise, got ${car.speed}`);
  assert.ok(car.x > 10);

  // Smooth steering curve
  const half = computeFriendlySteer(baseInput({ analogActive: true, analogSteer: 0.5 }));
  assert.ok(half > 0.35 && half < 0.5);

  // Building collider stops car cleanly
  const blocked = createDrivenCarState(0, 50, Math.PI);
  blocked.vz = -18;
  for (let i = 0; i < 30; i++) {
    stepOpenWorldCar(blocked, baseInput({ gas: 1 }), stats, layout.colliders, 1 / 60, 0);
  }
  assert.ok(blocked.z >= 44.5, `car penetrated showroom wall: z=${blocked.z}`);
});
