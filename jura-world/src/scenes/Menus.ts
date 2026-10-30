import Phaser from 'phaser';
import { data } from '../data';
import { save } from '../store';
import { clock, escape, mount } from '../ui';
import type { GameScene } from './Game';
import type { Upgrade } from '../systems/Progression';
export class Title extends Phaser.Scene {
  constructor() { super('Title'); }
  create(): void {
    this.cameras.main.setBackgroundColor('#172f35');
    const ui = mount(this, 'menu title', `<div class="eyebrow">ANIPANG · SURVIVAL LAB</div><div class="title-stars">✦ &nbsp; ✿ &nbsp; ✦</div><h1>작은 친구들의<br><em>커다란 모험</em></h1><p>애니팡 서바이벌 · 엔진 프로토타입</p><button class="primary" data-testid="start">모험 시작 <span>→</span></button><div class="record">최고 생존 ${clock(save.value.bestSeconds)} &nbsp;·&nbsp; 코인 ${save.value.coins}</div><footer>WASD / 방향키로 이동 · 공격은 자동<br>모바일에서는 화면을 터치하고 드래그하세요</footer>`);
    ui.querySelector('button')!.addEventListener('click', () => this.scene.start('CharacterSelect'));
  }
}
export class CharacterSelect extends Phaser.Scene {
  constructor() { super('CharacterSelect'); }
  create(): void {
    let selected = data.characters[0].id;
    const cards = data.characters.map(c => `<button class="character ${c.id === selected ? 'selected' : ''}" data-character="${c.id}" aria-pressed="${c.id === selected}" aria-label="${escape(c.name)} 선택">${this.textures.exists(`character-${c.id}`) ? `<img src="/assets/characters/${c.id}/base.png" alt="">` : `<span class="avatar" style="--friend:#${c.color.toString(16).padStart(6,'0')}">●<small>••</small></span>`}<strong>${escape(c.name)}</strong><small>${escape(c.animal)}</small></button>`).join('');
    const ui = mount(this, 'menu selection', `<div class="eyebrow">CHOOSE YOUR FRIEND</div><h1>누구와 함께할까요?</h1><p>7명의 친구 · 모든 능력치는 임시 데이터입니다</p><div class="characters">${cards}</div><button class="primary" data-testid="play">함께 출발 →</button><button class="quiet" data-back>타이틀로</button>`);
    ui.querySelectorAll<HTMLButtonElement>('[data-character]').forEach(button => button.addEventListener('click', () => {
      selected = button.dataset.character!;
      ui.querySelectorAll('[data-character]').forEach(card => { const active = (card as HTMLElement).dataset.character === selected; card.classList.toggle('selected', active); card.setAttribute('aria-pressed', String(active)); });
    }));
    ui.querySelector('[data-testid="play"]')!.addEventListener('click', () => this.scene.start('Game', { characterId: selected }));
    ui.querySelector('[data-back]')!.addEventListener('click', () => this.scene.start('Title'));
  }
}
export class LevelUp extends Phaser.Scene {
  private gameScene!: GameScene;
  private choices: Upgrade[] = [];
  constructor() { super('LevelUp'); }
  create(payload: { game: GameScene }): void { this.gameScene = payload.game; this.draw(); }
  private draw(): void {
    this.choices = this.gameScene.progression.candidates();
    const ui = mount(this, 'modal levelup', `<div class="modal-card"><div class="eyebrow">A LITTLE STRONGER</div><h1>레벨 업! <em>Lv.${this.gameScene.progression.level}</em></h1><p>모험을 도와줄 선물을 하나 고르세요</p><div class="upgrades">${this.choices.map((c,i) => `<button data-upgrade="${i}"><span class="upgrade-icon">${c.icon}</span><strong>${escape(c.name)}</strong><small>${escape(c.description)}</small></button>`).join('')}</div><div class="actions"><button data-reroll ${this.gameScene.rerolls <= 0 ? 'disabled' : ''}>리롤 (${this.gameScene.rerolls})</button><button data-skip>건너뛰기</button></div></div>`);
    ui.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach(button => button.addEventListener('click', () => this.choose(Number(button.dataset.upgrade))));
    ui.querySelector('[data-reroll]')!.addEventListener('click', () => { if (this.gameScene.rerolls <= 0) return; this.gameScene.rerolls--; ui.remove(); this.draw(); });
    ui.querySelector('[data-skip]')!.addEventListener('click', () => this.choose(-1));
  }
  choose(index: number): boolean {
    if (index !== -1 && !this.choices[index]) return false;
    this.gameScene.applyUpgrade(index === -1 ? undefined : this.choices[index]);
    this.scene.stop(); this.scene.resume('Game'); return true;
  }
}
export class Pause extends Phaser.Scene {
  constructor() { super('Pause'); }
  create(): void {
    const resume = () => { this.scene.stop(); this.scene.resume('Game'); };
    const ui = mount(this, 'modal', '<div class="modal-card pause"><div class="eyebrow">TAKE A BREATH</div><h1>잠깐 쉬어가요</h1><p>ESC / P로 다시 시작할 수 있어요</p><button class="primary" data-resume>계속 모험하기</button><button class="quiet" data-title>모험 마치기</button></div>');
    ui.querySelector('[data-resume]')!.addEventListener('click', resume);
    ui.querySelector('[data-title]')!.addEventListener('click', () => { (this.scene.get('Game') as GameScene).finish(false); this.scene.stop(); });
    this.input.keyboard!.on('keydown-ESC', resume); this.input.keyboard!.on('keydown-P', resume);
  }
}
export interface RunResult { seconds: number; kills: number; level: number; won: boolean; coins: number }
export class Result extends Phaser.Scene {
  constructor() { super('Result'); }
  create(result: RunResult): void {
    const ui = mount(this, 'menu result', `<div class="eyebrow">UNTIL THE NEXT ADVENTURE</div><div class="title-stars">✦ ♥ ✦</div><h1>${result.won ? '모험 성공!' : '오늘도 즐거웠어요'}</h1><p>작은 걸음이 모여 멋진 모험이 되었어요</p><div class="result-stats"><div><small>생존 시간</small><strong>${clock(result.seconds)}</strong></div><div><small>친구 보내기</small><strong>${result.kills}</strong></div><div><small>레벨</small><strong>${result.level}</strong></div><div><small>획득 코인</small><strong>+${result.coins}</strong></div></div><button class="primary" data-testid="retry">다시 모험하기 →</button><button class="quiet" data-title>타이틀로</button>${!save.available ? '<small>저장소를 사용할 수 없어 기록은 이번 세션에만 유지됩니다.</small>' : ''}`);
    ui.querySelector('[data-testid="retry"]')!.addEventListener('click', () => this.scene.start('CharacterSelect'));
    ui.querySelector('[data-title]')!.addEventListener('click', () => this.scene.start('Title'));
  }
}
