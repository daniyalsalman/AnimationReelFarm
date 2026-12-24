// Some graphics chips say that they can run the voice, start it without an error and then return only silence.
// We remember that in this browser. A new version of the browser may do better, so then the chip gets another try.
const KEY = 'cfp-silent-chip';

export function isKnownSilent() {
  try {
    return localStorage.getItem(KEY) === navigator.userAgent;
  } catch {
    return false; // storage is off
  }
}
export function rememberSilent() {
  try {
    localStorage.setItem(KEY, navigator.userAgent);
  } catch {
    // storage is off or full, so the next visit finds out again
  }
}
export const hasSound = (audio) => audio.getChannelData(0).some((sample) => Math.abs(sample) > 0.001);
