export interface ChestWeights {one:number;three:number;five:number}
export function chestRoll(weights:ChestWeights|undefined,luck:number,random:()=>number):{count:number;probabilities:number[]} {
  const w=weights ?? {one:1,three:0,five:0},bonus=Math.max(1,luck),total=w.one+(w.three+w.five)*bonus;
  const probabilities=[w.one/total,w.three*bonus/total,w.five*bonus/total],roll=random();
  return {count:roll<probabilities[0]?1:roll<probabilities[0]+probabilities[1]?3:5,probabilities};
}
