// The things in the 3D world: ready KayKit models, and pictures cut out of their outline as a thick shape.
import { colourOf } from './colours.js';
import * as THREE from 'three';
import { octopus } from './octopus.js';
import { OBJECTS } from './cast.js';
import { finish, plain, skin } from './materials.js';
import { back, clamp, easeOut, hash } from './maths.js';
import { standee } from './standee.js';

const COLORS = ['#FFC93C', '#FF6B6B', '#4ECDC4', '#7C5CFF', '#FF8FB1', '#5AB0FF'];

// A model scaled to a size, standing on y = 0.
export function model(stage, name, size, kind) {
  const source = stage.parts.get(name);
  if (!source) return null;
  const o = finish(source.clone(true), kind);
  const holder = new THREE.Group();
  holder.add(o);
  const box = new THREE.Box3().setFromObject(o);
  const d = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  o.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  const k = size / Math.max(d.x, d.y, d.z);
  const outer = new THREE.Group();
  holder.scale.setScalar(k);
  outer.add(holder);
  outer.userData.height = d.y * k;
  outer.userData.half = reach(outer);
  return outer;
}
// How far an object reaches to the side while it turns to and fro, by up to TURN.
const TURN = 0.45;
function reach(object) {
  object.updateWorldMatrix(true, true);
  const v = new THREE.Vector3();
  let far = 0;
  object.traverse((mesh) => {
    const points = mesh.geometry?.attributes.position;
    for (let i = 0; i < (points?.count ?? 0); i++) {
      v.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld);
      for (const a of [-TURN, -TURN / 2, 0, TURN / 2, TURN])
        far = Math.max(far, Math.abs(v.x * Math.cos(a) + v.z * Math.sin(a)));
    }
  });
  return far;
}
const area = (p) =>
  Math.abs(p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0) / 2);
// An outline picture (24 by 24) becomes a chunky toy: filled bodies with rounded edges, and raised lines.
function cutout(name, lines, kind) {
  const color = colourOf(name, COLORS[Math.floor(hash(name.length * 3 + name.charCodeAt(0)) * COLORS.length)]);
  const body = skin(plain(color), kind);
  const line = skin(plain(new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.72)), kind);
  const g = new THREE.Group();
  const at = (q) => new THREE.Vector2((q[0] - 12) / 24, (12 - q[1]) / 24);
  const total = lines.reduce((sum, l) => sum + l.len, 0);
  let drawn = 0;
  for (const l of lines) {
    const [from, to] = [drawn / total, (drawn += l.len) / total]; // when a pen would draw this line, 0 to 1
    if (l.len > 5 && l.pts.length > 3 && area(l.pts) > 3) {
      const shape = new THREE.Shape(l.pts.filter((_, i) => i % 2 === 0).map(at));
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.13,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.045,
        bevelSegments: 4,
      });
      g.add(Object.assign(new THREE.Mesh(geo, body), { userData: { body: true } }));
    }
    const pts = l.pts.map((q) => new THREE.Vector3(...at(q).toArray(), 0.17));
    const ball = (p, from) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), line);
      m.position.copy(p);
      m.userData = { from };
      g.add(m);
    };
    ball(pts[0], from);
    if (pts.length > 1) {
      const curve = new THREE.CatmullRomCurve3(pts, l.closed);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, Math.min(120, pts.length * 2), 0.036, 8, l.closed),
        line,
      );
      tube.userData = { from, to };
      g.add(tube);
      ball(pts.at(-1), to);
    }
  }
  g.children.forEach((m) => (m.castShadow = m.receiveShadow = true));
  g.position.y = 0.5;
  g.scale.setScalar(1.05);
  const outer = new THREE.Group();
  outer.add(g);
  outer.userData.outline = g.children;
  outer.userData.height = 1;
  outer.userData.half = reach(outer);
  return outer;
}
export function thing(stage, icon, lines, kind, slot) {
  const key = `${kind}/${icon}/${slot}`;
  if (!stage.icons.has(key)) {
    const o =
      icon === 'octopus'
        ? octopus(kind)
        : lines?.image
          ? standee(lines, kind)
          : (OBJECTS[icon] && model(stage, OBJECTS[icon], 1, kind)) || (lines && cutout(icon, lines, kind));
    if (o) o.userData.half ??= reach(o);
    if (o) stage.scene.add(o);
    if (o) o.visible = false; // until its moment comes
    stage.icons.set(key, o);
  }
  return stage.icons.get(key);
}

// Shows a part of a picture, as if a pen draws it: first the lines, then the filled bodies swell up.
// A ready model has no lines, so it rises from the floor. k: 0 to 1.
function reveal(o, k) {
  const lines = clamp(k / 0.7);
  const swell = Math.max(0.001, back((k - 0.65) / 0.35));
  for (const part of o.userData.outline ?? []) {
    const { body, from, to } = part.userData;
    if (body) part.scale.z = swell;
    part.visible = body ? k > 0.65 : lines > from;
    if (to === undefined) continue;
    const { index } = part.geometry;
    const count = Math.floor((clamp((lines - from) / (to - from)) * index.count) / 48) * 48; // whole rings
    part.geometry.setDrawRange(0, lines < 1 ? count : Infinity);
  }
  if (!o.userData.outline) o.scale.y *= Math.max(0.001, back(k));
}

const bounce = (k) => 1 - Math.abs(Math.cos(clamp(k) ** 1.6 * Math.PI * 2.5)) * (1 - clamp(k)) ** 1.7;
// Puts a picture in its place, on its way in. x, y, z: where it stands. side: where it comes from, -1 or 1.
export function show(o, { x, y, z, size, motion, side, floor, age, t, n }) {
  const e = clamp(age / 0.5);
  const hover = floor ? 0 : 0.045;
  let turn = (1 - easeOut(age / 0.8)) * -5;
  let tilt = 0;
  let k = 1;
  if (motion === 'drop') {
    y += (1 - bounce(age / 0.8)) * 2.6;
    turn = 0;
  } else if (motion === 'slide') {
    const left = 1 - easeOut(age / 0.7);
    x += side * left * 2.4;
    tilt = side * left * 0.6;
    turn = 0;
  } else if (motion === 'float') {
    k = easeOut(age / 0.9);
    x += Math.sin(t * 1.1 + n) * 0.03;
    y += (1 - k) * -0.6 + (floor ? 0 : Math.sin(t * 1.7 + n) * 0.08);
    tilt = Math.sin(t * 1.2 + n) * 0.09;
    turn = 0;
  } else if (motion === 'grow') k = 0.3 * back(e) + 0.7 * easeOut((age - 0.3) / 2);
  else if (motion === 'draw') turn = 0;
  else k = back(e);
  if (motion === 'shake') tilt = Math.sin(age * 42) * 0.13 * Math.exp(-3.2 * (age % 1.3));
  o.visible = true;
  o.position.set(x, y + Math.sin(t * 2 + n) * hover, z);
  o.scale.setScalar(size * Math.max(0.001, k));
  o.rotation.set(0, turn + Math.sin(t * 1.3 + n * 2) * TURN, tilt);
  reveal(o, motion === 'draw' ? age / 1.3 : 1);
}

export function sparkles(stage, x, y, z, age, seed) {
  const life = 0.9;
  stage.dust ??= Array.from({ length: 56 }, (_, i) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.05),
      new THREE.MeshBasicMaterial({ color: COLORS[i % COLORS.length] }),
    );
    stage.scene.add(m);
    return m;
  });
  const from = (seed % 2) * 28;
  for (let i = 0; i < 28; i++) {
    const m = stage.dust[from + i];
    const k = age / life;
    m.visible = k > 0 && k < 1;
    if (!m.visible) continue;
    const a = hash(i + seed * 31) * 6.283;
    const r = (0.35 + hash(i + 5) * 0.75) * easeOut(k);
    m.position.set(x + Math.cos(a) * r, y + 0.4 + Math.sin(a) * r - k * k * 0.35, z + (hash(i + 77) - 0.3) * 0.7);
    m.scale.setScalar((1 - k) * (0.7 + hash(i) * 0.9));
    m.rotation.set(k * 5, k * 7, 0);
  }
}
