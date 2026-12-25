import { byId, el } from './dom.ts';
import { clamp } from './draw/canvas.ts';
import { pondBox } from './draw/pond.ts';
import { isGame, partFor, ringAt, scrollFor, storyAt, through, type Now, type PartId, type Span } from './tale.ts';

/** Shorter screens get each game as an ordinary block. */
const DEEP_PX = 600;
/** On a screen from this width on, a chapter holds still if the screen is at least this high. On lower ones its words would go behind the bar, so there it is ordinary blocks too: its words, and a still picture. */
const LOWEST = [[710, 280], [640, 330], [0, 430]] as const;
const roomy = (wide: number, high: number) => high >= LOWEST.find(([from]) => wide >= from)![1];
/** Where in each kind of part its words and controls are comfortably on show. */
const restIn = (part: PartId) => (isGame(part) ? 0.2 : 0);

export interface View {
  now: Now;
  /** Chapters hold still while the page scrolls. */
  tall: boolean;
  /** Games do too. */
  deep: boolean;
  /** Every part with something of it on the screen. Empty while the tab is hidden. */
  seen: ReadonlySet<PartId>;
  /** Every part whose words and controls are on show. */
  shown: ReadonlySet<PartId>;
}
export interface Story {
  view(): View;
  /** How far through a part the page is, 0 to 1. */
  far(part: PartId): number;
  /** After every scroll, and every change of size or layout. */
  onChange(fn: (view: View) => void): void;
  /** After the layout has changed, before `onChange`. Tells how high the screen is while a phone shows its address bar, and whether chapters hold still. */
  onLayout(fn: (screen: number, tall: boolean) => void): void;
  goTo(part: PartId, p?: number): void;
  /** The games cannot be played, so their words become ordinary blocks. */
  broken(): void;
}

/** The story's one spine. It alone listens to the page moving, and tells everything else where the visitor is. */
export function mountStory(calm: boolean): Story {
  const tale = byId('tale');
  const ring = byId('ring');
  const nodes = [...tale.querySelectorAll<HTMLElement>('[data-part]')];
  const idOf = (node: HTMLElement) => node.dataset.part as PartId;
  const holdIn = (node: HTMLElement) => node.querySelector<HTMLElement>('.hold')!;
  const beats = new Map(nodes.map((n) => [idOf(n), [...n.querySelectorAll<HTMLElement>('.beat')]]));
  /** As tall as the screen with a phone's address bar showing, which does not change as the bar comes and goes. */
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;height:100vh;height:100svh';
  document.body.append(probe);

  let failed = false;
  let tall = false;
  let deep = false;
  let spans: Span[] = [];
  let screen = 1;
  let size = '';
  const changed: ((view: View) => void)[] = [];
  const laidOut: ((screen: number, tall: boolean) => void)[] = [];
  const sizeNow = () => `${document.documentElement.clientWidth} ${probe.offsetHeight}`;
  const holds = (id: PartId) => (isGame(id) ? deep : tall);

  /** Where every part is. In the plain layout a chapter's first part starts at the chapter's name. */
  function place(): void {
    spans = nodes.map((n) => {
      const chapter = n.closest<HTMLElement>('.chapter');
      const first = !tall && chapter?.querySelector('[data-part]') === n ? chapter : n;
      const top = first.getBoundingClientRect().top;
      return { id: idOf(n), top: top + scrollY, height: n.getBoundingClientRect().bottom - top };
    });
  }
  function measure(): void {
    size = sizeNow();
    screen = probe.offsetHeight;
    tall = !calm && roomy(document.documentElement.clientWidth, screen);
    deep = tall && !failed && screen >= DEEP_PX;
    tale.classList.toggle('tall', tall);
    tale.classList.toggle('plain', !tall);
    document.body.classList.toggle('tall-story', tall);
    tale.classList.toggle('deep', deep);
    // A part that holds still opens over the one before it, if that holds still too.
    for (const [i, n] of nodes.entries()) {
      n.classList.toggle('opens', i > 0 && holds(idOf(n)) && holds(idOf(nodes[i - 1]!)));
      n.classList.toggle('followed', i < nodes.length - 1);
    }
    place();
  }

  /* ---- The bar. It is never read out just because the page moved. ---- */
  const numbers = [...document.querySelectorAll<HTMLAnchorElement>('#numbers a')];
  let marked = -1;
  function mark(chapter: number): void {
    if (chapter === marked) return;
    marked = chapter;
    // The first word goes on the smallest phones.
    byId('now-at').replaceChildren(el('span', {}, 'Chapter '), numbers[chapter]!.getAttribute('aria-label')!.replace('Chapter ', ''));
    for (const [i, a] of numbers.entries()) {
      a.toggleAttribute('data-done', i < chapter);
      if (i === chapter) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    }
  }

  /* ---- What is on show ---- */
  let view: View;
  const onScreen = (n: HTMLElement) => { const b = n.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; };
  function look(): void {
    const now = storyAt(scrollY, spans, screen);
    const all = document.hidden ? [] : nodes;
    // One that holds still is there from the moment it starts to open until the next one covers it.
    const seen = all.filter((n, i) => (holds(idOf(n)) ? scrollY > spans[i]!.top - screen && scrollY < spans[i]!.top + spans[i]!.height : onScreen(n)));
    const shown = all.filter((n) => (holds(idOf(n)) ? now.live === idOf(n) : onScreen(n)));
    view = { now, tall, deep, seen: new Set(seen.map(idOf)), shown: new Set(shown.map(idOf)) };
  }

  /** The next scene opens like a ring on the water, from the middle of the pond. */
  function open(): void {
    // The pictures go on under a phone's address bar, and the pond is in the middle of the whole picture.
    const { x, y } = pondBox(document.documentElement.clientWidth, holdIn(nodes[0]!).offsetHeight);
    let turning: number | null = null;
    for (const [i, node] of nodes.entries()) {
      const hold = holdIn(node);
      // The last pixel of a scroll can be lost.
      const there = scrollY > spans[i]!.top - 1;
      const done = there || !node.classList.contains('opens') ? 1 : clamp((scrollY - spans[i]!.top) / screen + 1);
      const wide = Math.hypot(Math.max(x, hold.offsetWidth - x), Math.max(y, hold.offsetHeight - y));
      const shape = done < 1 ? `circle(${(wide * done).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)` : '';
      if (hold.style.clipPath !== shape) hold.style.clipPath = shape;
      node.classList.toggle('open', there);
      if (idOf(node) === 'end') document.body.classList.toggle('ended', tall && there);
      if (done > 0 && done < 1 && ringAt(scrollY, spans, screen)?.part === idOf(node)) turning = wide * done;
    }
    ring.hidden = turning === null;
    if (turning !== null) ring.style.cssText = `left:${x - turning}px;top:${y - turning}px;width:${turning * 2}px;height:${turning * 2}px;opacity:${clamp(turning / 60)}`;
  }

  /** Where the visitor last was, for when the layout changes under them. */
  let settled: { part: PartId; p: number } = { part: 'dry', p: 0 };
  /** Where they were when the chapters stopped holding still, for when the phone is turned back. */
  let kept = settled;
  function follow(): void {
    // A turning phone can scroll before it says that it has turned.
    if (sizeNow() !== size) return;
    look();
    open();
    const { now } = view;
    settled = { part: now.part, p: now.p };
    mark(now.chapter);
    for (const node of nodes) {
      const id = idOf(node);
      node.classList.toggle('off', holds(id) && !view.shown.has(id) && !document.hidden);
      const mine = beats.get(id)!;
      if (now.part !== id || mine.length === 0) continue;
      const last = [...mine].reverse().find((b) => now.p >= Number(b.dataset.at) - 0.001);
      // Some words go before the picture is done.
      const on = now.p < Number(last?.dataset.until ?? 2) ? last : undefined;
      for (const b of mine) b.classList.toggle('on', b === on);
      node.classList.toggle('hushed', !on);
      // After the first words nobody has to be told to keep scrolling.
      node.classList.toggle('going', on !== mine[0]);
    }
    for (const fn of changed) fn(view);
  }

  function layout(): void {
    const was = { ...settled, deep, tall };
    measure();
    for (const fn of laidOut) fn(screen, tall);
    let { p } = was;
    // Ordinary blocks are shown from the chapter's name on.
    if (was.tall && !tall) { kept = was; p = 0; }
    if (!was.tall && tall) p = kept.part === was.part ? kept.p : 0;
    // A game that starts or stops holding still is shown from where it is easiest to use.
    if (was.deep !== deep && isGame(was.part)) p = deep ? restIn(was.part) : 0;
    if (!moved && linked()) goToLinked();
    else if (scrollY > 0) scrollTo({ top: scrollFor({ part: was.part, p }, spans, screen), behavior: 'instant' });
    follow();
  }

  const goTo = (part: PartId, p = holds(part) ? restIn(part) : 0) => scrollTo({ top: scrollFor({ part, p }, spans, screen), behavior: 'instant' });

  /* ---- Links. The page grows after the browser has looked for the part they name. ---- */
  const linked = () => partFor(location.hash, spans);
  let landed = { y: 0, height: 0 };
  const goToLinked = () => {
    const part = linked();
    if (part) goTo(part, 0);
    landed = { y: scrollY, height: tale.offsetHeight };
  };
  /** The visitor has moved, so the page must not take them back to the link they came by. */
  let moved = false;

  // Each part's first words are on show before it is reached.
  for (const mine of beats.values()) mine[0]?.classList.add('on');
  measure();
  look();
  // After Back or a reload the browser returns to where the visitor was.
  const [visit] = performance.getEntriesByType('navigation') as (PerformanceNavigationTiming | undefined)[];
  moved = visit?.type === 'reload' || visit?.type === 'back_forward';
  if (!moved) goToLinked();
  follow();

  addEventListener('scroll', () => {
    // A dragged scrollbar gives no other sign. While the page is loading, or its height has changed, it was not the visitor.
    if (document.readyState === 'complete' && sizeNow() === size && tale.offsetHeight === landed.height && Math.abs(scrollY - landed.y) > 2) moved = true;
    follow();
  }, { passive: true });
  for (const sign of ['wheel', 'touchmove', 'pointerdown', 'keydown', 'click']) addEventListener(sign, () => { moved = true; }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', follow);
  addEventListener('resize', () => { if (sizeNow() !== size) layout(); });
  // Ordinary blocks grow: when the games arrive, and when somebody asks how we know.
  new ResizeObserver(() => {
    if (sizeNow() !== size) return;
    place();
    if (!moved) goToLinked();
    follow();
  }).observe(tale);
  // Lettering changes the height of ordinary blocks.
  void document.fonts.ready.then(() => {
    measure();
    for (const fn of laidOut) fn(screen, tall);
    if (!moved) goToLinked();
    follow();
  });

  // Tabbing to a control in a part that has not arrived yet brings the part, not just the control.
  // Coming back to the window focuses the last control again, which is not a wish to go there.
  let left: Element | null = null;
  let returning = false;
  addEventListener('blur', () => { left = document.activeElement; });
  addEventListener('focus', () => { returning = true; setTimeout(() => { returning = false; }); });
  tale.addEventListener('focusin', (e) => {
    if (returning && e.target === left) return;
    const node = nodes.find((n) => n.contains(e.target as Node));
    // Its words may have gone already, to leave the picture alone, or half of it may still be under another scene.
    if (!node || !holds(idOf(node)) || (view.now.live === idOf(node) && ring.hidden && !node.classList.contains('hushed'))) return;
    requestAnimationFrame(() => goTo(idOf(node)));
  });

  return {
    view: () => view,
    far: (part) => { const span = spans.find((s) => s.id === part); return span ? through(scrollY, span, screen) : 0; },
    onChange(fn) { changed.push(fn); fn(view); },
    onLayout(fn) { laidOut.push(fn); fn(screen, tall); },
    goTo,
    broken() {
      failed = true;
      tale.classList.add('broken');
      const notice = byId('broken');
      notice.hidden = false;
      // Said again wherever a game is missing. The one at the top is out of sight by then.
      for (const node of nodes) if (isGame(idOf(node))) node.querySelector('.say')!.append(el('p', { class: 'lost' }, notice.textContent!));
      layout();
    },
  };
}
