// The actor and camera share the same crossing. Seeking and exporting must give the same frame.
import { clamp } from './maths.js';

export const CROSSING = 0.7;

export function staging(from, to, duration) {
  const crosses = Math.abs(to - from) > 0.2;
  // Even a very short line leaves time to read the landing pose.
  return { from, to, travel: crosses ? Math.min(CROSSING, duration * 0.55) : 0 };
}

// Walk through the lateral move without jumping backwards when the crossing ends.
export function depthAt(pose, local, duration) {
  if (pose !== 'walk') return 0.35;
  return 0.35 - 1.35 * (1 - clamp(local / clamp(duration, 0.1, 4)));
}

// Ease out of the hold, move between beats, then settle before the cut.
// Stay wide while the actor crosses. When a picture arrives late, land on its word.
export function cameraAt(scene, index, local, shot, blocking) {
  const { travel } = blocking;
  const end = scene.dur * 0.9;
  const cue = scene.props[0]?.start;
  const land = cue > travel + 0.6 && cue < end ? cue : end;
  const u = clamp((local - travel) / Math.max(0.001, land - travel));
  const k = u * u * (3 - 2 * u);
  // Limit the speed on short lines. Keep the original framing envelope.
  const amount = Math.min(1, (land - travel) / 1.8);
  const move = index % 4;
  const swing = [(k - 0.5) * 0.3, 0.16 - k * 0.12, -0.16 + k * 0.12, (0.5 - k) * 0.3][move] * amount;
  const far = [9.6 - k * 0.8 * amount, 9.9 - k * 1.3 * amount, 8.9 + k * 0.7 * amount, 9.3][move] * shot.far;
  const y = 2.5 + (move === 1 ? k * 0.4 * amount : 0);
  return { x: Math.sin(swing) * far, y, z: Math.cos(swing) * far, far };
}
