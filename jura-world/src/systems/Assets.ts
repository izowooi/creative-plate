import type Phaser from 'phaser';
import { escape } from '../ui';
import { moveSheets } from './MoveAnimations';
export interface AssetEntry { key: string; path: string; type: 'image' | 'spritesheet' | 'atlas' | 'audio'; frameWidth?: number; frameHeight?: number; frames?: number; scale?: number; usage?: string; atlasPath?: string; dataPath?: string }
declare const __ASSET_FILES__: Record<string,string>;
const files=new Map(Object.entries(__ASSET_FILES__));
const manifests=import.meta.glob('/public/assets/manifest.json', { eager:true, import:'default' });
export const assetEntries: AssetEntry[]=[];
export function parseManifest(raw: unknown): AssetEntry[] {
  const rows=Array.isArray(raw) ? raw : raw && typeof raw==='object' && 'assets' in raw ? (raw as {assets:unknown}).assets:[];
  if (!Array.isArray(rows)) return [];
  const used=new Set<string>();
  return rows.filter((row): row is AssetEntry=> {
    if (!row || typeof row!=='object') return false;
    const r=row as AssetEntry;
    if (typeof r.key!=='string' || used.has(r.key) || typeof r.path!=='string' || !['image','spritesheet','atlas','audio'].includes(r.type) || !safePath(r.path)) return false;
    if (r.type==='spritesheet' && (!(r.frameWidth!>0) || !(r.frameHeight!>0))) return false;
    used.add(r.key); return true;
  });
}
function safePath(path: string): boolean { return !path.includes('..') && !path.includes(':') && !path.includes('\\') && /^(?:\/assets\/|assets\/|[\w-]+\/)[\w./-]+$/.test(path); }
function basePath(path: string): string { return path.startsWith('/') ? path : path.startsWith('assets/') ? `/${path}`:`/assets/${path}`; }
export function assetPath(path: string): string { const base=basePath(path),version=files.get(`/public${base}`); return version ? `${base}?v=${version}`:base; }
function present(path: string): boolean { return files.has(`/public${basePath(path)}`); }
assetEntries.push(...parseManifest(Object.values(manifests)[0]));
for(const sheet of moveSheets.values())if(!assetEntries.some(e=>e.key===sheet.key))assetEntries.push({...sheet,type:'spritesheet'});
// The title only needs DOM images, so play assets load behind it; anything that starts a run waits here.
let markReady!:()=>void;
export const assetsReady=new Promise<void>(resolve=>{markReady=resolve;});
export const assetLoad={progress:0,ready:false};
export function finishAssetLoad():void{assetLoad.progress=1;assetLoad.ready=true;markReady();}
export function loadAssets(scene: Phaser.Scene): void {
  // Title music first so it can replace the synth fallback while the rest streams in.
  for (const row of [...assetEntries].sort((a,b)=>Number(b.key==='bgm_title')-Number(a.key==='bgm_title'))) {
    if (!present(row.path)) continue;
    const path=assetPath(row.path);
    if (row.type==='audio') scene.load.audio(row.key,path);
    else if (row.type==='spritesheet') scene.load.spritesheet(row.key,path,{frameWidth:row.frameWidth!,frameHeight:row.frameHeight!,endFrame:row.frames ? row.frames-1:undefined});
    else if (row.type==='atlas') { const json=row.atlasPath ?? row.dataPath ?? row.path.replace(/\.[^.]+$/,'.json'); if (safePath(json) && present(json)) scene.load.atlas(row.key,path,assetPath(json)); }
    else scene.load.image(row.key,path);
  }
  for (const id of ['anni','mongi','blue','mickey','ari','lucy','mao']) for (const pose of ['sprite','base','side','hurt','win','portrait']) {
    const path=`characters/${id}/${pose}.png`, key=pose==='sprite' || pose==='base' || pose==='side' ? `character_${id}_${pose}` : pose==='portrait' ? `portrait_${id}`:`character_${id}_${pose}`;
    if (!assetEntries.some(e=>e.key===key) && present(path)) scene.load.image(key,assetPath(path));
  }
}
export function texture(scene: Phaser.Scene, keys: string[], fallback: string): string { return keys.find(k=>scene.textures.exists(k)) ?? fallback; }
export function imageMarkup(keys: string[], fallback: string, className='asset-icon'): string {
  const entry=keys.map(key=>assetEntries.find(e=>e.key===key && e.type==='image' && present(e.path))).find(Boolean);
  const local=keys.flatMap(key=>{const m=/^portrait_(.+)$/.exec(key);return m ? [`characters/${m[1]}/portrait.png`,`characters/${m[1]}/base.png`]:[];}).find(present);
  const path=entry ? assetPath(entry.path) : local ? assetPath(local):undefined;
  return path ? `<img class="${className}" src="${escape(path)}" alt="">` : `<span class="${className}">${escape(fallback)}</span>`;
}

const decodedIcons=new Map<string,HTMLImageElement>();
export async function preloadUiIcons():Promise<void> {
  await Promise.all(assetEntries.filter(e=>e.type==='image' && e.key.startsWith('icon_') && present(e.path)).map(async e=>{
    const path=assetPath(e.path),img=new Image();img.src=path;
    try{await img.decode();decodedIcons.set(path,img);}catch{/* Missing optional art keeps its normal fallback. */}
  }));
}
export function mountCachedIcons(root:HTMLElement):void {
  const used=new Set<string>();
  for(const node of Array.from(root.querySelectorAll<HTMLImageElement>('img'))){
    const cached=decodedIcons.get(node.getAttribute('src') ?? '');if(!cached)continue;
    // Reuse the decoded image once; repeated chest rewards need their own DOM image.
    const path=node.getAttribute('src')!;
    const replacement=used.has(path)?cached.cloneNode(true) as HTMLImageElement:cached;used.add(path);
    for(const attr of Array.from(node.attributes))if(attr.name!=='src')replacement.setAttribute(attr.name,attr.value);
    node.replaceWith(replacement);
  }
}
