const wordmark = '[MangaVerse]';
const sessionKey = 'mv-ascii-opening-seen';
const trailRows = 12;

export function playOpening() {
  const opening = document.querySelector('.mv-opening');
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  if (!opening || window.location.pathname !== '/' || !motion.matches) return;

  try {
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, '1');
  } catch {
    return;
  }

  const letters = document.createDocumentFragment();
  for (let row = -trailRows; row <= trailRows; row += 1) {
    const depth = row / trailRows;
    const arc = -Math.sin(depth * Math.PI) * 9 - depth * 6;
    const fan = Math.abs(Math.sin(depth * Math.PI / 2)) * 0.85;
    for (let column = 0; column < wordmark.length; column += 1) {
      const letter = document.createElement('span');
      const offset = column - wordmark.length / 2;
      const spread = arc + fan * offset;

      letter.textContent = wordmark[column];
      letter.className = row ? 'mv-opening-trail' : 'mv-opening-letter';
      letter.style.setProperty('--column', `${offset}ch`);
      if (row) {
        letter.style.setProperty('--drift', `${spread.toFixed(2)}ch`);
        letter.style.setProperty('--height', `${row * 0.85}em`);
        letter.style.setProperty('--ink', String(0.8 - Math.abs(depth) * 0.4));
      } else {
        letter.style.setProperty('--drift', `${offset * 0.65}ch`);
        letter.style.setProperty('--height', `${Math.sin(offset * 0.65) * 1.8}em`);
        if (column === 0 || column === wordmark.length - 1) letter.classList.add('mv-opening-bracket');
      }
      letters.append(letter);
    }
  }

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  function dismiss() {
    listeners.abort();
    opening.hidden = true;
    opening.replaceChildren();
  }
  opening.addEventListener('animationend', (event) => {
    if (event.target === opening) dismiss();
  }, options);
  window.addEventListener('pointerdown', dismiss, options);
  window.addEventListener('keydown', dismiss, options);
  motion.addEventListener('change', dismiss, options);

  opening.append(letters);
  opening.hidden = false;
}
