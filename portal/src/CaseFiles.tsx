import {useState} from 'react'
import {kinds,type Board,type Clue,type Save} from './muralApi'
import {Icon} from './UI'

export const stamps:Record<string,string>={suspect:'Suspeito',verified:'Confirmado',urgent:'Urgente',classified:'Sigiloso'}
const date=(value:string)=>value.split('-').reverse().join('/')
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR')
function folders(clues:Clue[]){
  return [...new Set(clues.flatMap(c=>c.dossier?[c.dossier]:[]))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
}

export function CaseIndex({clues,go}:{clues:Clue[];go:(id:string)=>void}){
  const [search,find]=useState(''),[folder,open]=useState(''),[kind,filter]=useState(''),[timeline,show]=useState(false)
  const needle=normalize(search.trim())
  const matches=clues.filter(c=>(!kind||c.kind===kind)&&(!folder||c.dossier===folder)&&
    (!needle||normalize([c.title,c.body,c.tag,c.dossier,c.stamp&&stamps[c.stamp],c.day&&date(c.day)].join(' ')).includes(needle)))
  if(timeline)matches.sort((a,b)=>(a.day||'z').localeCompare(b.day||'z'))
  return <div className="case-index">
    <input type="search" aria-label="Pesquisar pistas" placeholder="Título, texto, etiqueta ou carimbo" maxLength={120} value={search} onChange={e=>find(e.target.value)}/>
    <div className="studio-pair">
      <select aria-label="Filtrar por categoria" value={kind} onChange={e=>filter(e.target.value)}>
        <option value="">Categorias</option>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select>
      <select aria-label="Filtrar por dossiê" value={folder} onChange={e=>open(e.target.value)}>
        <option value="">Dossiês</option>{folders(clues).map(f=><option key={f}>{f}</option>)}
      </select>
    </div>
    <button aria-pressed={timeline} onClick={()=>show(v=>!v)}>Linha do tempo</button>
    <small role="status">{matches.length} de {clues.length} pistas</small>
    <div className={timeline?'case-timeline':'case-folders'}>
      {(timeline?[null]:[...folders(matches),null]).map(f=>{
        const entries=timeline?matches:matches.filter(c=>(c.dossier||null)===f)
        if(!entries.length)return null
        const rows=entries.map(c=><button key={c.id} className="mural-row" onClick={()=>go(c.id)}>
          <span>{timeline&&<small>{c.day?date(c.day):'Sem data'}</small>}{c.title}{c.tag&&<span className="studio-tag">{c.tag}</span>}</span>
          <Icon name="arrow"/>
        </button>)
        return f?<details key={f} open><summary>{f} · {entries.length}</summary>{rows}</details>:rows
      })}
    </div>
  </div>
}

export function CaseRecord({clue:c,board,save,busy}:{clue:Clue;board:Board;save:Save;busy:boolean}){
  if(!board.master)return c.day||c.dossier||c.stamp?<small>{[c.dossier,c.day&&date(c.day),c.stamp&&stamps[c.stamp]].filter(Boolean).join(' · ')}</small>:null
  const loose=c.image?.free
  return <details className="studio-fold">
    <summary>Dossiê, data e cartão</summary>
    <form onSubmit={e=>{
      e.preventDefault()
      const f=new FormData(e.currentTarget)
      void save('record',{id:c.id,dossier:f.get('folder'),day:f.get('day')||null,stamp:f.get('stamp')||null,
        aged:f.has('age'),scale:Number(f.get('scale')||c.scale||100),angle:f.get('turn')?Number(f.get('turn')):c.fixed||loose?c.angle:null})
    }}>
      <label>Dossiê<input list="case-folders" name="folder" maxLength={60} defaultValue={c.dossier||''} placeholder="Criar ou escolher pasta"/></label>
      <datalist id="case-folders">{folders(board.clues).map(f=><option key={f} value={f}/>)}</datalist>
      <label>Data do acontecimento<input name="day" type="date" min="0001-01-01" max="9999-12-31" defaultValue={c.day||''}/></label>
      <label>Carimbo<select name="stamp" defaultValue={c.stamp||''}><option value="">Sem carimbo</option>
        {Object.entries(stamps).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      {c.kind==='document'&&<label className="mural-check"><input name="age" type="checkbox" defaultChecked={c.aged}/>Envelhecer documento</label>}
      {!loose&&<div className="studio-pair">
        <label>Escala (%)<input type="number" name="scale" min={45} max={250} required disabled={!!c.fixed} defaultValue={c.scale||100}/></label>
        <label>Ângulo (°)<input type="number" name="turn" min={-180} max={180} placeholder="Auto" disabled={!!c.fixed} defaultValue={c.angle??''}/></label>
      </div>}
      <small>O dossiê e a data acompanham a visibilidade da pista. O carimbo é decorativo.</small>
      <button className="primary" disabled={busy}>Salvar cartão</button>
    </form>
  </details>
}
