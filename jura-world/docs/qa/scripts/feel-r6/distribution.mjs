import fs from 'node:fs';
import {chestRoll} from '../../../../src/systems/ChestRewards.ts';
import {RunRandom} from '../../../../src/systems/Random.ts';
const rules=JSON.parse(fs.readFileSync('src/data/stages.json','utf8'))[0].rules;
const samples=[1,2].map(luck=>{const random=new RunRandom(601),counts={1:0,3:0,5:0};for(let i=0;i<20000;i++)counts[chestRoll(rules.chest.rewardCountWeights,luck,random.next).count]++;return {luck,seed:601,trials:20000,counts,probabilities:chestRoll(rules.chest.rewardCountWeights,luck,()=>0).probabilities};});
fs.writeFileSync('docs/qa/data/feel-r6/chest-distribution.json',JSON.stringify(samples,null,2));console.log(JSON.stringify(samples));
