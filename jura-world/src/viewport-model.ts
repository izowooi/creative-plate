export type Layout = 'desktop' | 'phone-portrait' | 'phone-landscape';
export function layoutFor(width:number,height:number,previous?:Layout):Layout {
  const r=width/height,s=Math.min(width,height);
  if(!previous)return r<1?'phone-portrait':s<=600?'phone-landscape':'desktop';
  if(previous==='phone-portrait')return r<1.08?previous:s<=600?'phone-landscape':'desktop';
  if(r<=.92)return 'phone-portrait';
  return previous==='phone-landscape'?(s>=640?'desktop':previous):(s<=560?'phone-landscape':previous);
}
