import {launch,toGame,save,VP} from './lib.mjs';
const rows=[];
for(const swarm of [false,true]){
 const {browser,page}=await launch(VP.desktop);
 try{
  await toGame(page,{difficulty:'relaxed',swarm,seed:202});
  const r=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');g.pickupCoins=30;g.combat.kills=450;g.stageActivitySeconds=130;g.openedChests=1;
   const real=g.coins(),mode=g.swarmMode;g.swarmMode=!g.swarmMode;const flipped=g.coins();g.swarmMode=mode;return {mode,real,flipped,mult:g.coinMultiplier,speed:g.modeSpeed,spawnDensity:g.spawner.densityMultiplier};});
  rows.push(r);console.log(JSON.stringify(r));
 }finally{await browser.close();}
}
save('item5c-coinmult',rows);
