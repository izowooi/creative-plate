import type Phaser from 'phaser';
export function mount(scene: Phaser.Scene, className: string, html: string): HTMLElement {
  const element = document.createElement('section'); element.className = className; element.dataset.scene = scene.scene.key; element.innerHTML = html;
  document.querySelector('#ui')!.append(element); scene.events.once('shutdown', () => element.remove()); return element;
}
export function escape(value: string): string { return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!); }
export function clock(seconds: number): string { return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`; }
