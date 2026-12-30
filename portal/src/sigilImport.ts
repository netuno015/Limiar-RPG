// O mural não publica nem insere o SVG importado na página. O arquivo é
// decodificado localmente e vira apenas pequenos segmentos de uma cor.
const invalid=()=>new Error('Use PNG, WebP ou SVG simples de até 1 MB, sem animações ou referências externas.')
const tags=new Set(['svg','g','path','rect','ellipse','circle','line','polyline','polygon','title','desc'])
const attributes=new Set(('xmlns version viewBox width height preserveAspectRatio fill fill-opacity fill-rule stroke '+
  'stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity opacity transform d x y x1 y1 x2 y2 rx ry cx cy r points id').split(' '))

async function simpleSvg(file:File){
  const source=await file.text()
  if(/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)|url\s*\(/i.test(source))throw invalid()
  const doc=new DOMParser().parseFromString(source,'image/svg+xml')
  const root=doc.documentElement
  if(root.localName!=='svg'||doc.getElementsByTagName('*').length>2000)throw invalid()
  for(const el of doc.querySelectorAll('*')){
    if(!tags.has(el.localName)||el.namespaceURI!=='http://www.w3.org/2000/svg')throw invalid()
    for(const attr of el.attributes){
      if(!attributes.has(attr.name)||/[\\]|\/\*/.test(attr.value))throw invalid()
      if(['fill','stroke'].includes(attr.name)&&!/^([a-z]+|#[0-9a-f]{3,8}|rgba?\([0-9., %]+\))$/i.test(attr.value))throw invalid()
    }
  }
  const view=root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
  const w=view?.[2]??parseFloat(root.getAttribute('width')||'300')
  const h=view?.[3]??parseFloat(root.getAttribute('height')||'150')
  if(!(w>0&&h>0&&w<=1e6&&h<=1e6))throw invalid()
  if(!view)root.setAttribute('viewBox',`0 0 ${w} ${h}`)
  root.setAttribute('width',String(Math.max(1,Math.round(960*w/Math.max(w,h)))))
  root.setAttribute('height',String(Math.max(1,Math.round(960*h/Math.max(w,h)))))
  return new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'})
}

async function raster(file:File){
  const head=new DataView(await file.slice(0,32).arrayBuffer())
  let width=0,height=0
  if(file.type==='image/png'&&head.getUint32(0)===0x89504e47&&head.getUint32(4)===0x0d0a1a0a){
    width=head.getUint32(16);height=head.getUint32(20)
  }else if(file.type==='image/webp'&&head.getUint32(0)===0x52494646&&head.getUint32(8)===0x57454250){
    switch(head.getUint32(12)){
      case 0x56503820:width=head.getUint16(26,true)&16383;height=head.getUint16(28,true)&16383;break
      case 0x5650384c:width=1+(head.getUint16(21,true)&16383);height=1+((head.getUint32(21,true)>>>14)&16383);break
      case 0x56503858:
        if(head.getUint8(20)&2)throw invalid()
        width=1+(head.getUint32(24,true)&0xffffff);height=1+head.getUint16(27,true)+65536*head.getUint8(29)
    }
  }
  if(!width||!height||width*height>16000000||Math.max(width,height)>8192)throw invalid()
  return file
}

export async function importSigil(file:File){
  if(file.size>1048576||file.size<32)throw invalid()
  const blob=await (file.type==='image/svg+xml'?simpleSvg(file):raster(file))
  const img=new Image(),url=URL.createObjectURL(blob)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=320
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  try{
    img.src=url
    await img.decode()
    const {naturalWidth:w,naturalHeight:h}=img
    const scale=300/Math.max(w,h)
    ctx.drawImage(img,(320-w*scale)/2,(320-h*scale)/2,w*scale,h*scale)
  }catch{throw invalid()}finally{URL.revokeObjectURL(url)}
  const pixels=ctx.getImageData(0,0,320,320).data
  // Detecta fundo uniforme claro ou escuro pelas bordas da imagem.
  const width=Math.round(300*img.naturalWidth/Math.max(img.naturalWidth,img.naturalHeight))
  const height=Math.round(300*img.naturalHeight/Math.max(img.naturalWidth,img.naturalHeight))
  const luminance=(i:number)=>(pixels[i]!*3+pixels[i+1]!*6+pixels[i+2]!)/10
  const corners=[-1,1].flatMap(x=>[-1,1].map(y=>4*(Math.floor(160+x*(width/2-2))+320*Math.floor(160+y*(height/2-2)))))
  const background=corners.every(i=>pixels[i+3]!>220)?corners.reduce((n,i)=>n+luminance(i),0)/4:null
  const dots:number[]=[]
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]!>=90&&(background===null||Math.abs(luminance(i)-background)>48))dots.push(i/4)
  if(dots.length<100)throw new Error('Não há traços suficientes. Use uma imagem nítida com fundo transparente ou contrastante.')
  // Cem faixas de igual quantidade de tinta, inclusive em formas recortadas.
  const result=Array.from({length:100},(_,j)=>{
    let path=''
    const stop=Math.floor((j+1)*dots.length/100)
    for(let i=Math.floor(j*dots.length/100);i<stop;){
      const first=dots[i++]!,y=Math.floor(first/320)
      while(i<stop&&dots[i]===dots[i-1]!+1&&Math.floor(dots[i]!/320)===y)i++
      path+='M'+first%320+' '+y+'h'+(dots[i-1]!-first+1)
    }
    return path
  })
  if(result.some(p=>p.length>3000)||JSON.stringify(result).length>119800)throw new Error('Desenho muito complexo. Reduza os detalhes e importe novamente.')
  return result
}
