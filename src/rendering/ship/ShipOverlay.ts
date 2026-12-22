import {
  AmbientLight,
  CanvasTexture,
  DirectionalLight,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { Vec3 } from '../../camera/orbitMath';
import { createCockpit, type CockpitParts, type DashData } from './cockpitModel';
import { createShuttle, type ShuttleParts } from './shuttleModel';

/** What the overlay needs for one frame. Vectors are in the *camera's* axes: x right, y up, z forward (into the picture). */
export interface ShipOverlayFrame {
  view: 'cockpit' | 'chase';
  fovY: number;
  /** The ship's own axes, written in the camera's axes (identity in the cockpit view). */
  axes: { right: Vec3; up: Vec3; forward: Vec3 };
  /** Direction to the black hole in the camera's axes, and how strongly its light falls on the ship (0 … 1). */
  holeDir: Vec3;
  holeLight: number;
  /** Engine level 0 … 1 (smoothed), afterburner, real seconds. */
  thrust: number;
  boost: boolean;
  time: number;
  dash: DashData | null;
}

/** Distance of the shuttle from the chase camera, and its offset below the view axis, in model units (the ship is 14 long). */
const CHASE_DISTANCE = 15.5;
const CHASE_DROP = 3.4;

/**
 * The ship drawn over the ray-traced picture: its inside from the pilot's seat, or the shuttle itself from behind (a chase
 * camera). It is a second scene with its own camera, drawn after the black-hole picture has been tone-mapped, so the ship
 * never goes through the ray tracer: at a few tens of metres it is ten orders of magnitude smaller than the black hole's
 * M, and its own gravity and light-bending are zero to any precision. It is lit by the hole's side of the sky.
 */
export class ShipOverlay {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(80, 1.6, 0.05, 120);
  private readonly cockpit: CockpitParts = createCockpit();
  private readonly shuttle: ShuttleParts = createShuttle();
  private readonly sun = new DirectionalLight(0xfff2e0, 2.4);
  private readonly ambient = new AmbientLight(0xccbba6, 0.45);
  private readonly hemi = new HemisphereLight(0xb89e86, 0x0c0a09, 0.7);
  private readonly fill = new DirectionalLight(0xeadbc6, 0.55);
  private readonly glass: Mesh;
  private readonly glassTexture: CanvasTexture;
  private readonly reducedMotion: boolean;
  private shown = false;

  constructor() {
    this.fill.position.set(-0.4, 0.5, 1);
    this.scene.add(this.cockpit.group, this.shuttle.group, this.sun, this.sun.target, this.ambient, this.hemi, this.fill);
    this.reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // faint reflections and a soft vignette on the glass, drawn last
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const vignette = ctx.createRadialGradient(128, 118, 70, 128, 128, 190);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, 256, 256);
    const sheen = ctx.createLinearGradient(0, 0, 256, 190);
    sheen.addColorStop(0.18, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.3, 'rgba(255,255,255,0.055)');
    sheen.addColorStop(0.38, 'rgba(255,255,255,0.012)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.64, 'rgba(255,255,255,0.03)');
    sheen.addColorStop(0.7, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 256);
    this.glassTexture = new CanvasTexture(canvas);
    this.glassTexture.colorSpace = SRGBColorSpace;
    this.glass = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.glassTexture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.glass.renderOrder = 100;
    this.camera.add(this.glass);
    this.scene.add(this.camera);
  }

  /** Place everything for this frame. */
  update(f: ShipOverlayFrame, aspect: number): void {
    this.shown = true;
    const cam = this.camera;
    cam.fov = (f.fovY * 180) / Math.PI;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    // the glass fills the view just in front of the camera
    const h = 2 * Math.tan(f.fovY / 2) * 0.2;
    this.glass.scale.set(h * aspect, h, 1);
    this.glass.position.set(0, 0, -0.2);

    // body axes → rotation: model +X = ship right, +Y = ship up, −Z = ship forward; camera frame is (x right, y up, −z forward)
    const toThree = (v: Vec3) => new Vector3(v.x, v.y, -v.z);
    const x = toThree(f.axes.right);
    const y = toThree(f.axes.up);
    const z = toThree(f.axes.forward).multiplyScalar(-1);
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));

    const cockpitView = f.view === 'cockpit';
    this.cockpit.group.visible = cockpitView;
    this.shuttle.group.visible = !cockpitView;
    if (cockpitView) {
      this.cockpit.group.quaternion.copy(q);
      this.cockpit.setDash(f.dash);
      this.cockpit.animate(f.thrust, f.time, !this.reducedMotion);
    } else {
      this.shuttle.group.quaternion.copy(q);
      this.shuttle.group.position.set(0, -CHASE_DROP, -CHASE_DISTANCE);
      this.shuttle.animate(f.thrust, f.boost, f.time);
    }
    const d = toThree(f.holeDir);
    this.sun.position.copy(d.multiplyScalar(30));
    this.sun.intensity = (cockpitView ? 0.5 : 2.6) * (0.15 + 0.85 * f.holeLight);
    this.fill.intensity = cockpitView ? 0.12 : 1.5;
    this.ambient.intensity = cockpitView ? 0.3 : 1.0;
  }

  hide(): void {
    this.shown = false;
  }

  /** Draw over what is already on the canvas. */
  render(renderer: WebGLRenderer): void {
    if (!this.shown) return;
    const autoClear = renderer.autoClear;
    renderer.setRenderTarget(null);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.cockpit.dispose();
    this.shuttle.dispose();
    this.glassTexture.dispose();
    (this.glass.material as MeshBasicMaterial).dispose();
    this.glass.geometry.dispose();
  }
}
