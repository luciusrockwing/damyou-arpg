import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CameraPreset, SettingsState, SimEvent, SimWorld } from '../sim/types';
import { createKnightRig, createSentinelRig, type KnightRig, type SentinelRig } from './actors';
import { createProceduralTextureSet, type ProceduralTextureSet } from './textures';
import { buildProceduralWorld, type WorldVisualHandles } from './worldMesh';

// Pre-allocated zero-GC scratch vectors
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _skyDay = new THREE.Color(0xc5bfaa);
const _skySunset = new THREE.Color(0xb86d4a);
const _skyNight = new THREE.Color(0x131926);
const _sunDay = new THREE.Color(0xfff1d6);
const _sunSunset = new THREE.Color(0xff8e47);
const _sunNight = new THREE.Color(0x6e85b8);
const _hemiSkyDay = new THREE.Color(0xcde2f2);
const _hemiSkySunset = new THREE.Color(0xd98768);
const _hemiSkyNight = new THREE.Color(0x28385a);
const _hemiGndDay = new THREE.Color(0x524c3a);
const _hemiGndSunset = new THREE.Color(0x3a261f);
const _hemiGndNight = new THREE.Color(0x11151a);

export interface RenderDiagnostics {
  isSoftwareGl: boolean;
  textureResolution: 256 | 512;
  textureGenMs: number;
  lastFrameMs: number;
  pixelRatio: number;
  drawCalls: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

const PARTICLE_POOL_SIZE = 96;

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class GameRenderer {
  public readonly isSoftwareGl: boolean;
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly envRT: THREE.WebGLRenderTarget;
  private textures: ProceduralTextureSet;
  private readonly worldMesh: WorldVisualHandles;
  private readonly knight: KnightRig;
  private readonly sentinel: SentinelRig;
  private readonly particles: ParticleSlot[];
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particleMat: THREE.MeshBasicMaterial;
  private readonly resizeObserver: ResizeObserver;

  private camPreset: CameraPreset = 'balanced';
  private curCamX = -3.8;
  private curCamZ = 6.2;
  private curFrustumHalf = 8.4;
  private width = 1280;
  private height = 720;
  private lastFrameMs = 0;
  private disposed = false;
  private appliedRenderScale = 1.0;
  private appliedShadowQuality: SettingsState['shadowQuality'] = 'high';
  private appliedWorldDetail: SettingsState['worldDetail'] = 'high';

  constructor(container: HTMLElement, initialTextureRes: 256 | 512 = 256) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc5bfaa);
    this.scene.fog = new THREE.FogExp2(0xc5bfaa, 0.0115);

    // Mandatory studio environment map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Orthographic isometric camera
    this.width = Math.max(320, container.clientWidth || window.innerWidth);
    this.height = Math.max(240, container.clientHeight || window.innerHeight);
    const aspect = this.width / this.height;
    this.camera = new THREE.OrthographicCamera(
      -this.curFrustumHalf * aspect,
      this.curFrustumHalf * aspect,
      this.curFrustumHalf,
      -this.curFrustumHalf,
      0.5,
      140,
    );

    // 3-point atmospheric lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xcde2f2, 0x524c3a, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sunLight.position.set(20, 26, 16);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const sd = 20;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9ab8df, 0.55);
    this.rimLight.position.set(-18, 12, -16);
    this.scene.add(this.rimLight);

    // Procedural textures & world
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextureSet(initialTextureRes, maxAniso);
    this.worldMesh = buildProceduralWorld(this.textures);
    this.scene.add(this.worldMesh.root);

    this.knight = createKnightRig(this.textures);
    this.scene.add(this.knight.group);

    this.sentinel = createSentinelRig(this.textures);
    this.scene.add(this.sentinel.group);

    // Pooled Zero-GC Particles
    this.particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.4,
      size: 0.1,
      color: 0xffd080,
    }));
    this.particleGeo = new THREE.OctahedronGeometry(0.12, 0);
    this.particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, this.particleMat, PARTICLE_POOL_SIZE);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      _dummy.position.set(0, -99, 0);
      _dummy.scale.setScalar(0.0001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffd080));
    }
    this.scene.add(this.particleMesh);

    this.handleResize();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public getDiagnostics(): RenderDiagnostics {
    return {
      isSoftwareGl: this.isSoftwareGl,
      textureResolution: this.textures.resolution,
      textureGenMs: this.textures.generationMs,
      lastFrameMs: this.lastFrameMs,
      pixelRatio: this.renderer.getPixelRatio(),
      drawCalls: this.renderer.info.render.calls,
    };
  }

  public handleResize(): void {
    if (this.disposed) return;
    this.width = Math.max(320, this.container.clientWidth || window.innerWidth);
    this.height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(this.width, this.height, false);
    this.updateCameraProjection();
  }

  private updateCameraProjection(): void {
    const aspect = this.width / this.height;
    // Keep narrow portrait viewports readable by gently widening horizontal span
    const portraitBoost = aspect < 0.85 ? 1.18 : 1.0;
    const halfH = this.curFrustumHalf * portraitBoost;
    this.camera.left = -halfH * aspect;
    this.camera.right = halfH * aspect;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  public applySettings(settings: SettingsState): void {
    this.camPreset = settings.cameraPreset;

    if (this.appliedRenderScale !== settings.renderScale) {
      this.appliedRenderScale = settings.renderScale;
      const baseDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
      this.renderer.setPixelRatio(Math.min(2.0, baseDpr * settings.renderScale));
      this.handleResize();
    }

    if (this.appliedShadowQuality !== settings.shadowQuality) {
      this.appliedShadowQuality = settings.shadowQuality;
      const shadowsOn = settings.shadowQuality !== 'off' && !this.isSoftwareGl;
      this.renderer.shadowMap.enabled = shadowsOn;
      this.sunLight.castShadow = shadowsOn;
      this.worldMesh.setShadowsEnabled(shadowsOn);
      const mapSize = settings.shadowQuality === 'high' ? 1024 : 512;
      if (this.sunLight.shadow.mapSize.width !== mapSize) {
        this.sunLight.shadow.mapSize.set(mapSize, mapSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    if (this.appliedWorldDetail !== settings.worldDetail) {
      this.appliedWorldDetail = settings.worldDetail;
      this.worldMesh.setWorldDetail(settings.worldDetail);
    }
  }

  public spawnBurst(x: number, y: number, z: number, count: number, colorHex: number, speed = 4.2): void {
    let spawned = 0;
    for (let i = 0; i < PARTICLE_POOL_SIZE && spawned < count; i++) {
      const slot = this.particles[i];
      if (!slot.active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.45 + Math.random() * 0.85);
        slot.active = true;
        slot.x = x;
        slot.y = y;
        slot.z = z;
        slot.vx = Math.cos(ang) * spd;
        slot.vy = 1.6 + Math.random() * 3.4;
        slot.vz = Math.sin(ang) * spd;
        slot.life = 0;
        slot.maxLife = 0.25 + Math.random() * 0.28;
        slot.size = 0.65 + Math.random() * 0.85;
        slot.color = colorHex;
        spawned++;
      }
    }
  }

  public consumeSimEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'hit_enemy':
          this.spawnBurst(ev.x, 1.05, ev.z, 14, 0xffaa44, 5.0);
          break;
        case 'hit_player':
          this.spawnBurst(ev.x, 0.95, ev.z, 12, 0xc83a2b, 4.4);
          break;
        case 'parry_success':
          this.spawnBurst(ev.x, 1.15, ev.z, 22, 0xffe47a, 6.8);
          break;
        case 'block_deflect':
          this.spawnBurst(ev.x, 1.0, ev.z, 10, 0x99b8d8, 4.2);
          break;
        case 'boss_slam_impact':
          this.spawnBurst(ev.x, 0.2, ev.z, 20, 0xc2aa82, 6.2);
          break;
        case 'heal':
        case 'shrine_rest':
          this.spawnBurst(ev.x, 1.0, ev.z, 16, 0xf6c963, 3.2);
          break;
        case 'altar_claim':
          this.spawnBurst(ev.x, 1.6, ev.z, 24, 0xffe680, 4.8);
          break;
        case 'boss_ko':
          this.spawnBurst(ev.x, 1.2, ev.z, 26, 0x7d8a68, 5.5);
          break;
      }
    }
  }

  private updateLighting(dayTime: number, elapsed: number): number {
    // dayTime: 0.31 = day, 0.56 = sunset, 0.84 = night
    const t = ((dayTime % 1) + 1) % 1;
    let sunsetWeight = 0;
    let nightWeight = 0;

    if (t >= 0.44 && t < 0.72) {
      const mid = 0.56;
      if (t < mid) {
        sunsetWeight = (t - 0.44) / (mid - 0.44);
      } else {
        sunsetWeight = 1 - (t - mid) / (0.72 - mid);
        nightWeight = (t - mid) / (0.72 - mid);
      }
    } else if (t >= 0.72 || t < 0.16) {
      nightWeight = 1;
    } else if (t >= 0.16 && t < 0.26) {
      nightWeight = 1 - (t - 0.16) / 0.1;
    }

    // Interpolate sky/fog color
    _color.copy(_skyDay).lerp(_skySunset, sunsetWeight).lerp(_skyNight, nightWeight);
    (this.scene.background as THREE.Color).copy(_color);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_color);
      this.scene.fog.density = 0.011 + nightWeight * 0.008 + sunsetWeight * 0.003;
    }

    // Sun color & intensity
    this.sunLight.color.copy(_sunDay).lerp(_sunSunset, sunsetWeight).lerp(_sunNight, nightWeight);
    this.sunLight.intensity = 2.25 * (1 - nightWeight * 0.68) * (1 - sunsetWeight * 0.15);

    const sunAngle = (t - 0.15) * Math.PI * 1.4;
    const sunY = Math.max(8, Math.sin(sunAngle) * 26 + 10);
    this.sunLight.position.set(
      this.curCamX + Math.cos(sunAngle) * 22,
      sunY,
      this.curCamZ + 16,
    );
    this.sunLight.target.position.set(this.curCamX, 0, this.curCamZ);
    this.sunLight.target.updateMatrixWorld();

    // Hemisphere fill
    this.hemiLight.color.copy(_hemiSkyDay).lerp(_hemiSkySunset, sunsetWeight).lerp(_hemiSkyNight, nightWeight);
    this.hemiLight.groundColor.copy(_hemiGndDay).lerp(_hemiGndSunset, sunsetWeight).lerp(_hemiGndNight, nightWeight);
    this.hemiLight.intensity = 0.88 - nightWeight * 0.36;

    // Gentle ambient embers near Pilgrim's Rest during night/sunset
    if (nightWeight > 0.35 && Math.random() < 0.18) {
      this.spawnBurst(-1.5, 1.45, 29.5, 1, 0xff9f38, 1.0);
    }

    void elapsed;
    return nightWeight;
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const slot = this.particles[i];
      if (!slot.active) continue;
      anyChanged = true;
      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        _dummy.position.set(0, -99, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      slot.vy -= 9.8 * dt;
      slot.x += slot.vx * dt;
      slot.y = Math.max(0.05, slot.y + slot.vy * dt);
      slot.z += slot.vz * dt;
      const fade = 1 - slot.life / slot.maxLife;
      _dummy.position.set(slot.x, slot.y, slot.z);
      _dummy.rotation.set(slot.life * 6, slot.life * 4, 0);
      _dummy.scale.setScalar(slot.size * fade);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(slot.color));
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  public renderFrame(world: SimWorld, dt: number, elapsed: number): void {
    if (this.disposed) return;
    const t0 = performance.now();

    this.applySettings(world.settings);

    // Update actors
    this.knight.update(world.player, world.inventory.equipped, world.settings.contactShadows);
    this.sentinel.update(world.boss, world.settings.contactShadows);

    // Camera framing preset:
    // Preset A ('balanced'): true 35.264° isometric elevation, frustumHalf = 8.4 (closer combat clarity)
    // Preset B ('commanding'): 38° elevated isometric, frustumHalf = 9.8 (wider courtyard overview)
    const targetHalf = this.camPreset === 'commanding' ? 9.8 : 8.4;
    if (dt <= 0) {
      if (this.curFrustumHalf !== targetHalf) {
        this.curFrustumHalf = targetHalf;
        this.updateCameraProjection();
      }
    } else if (Math.abs(targetHalf - this.curFrustumHalf) > 0.01) {
      this.curFrustumHalf = THREE.MathUtils.damp(this.curFrustumHalf, targetHalf, 6, dt);
      this.updateCameraProjection();
    }

    // Smooth camera follow (gentle tour orbit while on Title screen)
    let targetX = world.player.x;
    let targetZ = world.player.z;
    if (world.mode === 'title') {
      targetX = Math.sin(elapsed * 0.22) * 3.5;
      targetZ = 2.0 + Math.cos(elapsed * 0.18) * 2.5;
    }

    if (dt <= 0) {
      this.curCamX = targetX;
      this.curCamZ = targetZ;
    } else {
      this.curCamX = THREE.MathUtils.damp(this.curCamX, targetX, 7.5, dt);
      this.curCamZ = THREE.MathUtils.damp(this.curCamZ, targetZ, 7.5, dt);
    }

    const shakeMag = world.trauma * world.trauma * 0.34;
    const shakeX = shakeMag > 0.001 ? (Math.random() - 0.5) * shakeMag : 0;
    const shakeZ = shakeMag > 0.001 ? (Math.random() - 0.5) * shakeMag : 0;

    // Classic isometric diagonal offset (35.264° vs 38° elevation)
    const camDist = 26;
    const elevDeg = this.camPreset === 'commanding' ? 38.0 : 35.264;
    const elevRad = THREE.MathUtils.degToRad(elevDeg);
    const horiz = Math.cos(elevRad) * camDist;
    const vert = Math.sin(elevRad) * camDist;
    const diag = horiz * Math.SQRT1_2;

    _camTarget.set(this.curCamX + shakeX, 0.7, this.curCamZ + shakeZ);
    _camPos.set(_camTarget.x + diag, vert, _camTarget.z + diag);
    this.camera.position.copy(_camPos);
    this.camera.lookAt(_camTarget);

    const nightFactor = this.updateLighting(world.dayTime, elapsed);
    this.worldMesh.update(elapsed, world.quest.shrineLit, world.quest.altarClaimed, nightFactor);
    this.updateParticles(dt);

    this.renderer.render(this.scene, this.camera);
    this.lastFrameMs = performance.now() - t0;
  }

  public afterDraw(cb: () => void): number {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          window.setTimeout(cb, 80);
        }
      };
      return window.setTimeout(poll, 5);
    }
    return window.setTimeout(cb, 80);
  }

  public dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.worldMesh.dispose();
    this.knight.dispose();
    this.sentinel.dispose();
    this.textures.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
