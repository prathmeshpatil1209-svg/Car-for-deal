import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  Camera,
  Car,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Smartphone,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ActionDrawer } from "./components/ActionDrawer";
import { GFX_PRESETS, TIMES, type GfxKey, type SteerMode, type TimeKey } from "./game/config";
import { CAR_SPECS } from "./game/dealership";
import { CAM_LABELS, OpenWorldEngine, type OpenWorldSnapshot } from "./game/engine";

const TIME_KEYS: TimeKey[] = ["golden", "noon", "dusk", "storm"];
const GFX_KEYS: GfxKey[] = ["balanced", "high", "ultra"];
const STEER_MODES: Array<{ id: SteerMode; label: string }> = [
  { id: "arrows", label: "Arrows" },
  { id: "wheel", label: "Wheel" },
  { id: "tilt", label: "Tilt" },
];

function HorizonLogo() {
  return (
    <div className="flex flex-col items-start select-none">
      <div className="flex items-center gap-3">
        <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-[0_4px_16px_rgba(255,106,36,0.55)]">
          <defs>
            <linearGradient id="hzSun" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffd17a" />
              <stop offset="55%" stopColor="#ff6e26" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="21" stroke="url(#hzSun)" strokeWidth="2.5" strokeOpacity="0.9" fill="rgba(9,13,21,0.52)" />
          <path d="M11 29C16 24 32 24 37 29" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M14 25C18 17 30 17 34 25" fill="url(#hzSun)" fillOpacity="0.9" />
          <path d="M9 33H39" stroke="rgba(255,255,255,0.8)" strokeWidth="2" strokeLinecap="round" />
          <path d="M15 37H33" stroke="#ff7a2f" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.85" />
        </svg>
        <div>
          <h1 className="font-display text-5xl sm:text-6xl font-extrabold tracking-[0.1em] text-white leading-none num-shadow">
            HORIZON
          </h1>
          <p className="font-display text-xs sm:text-sm font-bold tracking-[0.34em] uppercase text-orange-400 mt-1 num-shadow">
            Coastal Drive
          </p>
        </div>
      </div>
    </div>
  );
}

function VirtualWheel({ engine }: { engine: OpenWorldEngine | null }) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const activePtr = useRef<number | null>(null);
  const [deg, setDeg] = useState(0);

  const updateAngle = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el || !engine) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const raw = Math.atan2(clientX - cx, -(clientY - cy));
    const clamped = Math.max(-1.15, Math.min(1.15, raw));
    const norm = -clamped / 1.15;
    setDeg((clamped * 180) / Math.PI);
    engine.setWheelInput(norm, true);
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePtr.current = e.pointerId;
    updateAngle(e.clientX, e.clientY);
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePtr.current !== e.pointerId) return;
    updateAngle(e.clientX, e.clientY);
  };

  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePtr.current !== e.pointerId) return;
    activePtr.current = null;
    setDeg(0);
    engine?.setWheelInput(0, false);
  };

  return (
    <div
      ref={wheelRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      role="slider"
      aria-label="Steering wheel"
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={Math.round(-deg)}
      style={{ transform: `rotate(${deg}deg)` }}
      className="w-28 h-28 rounded-full border-[5px] border-white/60 bg-slate-950/55 shadow-2xl flex items-center justify-center relative touch-none cursor-grab active:cursor-grabbing"
    >
      <div className="w-full h-2 bg-white/35 absolute top-1/2 -translate-y-1/2" />
      <div className="w-2 h-1/2 bg-white/35 absolute bottom-0 left-1/2 -translate-x-1/2" />
      <div className="w-3.5 h-3.5 rounded-full bg-orange-500 absolute top-1 left-1/2 -translate-x-1/2" />
      <div className="w-7 h-7 rounded-full border-2 border-orange-400 bg-slate-900" />
    </div>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const gaugeRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<OpenWorldEngine | null>(null);
  const [snap, setSnap] = useState<OpenWorldSnapshot | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const autoStart = new URLSearchParams(window.location.search).get("autostart") === "1";
    const engine = new OpenWorldEngine(
      el,
      {
        onSnapshot: (next) => setSnap(next),
      },
      autoStart,
    );
    engineRef.current = engine;
    engine.setHudCanvases(minimapRef.current, gaugeRef.current);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setHudCanvases(minimapRef.current, gaugeRef.current);
  }, [snap?.phase]);

  const bindTouch = (field: "left" | "right" | "gas" | "brake" | "handbrake" | "nitro") => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.classList.add("pressed");
      engineRef.current?.setTouchInput(field, 1);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.currentTarget.classList.remove("pressed");
      engineRef.current?.setTouchInput(field, 0);
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.currentTarget.classList.remove("pressed");
      engineRef.current?.setTouchInput(field, 0);
    },
    onPointerLeave: (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.buttons === 0) {
        e.currentTarget.classList.remove("pressed");
        engineRef.current?.setTouchInput(field, 0);
      }
    },
  });

  const activeSpec = snap ? CAR_SPECS[snap.activeCar.modelId] : null;
  const interactPrompt = (() => {
    if (!snap || snap.phase !== "playing" || snap.drawerMode) return null;
    if (snap.nearbyListing && !snap.nearbyListing.sold) {
      const sp = CAR_SPECS[snap.nearbyListing.modelId];
      return {
        label: `Inspect ${sp.name} — $${snap.nearbyListing.price.toLocaleString()}`,
        sub: "Negotiate & Buy",
        color: "#22d3ee",
      };
    }
    if (snap.nearbyZone?.id === "showroom") {
      return { label: "Showroom Sales Desk", sub: "Review Buyer Offers", color: "#ff7a2f" };
    }
    if (snap.nearbyZone?.id === "garage") {
      return { label: "Paint & Tune Garage", sub: "Wash · Repair · Repaint · Upgrade", color: "#a855f7" };
    }
    if (snap.nearbyZone?.id === "market" || snap.nearbyZone?.id === "harbor") {
      const hasCar = snap.listings.some((l) => !l.sold && l.zoneId === snap.nearbyZone?.id);
      if (hasCar) {
        return { label: `Browse ${snap.nearbyZone.label}`, sub: "See Cars For Sale", color: snap.nearbyZone.color };
      }
    }
    return null;
  })();

  const drawerKey = snap
    ? `${snap.drawerMode ?? "none"}-${snap.nearbyListing?.uid ?? "none"}-${snap.activeCar.uid}`
    : "none";

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#080b12]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* TITLE SCREEN OVERLAY */}
      {snap?.phase === "title" && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10 bg-gradient-to-t from-black/70 via-black/15 to-black/35">
          <div className="flex items-start justify-between gap-4">
            <HorizonLogo />
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {TIME_KEYS.map((tk) => (
                <button
                  key={tk}
                  type="button"
                  onClick={() => engineRef.current?.setTimeKey(tk)}
                  className={`hud-btn px-2.5 py-1.5 rounded-lg text-[11px] font-display font-bold uppercase tracking-wider cursor-pointer ${
                    snap.timeKey === tk ? "hud-btn-active" : ""
                  }`}
                >
                  {TIMES[tk].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="space-y-3 pointer-events-auto">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  data-start="true"
                  onClick={() => engineRef.current?.startGame()}
                  className="cta-primary px-9 py-3.5 rounded-xl font-display text-lg font-extrabold tracking-wider uppercase flex items-center gap-2.5 cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Drive Now
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  aria-label={snap.muted ? "Unmute audio" : "Mute audio"}
                  className="hud-btn w-12 h-12 rounded-xl flex items-center justify-center cursor-pointer"
                >
                  {snap.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>
              </div>
              <p className="text-xs font-medium text-white/80 tracking-wide num-shadow">
                WASD Drive &nbsp;·&nbsp; Drag Orbit &nbsp;·&nbsp; E Buy / Tune / Sell &nbsp;·&nbsp; G Garage &nbsp;·&nbsp; C Cam &nbsp;·&nbsp; Shift Nitro
              </p>
            </div>

            <div className="hud-panel rounded-xl px-4 py-2.5 text-right pointer-events-auto self-start sm:self-end">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Dealership Cash &nbsp;·&nbsp; {snap.save.ownedCars.length} {snap.save.ownedCars.length === 1 ? "Car" : "Cars"}
              </div>
              <div className="font-display text-2xl font-extrabold text-emerald-400 tabular-nums leading-tight">
                ${snap.save.cash.toLocaleString()}
              </div>
              {activeSpec && (
                <div className="text-xs font-semibold text-white/80">
                  {activeSpec.name} · {snap.activeCar.finish.toUpperCase()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE OPEN-WORLD HUD */}
      {snap && snap.phase !== "title" && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          {/* Top-Left: Minimap + Dealership Cash/Car Card */}
          <div className="absolute top-3 left-3 sm:top-4 sm:left-4 flex flex-col sm:flex-row items-start gap-2 sm:gap-2.5">
            <div className="hud-panel rounded-2xl p-1 w-[84px] h-[84px] sm:w-[132px] sm:h-[132px] sm:p-1.5 overflow-hidden shrink-0">
              <canvas ref={minimapRef} className="w-full h-full block rounded-xl" aria-label="City minimap" />
            </div>
            <div className="hud-panel rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-[116px] sm:min-w-[162px]">
              <div className="font-display text-sm sm:text-xl font-extrabold text-emerald-400 tabular-nums leading-tight">
                ${snap.save.cash.toLocaleString()}
              </div>
              <div className="text-[11px] sm:text-xs font-bold text-white truncate max-w-[112px] sm:max-w-[145px]">
                {activeSpec?.name ?? "Vehicle"}
              </div>
              <div className="text-[10px] font-semibold text-slate-300 truncate max-w-[112px] sm:max-w-[145px] mt-0.5">
                {snap.zoneLabel}
              </div>
              {snap.gamepadName && (
                <div className="text-[10px] font-semibold text-cyan-300 flex items-center gap-1 mt-1 truncate max-w-[120px] sm:max-w-[145px]">
                  <Gamepad2 className="w-3 h-3 shrink-0" />
                  Pad Connected
                </div>
              )}
            </div>
          </div>

          {/* Top-Right: Compact Utility Icons */}
          <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex flex-col items-end gap-1 pointer-events-auto">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => engineRef.current?.cycleCamera()}
                title={`Camera: ${CAM_LABELS[snap.camMode]}`}
                aria-label="Switch camera view"
                className="hud-btn w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openFleetDrawer()}
                title="Garage & Fast Travel (G)"
                aria-label="Open garage and fast travel"
                className="hud-btn h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-display font-bold cursor-pointer"
              >
                <Car className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-400" />
                <span className="hidden sm:inline">Garage</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleTouchControls()}
                title="Toggle touch controls"
                aria-label="Toggle touch controls"
                className={`hud-btn w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center cursor-pointer ${
                  snap.touchVisible ? "hud-btn-active" : ""
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                title="Mute / Unmute (M)"
                aria-label={snap.muted ? "Unmute audio" : "Mute audio"}
                className="hud-btn w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center cursor-pointer"
              >
                {snap.muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.resetToRoad()}
                title="Reset to nearest road (R)"
                aria-label="Reset car to nearest road"
                className="hud-btn w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleFullscreen()}
                title="Fullscreen"
                aria-label="Toggle fullscreen"
                className="hud-btn w-9 h-9 rounded-lg hidden sm:flex items-center justify-center cursor-pointer"
              >
                {snap.isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                title="Pause & Settings (P / Esc)"
                aria-label="Pause and settings"
                className="hud-btn w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>
            <div className="text-[10px] font-display font-bold text-white/55 num-shadow pr-1 tabular-nums">
              {snap.fps} FPS · {TIMES[snap.timeKey].label}
            </div>
          </div>

          {/* Center-Top Toast Notification */}
          {snap.toastVisible && snap.toastText && (
            <div className="absolute top-[168px] sm:top-5 left-1/2 -translate-x-1/2 max-w-[92vw] px-3.5 py-1.5 rounded-full hud-panel border-white/20 text-[11px] sm:text-sm font-bold text-white text-center truncate num-shadow">
              <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ backgroundColor: snap.toastColor }} />
              {snap.toastText}
            </div>
          )}

          {/* Context-Sensitive Interact Prompt */}
          {interactPrompt && (
            <div className="absolute left-3 sm:left-1/2 sm:-translate-x-1/2 bottom-4 sm:bottom-8 max-w-[calc(100vw-150px)] sm:max-w-none pointer-events-auto">
              <button
                type="button"
                onClick={() => engineRef.current?.openInteract()}
                style={{ borderColor: interactPrompt.color }}
                className="hud-panel px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl border-2 flex items-center gap-2.5 sm:gap-3 hover:scale-105 active:scale-95 transition-transform cursor-pointer w-full sm:w-auto"
              >
                <span
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-md font-display font-extrabold text-xs sm:text-sm flex items-center justify-center text-slate-950 shrink-0"
                  style={{ backgroundColor: interactPrompt.color }}
                >
                  E
                </span>
                <div className="text-left min-w-0">
                  <div className="font-display font-extrabold text-xs sm:text-sm text-white leading-tight truncate">
                    {interactPrompt.label}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-medium text-slate-300 leading-tight truncate">{interactPrompt.sub}</div>
                </div>
              </button>
            </div>
          )}

          {/* Bottom-Left Desktop Key Hints */}
          {!snap.touchVisible && (
            <div className="hidden md:flex items-center gap-2.5 absolute bottom-4 left-4 text-[11px] text-white/75 font-medium num-shadow">
              <span><span className="kbd-chip">WASD</span> Drive</span>
              <span><span className="kbd-chip">Space</span> Drift</span>
              <span><span className="kbd-chip">Shift</span> Nitro</span>
              <span><span className="kbd-chip">E</span> Interact</span>
              <span><span className="kbd-chip">G</span> Garage</span>
              <span><span className="kbd-chip">C</span> Cam</span>
            </div>
          )}

          {/* Bottom-Right Speedometer Gauge */}
          <div
            className={`absolute right-3 sm:right-4 transition-all ${
              snap.touchVisible ? "bottom-36 sm:bottom-4 w-[106px] h-[106px] sm:w-[144px] sm:h-[144px]" : "bottom-3 sm:bottom-4 w-[124px] h-[124px] sm:w-[152px] sm:h-[152px]"
            }`}
          >
            <canvas ref={gaugeRef} className="w-full h-full block" aria-label="Speedometer gauge" />
          </div>

          {/* Friendly Mobile Touch Controls */}
          {snap.touchVisible && snap.phase === "playing" && !snap.drawerMode && (
            <div className="absolute inset-x-3 bottom-3 flex items-end justify-between pointer-events-none">
              <div className="pointer-events-auto flex items-end gap-2.5">
                {snap.steerMode === "wheel" ? (
                  <VirtualWheel engine={engineRef.current} />
                ) : snap.steerMode === "tilt" ? (
                  <div className="hud-panel px-3 py-2 rounded-xl text-[11px] font-bold text-cyan-300">
                    Tilt phone to steer
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      aria-label="Steer left"
                      {...bindTouch("left")}
                      className="touch-btn w-16 h-16 rounded-2xl flex items-center justify-center"
                    >
                      <ChevronLeft className="w-8 h-8" />
                    </button>
                    <button
                      type="button"
                      aria-label="Steer right"
                      {...bindTouch("right")}
                      className="touch-btn w-16 h-16 rounded-2xl flex items-center justify-center"
                    >
                      <ChevronRight className="w-8 h-8" />
                    </button>
                  </>
                )}
              </div>

              <div className="pointer-events-auto flex items-end gap-2">
                <button
                  type="button"
                  aria-label="Drift handbrake"
                  {...bindTouch("handbrake")}
                  className="touch-btn w-12 h-12 rounded-xl font-display font-bold text-[10px] uppercase"
                >
                  DRIFT
                </button>
                <button
                  type="button"
                  aria-label="Nitro boost"
                  {...bindTouch("nitro")}
                  className="touch-btn touch-nitro w-13 h-13 rounded-xl flex items-center justify-center"
                >
                  <Flame className="w-6 h-6 text-sky-300" />
                </button>
                <button
                  type="button"
                  aria-label="Brake and reverse"
                  {...bindTouch("brake")}
                  className="touch-btn touch-brake w-14 h-16 rounded-2xl font-display font-extrabold text-[11px]"
                >
                  BRK
                </button>
                <button
                  type="button"
                  aria-label="Accelerate"
                  {...bindTouch("gas")}
                  className="touch-btn touch-gas w-16 h-20 rounded-2xl font-display font-extrabold text-xs"
                >
                  GAS
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PAUSE / SETTINGS MODAL */}
      {snap?.phase === "paused" && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/55 pointer-events-auto">
          <div className="hud-panel w-full max-w-md rounded-2xl p-5 space-y-4 text-slate-100">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="font-display text-2xl font-extrabold flex items-center gap-2">
                <Settings className="w-5 h-5 text-orange-400" />
                Paused &amp; Settings
              </h2>
              <span className="font-display text-sm font-bold text-emerald-400 tabular-nums">
                ${snap.save.cash.toLocaleString()}
              </span>
            </div>

            {/* Lighting */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Time &amp; Weather</div>
              <div className="grid grid-cols-4 gap-1.5">
                {TIME_KEYS.map((tk) => (
                  <button
                    key={tk}
                    type="button"
                    onClick={() => engineRef.current?.setTimeKey(tk)}
                    className={`hud-btn py-2 rounded-lg text-xs font-display font-bold cursor-pointer ${
                      snap.timeKey === tk ? "hud-btn-active" : ""
                    }`}
                  >
                    {TIMES[tk].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Graphics */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Graphics Quality</div>
              <div className="grid grid-cols-3 gap-1.5">
                {GFX_KEYS.map((gk) => (
                  <button
                    key={gk}
                    type="button"
                    onClick={() => engineRef.current?.setGfx(gk)}
                    className={`hud-btn py-2 rounded-lg text-xs font-display font-bold cursor-pointer ${
                      snap.gfx === gk ? "hud-btn-active" : ""
                    }`}
                  >
                    {GFX_PRESETS[gk].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Friendly Controls */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Touch Steering Mode</div>
              <div className="grid grid-cols-3 gap-1.5">
                {STEER_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => engineRef.current?.setSteerMode(m.id)}
                    className={`hud-btn py-2 rounded-lg text-xs font-display font-bold cursor-pointer ${
                      snap.steerMode === m.id ? "hud-btn-active" : ""
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-slate-200">Auto-Gas Assist</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setAutoGas(!snap.autoGas)}
                  className={`hud-btn px-3.5 py-1 rounded-lg text-xs font-display font-bold cursor-pointer ${
                    snap.autoGas ? "hud-btn-active" : ""
                  }`}
                >
                  {snap.autoGas ? "ON" : "OFF"}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                  <span>Steering Sensitivity</span>
                  <span className="font-display text-orange-400 tabular-nums">{Math.round(snap.steerSens * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.45}
                  step={0.05}
                  value={snap.steerSens}
                  onChange={(e) => engineRef.current?.setSteerSens(Number(e.target.value))}
                  aria-label="Steering sensitivity"
                  className="w-full accent-orange-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="cta-primary flex-1 py-2.5 rounded-xl font-display font-extrabold text-sm cursor-pointer"
              >
                Resume Driving
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.resetToRoad();
                  engineRef.current?.togglePause();
                }}
                className="hud-btn px-3.5 py-2.5 rounded-xl font-display font-bold text-xs cursor-pointer"
              >
                Reset Car
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.goToTitle()}
                className="hud-btn px-3.5 py-2.5 rounded-xl font-display font-bold text-xs cursor-pointer"
              >
                Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEALERSHIP / MARKET / GARAGE / FLEET DRAWER */}
      {snap && <ActionDrawer key={drawerKey} snap={snap} engine={engineRef.current} />}
    </div>
  );
}
