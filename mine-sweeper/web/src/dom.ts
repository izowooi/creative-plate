type Child = Node | string | null | undefined | false;

export function h(tag: string, attrs: { [name: string]: string } = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  for (const child of children) if (child) el.append(child);
  return el;
}

export function button(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const el = h("button", { class: cls }, label) as HTMLButtonElement;
  el.addEventListener("click", onClick);
  return el;
}

let toastTimer = 0;
export function toast(text: string): void {
  document.querySelector(".toast")?.remove();
  const el = h("div", { class: "toast" }, text);
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 2600);
}
