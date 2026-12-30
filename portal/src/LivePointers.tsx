import {useEffect,useState,type RefObject} from 'react'
import {pulse,type Point,type Person,type Scope} from './muralApi'

// O movimento do mouse não remonta os cartões. Há no máximo uma requisição
// em voo. A saída explícita e a validade curta cobrem também desconexões.
export function LivePointers({scope,plane,still}:{scope:Scope;plane:RefObject<HTMLDivElement|null>;still:boolean}){
  const [people,show]=useState<(Person&Point)[]>([])
  useEffect(()=>{
    const world=plane.current,area=world?.closest<HTMLElement>('.mural-viewport')
    if(!area||!world)return
    let last:Point|null=null,sent=false,active=true,timer=0,request:AbortController|undefined
    let position:Point|null=null,changed=0
    function move(e:PointerEvent){
      if(!e.isPrimary)return
      if(e.buttons||(e.target as Element)?.closest?.('[data-private=true]')){leave();return}
      position={x:e.clientX,y:e.clientY}
      changed=performance.now()
    }
    function leave(){position=null}
    function clear(){
      if(sent)void pulse(scope,null).catch(()=>{})
      sent=false
    }
    async function sync(){
      if(!active)return
      if(document.hidden||!navigator.onLine){leave();clear();show([]);timer=window.setTimeout(sync,1000);return}
      const box=world!.getBoundingClientRect()
      const factor=box.width/4100
      last=position&&factor&&performance.now()-changed<6000?
        {x:Math.round((position.x-box.left)/factor),y:Math.round((position.y-box.top)/factor)}:null
      const remove=!last&&sent
      request=new AbortController()
      let delay=last?245:850
      const timeout=window.setTimeout(()=>request?.abort(),4000)
      try{
        sent=!!last
        const updates=await pulse(scope,last,request.signal,!last&&!remove)
        if(active)show(old=>old.length||updates.length?updates:old)
      }catch{if(active)show([]);delay=2200}
      finally{
        clearTimeout(timeout)
        if(active)timer=window.setTimeout(sync,delay)
      }
    }
    area.addEventListener('pointermove',move)
    area.addEventListener('pointerdown',leave)
    area.addEventListener('scroll',leave)
    window.addEventListener('blur',leave)
    area.addEventListener('pointerleave',leave)
    area.addEventListener('pointercancel',leave)
    void sync()
    return ()=>{
      active=false;request?.abort();clearTimeout(timer);clear()
      area.removeEventListener('pointermove',move)
      area.removeEventListener('pointerdown',leave)
      area.removeEventListener('scroll',leave)
      window.removeEventListener('blur',leave)
      area.removeEventListener('pointerleave',leave)
      area.removeEventListener('pointercancel',leave)
    }
  },[plane,scope])
  return <div className="case-pointers" aria-hidden="true" data-still={still}>{people.map(p=>
    <span key={p.id} style={{transform:'translate('+p.x+'px,'+p.y+'px)',color:'hsl('+parseInt(p.id.slice(0,3),16)%360+' 88% 80%)'}}>
      <svg width="18" height="22" viewBox="0 0 18 22"><path d="M1 1L16 13L9 14L5 20Z" fill="currentColor" stroke="#151322" strokeWidth="1.6"/></svg>
      <b>{p.name}</b>
    </span>)}</div>
}
