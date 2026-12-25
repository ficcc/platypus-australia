type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children.filter((c): c is Node | string => Boolean(c)));
  return node;
}

export function byId<T extends Element = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as unknown as T;
}

/** Brings the whole of a game's picture on the screen. Its buttons are below it, so on a small phone half of it can be behind the bar when they are pressed. */
export function intoSight(picture: HTMLElement, calm: boolean): void {
  if (!picture.closest('.deep')) picture.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' });
}

export function say(node: HTMLElement, text: string): void {
  node.textContent = text;
  node.hidden = text === '';
}
