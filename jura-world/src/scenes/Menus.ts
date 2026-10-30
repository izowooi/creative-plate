import Phaser from 'phaser';
import { data } from '../data';
import { save } from '../store';
import { audio } from '../systems/Audio';
import { imageMarkup, mountCachedIcons } from '../systems/Assets';
import { clock, escape, mount } from '../ui';
import type { GameScene } from './Game';
import { modifierText, statsText, type Upgrade } from '../systems/Progression';
import type { DamageStats } from '../systems/Combat';
const E=escape;
function utility(scene:Phaser.Scene,key:string):void{scene.scene.launch(key,{returnTo:scene.scene.key});scene.scene.pause();}
function card(c:Upgrade,i:number):string{return `<article class="upgrade-card"><button data-upgrade="${i}">${imageMarkup([`icon_${c.kind}_${c.id}`,`icon_evolution_${data.weapons.find(w=>w.id===c.id)?.evolution?.id}`,`icon_weapon_${c.id}`,`icon_passive_${c.id}`,`weapon_${c.id}`,`passive_${c.id}`],c.icon,'upgrade-icon')}${c.recommended?`<b class="badge">${E(c.recommended)}</b>`:''}<strong>${E(c.name)} ${c.level?`<em>Lv.${c.level}</em>`:''}</strong><small>${E(c.description).replace(/\n/g,'<br>')}</small></button></article>`;}
export class Title extends Phaser.Scene {
  constructor(){super('Title');}
  create():void{
    audio.music(data.stages[0].bgmIds.title);this.cameras.main.setBackgroundColor('#172f35');
    const ui=mount(this,'menu title',`<div class="title-mark">${imageMarkup(['ui_title_logo','ui_logo','logo_title','logo'],'✦ ✿ ✦','title-logo')}<h1>애니팡 서바이버</h1></div><div class="title-friends">${data.characters.map(c=>imageMarkup([`character_${c.id}_base`,`portrait_${c.id}`],c.name,'title-friend')).join('')}</div><p>작은 친구들과 함께하는 15분의 소풍</p><button class="primary" data-testid="start">소풍 시작 <span>→</span></button><div class="actions"><button data-shop>금화 상점</button><button data-codex>도감</button><button data-settings>설정</button></div><div class="record">최고 생존 ${clock(save.value.bestSeconds)} · 금화 ${save.value.coins}</div><small class="save-notice">${E(save.warning || '기록은 이 브라우저에 저장됩니다.')}</small><footer>WASD / 방향키로 이동 · 놀이는 자동<br>터치 후 드래그로 이동하세요</footer>`);
    ui.querySelector('[data-testid="start"]')!.addEventListener('click',()=>this.scene.start('CharacterSelect'));
    ui.querySelector('[data-shop]')!.addEventListener('click',()=>this.scene.start('Shop'));
    ui.querySelector('[data-settings]')!.addEventListener('click',()=>utility(this,'Settings'));
    ui.querySelector('[data-codex]')!.addEventListener('click',()=>utility(this,'Codex'));
  }
}
export class CharacterSelect extends Phaser.Scene {
  private selected='anni';private ui?:HTMLElement;
  constructor(){super('CharacterSelect');}
  create():void{this.selected='anni';this.draw();}
  private draw():void{
    this.ui?.remove();const c=data.characters.find(c=>c.id===this.selected)!,w=data.weapons.find(w=>w.id===c.weapon)!,unlocked=save.isUnlocked(c.id);
    const cards=data.characters.map(c=>`<button class="character ${c.id===this.selected?'selected':''} ${save.isUnlocked(c.id)?'':'locked'}" data-character="${c.id}" aria-pressed="${c.id===this.selected}" aria-label="${E(c.name)} 선택">${imageMarkup([`portrait_${c.id}`],'●','portrait')}<strong>${E(c.name)}</strong><small>${save.isUnlocked(c.id)?E(c.animal):E(save.unlockText(c).replace(/ \(.*$/,''))}</small></button>`).join('');
    const ui=this.ui=mount(this,'menu selection',`<div class="eyebrow">함께할 친구</div><h1>누구와 소풍 갈까요?</h1><div class="characters">${cards}</div><div class="character-description" aria-live="polite"><h2>${E(c.name)} · ${E(c.animal)}</h2><p>${E(c.trait ?? '')}</p><p>시작 놀이: ${E(w.name)} — ${E(w.description ?? '')}</p><p>“${E(c.quote ?? '')}”</p><small>${E(save.unlockText(c))}</small></div>${!unlocked && c.unlock?.kind==='purchase'?`<button data-buy-character ${save.value.coins<c.unlock.coins?'disabled':''}>금화 ${c.unlock.coins}개로 초대 (잔액 ${save.value.coins})</button>`:''}<button class="primary" data-testid="play" ${unlocked?'':'disabled'}>스테이지 고르기 →</button><button class="quiet" data-back>타이틀로</button>`);
    ui.querySelectorAll<HTMLButtonElement>('[data-character]').forEach(b=>b.addEventListener('click',()=>{this.selected=b.dataset.character!;this.draw();}));
    ui.querySelector('[data-buy-character]')?.addEventListener('click',()=>{if(save.purchaseCharacter(c.id)){audio.sfx('unlock');this.draw();}});
    ui.querySelector('[data-testid="play"]')!.addEventListener('click',()=>{if(save.isUnlocked(this.selected))this.scene.start('StageSelect',{characterId:this.selected});});
    ui.querySelector('[data-back]')!.addEventListener('click',()=>this.scene.start('Title'));
  }
}
export class StageSelect extends Phaser.Scene {
  constructor(){super('StageSelect');}
  create(payload:{characterId:string}):void{
    const stage=data.stages[0];let difficulty=save.value.difficulty;
    const ui=mount(this,'menu stage-select',`<div class="eyebrow">오늘의 소풍</div><h1>${E(stage.name)}</h1><p>${E(stage.description)}</p><p>15분 동안 놀고 낮잠왕을 퐁 보내면 성공!<br>보스전에는 제한 시간이 없어요.</p><div class="actions difficulties">${stage.rules.difficultyOptions.map(d=>`<button data-difficulty="${d.id}" aria-pressed="${d.id===difficulty}">${E(d.name)}</button>`).join('')}</div><p data-difficulty-description></p><button class="primary" data-testid="depart">소풍 출발 →</button><button data-back>친구 다시 고르기</button>`);
    const describe=()=>{const d=stage.rules.difficultyOptions.find(d=>d.id===difficulty)!;ui.querySelector('[data-difficulty-description]')!.textContent=`친구 기운 ×${d.enemyHpMultiplier} · 피해 ×${d.enemyDamageMultiplier} · 이동 ×${d.enemySpeedMultiplier} · 추가 부활 ${d.bonusRevivals}회`;
      ui.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.difficulty===difficulty)));};describe();
    ui.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach(b=>b.addEventListener('click',()=>{difficulty=b.dataset.difficulty!;describe();}));
    ui.querySelector('[data-testid="depart"]')!.addEventListener('click',()=>{save.value.difficulty=difficulty;save.persist();this.scene.start('Game',{characterId:payload.characterId,stageId:stage.id,difficultyId:difficulty});});
    ui.querySelector('[data-back]')!.addEventListener('click',()=>this.scene.start('CharacterSelect'));
  }
}
export class LevelUp extends Phaser.Scene {
  private gameScene!:GameScene;private choices:Upgrade[]=[];private ui?:HTMLElement;private choosing=false;
  constructor(){super('LevelUp');}
  create(payload:{game:GameScene}):void{this.gameScene=payload.game;this.choosing=false;this.draw();}
  private draw(previous:string[]=[]):void{
    this.ui?.remove();const g=this.gameScene;this.choices=g.progression.candidates(previous,g.player.hp<g.player.stats.maxHp);
    const ui=this.ui=mount(this,'modal levelup',`<div class="modal-card"><div class="eyebrow">팡 레벨업</div><h1>어떤 놀이를 키울까요? <em>Lv.${g.progression.level-g.progression.pending+1}</em></h1><p>${save.value.bestLevel<=2?'블록을 모으면 놀이가 자라요. 추천 재료를 함께 골라 보세요.':`무기 L6 + 짝 패시브 + ${g.stage.rules.evolutionMinSeconds/60}분 이후 상자로 진화해요.`}</p><div class="upgrades">${this.choices.map(card).join('')}</div><div class="banish-row">${this.choices.map((c,i)=>c.kind==='weapon'||c.kind==='passive'?`<button data-banish="${i}" ${g.banishes<=0?'disabled':''}>${E(c.name)} 봉인</button>`:'').join('')}</div><div class="actions"><button data-reroll ${g.rerolls<=0?'disabled':''}>리롤 (${g.rerolls})</button><button data-skip ${g.skips<=0?'disabled':''}>스킵 (${g.skips})</button><small>봉인 ${g.banishes} · 대기 선택 ${g.progression.pending}</small></div></div>`);
    mountCachedIcons(ui);
    ui.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach(b=>b.addEventListener('click',()=>this.choose(Number(b.dataset.upgrade))));
    ui.querySelector('[data-reroll]')!.addEventListener('click',()=>{if(g.rerolls<=0)return;g.rerolls--;g.telemetry.inc('choices.rerolled');this.draw(this.choices.map(c=>c.id));});
    ui.querySelector('[data-skip]')!.addEventListener('click',()=>this.choose(-1));
    ui.querySelectorAll<HTMLButtonElement>('[data-banish]').forEach(b=>b.addEventListener('click',()=>{if(g.banishes<=0)return;const c=this.choices[Number(b.dataset.banish)];g.progression.banished.add(c.id);g.banishes--;g.telemetry.inc('choices.banished');this.draw(this.choices.map(c=>c.id));}));
  }
  choose(index:number):boolean{
    if(this.choosing || index===-1 && this.gameScene.skips<=0 || index!==-1 && !this.choices[index])return false;
    this.choosing=true;this.gameScene.applyUpgrade(index===-1?undefined:this.choices[index]);this.scene.stop();this.scene.resume('Game');return true;
  }
}
export class Chest extends Phaser.Scene {
  private target!:GameScene;private ui?:HTMLElement;private opened=false;private claimed=false;
  constructor(){super('Chest');}
  create(payload:{game:GameScene}):void{this.target=payload.game;this.opened=false;this.claimed=false;this.draw();}
  private close():void{this.scene.stop();this.scene.resume('Game');}
  private draw():void{
    this.ui?.remove();const g=this.target,options=g.chestRewards(),ready=options.some(o=>o.kind==='evolution');
    const requirements=g.progression.weapons.filter(w=>w.data.evolution && !w.evolved).map(w=>`<li>${E(w.data.name)} ${w.level}/${w.data.levels.length} ${w.level===w.data.levels.length?'✓':''} + ${E(data.passives.find(p=>p.id===w.data.evolution!.passiveId)!.name)} ${g.progression.passives.has(w.data.evolution!.passiveId)?'✓':'미보유'} · ${g.elapsed>=Math.max(g.stage.rules.evolutionMinSeconds,w.data.evolution!.minSeconds ?? 0)?`${Math.max(g.stage.rules.evolutionMinSeconds,w.data.evolution!.minSeconds ?? 0)/60}분 조건 ✓`:`${Math.max(g.stage.rules.evolutionMinSeconds,w.data.evolution!.minSeconds ?? 0)/60}분 이후`}</li>`).join('');
    const ui=this.ui=mount(this,'modal chest',`<div class="modal-card"><div class="eyebrow">소풍 상자 · 금화 ${g.stage.rules.chest.coinReward}</div><h1>${this.opened?ready?'진화 놀이를 골라요':`선물을 골라요 (남은 ${g.chestRemaining}개)`:'지금 열까요, 보관할까요?'}</h1><ul class="recipe-checks">${requirements}</ul>${this.opened?`<div class="upgrades">${options.map(card).join('')}</div>${!options.length?'<p>모든 놀이가 완성됐어요. 금화를 받아요!</p><button data-claim>금화 받기</button>':''}<p>${ready?'한 상자에서 한 가지를 진화해요.':options.length?'보유 장비 1단계 강화와 HP 25% 회복':'완성 보상: 금화만 받아요'}</p>`:`<p>${ready?'진화 준비 완료! 열면 진화를 확정으로 골라요.':`${g.stage.rules.evolutionMinSeconds/60}분 전 상자도 보관해 나중에 진화할 수 있어요.`}</p><button class="primary" data-open>상자 개봉</button><button data-store>보관하고 계속</button>`}</div>`);
    mountCachedIcons(ui);
    ui.querySelector('[data-open]')?.addEventListener('click',()=>{this.opened=true;g.beginChest();audio.sfx('chest');this.draw();});ui.querySelector('[data-store]')?.addEventListener('click',()=>this.close());
    const claim=(id?:string)=>{if(!this.claimed && g.claimChest(id)){if(!g.storedChest){this.claimed=true;this.close();}else this.draw();}};
    mountCachedIcons(ui);
    ui.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach(b=>b.addEventListener('click',()=>claim(options[Number(b.dataset.upgrade)].id)));ui.querySelector('[data-claim]')?.addEventListener('click',()=>claim());
  }
}
export class Pause extends Phaser.Scene {
  constructor(){super('Pause');}
  create(payload:{game:GameScene}):void{
    const g=payload.game,resume=()=>{this.scene.stop();this.scene.resume('Game');};
    const ui=mount(this,'modal',`<div class="modal-card pause"><div class="eyebrow">잠깐 쉬어가요</div><h1>현재 소풍 빌드</h1><p>${E(g.progression.character.name)} · ${E(g.difficulty.name)} · Lv.${g.progression.level}</p><div class="build-list">${g.progression.weapons.map(w=>{const s=w.evolved?w.data.evolution!.stats:w.data.levels[w.level-1];return `<p>${E(w.evolved?w.data.evolution!.name:w.data.name)} ${w.evolved?'★':`Lv.${w.level}`} · 피해 ${s.damage} · 간격 ${s.cooldown}초 · 개수 ${s.amount} · 반경 ${s.radius}</p>`;}).join('')}${Array.from(g.progression.passives,([id,l])=>`<p>${E(data.passives.find(p=>p.id===id)!.name)} Lv.${l} · ${E(modifierText(data.passives.find(p=>p.id===id)!.levels[l-1]))}</p>`).join('')}<p>${E(statsText(g.player.stats))}</p></div><button class="primary" data-resume>계속 소풍하기</button><div class="actions"><button data-settings>설정</button><button data-codex>도감</button><button data-title>소풍 마치기</button></div></div>`);
    ui.querySelector('[data-resume]')!.addEventListener('click',resume);ui.querySelector('[data-title]')!.addEventListener('click',()=>g.finish(false));
    ui.querySelector('[data-settings]')!.addEventListener('click',()=>utility(this,'Settings'));ui.querySelector('[data-codex]')!.addEventListener('click',()=>utility(this,'Codex'));
    this.input.keyboard!.on('keydown-ESC',resume);this.input.keyboard!.on('keydown-P',resume);
  }
}
export class Revive extends Phaser.Scene {
  constructor(){super('Revive');}
  create(payload:{game:GameScene}):void{const g=payload.game,ui=mount(this,'modal',`<div class="modal-card"><h1>한 번 더 소풍!</h1><p>HP를 모두 회복하고 3초 동안 안전해져요.<br>남은 부활 ${g.player.stats.revival-g.player.revivalsUsed}회</p><button class="primary" data-revive>다시 소풍</button><button data-end>여기까지 놀기</button></div>`);let chosen=false;ui.querySelector('[data-revive]')!.addEventListener('click',()=>{if(chosen)return;chosen=true;g.revive();this.scene.stop();this.scene.resume('Game');});ui.querySelector('[data-end]')!.addEventListener('click',()=>g.finish(false));}
}
export interface RunResult { seconds:number;bossSeconds:number;kills:number;level:number;won:boolean;coins:number;unlocks:string[];statistics:Record<string,DamageStats>;weapons:{id:string;name:string;seconds:number;evolved:boolean}[];characterId:string;rawXpDropped:number;rawXpCollected:number;modifiedXpCollected:number }
export class Result extends Phaser.Scene {
  constructor(){super('Result');}
  create(result:RunResult):void{
    audio.music(data.stages[0].bgmIds.title);const total=Object.values(result.statistics).reduce((s,r)=>s+r.damage,0);
    const rows=result.weapons.map(w=>{const s=result.statistics[w.id] ?? {damage:0,pops:0,base:0,evolved:0};return `<tr><td>${E(w.name)}${w.evolved?`<small>기본 ${Math.round(s.base)} / 진화 ${Math.round(s.evolved)}</small>`:''}</td><td>${Math.round(s.damage)}</td><td>${(s.damage/Math.max(1,w.seconds)).toFixed(1)}</td><td>${total?(s.damage/total*100).toFixed(1):0}%</td><td>${s.pops}</td></tr>`;}).join(''),pickup=result.statistics.pickup;
    const ui=mount(this,'menu result',`${imageMarkup([`character_${result.characterId}_win`,`portrait_${result.characterId}`],'✦ ♥ ✦','result-friend')}<h1>${result.won?'소풍 성공!':'오늘도 즐거웠어요'}</h1><div class="result-stats"><div><small>생존 시간</small><strong>${clock(result.seconds)}</strong></div><div><small>퐁 보낸 친구</small><strong>${result.kills}</strong></div><div><small>레벨</small><strong>${result.level}</strong></div><div><small>획득 금화</small><strong>+${result.coins}</strong></div></div><p>보스전 ${clock(result.bossSeconds)} · 금화 잔액 ${save.value.coins}</p>${result.unlocks.length?`<p class="unlocks">새 친구: ${result.unlocks.map(id=>E(data.characters.find(c=>c.id===id)!.name)).join(' · ')}</p>`:''}<div class="actions"><button class="primary" data-testid="retry">다시 소풍 →</button><button data-shop>금화 상점</button><button data-title>타이틀로</button></div><div class="table-scroll"><table><caption>놀이별 유효 피해 (장착 중 활동 시간 기준)</caption><thead><tr><th>놀이</th><th>피해</th><th>DPS</th><th>점유율</th><th>퐁</th></tr></thead><tbody>${rows}${pickup?`<tr><td>픽업</td><td>${Math.round(pickup.damage)}</td><td>—</td><td>—</td><td>${pickup.pops}</td></tr>`:''}</tbody></table></div><small>블록 XP: 생성 ${Math.round(result.rawXpDropped)} · 수집 ${Math.round(result.rawXpCollected)} · 성장 적용 ${Math.round(result.modifiedXpCollected)}</small><small>${E(save.warning)}</small>`);
    ui.querySelector('[data-testid="retry"]')!.addEventListener('click',()=>this.scene.start('CharacterSelect'));ui.querySelector('[data-title]')!.addEventListener('click',()=>this.scene.start('Title'));ui.querySelector('[data-shop]')!.addEventListener('click',()=>this.scene.start('Shop'));
  }
}
export class Shop extends Phaser.Scene {
  private ui?:HTMLElement;
  constructor(){super('Shop');}create():void{this.draw();}
  private draw():void{
    this.ui?.remove();const ui=this.ui=mount(this,'menu shop',`<h1>금화 상점</h1><p>잔액 <strong data-balance>${save.value.coins}</strong> · 구매 순서에 따라 가격이 바뀌지 않아요</p><div class="shop-grid">${data.upgrades.map(u=>{const l=save.value.upgrades[u.id] ?? 0,next=u.levels[l],current=u.levels[l-1],text=(r:typeof next)=>r?[modifierText(r.modifier),r.greedBonus?`수집 금화 +${Math.round(r.greedBonus*100)}%`:'',r.resources?`리롤 ${r.resources.reroll} · 스킵 ${r.resources.skip} · 봉인 ${r.resources.banish}`:''].filter(Boolean).join(' · '):'기본 효과';return `<article><h2>${imageMarkup([`icon_upgrade_${u.id}`],'✿')}${E(u.name)} <em>${l}/${u.levels.length}</em></h2><p>현재: ${E(text(current))}</p><p>다음: ${next?E(text(next)):'모두 구매했어요'}</p><button data-purchase="${u.id}" ${!next || save.value.coins<u.costs[l]?'disabled':''}>${next?`금화 ${u.costs[l]}`:'완성'}</button><button data-refund="${u.id}" ${l?'':'disabled'}>이 종류 전액 환불</button></article>`;}).join('')}</div><div class="actions"><button data-refund-all>전체 전액 환불</button><button data-character>친구 고르기</button><button data-title>타이틀로</button></div>`);
    ui.querySelectorAll<HTMLButtonElement>('[data-purchase]').forEach(b=>b.addEventListener('click',()=>{save.purchase(b.dataset.purchase!);this.draw();}));ui.querySelectorAll<HTMLButtonElement>('[data-refund]').forEach(b=>b.addEventListener('click',()=>{save.refund(b.dataset.refund);this.draw();}));ui.querySelector('[data-refund-all]')!.addEventListener('click',()=>{save.refund();this.draw();});ui.querySelector('[data-character]')!.addEventListener('click',()=>this.scene.start('CharacterSelect'));ui.querySelector('[data-title]')!.addEventListener('click',()=>this.scene.start('Title'));
  }
}
export class Settings extends Phaser.Scene {
  constructor(){super('Settings');}
  create(payload:{returnTo:string}):void{
    const s=save.value.settings,labels={master:'전체 음량',bgm:'배경음',sfx:'효과음'},checks={muted:'음소거',reducedMotion:'동작 줄이기',shake:'작은 화면 흔들림',flashes:'피격 플래시',damageNumbers:'피해 숫자',lowSpec:'저사양 모드'};
    const ui=mount(this,'modal settings',`<div class="modal-card"><header class="modal-header"><h1>소풍 설정</h1><button data-close aria-label="설정 닫기">✕</button></header>${Object.entries(labels).map(([k,label])=>`<label>${label}<input type="range" min="0" max="1" step="0.05" data-volume="${k}" value="${s[k as keyof typeof labels]}" aria-label="${label}"></label>`).join('')}${Object.entries(checks).map(([k,label])=>`<label><input type="checkbox" data-setting="${k}" ${s[k as keyof typeof checks]?'checked':''}>${label}</label>`).join('')}</div>`);
    ui.querySelectorAll<HTMLInputElement>('[data-volume]').forEach(input=>input.addEventListener('input',()=>{s[input.dataset.volume as keyof typeof labels]=Number(input.value);save.persist();audio.sync();}));
    ui.querySelectorAll<HTMLInputElement>('[data-setting]').forEach(input=>input.addEventListener('change',()=>{s[input.dataset.setting as keyof typeof checks]=input.checked;save.persist();audio.sync();const g=this.scene.get('Game') as GameScene;if(g.effects)g.effects.lowSpec=s.lowSpec;}));
    bindUtilityClose(this,ui,()=>{this.scene.stop();this.scene.resume(payload.returnTo);});
  }
}
export class Codex extends Phaser.Scene {
  private ui?:HTMLElement;private tab='weapons';private returnTo='Title';
  constructor(){super('Codex');}create(payload:{returnTo:string}):void{this.returnTo=payload.returnTo;this.tab='weapons';this.draw();bindUtilityEscape(this,()=>this.close());}
  private close():void{this.scene.stop();this.scene.resume(this.returnTo);}
  private draw():void{
    this.ui?.remove();let content='';const discovered=(id:string)=>save.value.discovered.includes(id);
    if(this.tab==='recipes')content=data.weapons.filter(w=>w.evolution).map(w=>`<article class="codex-row"><h2>${E(w.evolution!.name)}</h2><p>${E(w.name)} L${w.levels.length} + ${E(data.passives.find(p=>p.id===w.evolution!.passiveId)!.name)} L1 + ${Math.max(data.stages[0].rules.evolutionMinSeconds,w.evolution!.minSeconds ?? 0)/60}분 이후 상자</p><p>${E(w.evolution!.description ?? '')}</p></article>`).join('');
    else {const rows=this.tab==='weapons'?data.weapons:this.tab==='passives'?data.passives:data.enemies;content=rows.map(row=>`<article class="codex-row ${discovered(row.id)?'':'undiscovered'}">${imageMarkup([`icon_${this.tab==='weapons'?'weapon':'passive'}_${row.id}`,row.id],'◇','codex-art')}<h2>${discovered(row.id)?E(row.name):'◇ 미발견'}</h2><p>${E('description' in row ? row.description ?? '':'appearance' in row ? row.appearance ?? '':'')}</p>${'hp' in row?`<p>기운 ${row.hp} · 이동 ${row.speed} · 접촉 ${row.damage} · XP ${row.xp} · 첫 등장 ${clock(row.firstAppearsSeconds ?? 0)}</p>`:''}</article>`).join('');}
    const ui=this.ui=mount(this,'modal codex',`<div class="modal-card"><header class="modal-header"><h1>소풍 도감</h1><button data-close aria-label="도감 닫기">✕</button></header><div class="actions">${Object.entries({weapons:'무기 14',passives:'패시브 12',recipes:'진화 7',enemies:'친구 13'}).map(([id,label])=>`<button data-tab="${id}" aria-pressed="${this.tab===id}">${label}</button>`).join('')}</div><div class="codex-list">${content}</div></div>`);
    ui.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b=>b.addEventListener('click',()=>{this.tab=b.dataset.tab!;this.draw();}));ui.querySelector('[data-close]')!.addEventListener('click',()=>this.close());
  }
}

function bindUtilityEscape(scene:Phaser.Scene,close:()=>void):void {
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape' && scene.scene.isActive()){event.preventDefault();event.stopImmediatePropagation();close();}};
  document.addEventListener('keydown',escape,true);
  scene.events.once('shutdown',()=>document.removeEventListener('keydown',escape,true));
}
function bindUtilityClose(scene:Phaser.Scene,ui:HTMLElement,close:()=>void):void {
  ui.querySelector('[data-close]')!.addEventListener('click',close);bindUtilityEscape(scene,close);
}
