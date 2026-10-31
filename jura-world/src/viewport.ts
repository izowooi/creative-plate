import { layoutFor, type Layout } from './viewport-model';
export type { Layout } from './viewport-model';
export type Insets = { top:number; right:number; bottom:number; left:number };
export interface Viewport { width:number; height:number; left:number; top:number; mode:Layout; safe:Insets; padding:number; camera:{x:number;y:number;width:number;height:number;zoom:number;worldWidth:number;worldHeight:number} }
class Viewports extends EventTarget {
  value!:Viewport; settling=false; readonly pointers=new Set<number>();
  private probe=document.createElement('div');private generation=0;private rawPortrait=innerWidth<innerHeight;
  constructor(){
    super();this.probe.className='safe-probe';document.body.append(this.probe);this.commit(this.measure(),true);
    window.addEventListener('resize',()=>this.schedule());window.visualViewport?.addEventListener('resize',()=>this.schedule());window.visualViewport?.addEventListener('scroll',()=>this.schedule());
    screen.orientation?.addEventListener('change',()=>this.schedule(true));
    document.addEventListener('pointerdown',e=>this.pointers.add(e.pointerId),true);
    for(const name of ['pointerup','pointercancel'])document.addEventListener(name,e=>{this.pointers.delete((e as PointerEvent).pointerId);this.dispatchEvent(new Event('pointers'));},true);
    window.addEventListener('blur',()=>{this.pointers.clear();this.dispatchEvent(new Event('pointers'));});
  }
  private measure(){
    const v=visualViewport;return {width:Math.round(Math.min(innerWidth,v?.width ?? innerWidth)),height:Math.round(Math.min(innerHeight,v?.height ?? innerHeight)),left:v?.offsetLeft ?? 0,top:v?.offsetTop ?? 0};
  }
  private schedule(force=false){
    const size=this.measure(),portrait=size.width<size.height;
    const keyboard=document.activeElement?.matches('input:not([type=range]):not([type=checkbox]),textarea,[contenteditable=true]') && size.height<this.value.height*.8;
    const changed=!keyboard && (portrait!==this.rawPortrait || Math.abs(size.width*size.height/(this.value.width*this.value.height)-1)>=.2 || force);
    this.rawPortrait=portrait;
    if(changed){this.settling=true;document.documentElement.dataset.settling='true';this.dispatchEvent(new CustomEvent('interrupt',{detail:portrait!== (this.value.width<this.value.height)||force?'rotation':'resize'}));}
    const generation=++this.generation,start=performance.now();let last=size,stable=0;
    const frame=()=>{
      if(generation!==this.generation)return;
      const next=this.measure();stable=Math.abs(next.width-last.width)<=2 && Math.abs(next.height-last.height)<=2?stable+1:0;last=next;
      if(performance.now()-start<150 || stable<3){requestAnimationFrame(frame);return;}
      this.commit(next,false,!!keyboard);this.settling=false;document.documentElement.dataset.settling='false';this.dispatchEvent(new Event('change'));
    };requestAnimationFrame(frame);
  }
  // Also used by QA after changing simulated safe-area CSS variables.
  refresh(){this.schedule();}
  private commit(size:ReturnType<Viewports['measure']>,initial=false,keyboard=false){
    const css=getComputedStyle(this.probe),safe={top:parseFloat(css.paddingTop)||0,right:parseFloat(css.paddingRight)||0,bottom:parseFloat(css.paddingBottom)||0,left:parseFloat(css.paddingLeft)||0};
    const mode=keyboard?this.value.mode:layoutFor(size.width,size.height,initial?undefined:this.value.mode);
    let width=size.width,height=size.height;if(width>height*2.5)width=height*2.5;if(height>width*2.5)height=width*2.5;
    const zoom=Math.sqrt(width*height/921600);
    this.value={...size,mode,safe,padding:mode==='desktop'?24:12,camera:{x:(size.width-width)/2,y:(size.height-height)/2,width,height,zoom,worldWidth:width/zoom,worldHeight:height/zoom}};
    const root=document.documentElement;root.dataset.layout=mode;
    for(const [key,value]of Object.entries(size))root.style.setProperty(`--view-${key}`,`${value}px`);
  }
}
export const viewport=new Viewports();
