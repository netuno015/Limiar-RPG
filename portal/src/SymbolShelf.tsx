import {useEffect,useState,type FormEvent} from 'react'
import {readGlyphs,type Board,type Save,type Scope,type Point} from './muralApi'
import {Modal} from './UI'
import {GlyphArt} from './SigilLayer'
import {defaults,elements,glyphName,modes,pieces,visibleArt,type Config,type Glyph,type Library,type Sigil} from './sigilModel'
import {importSigil} from './sigilImport'

type Props={board:Board;scope:Scope;save:Save;busy:boolean;at:()=>Point|undefined;error:string}
const toggle=(list:string[],id:string)=>list.includes(id)?list.filter(x=>x!==id):[...list,id]
const glyphs=Object.keys(elements) as Glyph[]
const modeKeys=Object.keys(modes) as Config['mode'][]

export function SymbolShelf(props:Props){
  const {board,busy,save}=props
  const [editing,edit]=useState<'new'|Sigil>()
  const items=board.sigils||[]
  return <div className="sigil-shelf">
    <button className="primary" disabled={busy||items.length>=16} onClick={()=>edit('new')}>+ Novo símbolo</button>
    <small>{items.length} de 16 · {board.published?'O público escolhido acompanha as alterações.':'Só o mestre vê este rascunho.'}</small>
    {items.map((s,i)=>{
      const cfg=s.config!
      const act=(op:string)=>void save('sigil',{op,id:s.id,revision:s.revision})
      return <article className="sigil-card" key={s.id}>
        <div>
          <GlyphArt lines={s.art} style={{...s,effects:false,opacity:100}} animate={false}/>
          <span><b>{i+1} · {glyphName(cfg.element)}</b><small>{modes[cfg.mode]}{s.paused?' · Pausado':''}</small></span>
          <strong>{s.percent}%</strong>
        </div>
        <progress value={s.percent} max="100" aria-label="Revelação"/>
        <small>{cfg.recipients.length?'Individual · '+cfg.recipients.length:'Coletivo'}{cfg.secret?' · Identidade secreta':''}{cfg.locked?' · Fixo':''}</small>
        <div className="sigil-commands">
          <button disabled={busy} onClick={()=>edit(s)}>Editar</button>
          <button disabled={busy} onClick={()=>act(s.paused?'resume':'pause')}>{s.paused?'Retomar':'Pausar'}</button>
          <button disabled={busy||!s.percent} onClick={()=>act('rewind')}>Voltar 25%</button>
          <button disabled={busy} onClick={()=>act('reset')}>Zerar e pausar</button>
          {cfg.mode==='event'&&cfg.trigger==='cue'&&<button className="primary" disabled={busy||s.paused||s.percent===100}
            onClick={()=>act('cue')}>Disparar evento · +{cfg.step}%</button>}
          <button className="sigil-remove" disabled={busy} onClick={()=>{if(confirm('Remover este símbolo e seu progresso do mural?'))act('remove')}}>Excluir símbolo</button>
        </div>
      </article>
    })}
    {editing&&<Editor {...props} initial={editing==='new'?undefined:editing} close={()=>edit(undefined)}/>}
  </div>
}

function Editor({board,scope,save,busy,at,error,initial,close}:Props&{initial?:Sigil;close:()=>void}){
  const [library,load]=useState<Library>(),[retry,again]=useState(0),[failed,fail]=useState(false)
  const [cfg,set]=useState<Config>(()=>{
    if(initial?.config)return initial.config
    const first=board.clues.find(c=>c.visibility!=='archived')
    const place=at()||{x:first?first.x+290:0,y:first?first.y+90:0}
    return {...defaults,x:Math.round(place.x),y:Math.round(place.y)}
  })
  const [custom,upload]=useState(initial?.fine?initial.art:undefined)
  const [personal,limit]=useState(!!cfg.recipients.length),[pct,change]=useState(initial?.percent??0)
  const [seek,adjust]=useState(false),[reading,read]=useState(false),[warning,warn]=useState('')
  const [complete,peek]=useState(!initial),[attempt,sent]=useState(false)
  useEffect(()=>{
    const controller=new AbortController()
    fail(false)
    void readGlyphs(scope.p_campaign,controller.signal).then(load).catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>controller.abort()
  },[scope.p_campaign,retry])
  const alter=(fields:Partial<Config>)=>set(old=>({...old,...fields}))
  const clues=board.clues.filter(c=>c.visibility!=='archived')
  const links=clues.filter(c=>cfg.links.includes(c.id))
  const audience=cfg.recipients.filter(id=>board.players.some(p=>p.id===id))
  const art=cfg.element==='custom'?custom:library?.[cfg.element]
  const evidence=cfg.mode==='evidence'
  const current=board.sigils?.find(s=>s.id===initial?.id)
  const earned=links.filter(c=>['individual','revealed'].includes(c.visibility)).length
  const percent=evidence?(initial?.paused&&initial.config?.mode==='evidence'?initial.percent:Math.floor(100*earned/(links.length||1))):
    cfg.mode==='time'&&!seek&&initial?.config?.mode==='time'?current?.percent??pct:pct
  const stale=!!initial&&initial.revision!==current?.revision
  const invalidAudience=personal&&(!audience.length||audience.length!==cfg.recipients.length)
  const ok=art&&!busy&&!reading&&!stale&&!invalidAudience&&(!evidence||links.length>0)
  function progress(value:number){change(Math.min(100,Math.max(0,Math.round(value))));adjust(true);peek(false)}
  function fragment(n:number){
    const selected=cfg.pieces.slice(0,Math.ceil(percent/10))
    const next=selected.includes(n)?selected.filter(i=>i!==n):[...selected,n]
    alter({pieces:[...next,...pieces.filter(i=>!next.includes(i))]})
    progress(next.length*10)
  }
  async function submit(e:FormEvent){
    e.preventDefault()
    if(!ok)return
    sent(true)
    const config={...cfg,links:links.map(c=>c.id),recipients:personal?audience:[]}
    if(await save('sigil',{op:initial?'edit':'create',id:initial?.id,revision:initial?.revision,config,seek,percent,
      art:config.element==='custom'?custom:undefined}))close()
  }
  async function addFile(file:File){
    read(true);warn('')
    try{
      const paths=await importSigil(file)
      upload(paths);alter({element:'custom',color:'#e4dff5'});peek(true)
    }catch(e){warn(e instanceof Error?e.message:'Falha ao ler o desenho.')}
    finally{read(false)}
  }
  const preview:Sigil={...cfg,config:cfg,id:'preview',art:art||[],percent:complete?100:percent,fine:cfg.element==='custom'}
  const number=(k:'x'|'y'|'size'|'angle'|'duration'|'step',label:string,min:number,max:number)=>
    <label>{label}<input type="number" required min={min} max={max} value={Number.isFinite(cfg[k])?cfg[k]:''}
      disabled={cfg.locked&&(k==='x'||k==='y')} onChange={e=>alter({[k]:e.target.valueAsNumber})}/></label>
  const range=(k:'glow'|'opacity'|'speed',label:string,min=0,max=100)=>
    <label>{label} · {cfg[k]}%<input type="range" min={min} max={max} value={cfg[k]} onChange={e=>alter({[k]:e.target.valueAsNumber})}/></label>
  const check=(k:'locked'|'secret'|'effects',label:string)=>
    <label className="mural-check"><input type="checkbox" checked={cfg[k]} onChange={e=>alter({[k]:e.target.checked})}/>{label}</label>
  return <Modal wide title={initial?'Editar símbolo':'Novo símbolo'} close={()=>{if(!busy)close()}}>
    <form className="sigil-editor" onSubmit={submit}>
      <section className="sigil-preview">
        <div className="sigil-sheet">
          <small>{complete?'Desenho completo · só o mestre':'Prévia do mestre'}</small>
          <div style={{transform:`rotate(${cfg.angle||0}deg)`}}><GlyphArt style={preview} lines={visibleArt(preview)}/></div>
          <b>{glyphName(cfg.element)}{complete?'':' · '+preview.percent+'%'}</b>
        </div>
        <button type="button" aria-pressed={complete} onClick={()=>peek(!complete)}>{complete?'Ver progresso atual':'Ver desenho completo'}</button>
        <div className="sigil-progress">
          <label>Revelação<input aria-label="Revelação" type="range" min="0" max="100" value={percent} disabled={evidence}
            onChange={e=>progress(e.target.valueAsNumber)}/></label>
          <label>%<input aria-label="Porcentagem de revelação" type="number" min="0" max="100" value={percent} disabled={evidence}
            onChange={e=>progress(Number(e.target.value))}/></label>
        </div>
        {check('secret','Identidade secreta até 100%')}
        <small>{cfg.secret?'O público vê só os traços liberados, em tom neutro até a conclusão.':'A cor e os efeitos podem identificar o elemento desde o primeiro traço.'} Voltar no progresso não apaga o que já foi visto.</small>
      </section>
      <div className="sigil-settings">
        <section>
          <h3>Elemento</h3>
          {failed?<button type="button" onClick={()=>again(v=>v+1)}>Recarregar biblioteca</button>:!library?<small role="status">Abrindo biblioteca…</small>:
          <div className="sigil-picker">{glyphs.map(key=>
            <button key={key} type="button" aria-pressed={cfg.element===key} onClick={()=>alter({element:key,color:elements[key][1]})}>
              <GlyphArt lines={library[key]} animate={false} style={{...defaults,fine:false,color:elements[key][1]}}/>
              {elements[key][0]}
            </button>)}</div>}
          <label>Importar desenho<input type="file" accept="image/png,image/svg+xml,image/webp" disabled={reading}
            onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void addFile(file)}}/></label>
          <small>PNG, WebP ou SVG simples de até 1 MB. O desenho vira uma silhueta de uma cor. Prefira fundo transparente.</small>
          {custom&&<button type="button" aria-pressed={cfg.element==='custom'} onClick={()=>alter({element:'custom'})}>Usar desenho importado</button>}
          {warning&&<small role="alert">{warning}</small>}
        </section>
        <section>
          <label>Modo de revelação<select value={cfg.mode} onChange={e=>{
            const mode=e.target.value as Config['mode']
            alter({mode,pieces:mode==='fragments'?cfg.pieces:pieces})
            if(mode==='time'||mode==='event')progress(0)
          }}>
            {modeKeys.map(k=><option value={k} key={k}>{modes[k]}</option>)}
          </select></label>
          {cfg.mode==='time'&&<>
            {number('duration','Tempo de 0 a 100% em segundos',3,86400)}
            <small>O relógio começa ao salvar e continua mesmo com o mural fechado.</small>
          </>}
          {evidence&&<small>Vincule as pistas abaixo. Cada uma vale uma parte igual. Só contam as que cada jogador pode consultar. Retomar recalcula as pistas atuais.</small>}
          {cfg.mode==='event'&&<>
            <label>Acontecimento<select value={cfg.trigger} onChange={e=>alter({trigger:e.target.value as Config['trigger']})}>
              <option value="cue">Disparo pelo mestre</option>
              <option value="present">Apresentação do mural</option>
              <option value="spotlight">Destaque de uma pista pública</option>
            </select></label>
            {cfg.trigger==='spotlight'&&<small>Conta ao apresentar uma pista revelada a todos, sem senha ou censura. Vincule pistas para limitar o disparo.</small>}
            {number('step','Avanço por evento (%)',1,100)}
          </>}
          {cfg.mode==='fragments'&&<>
            <small>Cada fragmento corresponde a 10%. Selecione na ordem de revelação desejada.</small>
            <div className="sigil-picker sigil-parts">{pieces.map(n=>
              <button type="button" key={n} aria-pressed={cfg.pieces.indexOf(n)*10<percent} onClick={()=>fragment(n)}>
                <GlyphArt lines={art?.slice(n*10,n*10+10)||[]} animate={false} style={{...preview,effects:false,opacity:100}}/>
                {n+1}
              </button>)}</div>
          </>}
          <details className="studio-fold" open={evidence||undefined}>
            <summary>Pistas vinculadas · {links.length}</summary>
            {clues.length===0&&<small>Adicione pistas ao mural para vinculá-las.</small>}
            {clues.map(c=><label className="mural-check" key={c.id}>
              <input type="checkbox" checked={cfg.links.includes(c.id)} onChange={()=>alter({links:toggle(cfg.links,c.id)})}/>{c.title}
            </label>)}
            {links.length!==cfg.links.length&&<small>Pistas arquivadas ou excluídas serão desvinculadas ao salvar.</small>}
          </details>
        </section>
        <section>
          <h3>Aparência e posição</h3>
          <div className="sigil-fields">
            {number('size','Tamanho (px)',48,2000)}{number('angle','Rotação (°)',-360,360)}
            {number('x','Centro X',-1000000,1000000)}{number('y','Centro Y',-1000000,1000000)}
            <label>Cor<input type="color" value={cfg.color} onChange={e=>alter({color:e.target.value})}/></label>
            {range('glow','Brilho')}{range('opacity','Opacidade')}{range('speed','Velocidade',25,400)}
          </div>
          {cfg.element!=='custom'&&check('effects','Efeitos do elemento')}{check('locked','Bloquear movimentação')}
        </section>
        <section>
          <h3>Visibilidade</h3>
          <label className="mural-check"><input type="checkbox" checked={personal} onChange={e=>limit(e.target.checked)}/>Somente jogadores selecionados</label>
          {personal&&<div className="case-audience">
            {board.players.map(p=><label className="mural-check" key={p.id}>
              <input type="checkbox" checked={cfg.recipients.includes(p.id)} onChange={()=>alter({recipients:toggle(cfg.recipients,p.id)})}/>{p.name} · {p.id.slice(0,6)}
            </label>)}
            {!audience.length&&<small>Selecione pelo menos um jogador da campanha.</small>}
            {audience.length!==cfg.recipients.length&&<button type="button" onClick={()=>alter({recipients:audience})}>Retirar destinatários que saíram</button>}
          </div>}
          <small>{!board.published?'O mural está em rascunho.':personal?'Apenas os selecionados e o mestre verão o símbolo.':'Todos com acesso ao mural verão o símbolo.'}</small>
        </section>
      </div>
      <footer>
        {stale?<small role="alert">O símbolo mudou em outra sessão. Reabra para revisar.</small>:attempt&&error&&<small role="alert">{error}</small>}
        <button type="button" disabled={busy} onClick={close}>Cancelar</button>
        <button type="submit" className="primary" disabled={!ok}>Salvar símbolo</button>
      </footer>
    </form>
  </Modal>
}
