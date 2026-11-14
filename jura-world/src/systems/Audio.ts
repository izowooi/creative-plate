import type Phaser from 'phaser';
import { save } from '../store';
export class AudioSystem {
  private manager?: Phaser.Sound.BaseSoundManager; private bgm?: Phaser.Sound.BaseSound; private mode='';
  private context?: AudioContext; private voices=0; private last=new Map<string,number>(); private unlocked=false; private beat=0; private synthTimer?: ReturnType<typeof setInterval>; private fadeTimer?: ReturnType<typeof setInterval>;private fading?: Phaser.Sound.BaseSound;
  attach(game: Phaser.Game): void {
    this.manager=game.sound;this.manager.mute=save.value.settings.muted;
    const unlock=()=>{if(this.unlocked)return;this.unlocked=true; this.context ??=new AudioContext(); void this.context.resume(); if ('unlock' in game.sound) (game.sound as Phaser.Sound.WebAudioSoundManager).unlock(); this.music(this.mode || 'bgm_title',true);};
    document.addEventListener('pointerdown',unlock,{once:true,capture:true}); document.addEventListener('keydown',unlock,{once:true,capture:true});
    document.addEventListener('click',e=>{if ((e.target as HTMLElement).closest('button')) this.sfx('button');},true);
    document.addEventListener('visibilitychange',()=>{if (document.hidden) {this.bgm?.pause(); void this.context?.suspend();} else if (this.unlocked) {void this.context?.resume(); this.bgm?.resume();}});
  }
  music(key: string, force=false): void {
    if (this.mode===key && !force) return; this.mode=key;
    if (!this.unlocked || !this.manager) return;
    clearInterval(this.synthTimer); this.synthTimer=undefined;
    clearInterval(this.fadeTimer);this.fading?.destroy();this.fading=undefined;
    const old=this.bgm; this.bgm=undefined;
    if (this.manager.game.cache.audio.exists(key)) {
      const track=this.manager.add(key,{loop:true,volume:0}); this.bgm=track; track.play(); const start=performance.now();
      this.fading=old;this.fadeTimer=setInterval(()=>{const t=Math.min(1,(performance.now()-start)/1500); const volume=this.volume('bgm'); (track as Phaser.Sound.WebAudioSound).setVolume(volume*t); if (old) (old as Phaser.Sound.WebAudioSound).setVolume(volume*(1-t)); if (t===1) {clearInterval(this.fadeTimer);old?.destroy();this.fading=undefined;}},50);
    } else {
      old?.destroy(); this.beat=0;
      this.synthTimer=setInterval(()=>{ if (document.hidden) return; const melody=key==='bgm_boss'?[262,330,392,440,392,330,294,330]:key==='bgm_title'?[262,330,392,330,294,349,440,349]:[330,392,440,392,330,294,262,294]; this.tone(melody[this.beat++%melody.length],0.18,this.volume('bgm')*0.035,'sine'); },key==='bgm_boss'?280:450);
    }
  }
  /** Swap the synth fallback for the real track once it finishes loading. */
  refresh(): void { if (this.unlocked && this.mode) this.music(this.mode,true); }
  private volume(kind: 'bgm'|'sfx'): number {const s=save.value.settings;return s.muted?0:s.master*s[kind];}
  sync(): void { if(this.manager)this.manager.mute=save.value.settings.muted; if (this.bgm) (this.bgm as Phaser.Sound.WebAudioSound).setVolume(this.volume('bgm')); }
  sfx(id: string,pitch=1): void {
    if (!this.unlocked || this.voices>=8 || !this.volume('sfx')) return; const now=performance.now(), key=`sfx_${id}`;
    if (now-(this.last.get(key) ?? -Infinity)<50) return; this.last.set(key,now);
    const rate=pitch*(0.96+Math.random()*0.08);
    if (this.manager?.game.cache.audio.exists(key)) {const sound=this.manager.add(key,{volume:this.volume('sfx'),rate}); this.voices++;sound.once('complete',()=>{this.voices--;sound.destroy();});sound.play();}
    else this.tone((id==='hurt'?160:id==='pop'?520:id==='coin'?880:660)*rate,0.09,this.volume('sfx')*0.055,'sine');
  }
  private tone(hz: number,duration: number,volume: number,type: OscillatorType): void {
    const c=this.context;if (!c || c.state!=='running' || this.voices>=8 || volume<=0) return;
    this.voices++;const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(hz,c.currentTime);g.gain.setValueAtTime(volume,c.currentTime);g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+duration);o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+duration);o.onended=()=>{this.voices--;o.disconnect();g.disconnect();};
  }
}
export const audio=new AudioSystem();
