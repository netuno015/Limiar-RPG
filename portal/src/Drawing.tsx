import type {Point,Stroke,Thread} from './muralApi'
export const tools={pen:'Lápis',line:'Reta',circle:'Elipse',box:'Retângulo',eraser:'Borracha'}
export type Tool=keyof typeof tools

export function draw(tool:Tool,previous:number[][],x:number,y:number){
  const [a,b]=previous[0]||[x,y]
  if(!previous.length||a===undefined||b===undefined)return [[x,y]]
  if(tool==='line')return [[a,b],[x,y]]
  if(tool==='box')return [[a,b],[a,y],[x,y],[x,b],[a,b]]
  if(tool==='circle')return Array.from({length:65},(_,i)=>[
    Math.round((a+x+(x-a)*Math.cos(i*Math.PI/32))/2),Math.round((b+y+(y-b)*Math.sin(i*Math.PI/32))/2)])
  return [...previous,[x,y]]
}
export function hit(line:Stroke,x:number,y:number,r:number){
  return line.points.some(([a=0,b=0],i)=>{
    if(!i)return false
    const [p=0,q=0]=line.points[i-1]!,dx=a-p,dy=b-q
    const t=Math.max(0,Math.min(1,((x-p)*dx+(y-q)*dy)/(dx*dx+dy*dy||1)))
    return Math.hypot(x-p-t*dx,y-q-t*dy)<=r+line.weight/2
  })
}

export function WireNote({a,b,t}:{a:Point;b:Point;t:Thread}){
  if(!t.caption&&!t.arrow)return null
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2+Math.min(26,Math.abs(a.x-b.x)*.04)
  const theta=Math.atan2(b.y-a.y,b.x-a.x)
  const width=Math.min(240,(t.caption?.length||0)*8+18)
  const distance=(t.arrow===t.b?1:-1)*(t.caption?Math.min(width/2+12,Math.hypot(b.x-a.x,b.y-a.y)*.21):0)
  return <g>
    {t.arrow&&<polygon points="-10,-9 10,0 -10,9" stroke="#171521" strokeWidth="1.4" fill={t.color}
      transform={'translate('+(x+distance*Math.cos(theta))+' '+(y+distance*Math.sin(theta))+') rotate('+(theta*180/Math.PI+(t.arrow===t.b?0:180))+')'}/>}
    {t.caption&&<g transform={'translate('+x+' '+(y-19)+')'}>
      <rect x={-width/2} y={-12} width={width} height={24} rx={6} fill="#1b1826" stroke={t.color}/>
      <text fill="#fff" textAnchor="middle" y="5" fontSize="13">{t.caption.length>28?t.caption.slice(0,27)+'…':t.caption}</text>
    </g>}
  </g>
}
