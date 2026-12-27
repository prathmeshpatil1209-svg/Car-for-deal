import { clamp } from "./math";

export class SoundEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  muted = false;
  ready = false;

  private eng1: OscillatorNode | null = null;
  private eng2: OscillatorNode | null = null;
  private eng3: OscillatorNode | null = null;
  private sub: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  init(): void {
    if (this.ready) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.34;
      master.connect(ctx.destination);

      // Rich V10/hypercar harmonic stack
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = "lowpass";
      engFilter.frequency.value = 460;
      engFilter.Q.value = 2.6;
      const engGain = ctx.createGain();
      engGain.gain.value = 0;
      engFilter.connect(engGain);
      engGain.connect(master);

      const eng1 = ctx.createOscillator();
      eng1.type = "sawtooth";
      eng1.frequency.value = 58;
      const eng2 = ctx.createOscillator();
      eng2.type = "triangle";
      eng2.frequency.value = 116;
      const eng3 = ctx.createOscillator();
      eng3.type = "sawtooth";
      eng3.frequency.value = 87;
      const sub = ctx.createOscillator();
      sub.type = "sine";
      sub.frequency.value = 29;

      const g2 = ctx.createGain();
      g2.gain.value = 0.36;
      const g3 = ctx.createGain();
      g3.gain.value = 0.16;
      const gSub = ctx.createGain();
      gSub.gain.value = 0.58;

      eng1.connect(engFilter);
      eng2.connect(g2);
      g2.connect(engFilter);
      eng3.connect(g3);
      g3.connect(engFilter);
      sub.connect(gSub);
      gSub.connect(engFilter);
      eng1.start();
      eng2.start();
      eng3.start();
      sub.start();

      // Turbocharger spool whistle
      const turboOsc = ctx.createOscillator();
      turboOsc.type = "sine";
      turboOsc.frequency.value = 880;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain);
      turboGain.connect(master);
      turboOsc.start();

      const nLen = Math.floor(ctx.sampleRate * 1.5);
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const data = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) data[i] = Math.random() * 2 - 1;

      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = nBuf;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = "bandpass";
      screechFilter.frequency.value = 1650;
      screechFilter.Q.value = 6.2;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;
      screechSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      screechSrc.start();

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = nBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.value = 390;
      windFilter.Q.value = 0.85;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      // Ambient storm rain bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = nBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = "highpass";
      rainFilter.frequency.value = 1850;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();

      this.ctx = ctx;
      this.master = master;
      this.eng1 = eng1;
      this.eng2 = eng2;
      this.eng3 = eng3;
      this.sub = sub;
      this.engFilter = engFilter;
      this.engGain = engGain;
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;
      this.screechGain = screechGain;
      this.screechFilter = screechFilter;
      this.windGain = windGain;
      this.windFilter = windFilter;
      this.rainGain = rainGain;
      this.ready = true;
    } catch {
      // Audio unavailable
    }
  }

  update(
    rpmNorm: number,
    throttle: number,
    slipAmt: number,
    speedMs: number,
    boosting: boolean,
    rainAmount: number,
    active: boolean,
  ): void {
    if (!this.ready || !this.ctx || !this.eng1 || !this.eng2 || !this.eng3 || !this.sub) return;
    if (!this.engFilter || !this.engGain || !this.turboOsc || !this.turboGain) return;
    if (!this.screechFilter || !this.screechGain || !this.windFilter || !this.windGain || !this.rainGain) return;

    const t = this.ctx.currentTime;
    const muteScale = active ? 1 : 0.12;
    const baseFreq = 44 + rpmNorm * 176 + (boosting ? 38 : 0);
    this.eng1.frequency.setTargetAtTime(baseFreq, t, 0.025);
    this.eng2.frequency.setTargetAtTime(baseFreq * 1.995, t, 0.025);
    this.eng3.frequency.setTargetAtTime(baseFreq * 1.498, t, 0.025);
    this.sub.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.025);
    this.engFilter.frequency.setTargetAtTime(280 + rpmNorm * 1350 + throttle * 680 + (boosting ? 560 : 0), t, 0.035);
    this.engGain.gain.setTargetAtTime((0.12 + throttle * 0.16 + rpmNorm * 0.09 + (boosting ? 0.1 : 0)) * muteScale, t, 0.035);

    this.turboOsc.frequency.setTargetAtTime(760 + rpmNorm * 1650 + (boosting ? 760 : 0), t, 0.05);
    this.turboGain.gain.setTargetAtTime((Math.max(rpmNorm - 0.32, 0) * 0.026 + (boosting ? 0.05 : 0)) * muteScale, t, 0.05);

    const sc = clamp(slipAmt * clamp(speedMs / 16, 0, 1), 0, 1);
    this.screechFilter.frequency.setTargetAtTime(1420 + sc * 540, t, 0.04);
    this.screechGain.gain.setTargetAtTime(sc * 0.13 * muteScale, t, 0.04);

    const wf = clamp(speedMs / 75, 0, 1);
    this.windFilter.frequency.setTargetAtTime(260 + wf * 980, t, 0.06);
    this.windGain.gain.setTargetAtTime(wf * wf * 0.15 * muteScale, t, 0.06);

    this.rainGain.gain.setTargetAtTime(rainAmount * 0.095 * (active ? 1 : 0.45), t, 0.18);
  }

  beep(freq = 660, dur = 0.14, gain = 0.16): void {
    if (!this.ready || this.muted || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  exhaustPop(): void {
    if (!this.ready || this.muted || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(92 + Math.random() * 22, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.08);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.1);
  }

  thud(strength = 0.6): void {
    if (!this.ready || this.muted || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(118, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.16);
    g.gain.setValueAtTime(clamp(strength, 0.1, 0.9) * 0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.34, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ready = false;
  }
}

export function vibrate(ms: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore
  }
}
