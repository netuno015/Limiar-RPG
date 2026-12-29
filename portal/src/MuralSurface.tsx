import {useState} from 'react'
import {Modal} from './UI'
import {changeSurface,listing,message,type Surface,type SurfaceModel} from './muralApi'
import './muralSurface.css'

const models={
  normal:{name:'Normal',detail:'Fundo escuro com grade de pontos.'},
  cork:{name:'Cortiça',detail:'Papéis, alfinetes e fios vermelhos.'},
  chalk:{name:'Quadro Negro',detail:'Lousa com giz e traços coloridos.'},
} satisfies Record<SurfaceModel,{name:string;detail:string}>

// A amostra e a capa usam o material do mural sem requisitar anexos privados.
export function SurfaceSample({model,number}:{model:SurfaceModel;number?:number}){
  const label=number && <span>CASO {String(number).padStart(2,'0')}</span>
  if(model==='normal'&&number)return <span className="mural-print"><i/><i/><i/>{label}</span>
  return <span className="board-sample" data-surface={model}>
    <svg aria-hidden="true" viewBox="0 0 280 148" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g className="sample-strings" strokeWidth="2.3">
        <path d="M52 60 Q99 29 147 39 L229 82"/>
        <path d="M52 60 Q132 125 229 82"/>
      </g>
      <g transform="rotate(-9 54 77)">
        <rect className="sample-page" x="23" y="43" width="64" height="77" rx="1"/>
        <path stroke="currentColor" strokeWidth="3.8" d="M33 58h23"/>
        <path stroke="currentColor" opacity=".65" strokeWidth="1.6" d="M33 69h42m-42 6h39m-39 6h24m-24 10h42m-42 6h28m-28 6h37"/>
        <path stroke="#da5659" d="M31 80q14-9 31-3q7 10-29 7l-3-2"/>
        <circle className="sample-tack" cx="54" cy="44" r="4"/>
      </g>
      <g transform="rotate(6 143 67)">
        <rect x="105" y="23" width="79" height="90" rx="1" fill="#f4f0e7"/>
        <rect x="111" y="29" width="67" height="63" fill="#7d8b9d"/>
        <circle cx="154" cy="48" r="11" fill="#e4daba"/>
        <path fill="#4b5466" d="M111 58l8-3 20 9 24-10 15 7v31h-67Z"/>
        <path fill="#242937" d="M111 68q20-6 41 8l26-9v25h-67Z"/>
        <path fill="#101522" d="M111 83l3-8 6 6 4-22 5 15 3-26 7 34 22-3 6-19 5 14 6-5v23h-67Z"/>
        <path stroke="#625e6a" strokeWidth="1.3" d="M125 104l7-5-2 6 7-3 3 2 6-4m5 4 11-3"/>
        <circle className="sample-tack" cx="143" cy="25" r="4.5"/>
      </g>
      <g transform="rotate(-5 228 95)">
        <rect className="sample-note" x="198" y="65" width="60" height="54"/>
        <text x="228" y="97" textAnchor="middle" fill="currentColor" fontFamily="Caveat, cursive" fontSize="20" fontWeight="700">23h40</text>
        <path stroke="currentColor" d="M207 104q20-5 39-2m-33 5 23-2"/>
        <circle className="sample-tack" cx="228" cy="67" r="4"/>
      </g>
    </svg>
    {label}
  </span>
}

type Props={campaign:string;surface:Surface;disabled:boolean;update:(value:Surface)=>void}
export function SurfaceButton(props:Props){
  const [open,toggle]=useState(false)
  return <>
    <button aria-label="Aparência do mural" className="surface-open" disabled={props.disabled} aria-haspopup="dialog" onClick={()=>toggle(true)}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="15" rx="2"/><path d="M3 13l5-4 6 6 4-3 3 3"/><circle cx="15.5" cy="8.5" r="1.3"/>
      </svg>
      Aparência
    </button>
    {open&&<Picker {...props} close={()=>toggle(false)}/>}
  </>
}

function Picker({campaign,surface,update,close}:Props & {close:()=>void}){
  const [initial]=useState(surface)
  const [choice,choose]=useState(initial.model)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const stale=initial.revision!==surface.revision
  async function apply(){
    if(stale||busy||choice===initial.model)return
    wait(true);fail('')
    try{
      const result=await changeSurface(campaign,choice,initial.revision)
      update(result)
      close()
    }catch(e){
      fail(message(e))
      if(e instanceof Error&&e.message==='mural_surface_conflict'){
        try{update((await listing(campaign)).surface)}catch{fail('Reabra o mural para consultar a aparência atual.')}
      }
    }finally{wait(false)}
  }
  return <Modal wide title="Aparência do mural" close={()=>{if(!busy)close()}}>
    <div className="surface-picker">
      <p>Escolha o fundo de todos os murais desta campanha. As pistas e os fios ficam no lugar.</p>
      <fieldset disabled={busy||stale} aria-label="Modelo do quadro">
        {(Object.keys(models) as SurfaceModel[]).map(model=>
          <label key={model}>
            <input type="radio" name="surface" aria-label={models[model].name} value={model}
              checked={choice===model} onChange={()=>choose(model)}/>
            <SurfaceSample model={model}/>
            <strong>{models[model].name}</strong>
            <small>{models[model].detail}</small>
          </label>
        )}
      </fieldset>
      <div className="surface-apply">
        <span aria-live="polite">Em uso · <b>{models[surface.model].name}</b></span>
        <button disabled={busy} onClick={close}>{stale?'Fechar':'Cancelar'}</button>
        <button className="primary" disabled={stale||busy||choice===initial.model} onClick={apply}>
          {busy?'Aplicando…':'Aplicar à campanha'}
        </button>
      </div>
      {(stale||error)&&<p role="alert">{stale?'Outra sessão alterou a aparência. Reabra o seletor para escolher novamente.':error}</p>}
    </div>
  </Modal>
}
