import Phaser from 'phaser';
export class MovementInput {
  private keys: Record<string, Phaser.Input.Keyboard.Key>;
  private pointerId = -1;
  private origin = new Phaser.Math.Vector2();
  private touch = new Phaser.Math.Vector2();
  private base: Phaser.GameObjects.Arc;
  private knob: Phaser.GameObjects.Arc;
  readonly direction = new Phaser.Math.Vector2();
  readonly facing = new Phaser.Math.Vector2(0, 1);
  constructor(private scene: Phaser.Scene) {
    this.keys = scene.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    this.base = scene.add.circle(0, 0, 46, 0xffffff, 0.12).setScrollFactor(0).setDepth(100).setVisible(false);
    this.knob = scene.add.circle(0, 0, 19, 0xffffff, 0.3).setScrollFactor(0).setDepth(101).setVisible(false);
    scene.input.on('pointerdown', this.down, this); scene.input.on('pointermove', this.move, this); scene.input.on('pointerup', this.up, this);
    scene.input.on('gameout', this.reset, this);
    scene.game.events.on(Phaser.Core.Events.BLUR, this.reset, this);
    scene.events.once('shutdown', this.destroy, this);
  }
  private down(p: Phaser.Input.Pointer): void {
    if (this.pointerId !== -1) return;
    this.pointerId = p.id; this.origin.set(p.x, p.y); this.touch.set(0, 0);
    this.base.setPosition(p.x, p.y).setVisible(true); this.knob.setPosition(p.x, p.y).setVisible(true);
  }
  private move(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointerId) return;
    this.touch.set(p.x - this.origin.x, p.y - this.origin.y).limit(46);
    this.knob.setPosition(this.origin.x + this.touch.x, this.origin.y + this.touch.y);
  }
  private up(p: Phaser.Input.Pointer): void { if (p.id === this.pointerId) this.reset(); }
  reset(): void { this.pointerId = -1; this.touch.set(0, 0); this.direction.set(0, 0); this.base.setVisible(false); this.knob.setVisible(false); this.scene.input.keyboard?.resetKeys(); }
  update(): void {
    const k = this.keys;
    this.direction.set(Number(k.D.isDown || k.RIGHT.isDown) - Number(k.A.isDown || k.LEFT.isDown), Number(k.S.isDown || k.DOWN.isDown) - Number(k.W.isDown || k.UP.isDown));
    if (this.touch.length() > 5) this.direction.copy(this.touch).scale(1 / 46);
    if (this.direction.length() > 1) this.direction.normalize();
    if (this.direction.lengthSq() > 0.01) this.facing.copy(this.direction).normalize();
  }
  private destroy(): void {
    this.scene.input.off('pointerdown', this.down, this); this.scene.input.off('pointermove', this.move, this); this.scene.input.off('pointerup', this.up, this); this.scene.input.off('gameout', this.reset, this);
    this.scene.game.events.off(Phaser.Core.Events.BLUR, this.reset, this);
  }
}
