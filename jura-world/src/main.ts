import Phaser from 'phaser';
import './style.css';
import { viewport } from './viewport';
import { applyMotionPreference } from './ui';
import { Boot } from './scenes/Boot';
import { Title, CharacterSelect, StageSelect, LevelUp, Chest, Revive, Pause, Result, Shop, Settings, Codex } from './scenes/Menus';
import { GameScene } from './scenes/Game';
import { HUD } from './scenes/HUD';
import { installDebug } from './systems/Debug';
import { detectCheat } from './systems/Cheat';
applyMotionPreference();
const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', backgroundColor: '#172f35', banner: false,
  scale: { mode: Phaser.Scale.RESIZE, width: viewport.value.width, height: viewport.value.height, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, roundPixels: true, powerPreference: 'high-performance' },
  input: { activePointers: 3 }, fps: { target: 60 },
  scene: [Boot, Title, CharacterSelect, GameScene, HUD, LevelUp, Chest, Revive, Pause, Result, StageSelect, Shop, Settings, Codex],
});
// Apply the committed viewport before scene cameras; Phaser's parent polling can lag a rotation.
viewport.addEventListener('change',()=>{const v=viewport.value;if(game.scale.width!==v.width || game.scale.height!==v.height)game.scale.setParentSize(v.width,v.height);});
if(import.meta.env.DEV || new URLSearchParams(location.search).get('debug')==='1')window.__ANI_DEBUG__ = installDebug(game);
void detectCheat();
