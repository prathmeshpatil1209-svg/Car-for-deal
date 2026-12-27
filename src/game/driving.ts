import { clamp, lerp } from "./math";
import { groundHeightAt, WORLD_HALF, type AabbCollider } from "./worldData";

export interface DrivingInput {
  gas: number;
  brake: number;
  left: number;
  right: number;
  analogSteer: number;
  analogActive: boolean;
  handbrake: number;
  nitro: number;
  autoGas: boolean;
  steerSens: number;
}

export interface DrivenCarState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  yawRate: number;
  speed: number;
  steer: number;
  wheelSpin: number;
  pitch: number;
  roll: number;
  nitro: number;
  boosting: boolean;
  braking: boolean;
  gear: number;
  rpm: number;
  slip: number;
  brakeHeat: number;
}

export interface CarDrivingStats {
  maxSpeedMs: number;
  accel: number;
  handling: number;
  braking: number;
}

export function createDrivenCarState(x: number, z: number, yaw: number): DrivenCarState {
  return {
    x,
    y: Math.max(0, groundHeightAt(x, z)),
    z,
    vx: 0,
    vz: 0,
    yaw,
    yawRate: 0,
    speed: 0,
    steer: 0,
    wheelSpin: 0,
    pitch: 0,
    roll: 0,
    nitro: 100,
    boosting: false,
    braking: false,
    gear: 1,
    rpm: 0.16,
    slip: 0,
    brakeHeat: 0,
  };
}

export function computeFriendlySteer(input: DrivingInput): number {
  let raw = 0;
  if (input.analogActive) {
    const s = clamp(input.analogSteer, -1, 1);
    raw = Math.sign(s) * Math.pow(Math.abs(s), 1.18);
  } else {
    raw = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  }
  return clamp(raw * clamp(input.steerSens, 0.55, 1.5), -1, 1);
}

export function stepOpenWorldCar(
  car: DrivenCarState,
  input: DrivingInput,
  stats: CarDrivingStats,
  colliders: AabbCollider[],
  dt: number,
  wetness: number,
): { hitStrength: number; upshift: boolean } {
  let hitStrength = 0;
  let upshift = false;

  const targetSteer = computeFriendlySteer(input);
  const turningIn = Math.abs(targetSteer) > Math.abs(car.steer);
  car.steer = lerp(car.steer, targetSteer, clamp(dt * (turningIn ? 10.2 : 13.5), 0, 1));

  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const rx = -fz;
  const rz = fx;
  const vFwd = car.vx * fx + car.vz * fz;
  const vLat = car.vx * rx + car.vz * rz;

  const gasRaw = input.autoGas && input.brake < 0.08 ? Math.max(input.gas, 1) : input.gas;
  const gas = clamp(gasRaw, 0, 1);
  const brk = clamp(input.brake, 0, 1);
  const hb = clamp(input.handbrake, 0, 1);
  const wantBoost = input.nitro > 0.1 && car.nitro > 1.0 && gas > 0.08;

  car.boosting = wantBoost;
  if (wantBoost) car.nitro = Math.max(0, car.nitro - 25 * dt);
  else car.nitro = Math.min(100, car.nitro + (5.5 + car.slip * 15) * dt);

  const maxFwd = stats.maxSpeedMs + (wantBoost ? 15 : 0);
  let accel = 0;
  if (gas > 0.01) {
    const ratio = clamp(vFwd / maxFwd, 0, 1);
    const punch = 1.0 - Math.pow(ratio, 1.55) * 0.72;
    accel = stats.accel * gas * punch + (wantBoost ? 24 : 0);
  }
  car.braking = false;
  if (brk > 0.01) {
    if (vFwd > 1.2) {
      accel -= stats.braking * brk;
      car.braking = true;
    } else if (vFwd > -22) {
      accel -= 20 * brk;
    }
  }
  if (hb > 0.01) {
    car.braking = true;
    if (Math.abs(vFwd) > 1.2) accel -= Math.sign(vFwd) * 18;
  }

  const drag = 0.0020 * vFwd * Math.abs(vFwd) + 0.45 * vFwd;
  const nextFwdTarget = clamp(vFwd + (accel - drag) * dt, -22, 108);

  const absV = Math.abs(vFwd);
  // Super-friendly responsive open-world steering: nimble at city speed, rock-steady on highway!
  const steerCurve = 1.0 / (1.0 + absV * 0.019);
  const dirSign = vFwd >= -0.35 ? 1 : -1;
  const turnRamp = clamp(absV / 4.2, 0, 1);
  const driftBoost = hb ? 1.48 : Math.abs(vLat) > 6 ? 1.15 : 1.0;
  const targetYawRate = car.steer * 2.55 * stats.handling * steerCurve * driftBoost * turnRamp * dirSign;

  car.yawRate = lerp(car.yawRate, targetYawRate, clamp(dt * (hb ? 9 : 12), 0, 1));
  car.yaw += car.yawRate * dt;

  const nfx = Math.sin(car.yaw);
  const nfz = Math.cos(car.yaw);
  const nrx = -nfz;
  const nrz = nfx;
  const worldVx = car.vx + nfx * (nextFwdTarget - vFwd);
  const worldVz = car.vz + nfz * (nextFwdTarget - vFwd);
  const nextFwd = worldVx * nfx + worldVz * nfz;
  let nextLat = worldVx * nrx + worldVz * nrz;
  if (hb && absV > 6) {
    nextLat -= car.steer * 11.5 * dt;
  }

  // Friendly forgiving lateral grip with controlled glossy wet drift
  const wetMul = 1.0 - wetness * 0.16;
  const latGrip = (hb ? 2.8 : 9.4) * stats.handling * wetMul;
  nextLat = lerp(nextLat, 0, clamp(latGrip * dt, 0, 1));

  car.vx = nfx * nextFwd + nrx * nextLat;
  car.vz = nfz * nextFwd + nrz * nextLat;
  car.x += car.vx * dt;
  car.z += car.vz * dt;

  // Keep player cleanly out of buildings & ocean deep end
  const carR = 1.85;
  for (const b of colliders) {
    const cx = clamp(car.x, b.minX, b.maxX);
    const cz = clamp(car.z, b.minZ, b.maxZ);
    const dx = car.x - cx;
    const dz = car.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < carR * carR) {
      const d = Math.sqrt(d2);
      let nx = 0;
      let nz = 1;
      let pen = carR - d;
      if (d > 0.001) {
        nx = dx / d;
        nz = dz / d;
      } else {
        // Push out nearest face
        const dL = Math.abs(car.x - b.minX);
        const dR = Math.abs(b.maxX - car.x);
        const dT = Math.abs(car.z - b.minZ);
        const dB = Math.abs(b.maxZ - car.z);
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) { nx = -1; nz = 0; pen = carR + dL; }
        else if (m === dR) { nx = 1; nz = 0; pen = carR + dR; }
        else if (m === dT) { nx = 0; nz = -1; pen = carR + dT; }
        else { nx = 0; nz = 1; pen = carR + dB; }
      }
      car.x += nx * pen;
      car.z += nz * pen;
      const vn = car.vx * nx + car.vz * nz;
      if (vn < 0) {
        car.vx -= nx * vn * 1.25;
        car.vz -= nz * vn * 1.25;
        car.vx *= 0.86;
        car.vz *= 0.86;
        if (-vn > 3.5) hitStrength = Math.max(hitStrength, clamp(-vn / 20, 0.15, 1));
      }
    }
  }

  // Coastal sea & map outer boundary guardrail (can drive out on the Beach Pier!)
  const onPier = Math.abs(car.x) < 12.5 && car.z > 290 && car.z < 424;
  const maxZ = onPier ? 422 : 346;
  const minZ = -WORLD_HALF + 120;
  const maxX = 468;
  const minX = -WORLD_HALF + 120;
  if (car.z > maxZ) { car.z = maxZ; if (car.vz > 0) car.vz *= -0.35; }
  if (car.z < minZ) { car.z = minZ; if (car.vz < 0) car.vz *= -0.35; }
  if (car.x > maxX) { car.x = maxX; if (car.vx > 0) car.vx *= -0.35; }
  if (car.x < minX) { car.x = minX; if (car.vx < 0) car.vx *= -0.35; }

  const gy = Math.max(0, groundHeightAt(car.x, car.z));
  car.y = lerp(car.y, gy, clamp(dt * 18, 0, 1));
  car.speed = Math.hypot(car.vx, car.vz);
  car.slip = absV > 7 ? clamp(Math.abs(nextLat) / Math.max(absV * 0.42, 5.5), 0, 1.35) : 0;

  const targetPitch = clamp(-accel * 0.0020, -0.068, 0.06) - (wantBoost ? 0.028 : 0);
  const targetRoll = clamp(car.yawRate * clamp(absV / 26, 0, 1) * 0.048 + nextLat * 0.0018, -0.09, 0.09);
  car.pitch = lerp(car.pitch, targetPitch, clamp(dt * 9, 0, 1));
  car.roll = lerp(car.roll, targetRoll, clamp(dt * 9, 0, 1));

  const heatTarget = car.braking && car.speed > 12 ? clamp(car.speed / 62, 0.35, 1) : 0;
  car.brakeHeat = lerp(car.brakeHeat, heatTarget, clamp(dt * (heatTarget > car.brakeHeat ? 4.5 : 1.4), 0, 1));

  car.wheelSpin += (nextFwd / 0.37) * dt;
  const kmh = car.speed * 3.6;
  if (nextFwd < -0.9) {
    car.gear = -1;
    car.rpm = clamp(Math.abs(kmh) / 70, 0.2, 0.92);
  } else {
    const thresholds = [0, 52, 98, 148, 200, 258, 360];
    let g = 1;
    for (let i = 1; i <= 6; i++) if (kmh >= thresholds[i - 1]) g = i;
    if (g !== car.gear && car.gear > 0 && kmh > 36) upshift = true;
    car.gear = g;
    const lo = thresholds[g - 1];
    const hi = thresholds[g];
    car.rpm = clamp(0.18 + ((kmh - lo) / Math.max(hi - lo, 20)) * 0.78, 0.14, 0.98);
  }

  return { hitStrength, upshift };
}
