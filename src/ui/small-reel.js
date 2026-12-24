// On a phone the export step is longer than the screen. While its choices are in view, the reel stays there too, small and
// in a corner. This file only says when the reel has left the screen. The stylesheet does the rest, on that step alone.
import { $ } from './page.js';

export function startSmallReel() {
  const place = $('.reelwrap');
  const watcher = new IntersectionObserver(
    (entries) => {
      const { isIntersecting, boundingClientRect } = entries.at(-1);
      const away = !isIntersecting && boundingClientRect.height > 0; // it has no height before there is a reel
      if (away) place.style.setProperty('--place', `${boundingClientRect.height}px`); // so that the page does not jump
      document.body.classList.toggle('reel-away', away);
    },
    { rootMargin: '-56px 0px 0px' }, // the bar at the top hides what is under it
  );
  watcher.observe(place);
}
