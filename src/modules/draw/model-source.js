// Leave empty until the repo is public. Then use a pinned release, for example
// https://cdn.jsdelivr.net/gh/imagine-art/AnimationFarm@v1.0.0/src/modules/draw/models/
const MODEL_CDN = '';

// Always keep our own copy. A missing, unreadable or very slow file must not stop the reel.
export async function loadModel(name, local, read, base = MODEL_CDN) {
  if (base && !local.startsWith('data:')) {
    let timer;
    try {
      const tooSlow = new Promise((_, reject) => {
        timer = setTimeout(reject, 5000);
      });
      return await Promise.race([read(base + name + '.glb'), tooSlow]);
    } catch {
      // Fall back to the file in this build.
    } finally {
      clearTimeout(timer);
    }
  }
  return read(local);
}
