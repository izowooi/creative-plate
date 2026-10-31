// The server decides by the caller's public IP; locally (dev/preview) the endpoint is absent and this stays off.
export const cheat={enabled:false};
export async function detectCheat():Promise<boolean>{
  try{const res=await fetch('/api/cheat',{cache:'no-store'});if(res.ok && res.headers.get('content-type')?.includes('json'))cheat.enabled=(await res.json()).cheat===true;}catch{/* offline or no endpoint */}
  return cheat.enabled;
}
