import assert from 'node:assert/strict';
import test from 'node:test';
import { cameraAt, depthAt, staging } from '../src/modules/draw/camera.js';

const scene = { dur: 3, props: [{ start: 1.8 }] };
const cross = staging(-0.62, 0.62, scene.dur);
const at = (time, index = 0, sc = scene, block = cross) => cameraAt(sc, index, time, { far: 0.8 }, block);

test('the camera holds for the crossing and settles on the first picture', () => {
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(at(0, i), at(cross.travel, i));
    assert.notDeepEqual(at(1.2, i), at(0, i));
    assert.deepEqual(at(1.8, i), at(3, i));
    assert.deepEqual(at(1.8, i), at(4, i));
  }
});

test('a stationary actor leaves the whole move available, including on a line without pictures', () => {
  const block = staging(0.25, 0.12, 3);
  assert.equal(block.travel, 0);
  const pose = (t) => at(t, 1, { dur: 3, props: [] }, block);
  assert.ok(pose(0.3).far < pose(0).far);
  assert.deepEqual(pose(2.7), pose(3));
  assert.deepEqual(pose(-1), pose(0));
});

test('a short line or early cue leaves a bounded move with time for the pose', () => {
  const block = staging(0.5, -0.5, 0.5);
  assert.ok(block.travel < 0.3);
  const pose = (t) => at(t, 1, { dur: 0.5, props: [{ start: 0.1 }] }, block);
  assert.ok(pose(0).far - pose(0.5).far < 0.15);
  assert.ok(pose(0.5).far < pose(0).far);
  assert.ok(Math.abs(Math.hypot(pose(0.5).x, pose(0.5).z) - pose(0.5).far) < 1e-9);
});

test('a walk does not jump in depth when the crossing ends', () => {
  const depth = (t) => depthAt('walk', t, 3);
  assert.ok(depth(cross.travel) > depth(cross.travel - 0.01));
  assert.ok(depth(cross.travel) - depth(cross.travel - 0.01) < 0.01);
  assert.equal(depth(3), 0.35);
  assert.equal(depthAt('stand', 0, 3), 0.35);
});
