import Phaser from 'phaser';
import { data } from '../data';
import { clock, escape, mount } from '../ui';
import type { GameScene } from './Game';
export class HUD extends Phaser.Scene {
  private target!: GameScene;
  private ui!: HTMLElement;
  private clock = 0;
  constructor() { super('HUD'); }
  create(payload: { game: GameScene }): void {
    this.target = payload.game; this.clock = 0;
    this.ui = mount(this, 'hud', `<div class="hud-top"><div class="status-row"><span class="brand">✿ ANI SURVIVOR</span><button aria-label="일시정지" data-pause>Ⅱ</button></div><div class="meter hp"><i></i><span></span></div><div class="xp-row"><b data-level></b><div class="meter xp"><i></i></div></div><div class="run-row"><strong data-time></strong><span data-kills></span></div></div><div class="hud-bottom"><div data-equipment></div><small>WASD / 방향키 · 터치 드래그 · ESC/P 일시정지</small></div><div class="toast" aria-live="polite"></div>${new URLSearchParams(location.search).get('debug') === '1' ? '<pre class="debug" data-testid="debug-overlay"></pre>' : ''}`);
    this.ui.querySelector('[data-pause]')!.addEventListener('click', () => this.target.pauseGame()); this.refresh();
  }
  private refresh(): void {
    const g = this.target, p = g.player, pr = g.progression;
    this.ui.querySelector<HTMLElement>('.hp i')!.style.width = `${Math.max(0, p.hp / p.stats.maxHp * 100)}%`;
    this.ui.querySelector('.hp span')!.textContent = `${Math.ceil(p.hp)} / ${Math.ceil(p.stats.maxHp)}`;
    this.ui.querySelector<HTMLElement>('.xp i')!.style.width = `${pr.xp / pr.requiredXp * 100}%`;
    this.ui.querySelector('[data-level]')!.textContent = `Lv.${pr.level}`;
    this.ui.querySelector('[data-time]')!.textContent = `${clock(g.elapsed)} / ${clock(g.duration)}`;
    this.ui.querySelector('[data-kills]')!.textContent = `✦ ${g.combat.kills}`;
    const weapons = pr.weapons.map(w => `<span title="${escape(w.data.name)}">${w.data.icon}<small>${w.evolved ? '★' : w.level}</small></span>`);
    const passives = Array.from(pr.passives, ([id, level]) => `<span title="${escape(data.passives.find(p => p.id === id)!.name)}">${data.passives.find(p => p.id === id)!.icon}<small>${level}</small></span>`);
    const slots = (filled: string[], count: number) => filled.join('') + '<span class="empty">·</span>'.repeat(Math.max(0, count - filled.length));
    this.ui.querySelector('[data-equipment]')!.innerHTML = `<div class="slots">${slots(weapons, data.config.maxWeapons)}</div><div class="slots passive">${slots(passives, data.config.maxPassives)}</div>`;
    this.ui.querySelector('.toast')!.textContent = g.message || g.spawner.eventLabel;
    const debug = this.ui.querySelector('.debug');
    if (debug) debug.textContent = `${Math.round(this.game.loop.actualFps)} FPS · ${g.enemies.pool.count} friends\nx${g.timeScale} · gems ${g.gems.pool.count} · shots ${g.weapons.pool.count}`;
  }
  update(_time: number, delta: number): void { this.clock += delta; if (this.clock >= 100) { this.clock = 0; this.refresh(); } }
}
