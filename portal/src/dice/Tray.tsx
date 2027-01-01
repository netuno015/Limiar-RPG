import {useEffect,useRef,type CSSProperties} from 'react'
import type {Card,Roll} from './api'

export const themes:Record<string,string>={Limiar:'#c6334a',Sangue:'#ed092f',Morte:'#15141b',Energia:'#a433ff',Conhecimento:'#e6ad32',Medo:'#e3edff'}
export const defaults={enabled:true,sound:false,color:'',theme:'Limiar',finish:'Metal',surface:'Veludo',spark:true}
export type Style=typeof defaults
export function Appearance({style,update}:{style:Style;update:(s:Style)=>void}){
 const set=(patch:Partial<Style>)=>update({...style,...patch})
 return <div className="dx-block"><h3>Aparência dos dados</h3>
 <label><input type="checkbox" checked={style.enabled} onChange={e=>set({enabled:e.target.checked})}/> Animação 3D</label>
 <div className="dx-themes">{Object.entries(themes).map(([theme,c])=><button key={theme} aria-pressed={style.theme===theme} style={{'--die':c} as CSSProperties} onClick={()=>set({theme,color:''})}>{theme}</button>)}</div>
 <div className="dx-grid"><label>Cor<input type="color" value={style.color||themes[style.theme]} onChange={e=>set({color:e.target.value})}/></label>
 <label>Material<select value={style.finish} onChange={e=>set({finish:e.target.value})}>{['Metal','Cristal','Fosco'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Superfície<select value={style.surface} onChange={e=>set({surface:e.target.value})}>{['Veludo','Madeira','Pedra'].map(x=><option key={x}>{x}</option>)}</select></label></div>
 <label><input type="checkbox" checked={style.spark} onChange={e=>set({spark:e.target.checked})}/> Partículas e efeitos</label>
 <label><input type="checkbox" checked={style.sound} onChange={e=>set({sound:e.target.checked})}/> Som de impacto</label>
 <small>Preferências deste dispositivo. O modo de movimento reduzido do sistema tem prioridade.</small></div>
}
type V=[number,number,number]
type Face=V[]
const pi=Math.PI,tau=2*pi
const turn=([x,y,z]:V,a:number,b:number,c:number):V=>{
 const u=y*Math.cos(a)-z*Math.sin(a),v=z*Math.cos(a)+y*Math.sin(a)
 const i=x*Math.cos(b)+v*Math.sin(b)
 return [i*Math.cos(c)-u*Math.sin(c),i*Math.sin(c)+u*Math.cos(c),v*Math.cos(b)-x*Math.sin(b)]
}
const unit=([x,y,z]:V):V=>{const n=Math.hypot(x,y,z)||1;return [x/n,y/n,z/n]}
const center=(face:Face)=>unit(face.reduce<V>((s,p)=>[s[0]+p[0],s[1]+p[1],s[2]+p[2]],[0,0,0]))
function shape(n:number){
 const ring=(count:number,z:number,offset=0,r=1)=>Array.from({length:count},(_,i):V=>[r*Math.cos(tau*i/count+offset),r*Math.sin(tau*i/count+offset),z])
 const pole:V=[0,0,1],south:V=[0,0,-1],faces:Face[]=[]
 if(n===4){
   const a=ring(3,-1/3,0,Math.sqrt(8)/3);faces.push(a)
   a.forEach((v,i)=>faces.push([pole,v,a[(i+1)%3]!]))
 }else if(n===20||n===12){
   const a=ring(5,1/Math.sqrt(5),0,2/Math.sqrt(5)),b=ring(5,-1/Math.sqrt(5),pi/5,2/Math.sqrt(5))
   a.forEach((v,i)=>{const j=(i+1)%5;faces.push([v,a[j]!,pole],[v,b[i]!,a[j]!],[a[j]!,b[i]!,b[j]!],[b[i]!,south,b[j]!])})
   if(n===12)return [pole,south,...a,...b].map(v=>{
     const x=Math.atan2(v[1],v[2]),y=-Math.asin(v[0])
     const angle=(p:V)=>{const q=turn(p,x,y,0);return Math.atan2(q[1],q[0])}
     return faces.filter(f=>f.includes(v)).map(center).sort((a,b)=>angle(a)-angle(b))
   })
 }else if(n===8||n===10||n===100){
   const a=ring(n===8?4:5,0)
   a.forEach((v,i)=>{const w=a[(i+1)%a.length]!;faces.push([v,w,pole],[v,south,w])})
 }else{
   const k=n===6?4:n===3?3:16,z=n===6?.707:n===3?.8:.22,a=ring(k,z),b=ring(k,-z)
   faces.push(a,b);a.forEach((v,i)=>{const j=(i+1)%k;faces.push([v,a[j]!,b[j]!,b[i]!])})
 }
 return faces
}
let audio:AudioContext|undefined
export function enableAudio(){
 try{audio??=new AudioContext();void audio.resume().catch(()=>{})}catch{/* áudio indisponível */}
}
function tap(){
 if(!audio||audio.state!=='running')return
 const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain()
 osc.type='triangle';osc.frequency.setValueAtTime(970,t);osc.frequency.exponentialRampToValueAtTime(120,t+.053)
 gain.gain.setValueAtTime(.045,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.063)
 osc.connect(gain).connect(audio.destination);osc.start();osc.stop(t+.065)
}
export function resultFaces(card:Card){
 const extract=(r:Roll)=>r.rows.flatMap(row=>row.groups.flatMap(g=>g.values.map(v=>({n:g.faces,v}))))
 return [...extract(card),...(card.parts||[]).flatMap(p=>p.roll?extract(p.roll):[])]
}
// A simulação altera apenas trajetória e orientação. O valor fixo da face
// frontal é o número sorteado pelo servidor, mesmo após uma colisão.
export function Tray({card,style}:{card:Card;style:Style}){
 const ref=useRef<HTMLCanvasElement>(null),numbers=resultFaces(card)
 useEffect(()=>{
   const canvas=ref.current,ctx=canvas?.getContext('2d')
   if(!canvas||!ctx)return
   ctx.setTransform(2,0,0,2,0,0)
   const width=440,height=150,limit=12,shown=numbers.slice(0,limit),c=style.color||themes[style.theme]||themes.Limiar!
   const cols=Math.min(shown.length,6),r=Math.min(43,188/cols,shown.length>6?28:44)
   const dice=shown.map(({n,v},i)=>{
     const faces=shape(n),normal=center(faces[0]!)
     return {v,n,faces,a:Math.atan2(normal[1],normal[2]),b:-Math.asin(normal[0]),
       x:width/2+((i%cols)-(cols-1)/2)*r*1.93,y:height/2+(shown.length>6?(i<6?-32:32):0),
       z:60+13*(i%4),vz:30+12*(i%3),vx:(i%2?1:-1)*(110+20*(i%4)),vy:Math.cos(i*2)*91}
   })
   const start=performance.now(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
   let last=start,frame=0
   function draw(t:number){
     if(!ctx)return
     const dt=Math.min((t-last)/1000,.033),p=reduced?1:Math.min(1,(t-start)/1250),spin=(1-p)**2
     last=t;ctx.clearRect(0,0,width,height)
     for(const d of dice){
       d.vz-=790*dt;d.z+=d.vz*dt
       if(d.z<0){if(d.vz< -100&&style.sound&&!reduced)tap();d.vz=-d.vz*.38;d.z=0}
       d.x+=d.vx*dt;d.y+=d.vy*dt;d.vx*=Math.exp(-3*dt);d.vy*=Math.exp(-3*dt)
       for(const b of dice){
         if(d===b)continue
         const x=d.x-b.x,y=d.y-b.y,l=Math.hypot(x,y)||.01,gap=2.08*r-l
         if(gap>0&&Math.abs(d.z-b.z)<r*2){
           d.x+=x/l*gap*.52;d.y+=y/l*gap*.52
           const impulse=((b.vx-d.vx)*x+(b.vy-d.vy)*y)/l
           if(impulse>0){d.vx+=impulse*x/l*.85;d.vy+=impulse*y/l*.85;b.vx-=impulse*x/l*.85;b.vy-=impulse*y/l*.85}
         }
       }
       if(d.x<r||d.x>width-r)d.vx*=-.65
       if(d.y<r||d.y>height-r)d.vy*=-.65
       d.x=Math.max(r,Math.min(width-r,d.x));d.y=Math.max(r,Math.min(height-r,d.y))
       const h=reduced?0:d.z*(1-p)*.45
       ctx.save();ctx.translate(d.x,d.y);ctx.fillStyle='rgba(0,0,0,.55)';ctx.beginPath();ctx.ellipse(3,r*.56,r*.94+h/6,r*.33,0,0,tau);ctx.fill()
       ctx.translate(0,-h)
       const size=r*(d.n===6?.82:1)*(1+h/260)
       const shapes=d.faces.map((face,index)=>{
         const vertices=face.map(v=>turn(v,d.a+spin*8,d.b+spin*11,spin*3))
         return {vertices,index,normal:center(vertices)}
       }).sort((a,b)=>a.normal[2]-b.normal[2])
       for(const {vertices,normal:[x,y,z],index} of shapes){
         if(z<-.01)continue
         ctx.beginPath();vertices.forEach(([u,v])=>ctx.lineTo(size*u,size*v));ctx.closePath()
         ctx.globalAlpha=style.finish==='Cristal'?.65:1;ctx.fillStyle=style.theme==='Limiar'&&!style.color&&index!==0?'#18141a':c;ctx.fill()
         const light=Math.max(0,Math.min(1,(z-y-x*.6)*.55))
         ctx.fillStyle='rgba(0,0,0,'+(.71-.63*light)+')';ctx.fill();ctx.globalAlpha=1
         if(style.finish==='Metal'){
           const grad=ctx.createLinearGradient(-size,-size,size*.6,size)
           grad.addColorStop(0,'#fff9');grad.addColorStop(.38,'#fff2');grad.addColorStop(.6,'#fff0');grad.addColorStop(1,'#fff5')
           ctx.fillStyle=grad;ctx.fill()
         }
         ctx.strokeStyle='#ffffff82';ctx.lineWidth=.85;ctx.stroke()
         if(index===0&&z>.64){
           ctx.save();ctx.translate(x*size*.73,y*size*.73);ctx.rotate(spin*3)
           ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#111';ctx.shadowBlur=4
           ctx.font='800 '+Math.max(11,r*(d.v>99?.42:.57))+'px Georgia';ctx.fillStyle='#fff'
           ctx.lineWidth=2.6;ctx.strokeStyle='#15121acc';ctx.strokeText(String(d.v),0,0);ctx.fillText(String(d.v),0,0);ctx.restore()
         }
       }
       if(style.spark&&!reduced&&p<1){
         ctx.strokeStyle=card.fumble?'#ff3450':card.critical?'#ffce66':style.theme==='Morte'?'#eee':c
         ctx.fillStyle=ctx.strokeStyle;ctx.globalAlpha=Math.sin(pi*p)
         for(let i=0;i<14;i++){
           ctx.rotate(.45);ctx.beginPath();const u=r*(1+p*.7)
           if(style.theme==='Energia'){ctx.moveTo(r,0);ctx.lineTo(u,4);ctx.lineTo(u-4,10);ctx.lineTo(u+10,6);ctx.stroke()}
           else if(style.theme==='Conhecimento')ctx.fillText('ᚱ',u,1)
           else if(style.theme==='Morte'||style.theme==='Sangue'){ctx.arc(0,0,style.theme==='Morte'?u*i/12:r+5*Math.sin(p*25),0,1);ctx.stroke()}
           else{ctx.globalAlpha*=style.theme==='Medo'?.85:1;ctx.arc(u,0,style.theme==='Medo'?12:1.6,0,tau);ctx.fill()}
         }
       }
       ctx.restore()
     }
     if(p<1)frame=requestAnimationFrame(draw)
   }
   frame=requestAnimationFrame(draw)
   return ()=>cancelAnimationFrame(frame)
 },[card,style])
 return <figure className="dx-tray" data-surface={style.surface}>
   <canvas ref={ref} width={880} height={300} aria-label={'Dados '+numbers.map(d=>d.v).join(', ')}/>
   <figcaption>{card.critical?'Crítico · ':card.fumble?'Falha crítica · ':''}{numbers.length>12?'12 de '+numbers.length+' dados · lista completa no cartão':card.actor||card.player}</figcaption>
 </figure>
}
