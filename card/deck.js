// The deck: draw a card by tapping it or dragging it out. It opens over the page to be read,
// then lands in a small spot above the deck. The page itself never changes height.
// The cards are buttered, so they leave a smear and slide back.
const deck = document.getElementById('deck');
const shuffleButton = document.getElementById('shuffle');
const shade = document.getElementById('shade');
const reading = document.getElementById('reading');
const project = document.getElementById('project');
const canvas = document.getElementById('smear');
const paint = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const smearTime = 1600;

const cards = [...deck.querySelectorAll('.card')].map((link) => ({
  link,
  turner: link.firstElementChild,
  name: `${link.querySelector('.plate').textContent}, ${[...link.querySelector('.who').childNodes].map((node) => node.textContent).join(', ')}`,
  // x and y are measured from the middle of the table's top edge. A turn of 180 is face down.
  at: { x: 0, y: 0, lean: 0, scale: 0.4, turn: 180, tiltX: 0, tiltY: 0 },
  aim: { x: 0, y: 0, lean: 0, scale: 0.4, turn: 180, tiltX: 0, tiltY: 0 },
  speed: { x: 0, y: 0 },
}));

// Every card is in the pile (top card first) or the spread. An open card is also in the spread.
let pile = [];
let spread = [];
let open = null;
let openedAt = 0;
let held = null;
let greasy = null;
let dragged = false;
let smears = [];
let running = false;
let last = 0;

function shuffle() {
  pile = cards.map((card) => [Math.random(), card]).sort(([a], [b]) => a - b).map(([, card]) => card);
  spread = [];
  greasy = null;
  // Tab order follows the shuffle.
  deck.prepend(...pile.map(({ link }) => link));
}

function arrange() {
  const width = cards[0].link.offsetWidth;
  const height = cards[0].link.offsetHeight;
  const tray = document.getElementById('tray');

  // The pile stays centred, so tapping one spot draws every card and then shuffles.
  const scale = 0.415;
  const middle = tray.offsetHeight + height * (scale / 2 + 0.075);
  for (const [i, card] of pile.entries()) {
    Object.assign(card.aim, { x: i * -3, y: middle + i * 3, lean: i * -1.2, scale, turn: 180 });
    card.link.style.zIndex = 5 - i;
    card.link.inert = i > 0 || open !== null;
    card.link.setAttribute('aria-label', `Draw a card. ${pile.length} left.`);
  }
  shuffleButton.hidden = pile.length > 0;
  shuffleButton.inert = open !== null;

  // Drawn cards fill the small spots from left to right.
  for (const [i, card] of spread.entries()) {
    const spot = tray.children[i];
    Object.assign(card.aim, {
      x: spot.offsetLeft + spot.offsetWidth / 2 - deck.clientWidth / 2,
      y: spot.offsetHeight / 2,
      lean: 0,
      scale: spot.offsetWidth / width,
      turn: 0,
    });
    card.link.style.zIndex = 6 + i;
    card.link.inert = open !== null;
    card.link.setAttribute('aria-label', `${card.name}. Read it again.`);
  }

  deck.classList.toggle('open', open !== null);
  for (const item of document.querySelectorAll('.home, .save, .notes, footer')) item.inert = open !== null;
  if (open) {
    const space = 20;
    const big = Math.min(1, (innerHeight - reading.offsetHeight - space * 3) / height);
    const top = (innerHeight - height * big - space - reading.offsetHeight) / 2;
    Object.assign(open.aim, { x: 0, y: top + height * big / 2 - deck.getBoundingClientRect().top, lean: 0, scale: big });
    open.link.style.zIndex = 20;
    reading.style.top = `${top + height * big + space}px`;
  }
  wake();
}

function read(card) {
  open = card;
  openedAt = performance.now();
  greasy = card;
  reading.setAttribute('aria-label', card.name);
  document.getElementById('meaning').textContent = card.link.dataset.meaning;
  project.href = card.link.href;
  project.textContent = card.link.hash ? 'See project' : 'See portfolio';
  arrange();
  project.focus({ preventScroll: true });
}

function draw() {
  spread.push(pile.shift());
  read(spread.at(-1));
}

function putDown() {
  if (!open) return;
  open = null;
  // Otherwise the trip back would smear butter across the title.
  greasy = null;
  arrange();
  (pile[0]?.link ?? shuffleButton).focus({ preventScroll: true });
}

function size() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  arrange();
}

function smear(card, from, now) {
  if (calm.matches || card !== greasy || Math.hypot(card.at.x - from.x, card.at.y - from.y) < 1) return;
  const box = deck.getBoundingClientRect();
  const middle = { x: box.left + box.width / 2, y: box.top };
  smears.push({
    from: [middle.x + from.x, middle.y + from.y],
    to: [middle.x + card.at.x, middle.y + card.at.y],
    width: card.link.offsetWidth * card.at.scale * 0.7,
    time: now,
  });
}

function paintSmears(now) {
  paint.clearRect(0, 0, canvas.width, canvas.height);
  smears = smears.filter(({ time }) => now - time < smearTime);
  paint.lineCap = 'round';
  paint.strokeStyle = '#ffdc73';
  for (const { from, to, width, time } of smears) {
    paint.lineWidth = width * (1 - Math.max(0, now - time) / smearTime);
    paint.beginPath();
    paint.moveTo(...from);
    paint.lineTo(...to);
    paint.stroke();
  }
}

// Returns whether the card is still moving.
function move(card, steps) {
  const { at, aim, speed } = card;
  for (let i = 0; i < steps; i += 1) {
    if (held?.card !== card) {
      for (const axis of ['x', 'y']) {
        speed[axis] = (speed[axis] - (at[axis] - aim[axis]) * 0.012) * 0.88;
        at[axis] += speed[axis];
      }
    }
    for (const key of ['lean', 'scale', 'turn', 'tiltX', 'tiltY']) at[key] += (aim[key] - at[key]) * (calm.matches ? 1 : 0.07);
  }
  if (calm.matches && held?.card !== card) Object.assign(at, aim);
  card.link.style.transform = `translate(${at.x}px, ${at.y}px) rotate(${at.lean}deg) scale(${at.scale})`;
  card.turner.style.transform = `rotateX(${at.tiltX}deg) rotateY(${at.turn + at.tiltY}deg)`;
  return held?.card === card || Object.keys(aim).some((key) => Math.abs(aim[key] - at[key]) > (key === 'scale' ? 0.001 : 0.05));
}

function step(now) {
  // Fixed steps keep the spring the same on fast and slow screens.
  const steps = Math.min(8, Math.max(1, Math.round((now - last) / 8)));
  last = now;
  let moving = false;
  for (const card of cards) {
    const from = card.painted ?? { x: card.at.x, y: card.at.y };
    if (move(card, steps)) moving = true;
    smear(card, from, now);
    card.painted = { x: card.at.x, y: card.at.y };
  }
  paintSmears(now);
  running = moving || smears.length > 0;
  if (running) requestAnimationFrame(step);
}

function wake() {
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(step);
}

for (const card of cards) {
  const { link, at, aim, speed } = card;
  link.addEventListener('pointerdown', (event) => {
    if (event.button || held) return;
    held = { card, x: event.clientX - at.x, y: event.clientY - at.y, startX: event.clientX, startY: event.clientY };
    greasy = card;
    dragged = false;
    speed.x = 0;
    speed.y = 0;
    link.setPointerCapture(event.pointerId);
    wake();
  });
  link.addEventListener('pointermove', (event) => {
    if (held?.card === card) {
      if (Math.hypot(event.clientX - held.startX, event.clientY - held.startY) > 6) dragged = true;
      if (dragged) {
        link.style.zIndex = card === open ? 20 : 12;
        at.x = event.clientX - held.x;
        at.y = event.clientY - held.y;
      }
    }
    if (!calm.matches) {
      const box = link.getBoundingClientRect();
      aim.tiltY = ((event.clientX - box.left) / box.width - 0.5) * 24;
      aim.tiltX = (0.5 - (event.clientY - box.top) / box.height) * 24;
    }
    wake();
  });
  for (const name of ['pointerup', 'pointercancel']) {
    link.addEventListener(name, () => {
      if (held?.card !== card) return;
      held = null;
      if (!dragged) return;
      // A card dragged out of the pile is drawn. Any other slides back.
      if (card === pile[0] && Math.hypot(at.x - aim.x, at.y - aim.y) > 50) draw();
      else arrange();
    });
  }
  link.addEventListener('pointerleave', () => {
    aim.tiltX = 0;
    aim.tiltY = 0;
    wake();
  });
  const tap = () => {
    if (card === open) tapAway();
    else if (card === pile[0]) draw();
    else read(card);
  };
  link.setAttribute('role', 'button');
  link.addEventListener('click', (event) => {
    event.preventDefault();
    // Letting go after a drag also counts as a click. Keyboard clicks have no detail.
    if (!dragged || !event.detail) tap();
  });
  // Space presses buttons, but not links.
  link.addEventListener('keydown', (event) => {
    if (event.key !== ' ') return;
    event.preventDefault();
    tap();
  });
}

// The second half of a double tap shouldn't close the card it just opened.
function tapAway() {
  if (performance.now() - openedAt > 400) putDown();
}
shade.addEventListener('click', tapAway);
document.getElementById('close').addEventListener('click', putDown);
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') putDown();
});
// Keeps the page still behind an open card, without hiding the scrollbar.
addEventListener('wheel', (event) => {
  if (open) event.preventDefault();
}, { passive: false });
// Coming back from a project shows the table, not the card that was open.
addEventListener('pageshow', (event) => {
  if (event.persisted) putDown();
});
shuffleButton.addEventListener('click', () => {
  shuffle();
  arrange();
  pile[0].link.focus({ preventScroll: true });
});
addEventListener('resize', size);
shuffle();
size();
