import { useState } from "react";
import { X, Sparkles, Wrench, Paintbrush, Gauge, DollarSign, Car, MapPin } from "lucide-react";
import {
  CAR_SPECS,
  FINISH_OPTIONS,
  PAINT_COST,
  PAINT_SWATCHES,
  RIM_SWATCHES,
  WASH_COST,
  computeCarValue,
  computeEffectiveStats,
  getRepairCost,
  getUpgradeCost,
  type PaintFinish,
} from "../game/dealership";
import type { OpenWorldEngine, OpenWorldSnapshot } from "../game/engine";
import { WORLD_ZONES } from "../game/worldData";

interface ActionDrawerProps {
  snap: OpenWorldSnapshot;
  engine: OpenWorldEngine | null;
}

export function ActionDrawer({ snap, engine }: ActionDrawerProps) {
  const [bidDelta, setBidDelta] = useState(0);
  const [negFeedback, setNegFeedback] = useState("");
  const [selectedFinish, setSelectedFinish] = useState<PaintFinish>(snap.activeCar.finish);
  const [selectedColor, setSelectedColor] = useState(snap.activeCar.color);
  const [selectedRim, setSelectedRim] = useState(snap.activeCar.rimColor);
  const [askBoost, setAskBoost] = useState(8);

  if (!snap.drawerMode || !engine) return null;

  const activeCar = snap.activeCar;
  const activeSpec = CAR_SPECS[activeCar.modelId];
  const fairVal = computeCarValue(activeCar);
  const stats = computeEffectiveStats(activeCar);

  const handleClose = () => {
    setNegFeedback("");
    setBidDelta(0);
    engine.closeDrawer();
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto bg-black/45">
      <div className="hud-panel w-full max-w-xl rounded-2xl p-5 text-slate-100 max-h-[86vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3 mb-4">
          <div>
            <div className="text-[11px] font-bold tracking-widest uppercase text-orange-400">
              {snap.drawerMode === "market_car" && "Car For Sale"}
              {snap.drawerMode === "showroom" && "Your Showroom Sales"}
              {snap.drawerMode === "garage" && "Custom Paint & Performance"}
              {snap.drawerMode === "fleet" && "Garage & Fast Travel"}
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
              {snap.drawerMode === "market_car" && snap.nearbyListing
                ? CAR_SPECS[snap.nearbyListing.modelId].name
                : snap.drawerMode === "fleet"
                ? `${snap.save.ownedCars.length} Owned Vehicles`
                : activeSpec.name}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Cash</div>
              <div className="font-display text-lg font-extrabold text-emerald-400 tabular-nums">
                ${snap.save.cash.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close panel"
              className="hud-btn w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* BUY / NEGOTIATE CAR FOR SALE */}
        {snap.drawerMode === "market_car" && snap.nearbyListing && (() => {
          const item = snap.nearbyListing;
          const spec = CAR_SPECS[item.modelId];
          const bidPrice = Math.max(Math.round(item.minPrice * 0.85), item.price + bidDelta);
          const estResale = computeCarValue(item);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Asking</div>
                  <div className="font-display text-lg font-bold text-white tabular-nums">${item.price.toLocaleString()}</div>
                </div>
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Est. Value</div>
                  <div className="font-display text-lg font-bold text-cyan-300 tabular-nums">${estResale.toLocaleString()}</div>
                </div>
                <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Condition</div>
                  <div className="font-display text-lg font-bold text-amber-300 tabular-nums">{item.condition}%</div>
                </div>
              </div>

              <div className="text-xs text-slate-300 flex items-center justify-between bg-white/5 rounded-xl px-3.5 py-2.5 border border-white/10">
                <span>{spec.classLabel} · {item.finish.toUpperCase()} finish · Seller: {item.sellerName}</span>
                <span className="font-display font-bold text-white">{Math.round(spec.maxSpeedMs * 3.6)} km/h</span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-300">Your Offer</span>
                  <span className="font-display text-base text-orange-400 tabular-nums">${bidPrice.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min={Math.round((item.minPrice * 0.85 - item.price) / 500) * 500}
                  max={0}
                  step={500}
                  value={bidDelta}
                  onChange={(e) => setBidDelta(Number(e.target.value))}
                  className="w-full accent-orange-500 cursor-pointer"
                  aria-label="Offer amount slider"
                />
                {negFeedback && (
                  <p className="text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                    {negFeedback}
                  </p>
                )}
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const res = engine.buyListing(item.uid, bidPrice);
                    if (!res.ok) setNegFeedback(res.message);
                  }}
                  className="cta-primary flex-1 py-2.5 rounded-xl font-display font-extrabold text-sm cursor-pointer"
                >
                  Make Offer (${bidPrice.toLocaleString()})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = engine.buyListing(item.uid, item.price);
                    if (!res.ok) setNegFeedback(res.message);
                  }}
                  className="hud-btn px-4 py-2.5 rounded-xl font-display font-bold text-sm cursor-pointer"
                >
                  Buy Now
                </button>
              </div>
            </div>
          );
        })()}

        {/* SHOWROOM SELL OFFERS */}
        {snap.drawerMode === "showroom" && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Paid</div>
                <div className="font-display text-base font-bold text-slate-200 tabular-nums">${activeCar.paidPrice.toLocaleString()}</div>
              </div>
              <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Market Value</div>
                <div className="font-display text-base font-bold text-cyan-300 tabular-nums">${fairVal.toLocaleString()}</div>
              </div>
              <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Total Profit</div>
                <div className="font-display text-base font-bold text-emerald-400 tabular-nums">
                  ${snap.save.totalProfit.toLocaleString()}
                </div>
              </div>
            </div>

            {snap.save.ownedCars.length <= 1 && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
                Visit the Luxury Car Market or Street Meet to buy another car before selling your last ride.
              </p>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Live Buyer Offers</span>
                <button
                  type="button"
                  onClick={() => { setNegFeedback(""); engine.refreshOffers(); }}
                  className="hud-btn px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  New Buyers
                </button>
              </div>
              {snap.activeOffers.map((offer) => {
                const counterPrice = Math.round((offer.offerPrice * (1 + askBoost / 100)) / 500) * 500;
                const estProfit = offer.offerPrice - activeCar.paidPrice;
                return (
                  <div key={offer.id} className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-sm text-white">{offer.buyerName}</div>
                        <div className="text-[11px] text-slate-400">
                          {offer.mood === "eager" ? "Eager buyer" : offer.mood === "lowball" ? "Bargain hunter" : "Serious offer"} · {offer.patience} counter left
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-display text-lg font-extrabold text-emerald-400 tabular-nums">
                          ${offer.offerPrice.toLocaleString()}
                        </div>
                        <div className={`text-[11px] font-semibold tabular-nums ${estProfit >= 0 ? "text-emerald-300" : "text-rose-400"}`}>
                          {estProfit >= 0 ? `+$${estProfit.toLocaleString()}` : `-$${Math.abs(estProfit).toLocaleString()}`}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={snap.save.ownedCars.length <= 1}
                        onClick={() => engine.acceptOffer(offer.id)}
                        className="cta-primary flex-1 py-2 rounded-lg text-xs font-display font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        <DollarSign className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
                        Accept Offer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const msg = engine.counterOffer(offer.id, counterPrice);
                          if (msg) setNegFeedback(msg);
                        }}
                        className="hud-btn px-3 py-2 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Counter ${counterPrice.toLocaleString()}
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <span>Counter Markup (+{askBoost}%)</span>
                <input
                  type="range"
                  min={4}
                  max={24}
                  step={2}
                  value={askBoost}
                  onChange={(e) => setAskBoost(Number(e.target.value))}
                  className="w-36 accent-orange-500 cursor-pointer"
                  aria-label="Counter offer markup"
                />
              </div>
              {negFeedback && (
                <p className="text-xs font-medium text-cyan-200 bg-cyan-500/10 border border-cyan-500/30 rounded-lg px-3 py-2">
                  {negFeedback}
                </p>
              )}
            </div>
          </div>
        )}

        {/* CUSTOM PAINT & TUNING GARAGE */}
        {snap.drawerMode === "garage" && (() => {
          const repairCost = getRepairCost(activeCar);
          const engCost = getUpgradeCost(activeCar, "engine");
          const turCost = getUpgradeCost(activeCar, "turbo");
          const hndCost = getUpgradeCost(activeCar, "handling");
          const finObj = FINISH_OPTIONS.find((f) => f.id === selectedFinish) ?? FINISH_OPTIONS[0];
          const paintTotal = PAINT_COST + finObj.price;

          return (
            <div className="space-y-4">
              {/* Wash & Repair */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => engine.garageWash()}
                  className="hud-btn py-2.5 px-3 rounded-xl flex items-center justify-between text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-cyan-300" /> Detail Wash ({activeCar.cleanliness}%)</span>
                  <span className="text-emerald-300 font-display">${WASH_COST}</span>
                </button>
                <button
                  type="button"
                  disabled={repairCost <= 0}
                  onClick={() => engine.garageRepair()}
                  className="hud-btn py-2.5 px-3 rounded-xl flex items-center justify-between text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  <span className="flex items-center gap-1.5"><Wrench className="w-3.5 h-3.5 text-amber-300" /> Repair ({activeCar.condition}%)</span>
                  <span className="text-emerald-300 font-display">{repairCost > 0 ? `$${repairCost.toLocaleString()}` : "Mint"}</span>
                </button>
              </div>

              {/* Paint & Reflective Finish */}
              <div className="bg-white/5 rounded-xl p-3.5 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Paintbrush className="w-3.5 h-3.5 text-purple-300" /> Body Paint & Reflective Finish
                  </span>
                  <span className="font-display text-xs text-purple-300">${paintTotal.toLocaleString()}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PAINT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.name}
                      aria-label={`Paint ${sw.name}`}
                      onClick={() => setSelectedColor(sw.hex)}
                      style={{ backgroundColor: sw.hex }}
                      className={`swatch-btn cursor-pointer ${selectedColor === sw.hex ? "swatch-btn-active" : ""}`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FINISH_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFinish(f.id)}
                      className={`hud-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        selectedFinish === f.id ? "hud-btn-active" : ""
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 font-semibold">Rims:</span>
                    {RIM_SWATCHES.map((r) => (
                      <button
                        key={r.hex}
                        type="button"
                        title={r.name}
                        aria-label={`Rim ${r.name}`}
                        onClick={() => setSelectedRim(r.hex)}
                        style={{ backgroundColor: r.hex }}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                          selectedRim === r.hex ? "border-white scale-110" : "border-white/30"
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => engine.garagePaint(selectedColor, selectedFinish, selectedRim, finObj.price)}
                    className="cta-primary px-4 py-1.5 rounded-lg text-xs font-display font-extrabold cursor-pointer"
                  >
                    Apply Finish
                  </button>
                </div>
              </div>

              {/* Performance Upgrades */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                  <span className="flex items-center gap-1.5"><Gauge className="w-3.5 h-3.5 text-orange-400" /> Performance Upgrades</span>
                  <span className="text-slate-400">{stats.hp} HP · Est. ${fairVal.toLocaleString()}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { k: "engine" as const, label: "Engine", lvl: activeCar.engineLvl, cost: engCost },
                    { k: "turbo" as const, label: "Turbo", lvl: activeCar.turboLvl, cost: turCost },
                    { k: "handling" as const, label: "Handling", lvl: activeCar.handlingLvl, cost: hndCost },
                  ].map((u) => (
                    <button
                      key={u.k}
                      type="button"
                      disabled={u.cost <= 0}
                      onClick={() => engine.garageUpgrade(u.k)}
                      className="hud-btn p-2.5 rounded-xl text-left cursor-pointer disabled:opacity-45"
                    >
                      <div className="text-xs font-bold text-white">{u.label} Lv.{u.lvl}/3</div>
                      <div className="font-display text-xs text-emerald-300 mt-1">
                        {u.cost > 0 ? `$${u.cost.toLocaleString()}` : "MAXED"}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* GARAGE FLEET & FAST TRAVEL */}
        {snap.drawerMode === "fleet" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Car className="w-3.5 h-3.5" /> Switch Vehicle
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {snap.save.ownedCars.map((c) => {
                  const sp = CAR_SPECS[c.modelId];
                  const isAct = c.uid === snap.save.activeCarUid;
                  return (
                    <button
                      key={c.uid}
                      type="button"
                      onClick={() => engine.switchActiveCar(c.uid)}
                      className={`hud-btn p-3 rounded-xl text-left flex items-center justify-between cursor-pointer ${
                        isAct ? "hud-btn-active" : ""
                      }`}
                    >
                      <div>
                        <div className="font-display font-extrabold text-sm">{sp.name}</div>
                        <div className="text-[11px] opacity-80">{c.finish.toUpperCase()} · {c.condition}% cond</div>
                      </div>
                      <span
                        className="w-6 h-6 rounded-full border border-white/50 shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Fast Travel Across Map
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {WORLD_ZONES.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => engine.teleportToZone(z.id)}
                    className="hud-btn px-3 py-2 rounded-xl text-xs font-bold text-left cursor-pointer"
                  >
                    <div className="text-[10px]" style={{ color: z.color }}>{z.shortLabel}</div>
                    <div className="text-white truncate">{z.label}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
