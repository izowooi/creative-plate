// BGM 전환·효과음 오류 점검: Phaser sound manager에서 재생 중인 키를 읽는다(소리 자체는 들을 수 없음).
import {launch,st,toGame,handleModal,URL} from './lib.mjs';
const {browser,page,logs}=await launch();
const playing=()=>page.evaluate(()=>{const g=window.__GAME;const sm=g.sound;return {ctx:sm.context?.state??sm.constructor.name,locked:sm.locked,mute:sm.mute,vol:sm.volume,playing:(sm.sounds||[]).filter(s=>s.isPlaying).map(s=>s.key+'@'+(+s.volume).toFixed(2))};});
await page.goto(URL);await page.waitForTimeout(1500);await page.mouse.click(640,360);await page.waitForTimeout(500);
console.log('title',JSON.stringify(await playing()));
await toGame(page,{difficulty:'normal'});await page.waitForTimeout(1200);console.log('game',JSON.stringify(await playing()));
const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);await D('setInvincible',true);
await D('setElapsed',899.5);await D('advance',1.5);const ctx={};await handleModal(page,await st(page),ctx);await page.waitForTimeout(800);console.log('boss',JSON.stringify(await playing()));
await D('damageEnemies',1e9,'boss');for(let i=0;i<20;i++){await D('advance',1);const s=await st(page);if(s.scene==='Result')break;await handleModal(page,s,ctx);}await page.waitForTimeout(1200);console.log('result',(await st(page)).scene,JSON.stringify(await playing()));
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
