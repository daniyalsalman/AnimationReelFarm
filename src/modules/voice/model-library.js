// Stands between the voice library and the model library, inside the voice's background worker.
// The voice library asks for the size "q8f16". The model library does not know that name and quietly takes its
// default, a file of 325 MB. Here the 86 MB file is asked for by its own name.
// The page hands this file to the worker as an address, so it cannot import other files of ours.
import {
  AutoTokenizer,
  env,
  LogLevel,
  StyleTextToSpeech2Model as Model,
  Tensor,
} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

export { AutoTokenizer, env, LogLevel, Tensor };

// Keep the runtime's blob loader even when browser storage is unavailable. It can fetch without caching.
env.useWasmCache = true;

// HeadTTS starts async jobs without awaiting them. Surface rejected jobs to the worker's error handler
// so startup can fall back to CPU and a failed read can release its queue.
self.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  self.reportError(new Error('Voice worker failed'));
});

// Transformers caches the large model itself. HeadTTS fetches each narrator's small .bin file
// separately. Cache just those GETs inside this worker so a later reel can reuse both.
const voiceFiles = 'https://huggingface.co/met4citizen/Kokoro-82M-v1.0-ONNX-HeadTTS/resolve/main/voices/';
const request = self.fetch.bind(self);
self.fetch = async (url, options) => {
  if (options || !String(url).startsWith(voiceFiles) || !String(url).endsWith('.bin')) return request(url, options);
  let cache;
  try {
    cache = await self.caches.open('animationfarm-voices');
    // Keep the voices downloaded before the rename usable offline.
    const file = (await cache.match(url)) ?? (await self.caches.match(url, { cacheName: 'animationreelfarm-voices' }));
    if (file) return file;
  } catch {
    // Storage may be unavailable in private browsing.
  }
  const answer = await request(url);
  if (cache && answer.ok) await cache.put(url, answer.clone()).catch(() => {}); // a full disk still lets us speak
  return answer;
};

export const StyleTextToSpeech2Model = {
  from_pretrained: (name, options) =>
    Model.from_pretrained(
      name,
      options.dtype === 'q8f16' ? { ...options, dtype: 'fp32', model_file_name: 'model_q8f16' } : options,
    ),
};
