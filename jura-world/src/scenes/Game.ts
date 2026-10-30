import Phaser from 'phaser';
import { data } from '../data';
import { save } from '../store';
import type { PickupKind } from '../systems/Pickups';
import { Pickups } from '../systems/Pickups';
import { Enemies, createPlayer, type Player } from '../systems/Entities';
import { MovementInput } from '../systems/Input';
import { Gems } from '../systems/Gems';
import { Effects } from '../systems/Effects';
import { Combat } from '../systems/Combat';
import { Progression, type Upgrade } from '../systems/Progression';
import { Weapons } from '../systems/Weapons';
import { Spawner } from '../systems/Spawner';
export class GameScene extends Phaser.Scene {
  player!: Player; enemies!: Enemies; gems!: Gems; effects!: Effects; combat!: Combat; progression!: Progression; weapons!: Weapons; spawner!: Spawner; pickups!: Pickups; movement!: MovementInput;
  elapsed = 0; timeScale = 1; duration = data.config.durationMinutes * 60; rerolls = 3; ended = false; message = '';
  private accumulator = 0;
  private floor!: Phaser.GameObjects.TileSprite;
  constructor() { super('Game'); }
  create(payload: { characterId?: string }): void {
    this.elapsed = 0; this.timeScale = 1; this.duration = data.config.durationMinutes * 60; this.rerolls = 3; this.ended = false; this.message = ''; this.accumulator = 0;
    const character = data.characters.find(c => c.id === payload.characterId) ?? data.characters[0];
    this.floor = this.add.tileSprite(0, 0, this.scale.width, this.scale.height, 'floor').setOrigin(0).setScrollFactor(0).setDepth(-10);
    this.progression = new Progression(data, character); this.player = createPlayer(this, character, this.progression.stats());
    this.enemies = new Enemies(this, data.config.maxEnemies); this.effects = new Effects(this);
    this.gems = new Gems(this, data.config.maxGems, xp => this.progression.gain(xp));
    this.pickups = new Pickups(this, kind => this.collectPickup(kind));
    this.combat = new Combat(this.enemies, this.gems, this.effects, this.pickups);
    this.weapons = new Weapons(this, data.config.maxProjectiles, this.enemies, this.combat.damage);
    this.spawner = new Spawner(data, this.enemies); this.movement = new MovementInput(this);
    this.cameras.main.startFollow(this.player.sprite, true, 1, 1);
    const resize = () => { this.floor.setSize(this.scale.width, this.scale.height); this.movement.reset(); };
    this.scale.on('resize', resize);
    const resume = () => { this.movement.reset(); this.accumulator = 0; };
    this.events.on('resume', resume);
    this.events.once('shutdown', () => { this.scale.off('resize', resize); this.events.off('resume', resume); this.scene.stop('HUD'); });
    this.input.keyboard!.on('keydown-ESC', () => this.pauseGame()); this.input.keyboard!.on('keydown-P', () => this.pauseGame());
    this.scene.launch('HUD', { game: this });
  }
  pauseGame(): void {
    if (this.ended || !this.scene.isActive('Game') || this.scene.isActive('LevelUp')) return;
    this.movement.reset(); this.scene.launch('Pause'); this.scene.pause();
  }
  openLevelUp(): void {
    if (this.ended || this.progression.pending <= 0 || this.scene.isActive('LevelUp') || this.scene.isActive('Pause')) return;
    this.movement.reset(); this.scene.launch('LevelUp', { game: this }); this.scene.pause();
  }
  applyUpgrade(upgrade?: Upgrade): void {
    const oldMax = this.player.stats.maxHp;
    if (upgrade) this.progression.choose(upgrade); else this.progression.pending = Math.max(0, this.progression.pending - 1);
    this.player.stats = this.progression.stats();
    this.player.hp = Math.min(this.player.stats.maxHp, this.player.hp + Math.max(0, this.player.stats.maxHp - oldMax));
    if (upgrade?.kind === 'heal') this.player.hp = Math.min(this.player.stats.maxHp, this.player.hp + this.player.stats.maxHp * 0.25);
  }
  collectPickup(kind: PickupKind): void {
    if (kind === 'heal') this.player.hp = Math.min(this.player.stats.maxHp, this.player.hp + this.player.stats.maxHp * 0.35);
    if (kind === 'magnet') this.gems.attractAll();
    if (kind === 'bomb') { for (const e of this.enemies.pool.items) if (e.active) this.combat.damage(e, 99999); }
    if (kind === 'chest') { const name = this.progression.evolve(); this.message = name ? `${name} 진화!` : '상자 발견! 간식으로 회복했어요'; if (!name) this.player.hp = Math.min(this.player.stats.maxHp, this.player.hp + 20); }
  }
  private step(dt: number): void {
    this.elapsed += dt;
    const p = this.player, w = this.scale.width, h = this.scale.height;
    p.x += this.movement.direction.x * p.stats.moveSpeed * dt; p.y += this.movement.direction.y * p.stats.moveSpeed * dt;
    this.spawner.update(dt, this.elapsed, p, w, h);
    this.enemies.update(dt, p, Math.hypot(w, h) / 2 + 150);
    this.weapons.update(dt, p, this.progression.weapons, this.movement.facing, w, h);
    this.gems.update(dt, p, w, h); this.pickups.update(p); this.effects.update(dt);
    if (this.combat.update(dt, p)) { this.finish(false); return; }
    if (this.elapsed >= this.duration) { this.elapsed = this.duration; this.finish(true); return; }
    if (this.progression.pending > 0) this.openLevelUp();
  }
  update(_time: number, delta: number): void {
    if (this.ended) return;
    if (this.progression.pending > 0) { this.openLevelUp(); return; }
    this.movement.update(); this.accumulator += Math.min(delta / 1000, 0.1) * this.timeScale;
    const dt = 1 / 60;
    let steps = 0;
    while (this.accumulator >= dt && steps++ < 120 && !this.ended && !this.progression.pending) { this.accumulator -= dt; this.step(dt); }
    const p = this.player;
    p.sprite.setPosition(p.x, p.y).setAlpha(p.invulnerability > 0 ? 0.65 + Math.sin(this.elapsed * 45) * 0.25 : 1);
    if (p.invulnerability > 0.6) p.sprite.setTintFill(0xffffff);
    else if (p.sprite.texture.key === 'friend') p.sprite.setTint(this.progression.character.color);
    else p.sprite.clearTint();
    this.enemies.render(); this.floor.tilePositionX = this.player.x - this.scale.width / 2; this.floor.tilePositionY = this.player.y - this.scale.height / 2;
  }
  finish(won: boolean): void {
    if (this.ended) return;
    this.ended = true;
    const result = { seconds: this.elapsed, kills: this.combat.kills, level: this.progression.level, won, coins: save.record(this.elapsed, this.combat.kills) };
    this.scene.stop('HUD'); this.scene.stop('LevelUp'); this.scene.stop('Pause'); this.scene.start('Result', result);
  }
}
