// How the captions look: the switch on the export step and the four menus under it.
import { $ } from './page.js';

const PARTS = ['position', 'size', 'colour', 'background'];
const menu = (part) => $(`#caption-${part}`);

export function startCaptions() {
  return {
    onChange(tell) {
      for (const el of [$('#captions'), ...PARTS.map(menu)]) el.addEventListener('change', tell);
    },
    // { position, size, colour, background }, or false when the video has no captions
    get chosen() {
      return $('#captions').checked && Object.fromEntries(PARTS.map((part) => [part, menu(part).value]));
    },
    restore(choice) {
      $('#captions').checked = true;
      for (const part of PARTS) menu(part).value = choice[part];
    },
  };
}
