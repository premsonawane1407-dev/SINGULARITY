import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Shape,
  SphereGeometry,
} from 'three';

/**
 * The ship, built from code (no model files to license or download): a dark, angular shuttle in the spirit of the references —
 * a lofted fuselage, swept wings, canted fins, a glass canopy, white light strips and two engines whose glow follows the thrust.
 * Model axes: the nose points along −Z, up is +Y, the right wing is +X. Length 14, span 13.
 */

export interface ShuttleParts {
  group: Group;
  /** Call every frame: thrust 0 … 1 (smoothed), afterburner on / off, real seconds (for the blinking lights). */
  animate(thrust: number, boost: boolean, time: number): void;
  dispose(): void;
}

interface Section {
  z: number;
  w: number;
  top: number;
  bottom: number;
  y: number;
}

const RING = 28;
const SQUARENESS = 2.7;

const powSigned = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);

/** A smooth body through rounded-rectangle cross-sections (superellipses), nose at the first section. */
function loft(sections: Section[]): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const s of sections) {
    for (let i = 0; i < RING; i++) {
      const a = (i / RING) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const x = s.w * powSigned(c, 2 / SQUARENESS);
      const y = s.y + (sn >= 0 ? s.top : s.bottom) * powSigned(sn, 2 / SQUARENESS);
      positions.push(x, y, s.z);
    }
  }
  for (let k = 0; k < sections.length - 1; k++) {
    for (let i = 0; i < RING; i++) {
      const a = k * RING + i;
      const b = k * RING + ((i + 1) % RING);
      const c = (k + 1) * RING + i;
      const d = (k + 1) * RING + ((i + 1) % RING);
      indices.push(a, c, b, b, c, d);
    }
  }
  // caps
  const first = sections[0]!;
  const last = sections[sections.length - 1]!;
  const noseCentre = positions.length / 3;
  positions.push(0, first.y, first.z);
  const tailCentre = noseCentre + 1;
  positions.push(0, last.y, last.z);
  for (let i = 0; i < RING; i++) {
    const j = (i + 1) % RING;
    indices.push(noseCentre, j, i);
    const o = (sections.length - 1) * RING;
    indices.push(tailCentre, o + i, o + j);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function wingGeometry(): BufferGeometry {
  // planform in (x, z): root at x = 1.5, tip at x = 6.5, swept back
  const shape = new Shape();
  shape.moveTo(1.5, -1.8);
  shape.lineTo(6.5, 3.4);
  shape.lineTo(6.5, 4.9);
  shape.lineTo(5.2, 5.4);
  shape.lineTo(1.5, 5.6);
  shape.closePath();
  const g = new ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
  g.rotateX(Math.PI / 2); // shape y → model z, extrusion → −y
  g.computeVertexNormals();
  return g;
}

export function createShuttle(): ShuttleParts {
  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(o: T): T => {
    disposables.push(o);
    return o;
  };
  const hullMat = track(new MeshStandardMaterial({ color: 0x443d37, metalness: 0.5, roughness: 0.5 }));
  const darkMat = track(new MeshStandardMaterial({ color: 0x231f1c, metalness: 0.5, roughness: 0.6 }));
  const glassMat = track(new MeshStandardMaterial({ color: 0x0b0806, emissive: 0x171009, metalness: 0.9, roughness: 0.07 }));
  const stripMat = track(new MeshBasicMaterial({ color: 0xf4f7fa }));
  const navRed = track(new MeshBasicMaterial({ color: 0xff2a22 }));
  const navWhite = track(new MeshBasicMaterial({ color: 0xfff0dc }));
  const nozzleMat = track(new MeshBasicMaterial({ color: 0xff4a26 }));
  const plumeMat = track(new MeshBasicMaterial({ color: 0xff7a3c, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
  const plumeCoreMat = track(new MeshBasicMaterial({ color: 0xffe2c2, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));

  const group = new Group();

  const fuselage = new Mesh(
    track(
      loft([
        { z: -7.0, w: 0.04, top: 0.04, bottom: 0.04, y: -0.15 },
        { z: -6.2, w: 0.55, top: 0.3, bottom: 0.26, y: -0.12 },
        { z: -4.4, w: 1.35, top: 0.62, bottom: 0.42, y: -0.05 },
        { z: -2.0, w: 2.1, top: 0.88, bottom: 0.5, y: 0.02 },
        { z: 1.5, w: 2.5, top: 0.95, bottom: 0.55, y: 0.06 },
        { z: 4.5, w: 2.45, top: 0.82, bottom: 0.55, y: 0.05 },
        { z: 7.0, w: 2.1, top: 0.6, bottom: 0.45, y: 0.0 },
      ]),
    ),
    hullMat,
  );
  group.add(fuselage);

  const wing = track(wingGeometry());
  for (const side of [1, -1]) {
    const w = new Mesh(wing, hullMat);
    w.position.set(0, 0.1, 0);
    w.scale.x = side;
    w.rotation.z = -side * 0.07;
    group.add(w);
    // a white light strip along the leading edge
    const strip = new Mesh(track(new BoxGeometry(0.05, 0.03, 4.3)), stripMat);
    strip.position.set(side * 4.15, 0.2, 0.55);
    strip.rotation.y = side * 0.74;
    strip.rotation.z = -side * 0.07;
    group.add(strip);
    // canted fin
    const fin = new Mesh(track(new BoxGeometry(0.12, 1.7, 2.4)), darkMat);
    fin.position.set(side * 1.25, 1.2, 5.0);
    fin.rotation.z = -side * 0.42;
    group.add(fin);
    const finTip = new Mesh(track(new BoxGeometry(0.05, 0.03, 1.6)), stripMat);
    finTip.position.set(side * 1.85, 1.95, 5.0);
    finTip.rotation.z = -side * 0.42;
    group.add(finTip);
    // engine nacelle, nozzle and plume
    const nacelle = new Mesh(track(new CylinderGeometry(0.62, 0.74, 1.7, 20)), darkMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 1.15, 0.0, 6.4);
    group.add(nacelle);
    const nozzle = new Mesh(track(new CircleGeometry(0.46, 24)), nozzleMat);
    nozzle.position.set(side * 1.15, 0.0, 7.27);
    group.add(nozzle);
    const plume = new Mesh(track(new ConeGeometry(0.5, 1, 18, 1, true)), plumeMat);
    plume.rotation.x = Math.PI / 2; // apex towards +z (away from the nose)
    plume.position.set(side * 1.15, 0.0, 7.3);
    plume.name = 'plume';
    group.add(plume);
    const core = new Mesh(track(new ConeGeometry(0.28, 1, 14, 1, true)), plumeCoreMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(side * 1.15, 0.0, 7.3);
    core.name = 'core';
    group.add(core);
  }
  // spine light strip and a canopy
  const spine = new Mesh(track(new BoxGeometry(0.05, 0.03, 5.5)), stripMat);
  spine.position.set(0, 1.0, 2.6);
  group.add(spine);
  const canopy = new Mesh(track(new SphereGeometry(1, 28, 18)), glassMat);
  canopy.scale.set(0.85, 0.55, 2.1);
  canopy.position.set(0, 0.78, -3.0);
  group.add(canopy);
  // navigation lights
  const navL = new Mesh(track(new SphereGeometry(0.09, 10, 8)), navRed);
  navL.position.set(-6.5, 0.2, 4.4);
  const navR = new Mesh(track(new SphereGeometry(0.09, 10, 8)), navWhite);
  navR.position.set(6.5, 0.2, 4.4);
  group.add(navL, navR);

  const engineLight = new PointLight(0xff6a30, 0, 18, 1.6);
  engineLight.position.set(0, 0, 8.5);
  group.add(engineLight);

  const plumes = group.children.filter((c) => c.name === 'plume') as Mesh[];
  const cores = group.children.filter((c) => c.name === 'core') as Mesh[];

  return {
    group,
    animate(thrust, boost, time) {
      const t = Math.max(0, Math.min(1, thrust));
      const length = 0.6 + t * (boost ? 7 : 4.2);
      for (const p of plumes) {
        p.scale.set(1 + t * 0.2, length, 1 + t * 0.2);
        p.position.z = 7.3 + length / 2;
      }
      for (const c of cores) {
        c.scale.set(1, length * 0.55, 1);
        c.position.z = 7.3 + (length * 0.55) / 2;
      }
      plumeMat.opacity = 0.03 + 0.2 * t;
      plumeCoreMat.opacity = 0.06 + 0.3 * t;
      nozzleMat.color.setRGB(1, 0.2 + 0.45 * t, 0.1 + 0.3 * t);
      engineLight.intensity = 6 + 90 * t;
      const blink = Math.sin(time * 4.5) > 0.6 ? 1 : 0.12;
      navL.scale.setScalar(0.6 + blink);
      navR.scale.setScalar(0.6 + (Math.sin(time * 4.5 + 2) > 0.6 ? 1 : 0.12));
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
