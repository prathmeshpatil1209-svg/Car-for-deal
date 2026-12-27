import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { SoundEngine, vibrate } from "./audio";
import { buildCarRig, type CarRig } from "./carModels";
import { GFX_PRESETS, TIMES, type GfxKey, type SteerMode, type TimeKey } from "./config";
import {
  CAR_SPECS,
  WASH_COST,
  PAINT_COST,
  computeCarValue,
  computeEffectiveStats,
  counterBuyerOffer,
  createInitialListings,
  generateBuyerOffers,
  getRepairCost,
  getUpgradeCost,
  loadSave,
  negotiatePurchase,
  persistSave,
  type BuyerOffer,
  type DealershipSave,
  type MarketListing,
  type OwnedCar,
  type PaintFinish,
} from "./dealership";
import { createDrivenCarState, stepOpenWorldCar, type DrivenCarState, type DrivingInput } from "./driving";
import { clamp, damp, lerp, wrapAngle } from "./math";
import { createProceduralTextures, type TextureBundle } from "./textures";
import {
  generateCityLayout,
  getNearestRoadSpot,
  getZoneAt,
  groundHeightAt,
  ROAD_WIDTH,
  ROAD_XS,
  ROAD_ZS,
  TRAFFIC_DEFS,
  WORLD_ZONES,
  type WorldZone,
} from "./worldData";

export type AppPhase = "title" | "playing" | "paused";
export type DrawerMode = null | "showroom" | "market_car" | "garage" | "fleet";

export interface OpenWorldSnapshot {
  phase: AppPhase;
  timeKey: TimeKey;
  gfx: GfxKey;
  camMode: number;
  steerMode: SteerMode;
  autoGas: boolean;
  steerSens: number;
  touchVisible: boolean;
  muted: boolean;
  isFullscreen: boolean;
  gamepadName: string | null;
  fps: number;
  speedKmh: number;
  gear: number;
  rpm: number;
  nitro: number;
  save: DealershipSave;
  activeCar: OwnedCar;
  nearbyZone: WorldZone | null;
  nearbyListing: MarketListing | null;
  listings: MarketListing[];
  drawerMode: DrawerMode;
  activeOffers: BuyerOffer[];
  toastText: string;
  toastColor: string;
  toastVisible: boolean;
  zoneLabel: string;
}

export interface EngineCallbacks {
  onSnapshot: (snap: OpenWorldSnapshot) => void;
}

const SHOWROOM_SLOTS: Array<[number, number, number]> = [
  [0, 62, 0],
  [-14, 60, 0.25],
  [14, 60, -0.25],
  [-24, 66, 0.45],
];

const TRAFFIC_MODELS = ["veloce", "monarch", "brawler", "zenith"] as const;

export const CAM_LABELS = ["Chase Close", "Chase Far", "Showroom Orbit", "Hood View"];

export class OpenWorldEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private gaugeCanvas: HTMLCanvasElement | null = null;
  private cb: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private textures: TextureBundle;
  private sound = new SoundEngine();

  private cityLayout = generateCityLayout();
  private save: DealershipSave = loadSave();
  private listings: MarketListing[] = createInitialListings();
  private activeOffers: BuyerOffer[] = [];
  private drawerMode: DrawerMode = null;

  private phase: AppPhase = "title";
  private timeKey: TimeKey = "golden";
  private gfx: GfxKey = "high";
  private camMode = 0;
  private steerMode: SteerMode = "arrows";
  private autoGas = false;
  private steerSens = 1.0;
  private touchVisible = false;
  private isFullscreen = false;
  private gamepadName: string | null = null;

  private playerState: DrivenCarState;
  private playerRig: CarRig;
  private parkedRigs = new Map<string, CarRig>();
  private marketRigs = new Map<string, { rig: CarRig; beacon: THREE.Mesh }>();
  private trafficCars: Array<{
    rig: CarRig;
    defIdx: number;
    pos: number;
    speed: number;
  }> = [];

  private zoneRings: Array<{ zone: WorldZone; ring: THREE.Mesh; pillar: THREE.Mesh }> = [];
  private skyMesh!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private oceanMesh!: THREE.Mesh;
  private oceanMat!: THREE.MeshPhysicalMaterial;
  private roadMat!: THREE.MeshPhysicalMaterial;
  private glassTowerMat!: THREE.MeshPhysicalMaterial;
  private ferrisWheel!: THREE.Group;
  private lighthouseBeam!: THREE.Group;
  private showroomTurn!: THREE.Mesh;
  private rainLines: THREE.LineSegments | null = null;

  // Input state
  private keys = new Set<string>();
  private input: DrivingInput = {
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
  };
  private touchState = { left: 0, right: 0, gas: 0, brake: 0, handbrake: 0, nitro: 0, wheelAngle: 0, wheelActive: false, tiltAngle: 0 };

  // Camera state (supports silky mouse-drag orbit around car!)
  private orbitYaw = 2.52;
  private orbitPitch = 0.16;
  private orbitDragging = false;
  private orbitLastX = 0;
  private orbitLastY = 0;
  private orbitCooldown = 0;
  private camPos = new THREE.Vector3(4, 2.4, 75);
  private camLook = new THREE.Vector3(0, 0.9, 82);
  private camFov = 58;
  private camShake = 0;

  // Scratch vectors (zero GC in loop)
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTs = performance.now();
  private elapsed = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private fpsShown = 60;
  private snapTimer = 0;
  private toastText = "";
  private toastColor = "#ff7a2f";
  private toastTimer = 0;
  private nearbyZone: WorldZone | null = null;
  private nearbyListing: MarketListing | null = null;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundResize: () => void;
  private boundFsChange: () => void;
  private boundOrientation: (e: DeviceOrientationEvent) => void;
  private boundPtrDown: (e: PointerEvent) => void;
  private boundPtrMove: (e: PointerEvent) => void;
  private boundPtrUp: () => void;
  private boundWheel: (e: WheelEvent) => void;

  constructor(container: HTMLElement, cb: EngineCallbacks, autoStart: boolean) {
    this.container = container;
    this.cb = cb;
    this.touchVisible =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || (navigator.maxTouchPoints ?? 0) > 0) &&
      window.innerWidth < 1024;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement("canvas");
        const gl = probe.getContext("webgl2") || probe.getContext("webgl");
        if (!gl) return true;
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, GFX_PRESETS[this.gfx].dprCap));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.dataset.testid = "game-canvas";
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2("#cf8e5a", 0.00105);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / Math.max(window.innerHeight, 1), 0.35, 1900);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.textures = createProceduralTextures(this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));

    // Spawn player cleanly right on their glossy Showroom Plaza facing the boulevard!
    this.playerState = createDrivenCarState(0, 82, 0.25);
    const active = this.getActiveCar();
    this.playerRig = buildCarRig(
      active.modelId,
      active.color,
      active.finish,
      active.rimColor,
      active.cleanliness,
      this.textures.contactShadow,
      this.textures.brakeDiscMap,
      true,
    );
    this.scene.add(this.playerRig.root);

    this.buildSkyAndLights();
    this.buildGroundAndRoads();
    this.buildCityBuildings();
    this.buildShowroomPavilion();
    this.buildTuningGarage();
    this.buildMarketPlaza();
    this.buildHarborMeet();
    this.buildBeachPierAndLighthouse();
    this.buildZoneBeacons();
    this.buildInstancedFoliageAndLamps();
    this.buildRainSystem();
    this.rebuildMarketRigs();
    this.rebuildParkedOwnedRigs();
    this.buildTraffic();
    this.applyTimePreset(this.timeKey);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
        0.38,
        0.45,
        0.92,
      );
      this.composer.addPass(this.bloomPass);
      this.renderer.compile(this.scene, this.camera);
    }

    if (autoStart) {
      this.phase = "playing";
      this.camPos.set(-5.8, 3.2, 72.5);
      this.camLook.set(0, 1.0, 86);
      this.orbitYaw = 0;
      document.body.dataset.state = "playing";
    } else {
      document.body.dataset.state = "title";
    }

    // Bind events
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundBlur = () => this.clearHeldInputs();
    this.boundResize = () => this.handleResize();
    this.boundFsChange = () => {
      this.isFullscreen = !!document.fullscreenElement;
      this.emitSnapshot();
    };
    this.boundOrientation = (e) => this.handleOrientation(e);
    this.boundPtrDown = (e) => this.handlePointerDown(e);
    this.boundPtrMove = (e) => this.handlePointerMove(e);
    this.boundPtrUp = () => { this.orbitDragging = false; };
    this.boundWheel = (e) => this.handleWheel(e);

    window.addEventListener("keydown", this.boundKeyDown);
    window.addEventListener("keyup", this.boundKeyUp);
    window.addEventListener("blur", this.boundBlur);
    window.addEventListener("resize", this.boundResize);
    document.addEventListener("fullscreenchange", this.boundFsChange);
    window.addEventListener("deviceorientation", this.boundOrientation);
    this.renderer.domElement.addEventListener("pointerdown", this.boundPtrDown);
    window.addEventListener("pointermove", this.boundPtrMove);
    window.addEventListener("pointerup", this.boundPtrUp);
    this.renderer.domElement.addEventListener("wheel", this.boundWheel, { passive: true });

    this.emitSnapshot();
    this.startLoop();
  }

  setHudCanvases(minimap: HTMLCanvasElement | null, gauge: HTMLCanvasElement | null): void {
    this.minimapCanvas = minimap;
    this.gaugeCanvas = gauge;
  }

  getActiveCar(): OwnedCar {
    return this.save.ownedCars.find((c) => c.uid === this.save.activeCarUid) ?? this.save.ownedCars[0];
  }

  // Generate crisp automotive studio/sky PMREM reflection map so clearcoat looks LIQUID GLOSS, never matte!
  private rebuildEnvironmentMap(): void {
    const tp = TIMES[this.timeKey];
    const envScene = new THREE.Scene();

    // Gradient sky dome matching current lighting preset
    const domeGeo = new THREE.SphereGeometry(60, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: new THREE.Color(...tp.skyZenith).multiplyScalar(1.3) },
        uHorizon: { value: new THREE.Color(...tp.skyHorizon).multiplyScalar(1.5) },
        uGround: { value: new THREE.Color(...tp.ambGround).multiplyScalar(0.55) },
        uSunDir: { value: new THREE.Vector3(...tp.sunDir) },
        uSunColor: { value: new THREE.Color(...tp.sunColor).multiplyScalar(tp.rainAmount > 0.5 ? 1.8 : 4.2) },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uZenith, uHorizon, uGround, uSunDir, uSunColor;
        varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          vec3 sky = mix(uHorizon, uZenith, pow(max(d.y, 0.0), 0.65));
          vec3 col = d.y >= 0.0 ? sky : mix(uHorizon * 0.55, uGround, smoothstep(0.0, -0.45, d.y));
          float s = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(s, 36.0) * 1.4 + pow(s, 6.0) * 0.35);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // Crisp overhead automotive softbox LED light bars (glossy ribbons on car paint without blowing out floors)
    const stripMat = new THREE.MeshBasicMaterial({
      color: this.timeKey === "storm" ? new THREE.Color("#dbeafe").multiplyScalar(1.9) : new THREE.Color("#fff9eb").multiplyScalar(1.85),
    });
    const stripGeo = new THREE.PlaneGeometry(18, 1.8);
    for (const [sx, sy, sz] of [
      [-14, 18, 0],
      [14, 18, 0],
      [0, 22, -16],
      [0, 22, 16],
    ] as Array<[number, number, number]>) {
      const m = new THREE.Mesh(stripGeo, stripMat);
      m.position.set(sx, sy, sz);
      m.lookAt(0, 0, 0);
      envScene.add(m);
    }

    // Subtle horizon accent panels simulating distant city skyline lights
    const towerBandGeo = new THREE.PlaneGeometry(14, 5.5);
    const towerBandMat = new THREE.MeshBasicMaterial({
      color: this.timeKey === "dusk"
        ? new THREE.Color("#ff7b54").multiplyScalar(1.15)
        : this.timeKey === "storm"
        ? new THREE.Color("#38bdf8").multiplyScalar(0.85)
        : new THREE.Color("#ffd8a8").multiplyScalar(1.0),
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const panel = new THREE.Mesh(towerBandGeo, towerBandMat);
      panel.position.set(Math.cos(a) * 34, 6.5, Math.sin(a) * 34);
      panel.lookAt(0, 2, 0);
      envScene.add(panel);
    }

    const oldRt = this.envRT;
    this.envRT = this.pmrem.fromScene(envScene, 0.025);
    this.scene.environment = this.envRT.texture;
    if (oldRt) oldRt.dispose();
    domeGeo.dispose();
    domeMat.dispose();
    stripGeo.dispose();
    stripMat.dispose();
    towerBandGeo.dispose();
    towerBandMat.dispose();
  }

  private buildSkyAndLights(): void {
    const skyGeo = new THREE.SphereGeometry(1600, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uGlow: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0.7, 0.25, -0.6) },
        uSunColor: { value: new THREE.Color() },
        uCloudLight: { value: new THREE.Color() },
        uCloudDark: { value: new THREE.Color() },
        uTime: { value: 0 },
        uStarAmt: { value: 0 },
        uRain: { value: 0 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uZenith, uHorizon, uGlow, uSunDir, uSunColor, uCloudLight, uCloudDark;
        uniform float uTime, uStarAmt, uRain;
        varying vec3 vDir;
        float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
        float noise(vec2 p){
          vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);
        }
        float fbm(vec2 p){
          float v=0.0, a=0.5;
          mat2 r=mat2(0.8,-0.6,0.6,0.8);
          for(int i=0;i<4;i++){ v+=a*noise(p); p=r*p*2.04; a*=0.5; }
          return v/0.9375;
        }
        void main(){
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 col = mix(uZenith, uHorizon, pow(1.0 - h, 3.3));
          float sd = max(dot(d, uSunDir), 0.0);
          col += uGlow * (pow(sd, 6.0) * 0.35 + pow(sd, 48.0) * 0.72);
          col += uGlow * pow(sd, 2.5) * pow(1.0 - h, 5.0) * 0.25;
          if(d.y > 0.015){
            vec2 uv = d.xz / (d.y + 0.18) * 0.75 + vec2(uTime * 0.008, uTime * 0.003);
            float n = fbm(uv);
            float dens = smoothstep(mix(0.47, 0.24, uRain), mix(0.76, 0.62, uRain), n);
            float rim = smoothstep(0.32, 0.78, noise(uv + uSunDir.xz * 0.2));
            vec3 cCol = mix(uCloudDark, uCloudLight, clamp(rim * 0.7 + pow(sd, 3.0) * 0.5 + 0.12, 0.0, 1.0));
            col = mix(col, cCol, dens * smoothstep(0.015, 0.22, d.y) * 0.85);
          }
          float disc = smoothstep(0.9986, 0.9994, sd) * (1.0 - uRain * 0.9);
          col += uSunColor * disc * 3.8;
          if(uStarAmt > 0.01 && d.y > 0.06){
            float st = hash(floor(d.xz / (d.y + 0.05) * 195.0));
            col += vec3(0.9, 0.94, 1.0) * smoothstep(0.9965, 0.9995, st) * smoothstep(0.06, 0.42, d.y) * uStarAmt;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyMesh);

    this.sunLight = new THREE.DirectionalLight("#ffd4a3", 2.4);
    this.sunLight.position.set(110, 62, -82);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shSize = GFX_PRESETS[this.gfx].shadowSize;
    this.sunLight.shadow.mapSize.set(shSize, shSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 92;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight("#8db8f0", "#3a2e25", 0.95);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight("#93c5fd", 0.65);
    this.rimLight.position.set(-80, 40, 90);
    this.scene.add(this.rimLight);
  }

  private buildGroundAndRoads(): void {
    // Sculpted ground terrain surrounding the coastal city
    const groundGeo = new THREE.PlaneGeometry(1700, 1700, 96, 96);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position as THREE.BufferAttribute;
    const colors: number[] = [];
    const cCity = new THREE.Color("#262b34");
    const cGrass = new THREE.Color("#2c4a26");
    const cSand = new THREE.Color("#caa574");
    const cPeak = new THREE.Color("#6b5c4d");
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = groundHeightAt(x, z);
      pos.setY(i, y - 0.08);
      if (z > 305 || (x > 410 && z > 100)) {
        cTmp.copy(cSand);
      } else if (y > 22) {
        cTmp.copy(cGrass).lerp(cPeak, clamp((y - 22) / 55, 0, 1));
      } else if (Math.abs(x) < 355 && Math.abs(z) < 305) {
        cTmp.copy(cCity);
      } else {
        cTmp.copy(cGrass);
      }
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    }
    groundGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    groundGeo.computeVertexNormals();
    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Reflective Turquoise Ocean!
    const oceanGeo = new THREE.PlaneGeometry(2400, 1600, 32, 32);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#0b4d6b"),
      metalness: 0.18,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.85,
      transparent: true,
      opacity: 0.94,
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.oceanMesh.position.set(220, -1.6, 1140);
    this.scene.add(this.oceanMesh);
    // East sea wing
    const oceanEast = new THREE.Mesh(oceanGeo, this.oceanMat);
    oceanEast.position.set(1660, -1.6, 120);
    oceanEast.rotation.y = Math.PI / 2;
    this.scene.add(oceanEast);

    // Crisp Wide Asphalt Road Grid with Reflective Roughness & Clearcoat!
    this.roadMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#ffffff"),
      map: this.textures.asphaltMap,
      roughnessMap: this.textures.asphaltRough,
      bumpMap: this.textures.asphaltBump,
      bumpScale: 0.06,
      roughness: 0.56,
      metalness: 0.12,
      clearcoat: 0.25,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: "#f5b82e", polygonOffset: true, polygonOffsetFactor: -2 });
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: "#e8edf5", polygonOffset: true, polygonOffsetFactor: -2 });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.sidewalkMap,
      roughness: 0.78,
      metalness: 0.05,
    });

    // Horizontal boulevards
    const hLen = 320 * 2 + ROAD_WIDTH;
    const hGeo = new THREE.PlaneGeometry(hLen, ROAD_WIDTH);
    hGeo.rotateX(-Math.PI / 2);
    const hLineGeo = new THREE.PlaneGeometry(hLen - 8, 0.34);
    hLineGeo.rotateX(-Math.PI / 2);
    const hWalkGeo = new THREE.BoxGeometry(hLen + 8, 0.18, ROAD_WIDTH + 8);
    for (const rz of ROAD_ZS) {
      const road = new THREE.Mesh(hGeo, this.roadMat);
      road.position.set(0, 0.03, rz);
      road.receiveShadow = true;
      this.scene.add(road);

      const walk = new THREE.Mesh(hWalkGeo, sidewalkMat);
      walk.position.set(0, -0.09, rz);
      walk.receiveShadow = true;
      this.scene.add(walk);

      for (const off of [-0.28, 0.28]) {
        const l = new THREE.Mesh(hLineGeo, yellowLineMat);
        l.position.set(0, 0.055, rz + off);
        this.scene.add(l);
      }
      for (let dx = -300; dx <= 300; dx += 20) {
        for (const off of [-5.5, 5.5]) {
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 0.22).rotateX(-Math.PI / 2), whiteLineMat);
          dash.position.set(dx, 0.055, rz + off);
          this.scene.add(dash);
        }
      }
    }

    // Vertical avenues (split x = 0 cleanly around the private Showroom plaza so no yellow line bleeds through marble!)
    const vLen = 280 * 2 + ROAD_WIDTH;
    const vGeo = new THREE.PlaneGeometry(ROAD_WIDTH, vLen);
    vGeo.rotateX(-Math.PI / 2);
    const vLineGeo = new THREE.PlaneGeometry(0.34, vLen - 8);
    vLineGeo.rotateX(-Math.PI / 2);
    const vWalkGeo = new THREE.BoxGeometry(ROAD_WIDTH + 8, 0.18, vLen + 8);
    for (const rx of ROAD_XS) {
      if (rx === 0) {
        const segs: Array<[number, number]> = [
          [-291, 33],
          [115, 291],
        ];
        for (const [z0, z1] of segs) {
          const sLen = z1 - z0;
          const zc = (z0 + z1) * 0.5;
          const sr = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, sLen).rotateX(-Math.PI / 2), this.roadMat);
          sr.position.set(0, 0.04, zc);
          sr.receiveShadow = true;
          this.scene.add(sr);

          const sw = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 8, 0.18, sLen), sidewalkMat);
          sw.position.set(0, -0.09, zc);
          sw.receiveShadow = true;
          this.scene.add(sw);

          for (const off of [-0.28, 0.28]) {
            const sl = new THREE.Mesh(new THREE.PlaneGeometry(0.34, Math.max(4, sLen - 4)).rotateX(-Math.PI / 2), yellowLineMat);
            sl.position.set(off, 0.06, zc);
            this.scene.add(sl);
          }
        }
        continue;
      }

      const road = new THREE.Mesh(vGeo, this.roadMat);
      road.position.set(rx, 0.04, 0);
      road.receiveShadow = true;
      this.scene.add(road);

      const walk = new THREE.Mesh(vWalkGeo, sidewalkMat);
      walk.position.set(rx, -0.09, 0);
      walk.receiveShadow = true;
      this.scene.add(walk);

      for (const off of [-0.28, 0.28]) {
        const l = new THREE.Mesh(vLineGeo, yellowLineMat);
        l.position.set(rx + off, 0.06, 0);
        this.scene.add(l);
      }
    }

    // Scenic connector highway out to Lighthouse Point
    const lhRoad = new THREE.Mesh(new THREE.PlaneGeometry(118, 16).rotateX(-Math.PI / 2), this.roadMat);
    lhRoad.position.set(378, 0.08, 232);
    lhRoad.rotation.y = 0.26;
    lhRoad.receiveShadow = true;
    this.scene.add(lhRoad);
  }

  private buildCityBuildings(): void {
    this.glassTowerMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#b8d4f2"),
      map: this.textures.glassTowerMap,
      emissiveMap: this.textures.glassTowerEmissive,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.45,
      metalness: 0.72,
      roughness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.65,
    });
    const modernMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#e8edf3"),
      map: this.textures.modernFacadeMap,
      emissiveMap: this.textures.modernFacadeEmissive,
      emissive: new THREE.Color("#ffe4b8"),
      emissiveIntensity: 0.35,
      metalness: 0.25,
      roughness: 0.28,
      clearcoat: 0.35,
      envMapIntensity: 1.2,
    });
    const roofTrimMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.4, metalness: 0.7 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: "#ff3b3b" });

    for (const b of this.cityLayout.buildings) {
      if (b.kind === "palm_park") {
        // Lush beachfront green lawn plaza
        const lawn = new THREE.Mesh(
          new THREE.BoxGeometry(118, 0.12, 92),
          new THREE.MeshStandardMaterial({ color: "#2d5a2b", roughness: 0.88 }),
        );
        lawn.position.set(b.x, 0.02, b.z);
        lawn.receiveShadow = true;
        this.scene.add(lawn);
        continue;
      }

      const mat = b.kind === "tower" ? this.glassTowerMat : modernMat;
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
      body.position.set(b.x, b.h * 0.5, b.z);
      body.castShadow = !this.isSoftwareGl && b.h < 90;
      body.receiveShadow = true;
      this.scene.add(body);

      // Rooftop mechanical crown & glowing beacon
      const crown = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.84, 2.6, b.d * 0.84), roofTrimMat);
      crown.position.set(b.x, b.h + 1.3, b.z);
      this.scene.add(crown);

      if (b.kind === "tower") {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 16, 8), roofTrimMat);
        spire.position.set(b.x, b.h + 10.6, b.z);
        this.scene.add(spire);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), beaconMat);
        beacon.position.set(b.x, b.h + 18.8, b.z);
        this.scene.add(beacon);
      }
    }
  }

  private buildShowroomPavilion(): void {
    // Rich dark polished architectural slate showroom plaza (sleek reflections without white blowout!)
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#2b3342"),
      map: this.textures.showroomFloorMap,
      roughnessMap: this.textures.showroomFloorRough,
      metalness: 0.26,
      roughness: 0.26,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.62,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(92, 0.18, 82), floorMat);
    floor.position.set(0, 0.0, 74);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Sleek raised glowing display turntable directly at spawn showroom bay!
    const turnGeo = new THREE.CylinderGeometry(5.6, 5.9, 0.14, 48);
    const turnMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#141a26"),
      metalness: 0.55,
      roughness: 0.20,
      clearcoat: 0.65,
      envMapIntensity: 0.85,
    });
    this.showroomTurn = new THREE.Mesh(turnGeo, turnMat);
    this.showroomTurn.position.set(0, 0.08, 62);
    this.showroomTurn.receiveShadow = true;
    this.scene.add(this.showroomTurn);

    const turnRing = new THREE.Mesh(
      new THREE.TorusGeometry(5.75, 0.08, 12, 64).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: "#ff7a2f", emissive: "#ff6a1a", emissiveIntensity: 1.8 }),
    );
    turnRing.position.set(0, 0.16, 62);
    this.scene.add(turnRing);

    // Modern cantilevered dealership building
    const frameMat = new THREE.MeshPhysicalMaterial({ color: "#151a24", metalness: 0.72, roughness: 0.28, clearcoat: 0.45 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#8ab8e6",
      metalness: 0.18,
      roughness: 0.08,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.28,
      envMapIntensity: 1.1,
      depthWrite: false,
    });
    const ledMat = new THREE.MeshStandardMaterial({ color: "#fff8eb", emissive: "#fff4d9", emissiveIntensity: 1.9 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: "#ff7a2f", emissive: "#ff6a1a", emissiveIntensity: 1.5 });
    const bayBackMat = new THREE.MeshStandardMaterial({ color: "#1f2736", roughness: 0.55, metalness: 0.35 });

    // Back architectural showroom wall with warm light cove & vertical mullions
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(56, 11.4, 2.4), bayBackMat);
    backWall.position.set(0, 5.7, 43);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    for (const mx of [-20, -10, 0, 10, 20]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.45, 11.2, 2.8), frameMat);
      mullion.position.set(mx, 5.6, 43.2);
      this.scene.add(mullion);
    }
    const coveStrip = new THREE.Mesh(new THREE.BoxGeometry(52, 0.42, 0.4), orangeMat);
    coveStrip.position.set(0, 9.6, 44.35);
    this.scene.add(coveStrip);
    const lowStrip = new THREE.Mesh(new THREE.BoxGeometry(52, 0.22, 0.3), ledMat);
    lowStrip.position.set(0, 1.4, 44.35);
    this.scene.add(lowStrip);

    // Overhead cantilevered canopy roof projecting over the cars!
    const roof = new THREE.Mesh(new THREE.BoxGeometry(62, 1.35, 34), frameMat);
    roof.position.set(0, 11.4, 58);
    roof.castShadow = true;
    this.scene.add(roof);

    // Glowing overhead LED softbox strips
    for (const lx of [-18, -6, 6, 18]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 22), ledMat);
      strip.position.set(lx, 10.68, 59);
      this.scene.add(strip);
    }

    // Orange Horizon dealership fascia stripe & support columns
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(62.2, 0.55, 0.45), orangeMat);
    fascia.position.set(0, 11.4, 75.1);
    this.scene.add(fascia);

    for (const cx of [-28, 28]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11.2, 1.4), frameMat);
      col.position.set(cx, 5.6, 73);
      col.castShadow = true;
      this.scene.add(col);
      const glassSide = new THREE.Mesh(new THREE.BoxGeometry(0.2, 10.6, 28), glassMat);
      glassSide.position.set(cx, 5.4, 58);
      this.scene.add(glassSide);
    }

    // Tall Dealership Totem Pylon Sign visible from across the city!
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(3.8, 24, 1.2), frameMat);
    pylon.position.set(-38, 12, 112);
    pylon.castShadow = true;
    this.scene.add(pylon);
    const pylonGlow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 21, 1.35), orangeMat);
    pylonGlow.position.set(-39.9, 12, 112);
    this.scene.add(pylonGlow);

    // Balanced warm showroom overhead spotlight
    const showSpot = new THREE.PointLight("#fff2dc", 14, 42, 1.4);
    showSpot.position.set(0, 9.2, 66);
    this.scene.add(showSpot);
  }

  private buildTuningGarage(): void {
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(58, 0.14, 56),
      new THREE.MeshPhysicalMaterial({ color: "#222938", roughness: 0.18, metalness: 0.35, clearcoat: 0.85 }),
    );
    floor.position.set(-240, 0.01, 72);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const wallMat = new THREE.MeshPhysicalMaterial({ color: "#1a2030", roughness: 0.38, metalness: 0.6 });
    const neonMat = new THREE.MeshStandardMaterial({ color: "#c084fc", emissive: "#a855f7", emissiveIntensity: 2.2 });

    const leftW = new THREE.Mesh(new THREE.BoxGeometry(3, 10, 30), wallMat);
    leftW.position.set(-257, 5, 59);
    const rightW = new THREE.Mesh(new THREE.BoxGeometry(3, 10, 30), wallMat);
    rightW.position.set(-223, 5, 59);
    const backW = new THREE.Mesh(new THREE.BoxGeometry(37, 10, 3), wallMat);
    backW.position.set(-240, 5, 44);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(40, 1.2, 34), wallMat);
    roof.position.set(-240, 10.6, 59);
    const archGlow = new THREE.Mesh(new THREE.BoxGeometry(39, 0.5, 0.6), neonMat);
    archGlow.position.set(-240, 10.6, 76.1);
    this.scene.add(leftW, rightW, backW, roof, archGlow);

    const gLight = new THREE.PointLight("#d8b4fe", 28, 36, 1.2);
    gLight.position.set(-240, 8.8, 66);
    this.scene.add(gLight);
  }

  private buildMarketPlaza(): void {
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(98, 0.14, 72),
      new THREE.MeshPhysicalMaterial({
        color: "#c8d0dc",
        map: this.textures.showroomFloorMap,
        roughness: 0.22,
        metalness: 0.25,
        clearcoat: 0.7,
      }),
    );
    plaza.position.set(240, 0.01, -68);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    const sailMat = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.6, side: THREE.DoubleSide });
    const cyanMat = new THREE.MeshStandardMaterial({ color: "#22d3ee", emissive: "#06b6d4", emissiveIntensity: 2.0 });
    const poleMat = new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.8, roughness: 0.3 });

    for (const px of [205, 240, 275]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 9, 10), poleMat);
      pole.position.set(px, 4.5, -80);
      this.scene.add(pole);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(16, 2.2, 4), sailMat);
      sail.position.set(px, 9.6, -68);
      sail.rotation.y = Math.PI / 4;
      this.scene.add(sail);
      const led = new THREE.Mesh(new THREE.BoxGeometry(10, 0.25, 0.4), cyanMat);
      led.position.set(px, 8.2, -52);
      this.scene.add(led);
    }
  }

  private buildHarborMeet(): void {
    const lot = new THREE.Mesh(
      new THREE.BoxGeometry(84, 0.12, 68),
      new THREE.MeshPhysicalMaterial({ color: "#2c3340", roughness: 0.36, metalness: 0.2, clearcoat: 0.4 }),
    );
    lot.position.set(-240, 0.01, -210);
    lot.receiveShadow = true;
    this.scene.add(lot);

    const goldMat = new THREE.MeshStandardMaterial({ color: "#facc15", emissive: "#eab308", emissiveIntensity: 2.0 });
    const poleMat = new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.8, roughness: 0.3 });
    for (const [px, pz] of [[-270, -230], [-210, -230], [-270, -190], [-210, -190]] as Array<[number, number]>) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 11, 8), poleMat);
      pole.position.set(px, 5.5, pz);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 0.8), goldMat);
      lamp.position.set(px, 11, pz);
      this.scene.add(pole, lamp);
    }
  }

  private buildBeachPierAndLighthouse(): void {
    // Golden sandy beach apron
    const beach = new THREE.Mesh(
      new THREE.BoxGeometry(920, 0.1, 84),
      new THREE.MeshStandardMaterial({ map: this.textures.sandMap, roughness: 0.92 }),
    );
    beach.position.set(0, -0.1, 336);
    beach.receiveShadow = true;
    this.scene.add(beach);

    // Wooden Sunset Beach Pier stretching into the ocean!
    const woodMat = new THREE.MeshStandardMaterial({ color: "#7c5838", roughness: 0.82 });
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(26, 0.7, 134), woodMat);
    pierDeck.position.set(0, -0.12, 360);
    pierDeck.receiveShadow = true;
    this.scene.add(pierDeck);

    // Pier glowing railings
    const railMat = new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.4, metalness: 0.5 });
    for (const sx of [-12.5, 12.5]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 132), railMat);
      rail.position.set(sx, 0.7, 360);
      this.scene.add(rail);
    }

    // Iconic Rotating Coastal Ferris Wheel on the Pier!
    this.ferrisWheel = new THREE.Group();
    this.ferrisWheel.position.set(22, 24, 386);
    const wheelRing = new THREE.Mesh(
      new THREE.TorusGeometry(19, 0.55, 10, 42),
      new THREE.MeshStandardMaterial({ color: "#f8fafc", emissive: "#38bdf8", emissiveIntensity: 1.1 }),
    );
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(12, 0.35, 8, 32),
      new THREE.MeshStandardMaterial({ color: "#f8fafc", emissive: "#ff7a2f", emissiveIntensity: 1.2 }),
    );
    this.ferrisWheel.add(wheelRing, innerRing);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 38, 0.3), railMat);
      spoke.rotation.z = a;
      this.ferrisWheel.add(spoke);
      const pod = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 2.2, 2.2),
        new THREE.MeshStandardMaterial({ color: i % 2 ? "#ff7a2f" : "#22d3ee", roughness: 0.3, metalness: 0.3 }),
      );
      pod.position.set(Math.cos(a) * 19, Math.sin(a) * 19, 0);
      this.ferrisWheel.add(pod);
    }
    this.scene.add(this.ferrisWheel);

    // Ferris A-frame legs
    const legGeo = new THREE.BoxGeometry(0.9, 28, 0.9);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, railMat);
      leg.position.set(22 + s * 6, 12, 386);
      leg.rotation.z = s * 0.28;
      this.scene.add(leg);
    }

    // Coastal Red & White Lighthouse Point (422, 214)
    const lhX = 422;
    const lhZ = 214;
    const lhBase = groundHeightAt(lhX, lhZ);
    const lhWhite = new THREE.MeshStandardMaterial({ color: "#f1f5f9", roughness: 0.45 });
    const lhRed = new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.45 });
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2 - i * 0.25, 3.45 - i * 0.25, 6.2, 16),
        i % 2 ? lhRed : lhWhite,
      );
      seg.position.set(lhX, lhBase + 3.1 + i * 6.0, lhZ);
      this.scene.add(seg);
    }
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 3.2, 16),
      new THREE.MeshStandardMaterial({ color: "#fff8d6", emissive: "#ffd57a", emissiveIntensity: 3.0 }),
    );
    lantern.position.set(lhX, lhBase + 34.4, lhZ);
    this.scene.add(lantern);

    this.lighthouseBeam = new THREE.Group();
    this.lighthouseBeam.position.set(lhX, lhBase + 34.4, lhZ);
    const beamGeo = new THREE.ConeGeometry(16, 130, 16, 1, true);
    beamGeo.rotateZ(Math.PI / 2);
    beamGeo.translate(65, 0, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: "#ffe49e",
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.lighthouseBeam.add(new THREE.Mesh(beamGeo, beamMat));
    this.scene.add(this.lighthouseBeam);
  }

  private buildZoneBeacons(): void {
    for (const z of WORLD_ZONES) {
      const col = new THREE.Color(z.color);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(6.5, 0.08, 10, 48).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72 }),
      );
      ring.position.set(z.x, 0.105, z.z);
      this.scene.add(ring);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.45, 28, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
      );
      pillar.position.set(z.x, 14, z.z);
      this.scene.add(pillar);

      this.zoneRings.push({ zone: z, ring, pillar });
    }
  }

  private buildInstancedFoliageAndLamps(): void {
    // Palms along boulevards & beachfront (single InstancedMesh pair!)
    const palmPositions: Array<[number, number, number]> = [];
    for (const rz of [140, 280]) {
      for (let x = -300; x <= 300; x += 38) {
        if (Math.abs(x) < 42 && rz === 140) continue; // clear showroom sightline
        palmPositions.push([x, rz + 14.5, 0.85 + Math.random() * 0.45]);
        palmPositions.push([x + 12, rz - 14.5, 0.85 + Math.random() * 0.45]);
      }
    }
    for (let x = -360; x <= 360; x += 34) {
      if (Math.abs(x) < 28) continue;
      palmPositions.push([x, 314, 1.0 + Math.random() * 0.45]);
    }

    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.36, 9.0, 8, 5);
    trunkGeo.translate(0, 4.5, 0);
    // Subtle organic curve along palm trunk
    const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const y = tPos.getY(i);
      const bend = (y / 9.0) * (y / 9.0) * 0.9;
      tPos.setX(i, tPos.getX(i) + bend);
    }
    trunkGeo.computeVertexNormals();
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#6e5239", roughness: 0.9 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPositions.length);

    // Lush 7-frond drooping arched coastal palm crown (one merged BufferGeometry!)
    const fPos: number[] = [];
    const fIdx: number[] = [];
    const frondCount = 7;
    const segs = 5;
    for (let f = 0; f < frondCount; f++) {
      const ang = (f / frondCount) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = -sa;
      const pz = ca;
      const baseV = fPos.length / 3;
      const fLen = 3.8 + (f % 2) * 0.45;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const r = 0.15 + t * fLen;
        const y = 8.95 + Math.sin(t * Math.PI * 0.72) * 0.75 - t * t * 2.05;
        const halfW = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.62 + 0.03;
        fPos.push(
          0.9 + ca * r + px * halfW, y, sa * r + pz * halfW,
          0.9 + ca * r - px * halfW, y, sa * r - pz * halfW,
        );
        if (s < segs) {
          const a = baseV + s * 2;
          fIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    }
    const crownGeo = new THREE.BufferGeometry();
    crownGeo.setAttribute("position", new THREE.Float32BufferAttribute(fPos, 3));
    crownGeo.setIndex(fIdx);
    crownGeo.computeVertexNormals();
    const crownMat = new THREE.MeshStandardMaterial({ color: "#3d823b", roughness: 0.72, side: THREE.DoubleSide });
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, palmPositions.length);

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    palmPositions.forEach(([x, z, s], i) => {
      dummy.position.set(x, Math.max(0, groundHeightAt(x, z)), z);
      dummy.rotation.set((Math.random() - 0.5) * 0.06, Math.random() * 6.28, (Math.random() - 0.5) * 0.06);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.31 + (Math.random() - 0.5) * 0.04, 0.44, 0.34 + Math.random() * 0.1);
      crowns.setColorAt(i, tint);
    });
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.scene.add(trunks, crowns);

    // Sleek Modern Streetlamps along major boulevards
    const lampCoords: Array<[number, number]> = [];
    for (const rz of ROAD_ZS) {
      for (let x = -300; x <= 300; x += 64) {
        lampCoords.push([x, rz + 12.6]);
      }
    }
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.5, 8);
    poleGeo.translate(0, 4.25, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.85, roughness: 0.3 });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
    const bulbGeo = new THREE.BoxGeometry(1.1, 0.22, 0.46);
    bulbGeo.translate(0, 8.55, -0.5);
    const bulbMat = new THREE.MeshStandardMaterial({ color: "#fff6dd", emissive: "#ffd59a", emissiveIntensity: 2.2 });
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);
    lampCoords.forEach(([x, z], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      bulbs.setMatrixAt(i, dummy.matrix);
    });
    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    this.scene.add(poles, bulbs);
  }

  private buildRainSystem(): void {
    const count = 900;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 34;
      const rz = (Math.random() - 0.5) * 90;
      const idx = i * 6;
      pos[idx] = rx; pos[idx + 1] = ry; pos[idx + 2] = rz;
      pos[idx + 3] = rx; pos[idx + 4] = ry - 1.6; pos[idx + 5] = rz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: "#b8d6ff", transparent: true, opacity: 0.42 });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
  }

  private rebuildParkedOwnedRigs(): void {
    for (const rig of this.parkedRigs.values()) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.parkedRigs.clear();

    const activeUid = this.save.activeCarUid;
    let slotIdx = 1; // slot 0 is showroom turntable hero display!
    for (const car of this.save.ownedCars) {
      if (car.uid === activeUid) continue;
      const slot = SHOWROOM_SLOTS[slotIdx % SHOWROOM_SLOTS.length];
      slotIdx++;
      const rig = buildCarRig(
        car.modelId,
        car.color,
        car.finish,
        car.rimColor,
        car.cleanliness,
        this.textures.contactShadow,
        this.textures.brakeDiscMap,
        false,
      );
      rig.root.position.set(slot[0], 0.08, slot[1]);
      rig.root.rotation.y = slot[2];
      rig.setLights(0.8, false, 0);
      this.scene.add(rig.root);
      this.parkedRigs.set(car.uid, rig);
    }
  }

  private rebuildMarketRigs(): void {
    for (const entry of this.marketRigs.values()) {
      this.scene.remove(entry.rig.root);
      this.scene.remove(entry.beacon);
      entry.rig.dispose();
    }
    this.marketRigs.clear();

    const beaconGeo = new THREE.TorusGeometry(2.8, 0.1, 8, 32).rotateX(Math.PI / 2);
    for (const item of this.listings) {
      if (item.sold) continue;
      const rig = buildCarRig(
        item.modelId,
        item.color,
        item.finish,
        item.rimColor,
        item.cleanliness,
        this.textures.contactShadow,
        this.textures.brakeDiscMap,
        false,
      );
      rig.root.position.set(item.slotX, 0.08, item.slotZ);
      rig.root.rotation.y = item.slotYaw;
      rig.setLights(0.7, false, 0);
      this.scene.add(rig.root);

      const beaconMat = new THREE.MeshBasicMaterial({
        color: item.zoneId === "market" ? "#22d3ee" : "#facc15",
        transparent: true,
        opacity: 0.78,
      });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(item.slotX, 0.14, item.slotZ);
      this.scene.add(beacon);

      this.marketRigs.set(item.uid, { rig, beacon });
    }
  }

  private buildTraffic(): void {
    for (let i = 0; i < TRAFFIC_DEFS.length; i++) {
      const def = TRAFFIC_DEFS[i];
      const modelId = TRAFFIC_MODELS[i % TRAFFIC_MODELS.length];
      const rig = buildCarRig(
        modelId,
        def.color,
        "metallic",
        "#cbd5e1",
        95,
        this.textures.contactShadow,
        this.textures.brakeDiscMap,
        true,
      );
      this.scene.add(rig.root);
      this.trafficCars.push({ rig, defIdx: i, pos: def.startPos, speed: 15 + (i % 4) * 3.5 });
    }
  }

  private syncPlayerRigModel(): void {
    const active = this.getActiveCar();
    this.scene.remove(this.playerRig.root);
    this.playerRig.dispose();
    this.playerRig = buildCarRig(
      active.modelId,
      active.color,
      active.finish,
      active.rimColor,
      active.cleanliness,
      this.textures.contactShadow,
      this.textures.brakeDiscMap,
      true,
    );
    this.scene.add(this.playerRig.root);
  }

  /* ===================== PUBLIC CONTROLS & DEALERSHIP ACTIONS ===================== */

  startGame(): void {
    this.sound.init();
    this.phase = "playing";
    this.drawerMode = null;
    this.orbitYaw = 0;
    this.orbitPitch = 0.22;
    this.orbitCooldown = 0;
    this.clearHeldInputs();
    document.body.dataset.state = "playing";
    this.showToast("Drive to Market to buy · Garage to tune · Showroom to sell", "#ff7a2f");
    this.emitSnapshot();
  }

  togglePause(): void {
    if (this.phase === "playing") {
      if (this.drawerMode) {
        this.drawerMode = null;
        this.emitSnapshot();
        return;
      }
      this.phase = "paused";
      document.body.dataset.state = "paused";
      this.clearHeldInputs();
      this.emitSnapshot();
    } else if (this.phase === "paused") {
      this.phase = "playing";
      document.body.dataset.state = "playing";
      this.emitSnapshot();
    }
  }

  goToTitle(): void {
    this.phase = "title";
    this.drawerMode = null;
    this.clearHeldInputs();
    document.body.dataset.state = "title";
    this.emitSnapshot();
  }

  setTimeKey(k: TimeKey): void {
    this.timeKey = k;
    this.applyTimePreset(k);
    this.emitSnapshot();
  }

  setGfx(g: GfxKey): void {
    this.gfx = g;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, GFX_PRESETS[g].dprCap));
    this.handleResize();
    this.emitSnapshot();
  }

  setSteerMode(m: SteerMode): void {
    this.steerMode = m;
    if (m === "tilt" && typeof DeviceOrientationEvent !== "undefined") {
      const req = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
      if (typeof req === "function") req().catch(() => {});
    }
    this.emitSnapshot();
  }

  setAutoGas(v: boolean): void {
    this.autoGas = v;
    this.input.autoGas = v;
    this.emitSnapshot();
  }

  setSteerSens(v: number): void {
    this.steerSens = clamp(v, 0.6, 1.45);
    this.input.steerSens = this.steerSens;
    this.emitSnapshot();
  }

  cycleCamera(): void {
    this.camMode = (this.camMode + 1) % CAM_LABELS.length;
    this.orbitCooldown = 0;
    this.showToast(`Camera: ${CAM_LABELS[this.camMode]}`, "#38bdf8");
    this.emitSnapshot();
  }

  toggleTouchControls(): void {
    this.touchVisible = !this.touchVisible;
    this.emitSnapshot();
  }

  toggleMute(): void {
    this.sound.init();
    this.sound.toggleMute();
    this.emitSnapshot();
  }

  async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else {
        await document.documentElement.requestFullscreen?.();
      }
    } catch {
      // ignore
    }
  }

  resetToRoad(): void {
    const spot = getNearestRoadSpot(this.playerState.x, this.playerState.z);
    this.playerState.x = spot.x;
    this.playerState.z = spot.z;
    this.playerState.yaw = spot.yaw;
    this.playerState.vx = 0;
    this.playerState.vz = 0;
    this.playerState.speed = 0;
    this.orbitYaw = 0;
    this.showToast("Moved to nearest road", "#38bdf8");
  }

  teleportToZone(zoneId: WorldZone["id"]): void {
    const z = WORLD_ZONES.find((w) => w.id === zoneId);
    if (!z) return;
    this.playerState.x = z.x;
    this.playerState.z = z.z + (zoneId === "showroom" ? 12 : zoneId === "garage" ? 10 : 12);
    this.playerState.yaw = zoneId === "pier" ? 0 : Math.PI;
    this.playerState.vx = 0;
    this.playerState.vz = 0;
    this.playerState.speed = 0;
    this.orbitYaw = 0;
    this.drawerMode = null;
    this.showToast(`Arrived at ${z.label}`, z.color);
    this.emitSnapshot();
  }

  setTouchInput(field: "left" | "right" | "gas" | "brake" | "handbrake" | "nitro", val: number): void {
    this.sound.init();
    this.touchState[field] = val;
  }

  setWheelInput(angle: number, active: boolean): void {
    this.touchState.wheelAngle = clamp(angle, -1, 1);
    this.touchState.wheelActive = active;
  }

  openInteract(): void {
    if (this.phase !== "playing") return;
    if (this.drawerMode) {
      this.drawerMode = null;
      this.emitSnapshot();
      return;
    }
    if (this.nearbyListing && !this.nearbyListing.sold) {
      this.drawerMode = "market_car";
    } else if (this.nearbyZone?.id === "garage") {
      this.drawerMode = "garage";
    } else if (this.nearbyZone?.id === "showroom") {
      const car = this.getActiveCar();
      if (this.activeOffers.length === 0 || this.activeOffers[0]?.carUid !== car.uid) {
        this.activeOffers = generateBuyerOffers(car, 2);
      }
      this.drawerMode = "showroom";
    } else if (this.nearbyZone?.id === "market" || this.nearbyZone?.id === "harbor") {
      const nextUnsold = this.listings.find((l) => !l.sold && l.zoneId === this.nearbyZone?.id);
      if (nextUnsold) {
        this.nearbyListing = nextUnsold;
        this.drawerMode = "market_car";
      }
    } else {
      this.drawerMode = "fleet";
    }
    this.clearHeldInputs();
    this.emitSnapshot();
  }

  openFleetDrawer(): void {
    if (this.phase !== "playing") return;
    this.drawerMode = this.drawerMode === "fleet" ? null : "fleet";
    this.clearHeldInputs();
    this.emitSnapshot();
  }

  closeDrawer(): void {
    this.drawerMode = null;
    this.emitSnapshot();
  }

  switchActiveCar(uid: string): void {
    const car = this.save.ownedCars.find((c) => c.uid === uid);
    if (!car) return;
    this.save.activeCarUid = car.uid;
    persistSave(this.save);
    this.syncPlayerRigModel();
    this.rebuildParkedOwnedRigs();
    this.activeOffers = generateBuyerOffers(car, 2);
    this.sound.beep(760, 0.14, 0.16);
    this.showToast(`Now driving ${CAR_SPECS[car.modelId].name}`, "#ff7a2f");
    this.emitSnapshot();
  }

  buyListing(listingUid: string, bidPrice: number): { ok: boolean; message: string } {
    const item = this.listings.find((l) => l.uid === listingUid && !l.sold);
    if (!item) return { ok: false, message: "Car already sold." };
    if (bidPrice > this.save.cash) {
      return { ok: false, message: `Need $${bidPrice.toLocaleString()} cash (you have $${this.save.cash.toLocaleString()}).` };
    }
    const res = negotiatePurchase(item, bidPrice);
    if (!res.accepted) {
      this.sound.beep(320, 0.16, 0.12);
      return { ok: false, message: res.message };
    }
    if (res.counterPrice > this.save.cash) {
      return { ok: false, message: `Not enough cash for $${res.counterPrice.toLocaleString()}.` };
    }
    item.sold = true;
    this.save.cash -= res.counterPrice;
    const bought: OwnedCar = {
      uid: `car-${Date.now()}`,
      modelId: item.modelId,
      color: item.color,
      finish: item.finish,
      rimColor: item.rimColor,
      condition: item.condition,
      cleanliness: item.cleanliness,
      engineLvl: item.engineLvl,
      turboLvl: item.turboLvl,
      handlingLvl: item.handlingLvl,
      paidPrice: res.counterPrice,
      listedForSale: false,
      askingPrice: Math.round(computeCarValue(item) * 1.12 / 500) * 500,
    };
    this.save.ownedCars.push(bought);
    this.save.activeCarUid = bought.uid;
    persistSave(this.save);
    this.rebuildMarketRigs();
    this.syncPlayerRigModel();
    this.rebuildParkedOwnedRigs();
    this.drawerMode = null;
    this.sound.beep(980, 0.2, 0.2);
    vibrate([40, 30, 50]);
    this.showToast(`Purchased ${CAR_SPECS[bought.modelId].name}!`, "#22c55e");
    this.emitSnapshot();
    return { ok: true, message: res.message };
  }

  refreshOffers(): void {
    const car = this.getActiveCar();
    this.activeOffers = generateBuyerOffers(car, 2);
    this.sound.beep(640, 0.1, 0.12);
    this.emitSnapshot();
  }

  acceptOffer(offerId: string): void {
    if (this.save.ownedCars.length <= 1) {
      this.showToast("Buy another car before selling your last ride!", "#f59e0b");
      return;
    }
    const offer = this.activeOffers.find((o) => o.id === offerId);
    const car = this.getActiveCar();
    if (!offer || !car) return;

    const profit = offer.offerPrice - car.paidPrice;
    this.save.cash += offer.offerPrice;
    this.save.totalSales += 1;
    this.save.totalProfit += profit;
    this.save.ownedCars = this.save.ownedCars.filter((c) => c.uid !== car.uid);
    this.save.activeCarUid = this.save.ownedCars[0].uid;
    persistSave(this.save);
    this.syncPlayerRigModel();
    this.rebuildParkedOwnedRigs();
    this.activeOffers = [];
    this.drawerMode = null;
    this.sound.beep(1040, 0.26, 0.2);
    vibrate([40, 30, 60]);
    const pTxt = profit >= 0 ? `+$${profit.toLocaleString()} profit` : `-$${Math.abs(profit).toLocaleString()}`;
    this.showToast(`Sold for $${offer.offerPrice.toLocaleString()} (${pTxt})`, "#22c55e");
    this.emitSnapshot();
  }

  counterOffer(offerId: string, askPrice: number): string {
    const idx = this.activeOffers.findIndex((o) => o.id === offerId);
    const car = this.getActiveCar();
    if (idx < 0 || !car) return "";
    const res = counterBuyerOffer(this.activeOffers[idx], car, askPrice);
    if (res.accepted && res.nextOffer) {
      this.activeOffers[idx] = res.nextOffer;
      this.acceptOffer(offerId);
      return res.message;
    }
    if (res.nextOffer) {
      this.activeOffers[idx] = res.nextOffer;
    } else {
      this.activeOffers.splice(idx, 1);
    }
    this.emitSnapshot();
    return res.message;
  }

  garageWash(): void {
    const car = this.getActiveCar();
    if (this.save.cash < WASH_COST) return this.showToast("Not enough cash for detail wash", "#ef4444");
    this.save.cash -= WASH_COST;
    car.cleanliness = 100;
    persistSave(this.save);
    this.playerRig.applyAppearance(car.color, car.finish, car.rimColor, car.cleanliness);
    this.sound.beep(880, 0.14, 0.14);
    this.showToast("Mirror-shine detail wash complete!", "#38bdf8");
    this.emitSnapshot();
  }

  garageRepair(): void {
    const car = this.getActiveCar();
    const cost = getRepairCost(car);
    if (cost <= 0) return;
    if (this.save.cash < cost) return this.showToast("Not enough cash for repair", "#ef4444");
    this.save.cash -= cost;
    car.condition = 100;
    persistSave(this.save);
    this.sound.beep(820, 0.14, 0.14);
    this.showToast("Repaired to 100% mint condition!", "#22c55e");
    this.emitSnapshot();
  }

  garagePaint(color: string, finish: PaintFinish, rimColor: string, extraCost = 0): void {
    const car = this.getActiveCar();
    const total = PAINT_COST + extraCost;
    if (this.save.cash < total) return this.showToast("Not enough cash for custom paint", "#ef4444");
    this.save.cash -= total;
    car.color = color;
    car.finish = finish;
    car.rimColor = rimColor;
    persistSave(this.save);
    this.playerRig.applyAppearance(car.color, car.finish, car.rimColor, car.cleanliness);
    this.sound.beep(720, 0.12, 0.14);
    this.showToast(`Applied ${finish.toUpperCase()} finish!`, "#a855f7");
    this.emitSnapshot();
  }

  garageUpgrade(kind: "engine" | "turbo" | "handling"): void {
    const car = this.getActiveCar();
    const cost = getUpgradeCost(car, kind);
    if (cost <= 0) return;
    if (this.save.cash < cost) return this.showToast("Not enough cash for upgrade", "#ef4444");
    this.save.cash -= cost;
    if (kind === "engine") car.engineLvl++;
    else if (kind === "turbo") car.turboLvl++;
    else car.handlingLvl++;
    persistSave(this.save);
    this.sound.beep(940, 0.16, 0.16);
    this.showToast(`${kind.toUpperCase()} upgraded! Resale value increased.`, "#facc15");
    this.emitSnapshot();
  }

  private applyTimePreset(k: TimeKey): void {
    const tp = TIMES[k];
    this.skyMat.uniforms.uZenith.value.setRGB(...tp.skyZenith);
    this.skyMat.uniforms.uHorizon.value.setRGB(...tp.skyHorizon);
    this.skyMat.uniforms.uGlow.value.setRGB(...tp.skyGlow);
    this.skyMat.uniforms.uSunDir.value.set(...tp.sunDir);
    this.skyMat.uniforms.uSunColor.value.setRGB(...tp.sunColor);
    this.skyMat.uniforms.uCloudLight.value.setRGB(...tp.cloudColor);
    this.skyMat.uniforms.uCloudDark.value.setRGB(...tp.cloudShade);
    this.skyMat.uniforms.uStarAmt.value = tp.starAmount;
    this.skyMat.uniforms.uRain.value = tp.rainAmount;

    this.sunLight.color.setRGB(...tp.sunColor);
    this.sunLight.intensity = tp.sunPower * 1.15;
    this.hemiLight.color.setRGB(...tp.ambSky);
    this.hemiLight.groundColor.setRGB(...tp.ambGround);
    this.hemiLight.intensity = k === "storm" ? 1.15 : k === "dusk" ? 0.9 : 1.05;
    this.scene.fog = new THREE.FogExp2(
      new THREE.Color(...tp.fogColor),
      tp.fogDensity * (k === "storm" ? 1.65 : 1.35),
    );
    this.renderer.toneMappingExposure = tp.exposure;

    // Make roads & glass skyscrapers gleam tastefully in Storm & Dusk (no blinding white sheets!)
    this.roadMat.roughness = k === "storm" ? 0.28 : k === "dusk" ? 0.40 : 0.54;
    this.roadMat.clearcoat = k === "storm" ? 0.72 : k === "dusk" ? 0.45 : 0.20;
    this.roadMat.clearcoatRoughness = k === "storm" ? 0.14 : 0.24;
    this.roadMat.envMapIntensity = k === "storm" ? 0.88 : k === "dusk" ? 0.95 : 0.82;
    this.glassTowerMat.emissiveIntensity = k === "storm" ? 1.05 : k === "dusk" ? 0.95 : 0.35;
    this.oceanMat.color.setRGB(...tp.waterDeep).lerp(new THREE.Color(...tp.waterShallow), 0.42);
    if (this.rainLines) this.rainLines.visible = tp.rainAmount > 0.2;
    if (this.bloomPass) {
      this.bloomPass.strength = tp.bloomStrength * 0.42;
      this.bloomPass.threshold = tp.bloomThreshold;
    }

    this.rebuildEnvironmentMap();
  }

  /* ===================== INPUT HANDLERS ===================== */

  private handleKeyDown(e: KeyboardEvent): void {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.sound.init();

    if (this.phase === "title" && (e.code === "Enter" || e.code === "Space") && !e.repeat) {
      this.startGame();
      return;
    }

    this.keys.add(e.code);

    if (!e.repeat && this.phase === "playing") {
      if (e.code === "KeyE") this.openInteract();
      else if (e.code === "KeyG") this.openFleetDrawer();
      else if (e.code === "KeyC") this.cycleCamera();
      else if (e.code === "KeyR") this.resetToRoad();
      else if (e.code === "KeyM") this.toggleMute();
    }
    if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat && this.phase !== "title") {
      this.togglePause();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private clearHeldInputs(): void {
    this.keys.clear();
    this.touchState.left = 0;
    this.touchState.right = 0;
    this.touchState.gas = 0;
    this.touchState.brake = 0;
    this.touchState.handbrake = 0;
    this.touchState.nitro = 0;
    this.touchState.wheelActive = false;
    this.touchState.wheelAngle = 0;
  }

  private handleOrientation(e: DeviceOrientationEvent): void {
    if (e.gamma == null) return;
    const ang = screen.orientation?.angle ?? 0;
    let raw = -(e.gamma || 0);
    if (ang === 90) raw = -(e.beta || 0);
    else if (ang === -90 || ang === 270) raw = e.beta || 0;
    this.touchState.tiltAngle = clamp(raw / 26, -1, 1);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.drawerMode || this.phase === "paused") return;
    this.orbitDragging = true;
    this.orbitLastX = e.clientX;
    this.orbitLastY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.orbitDragging) return;
    const dx = e.clientX - this.orbitLastX;
    const dy = e.clientY - this.orbitLastY;
    this.orbitLastX = e.clientX;
    this.orbitLastY = e.clientY;
    this.orbitYaw -= dx * 0.0065;
    this.orbitPitch = clamp(this.orbitPitch + dy * 0.0045, 0.08, 0.62);
    this.orbitCooldown = 2.8;
  }

  private handleWheel(e: WheelEvent): void {
    if (this.phase === "playing" && Math.abs(e.deltaY) > 6) {
      this.camMode = e.deltaY > 0 ? Math.min(1, this.camMode + 1) : Math.max(0, this.camMode - 1);
    }
  }

  private gatherInput(): void {
    let gas = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.touchState.gas ? 1 : 0;
    let brake = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.touchState.brake ? 1 : 0;
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.touchState.left ? 1 : 0;
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.touchState.right ? 1 : 0;
    let handbrake = this.keys.has("Space") || this.touchState.handbrake ? 1 : 0;
    let nitro = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.keys.has("KeyN") || this.touchState.nitro ? 1 : 0;
    let analogSteer = 0;
    let analogActive = false;

    if (this.steerMode === "wheel" && this.touchState.wheelActive) {
      analogSteer = this.touchState.wheelAngle;
      analogActive = true;
    } else if (this.steerMode === "tilt" && this.touchVisible) {
      analogSteer = this.touchState.tiltAngle;
      analogActive = true;
    }

    // Full Gamepad / Bluetooth controller support!
    const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = Array.from(pads || []).find((p) => p && p.connected) || null;
    if (pad) {
      this.gamepadName = pad.id.slice(0, 26);
      const lx = pad.axes[0] || 0;
      if (Math.abs(lx) > 0.08) {
        analogSteer = -lx;
        analogActive = true;
      }
      gas = Math.max(gas, pad.buttons[7]?.value || 0);
      brake = Math.max(brake, pad.buttons[6]?.value || 0);
      if (pad.buttons[0]?.pressed) handbrake = 1;
      if (pad.buttons[1]?.pressed || pad.buttons[5]?.pressed) nitro = 1;
    } else {
      this.gamepadName = null;
    }

    this.input.gas = gas;
    this.input.brake = brake;
    this.input.left = left;
    this.input.right = right;
    this.input.analogSteer = analogSteer;
    this.input.analogActive = analogActive;
    this.input.handbrake = handbrake;
    this.input.nitro = nitro;
    this.input.autoGas = this.autoGas;
    this.input.steerSens = this.steerSens;
  }

  /* ===================== LOOP & RENDER ===================== */

  private startLoop(): void {
    this.lastTs = performance.now();
    this.tick();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === "function") {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTs) / 1000, 0.05);
    this.lastTs = now;

    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc >= 0.5) {
      this.fpsShown = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }

    if (this.phase !== "paused") {
      this.elapsed += dt;
      this.updateWorld(dt);
    }

    this.render();
    this.drawMinimap();
    this.drawGauge();

    this.snapTimer += dt;
    if (this.snapTimer >= 0.14) {
      this.snapTimer = 0;
      this.emitSnapshot();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private updateWorld(dt: number): void {
    const tp = TIMES[this.timeKey];
    this.skyMat.uniforms.uTime.value = this.elapsed;

    // Rotating landmark animations
    this.ferrisWheel.rotation.z += dt * 0.22;
    this.lighthouseBeam.rotation.y += dt * 0.65;
    this.showroomTurn.rotation.y += dt * 0.3;

    // Pulse zone rings
    for (const zr of this.zoneRings) {
      const pulse = 1 + Math.sin(this.elapsed * 2.4) * 0.05;
      zr.ring.scale.set(pulse, 1, pulse);
    }

    // Update storm rain streaks around player
    if (this.rainLines && this.rainLines.visible) {
      this.rainLines.position.set(this.playerState.x, 0, this.playerState.z);
      const arr = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < arr.count; i += 2) {
        let y = arr.getY(i) - dt * 44;
        if (y < 0) y += 34;
        arr.setY(i, y);
        arr.setY(i + 1, y - 1.6);
      }
      arr.needsUpdate = true;
    }

    // Update ambient AI traffic
    for (const tr of this.trafficCars) {
      const def = TRAFFIC_DEFS[tr.defIdx];
      tr.pos += tr.speed * def.dir * dt;
      if (def.dir > 0 && tr.pos > def.max) tr.pos = def.min;
      if (def.dir < 0 && tr.pos < def.min) tr.pos = def.max;
      if (def.axis === "x") {
        tr.rig.root.position.set(tr.pos, 0.05, def.coord);
        tr.rig.root.rotation.y = def.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        tr.rig.root.position.set(def.coord, 0.05, tr.pos);
        tr.rig.root.rotation.y = def.dir > 0 ? 0 : Math.PI;
      }
      tr.rig.setLights(tp.headlightPower, false, 0);
      for (const w of tr.rig.wheels) w.rotation.x += tr.speed * dt * 2.4;
    }

    // Player driving physics (frozen when drawer open or on title showcase)
    const active = this.getActiveCar();
    const stats = computeEffectiveStats(active);
    if (this.phase === "playing" && !this.drawerMode) {
      this.gatherInput();
      const ev = stepOpenWorldCar(this.playerState, this.input, stats, this.cityLayout.colliders, dt, tp.wetness);
      if (ev.hitStrength > 0.1) {
        this.sound.thud(ev.hitStrength);
        vibrate(Math.round(ev.hitStrength * 55));
        this.camShake = Math.min(0.28, this.camShake + ev.hitStrength * 0.22);
        // Subtle cosmetic scuff/wear on hard impacts
        if (ev.hitStrength > 0.4 && active.condition > 55) {
          active.condition = Math.max(55, active.condition - 1);
          persistSave(this.save);
        }
      }
      if (ev.upshift) this.sound.exhaustPop();
      this.sound.update(this.playerState.rpm, this.input.gas, this.playerState.slip, this.playerState.speed, this.playerState.boosting, tp.rainAmount, true);
    } else {
      this.sound.update(0.18, 0, 0, 0, false, tp.rainAmount, false);
    }

    // Apply transform & articulation to hero car
    const ps = this.playerState;
    this.playerRig.root.position.set(ps.x, ps.y, ps.z);
    this.playerRig.root.rotation.order = "YXZ";
    this.playerRig.root.rotation.set(ps.pitch, ps.yaw, ps.roll);
    this.playerRig.setLights(tp.headlightPower, ps.braking, ps.brakeHeat);
    for (const w of this.playerRig.wheels) w.rotation.x = ps.wheelSpin;
    for (const fp of this.playerRig.frontPivots) fp.rotation.y = ps.steer * 0.44;

    // Move shadow frustum tightly around player for razor-sharp shadows everywhere!
    this.sunLight.position.set(ps.x + tp.sunDir[0] * 130, Math.max(38, tp.sunDir[1] * 130), ps.z + tp.sunDir[2] * 130);
    this.sunLight.target.position.set(ps.x, ps.y, ps.z);

    // Check nearby interactive zones & parked cars for sale
    this.nearbyZone = getZoneAt(ps.x, ps.z);
    let closestListing: MarketListing | null = null;
    let bestD = 12;
    for (const l of this.listings) {
      if (l.sold) continue;
      const d = Math.hypot(ps.x - l.slotX, ps.z - l.slotZ);
      if (d < bestD) {
        bestD = d;
        closestListing = l;
      }
    }
    this.nearbyListing = closestListing;

    // Camera choreography (dramatic low 3/4 showcase looking past the hero car toward sunset palms & Ferris wheel!)
    if (this.phase === "title" || this.camMode === 2 || this.drawerMode) {
      if (!this.orbitDragging) {
        if (this.phase === "title") {
          this.orbitYaw = 2.52 + Math.sin(this.elapsed * 0.35) * 0.36;
        } else {
          this.orbitYaw += dt * 0.16;
        }
      }
      const dist = this.phase === "title" ? 6.6 : 6.8;
      const targetPos = this._v1.set(
        ps.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * dist,
        ps.y + 0.95 + Math.sin(this.orbitPitch) * dist * 0.68,
        ps.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * dist,
      );
      const targetLook = this._v2.set(ps.x, ps.y + 0.78, ps.z);
      this.camPos.lerp(targetPos, 1 - Math.exp(-5.5 * dt));
      this.camLook.lerp(targetLook, 1 - Math.exp(-7.5 * dt));
      this.camFov = damp(this.camFov, 48, 5, dt);
    } else if (this.camMode === 3) {
      // Hood view
      const fx = Math.sin(ps.yaw);
      const fz = Math.cos(ps.yaw);
      this.camPos.set(ps.x + fx * 0.45, ps.y + 1.24, ps.z + fz * 0.45);
      this.camLook.set(ps.x + fx * 18, ps.y + 1.0, ps.z + fz * 18);
      this.camFov = damp(this.camFov, 64 + clamp(ps.speed / 85, 0, 1) * 10, 6, dt);
    } else {
      // Smooth auto-recenter mouse orbit when driving forward
      if (this.orbitCooldown > 0) this.orbitCooldown -= dt;
      else if (ps.speed > 5 && !this.orbitDragging) {
        this.orbitYaw = lerp(this.orbitYaw, 0, 1 - Math.exp(-3.4 * dt));
        this.orbitPitch = lerp(this.orbitPitch, 0.22, 1 - Math.exp(-3.4 * dt));
      }
      const speedN = clamp(ps.speed / 85, 0, 1.1);
      const baseDist = this.camMode === 1 ? 9.6 : 6.9;
      const dist = baseDist + speedN * 1.3 + (ps.boosting ? 0.7 : 0);
      const velYaw = ps.speed > 6 ? Math.atan2(ps.vx, ps.vz) : ps.yaw;
      const dYaw = wrapAngle(velYaw - ps.yaw);
      const followYaw = ps.yaw + dYaw * 0.30 + this.orbitYaw;
      const targetPos = this._v1.set(
        ps.x - Math.sin(followYaw) * dist,
        ps.y + 2.35 + Math.sin(this.orbitPitch) * 2.1 + speedN * 0.22,
        ps.z - Math.cos(followYaw) * dist,
      );
      const targetLook = this._v2.set(ps.x + Math.sin(ps.yaw) * 5.2, ps.y + 1.05, ps.z + Math.cos(ps.yaw) * 5.2);
      this.camPos.lerp(targetPos, 1 - Math.exp(-8.5 * dt));
      this.camLook.lerp(targetLook, 1 - Math.exp(-12.5 * dt));
      this.camFov = damp(this.camFov, 58 + speedN * 12 + (ps.boosting ? 7.5 : 0), 6, dt);
    }

    this.camShake = Math.max(0, this.camShake - dt * 1.5);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = "";
    }
  }

  private render(): void {
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    const s = this.camShake;
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * s,
      Math.max(0.55, this.camPos.y + (Math.random() - 0.5) * s * 0.6),
      this.camPos.z + (Math.random() - 0.5) * s,
    );
    this.camera.lookAt(this.camLook);
    this.skyMesh.position.copy(this.camera.position);

    if (this.composer && !this.isSoftwareGl && GFX_PRESETS[this.gfx].bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private drawMinimap(): void {
    const cv = this.minimapCanvas;
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = cv.clientWidth || 126;
    const ch = cv.clientHeight || 126;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(ch * dpr);
    }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    // Ocean bottom tint
    ctx.fillStyle = "rgba(8, 42, 68, 0.55)";
    ctx.fillRect(0, ch * 0.80, cw, ch * 0.2);

    const scale = cw / 920;
    const ox = cw * 0.5;
    const oy = ch * 0.46;

    // Road grid
    ctx.strokeStyle = "rgba(255,255,255,0.42)";
    ctx.lineWidth = 3.2;
    for (const rx of ROAD_XS) {
      ctx.beginPath();
      ctx.moveTo(ox + rx * scale, oy - 285 * scale);
      ctx.lineTo(ox + rx * scale, oy + 285 * scale);
      ctx.stroke();
    }
    for (const rz of ROAD_ZS) {
      ctx.beginPath();
      ctx.moveTo(ox - 325 * scale, oy + rz * scale);
      ctx.lineTo(ox + 325 * scale, oy + rz * scale);
      ctx.stroke();
    }

    // Pier line
    ctx.strokeStyle = "rgba(180,140,95,0.8)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ox, oy + 285 * scale);
    ctx.lineTo(ox, oy + 425 * scale);
    ctx.stroke();

    // Zones
    for (const z of WORLD_ZONES) {
      ctx.fillStyle = z.color;
      ctx.beginPath();
      ctx.arc(ox + z.x * scale, oy + z.z * scale, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Unsold cars for sale dots
    ctx.fillStyle = "#ffffff";
    for (const l of this.listings) {
      if (l.sold) continue;
      ctx.beginPath();
      ctx.arc(ox + l.slotX * scale, oy + l.slotZ * scale, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player directional arrow
    const px = ox + this.playerState.x * scale;
    const py = oy + this.playerState.z * scale;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-this.playerState.yaw + Math.PI);
    ctx.fillStyle = "#ff7a2f";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 5.2);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.6, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawGauge(): void {
    const cv = this.gaugeCanvas;
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = cv.clientWidth || 148;
    const ch = cv.clientHeight || 148;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(ch * dpr);
    }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const cx = cw * 0.5;
    const cy = ch * 0.5;
    const r = cw * 0.42;
    const startA = Math.PI * 0.74;
    const endA = Math.PI * 2.16;
    const sweep = endA - startA;

    ctx.fillStyle = "rgba(8, 12, 20, 0.72)";
    ctx.beginPath();
    ctx.arc(cx, cy, r + cw * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = cw * 0.052;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = "rgba(239,68,68,0.68)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA + sweep * 0.80, endA);
    ctx.stroke();

    const rpmA = startA + sweep * clamp(this.playerState.rpm, 0, 1);
    ctx.strokeStyle = this.playerState.boosting ? "#38bdf8" : this.playerState.rpm > 0.80 ? "#ef4444" : "#ff7a2f";
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, rpmA);
    ctx.stroke();

    // Nitro inner arc
    const niR = r - cw * 0.11;
    ctx.strokeStyle = "rgba(56,189,248,0.22)";
    ctx.lineWidth = cw * 0.026;
    ctx.beginPath();
    ctx.arc(cx, cy, niR, Math.PI * 0.86, Math.PI * 1.48);
    ctx.stroke();
    ctx.strokeStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(cx, cy, niR, Math.PI * 0.86, Math.PI * (0.86 + 0.62 * (this.playerState.nitro / 100)));
    ctx.stroke();

    const kmh = Math.round(this.playerState.speed * 3.6);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${Math.round(cw * 0.25)}px "Oxanium", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(kmh), cx, cy - cw * 0.01);

    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = `700 ${Math.round(cw * 0.072)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText("KM/H", cx, cy + cw * 0.15);

    const gText = this.playerState.gear === -1 ? "R" : String(this.playerState.gear);
    ctx.fillStyle = this.playerState.boosting ? "#38bdf8" : "#ff7a2f";
    ctx.beginPath();
    ctx.arc(cx + cw * 0.2, cy + cw * 0.2, cw * 0.095, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#080c14";
    ctx.font = `800 ${Math.round(cw * 0.11)}px "Oxanium", sans-serif`;
    ctx.fillText(gText, cx + cw * 0.2, cy + cw * 0.205);
  }

  private showToast(msg: string, color: string): void {
    this.toastText = msg;
    this.toastColor = color;
    this.toastTimer = 2.6;
  }

  private handleResize(): void {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
  }

  private emitSnapshot(): void {
    const active = this.getActiveCar();
    this.cb.onSnapshot({
      phase: this.phase,
      timeKey: this.timeKey,
      gfx: this.gfx,
      camMode: this.camMode,
      steerMode: this.steerMode,
      autoGas: this.autoGas,
      steerSens: this.steerSens,
      touchVisible: this.touchVisible,
      muted: this.sound.muted,
      isFullscreen: this.isFullscreen,
      gamepadName: this.gamepadName,
      fps: this.fpsShown,
      speedKmh: Math.round(this.playerState.speed * 3.6),
      gear: this.playerState.gear,
      rpm: this.playerState.rpm,
      nitro: this.playerState.nitro,
      save: { ...this.save, ownedCars: [...this.save.ownedCars] },
      activeCar: { ...active },
      nearbyZone: this.nearbyZone,
      nearbyListing: this.nearbyListing,
      listings: this.listings.map((l) => ({ ...l })),
      drawerMode: this.drawerMode,
      activeOffers: [...this.activeOffers],
      toastText: this.toastText,
      toastColor: this.toastColor,
      toastVisible: this.toastTimer > 0,
      zoneLabel: this.nearbyZone?.label ?? (this.playerState.z > 300 ? "Coastal Beachfront" : "Downtown Bay"),
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener("keydown", this.boundKeyDown);
    window.removeEventListener("keyup", this.boundKeyUp);
    window.removeEventListener("blur", this.boundBlur);
    window.removeEventListener("resize", this.boundResize);
    document.removeEventListener("fullscreenchange", this.boundFsChange);
    window.removeEventListener("deviceorientation", this.boundOrientation);
    this.renderer.domElement.removeEventListener("pointerdown", this.boundPtrDown);
    window.removeEventListener("pointermove", this.boundPtrMove);
    window.removeEventListener("pointerup", this.boundPtrUp);
    this.renderer.domElement.removeEventListener("wheel", this.boundWheel);
    this.sound.dispose();
    this.playerRig.dispose();
    for (const r of this.parkedRigs.values()) r.dispose();
    for (const e of this.marketRigs.values()) e.rig.dispose();
    for (const t of this.trafficCars) t.rig.dispose();
    this.textures.dispose();
    if (this.envRT) this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
