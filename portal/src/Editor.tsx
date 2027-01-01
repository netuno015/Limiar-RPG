import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useResource } from './useResource'
import { useUser } from './auth'
import {openDice,type Preset} from './dice/api'
import { editorUrl, isId } from './paths'
import type { Character } from './database'
import * as api from './api'
import {linkedSheet,usePlayEvents,type Shared} from './CampaignPlay'
import { Bars, Pentagram, person, record, safeImage } from './UI'

type Data = Record<string, unknown>
type Adapter = {
  roll?: (preset:Preset)=>Promise<void>
  appearance: (data?: Parameters<typeof api.appearance>[1]) => ReturnType<typeof api.appearance>
  draft: Data | null
  saveDraft: (data: Data, now?: boolean) => void
  owner: string
  name: string
  campaign?: string
  hideNotes?:boolean
  exit: () => void
  ready: (data: Data) => void
  change: (data: Data) => void
  create: (data: Data) => Promise<void>
}
type EditorHost = { mountPortal: (adapter: Adapter, entry: Character | null) => void }
function clean(data: Data) {
  const { cloud, cloudVersion, campaignId, id, effectSources, ...rest } = data
  return rest
}
function sheetName(data: Data) {
  return String(record(data.identity).name || 'Agente').trim()
}
export function Editor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const campaign = params.get('campanha') || ''
  return <Connected key={id + '/' + campaign} id={id} campaign={isId(campaign) ? campaign : ''} />
}
function Connected({ id, campaign }: { id?: string; campaign: string }) {
  const user = useUser()
  const [remote,update]=useState<Character>()
  const result = useResource(
    useCallback(async () => {
      const [draft, group] = await Promise.all([
        id ? null : api.characterDraft(),
        campaign ? api.readCampaign(campaign) : null,
      ])
      const sheet=id ? group?.gm_id===user.id && !group.agents.some(a=>a.id===id&&a.user_id===user.id)
        ? await linkedSheet(campaign,id) : await api.character(id) : null
      return { sheet, draft, group }
    }, [id, campaign,user.id]),
  )
  const back = campaign ? '/campanhas/' + campaign : '/agentes'
  if (result.value === undefined) return result.fallback
  const data = remote??result.value.sheet
  if (data && data.owner_id !== user.id) return <Linked initial={data as Shared} campaign={campaign} back={back}
    name={result.value.group?.name} resource={result.value.group?.settings.resource}/>
  return <Workspace key={data?.updated_at} current={data} onRemote={update} draft={result.value.draft} campaign={campaign} back={back}
    campaignName={result.value.group?.name} resource={result.value.group?.settings.resource} />
}

function Linked({initial,campaign,back,name,resource}:{initial:Shared;campaign:string;back:string;name?:string;resource?:string}){
  const user=useUser()
  const [sheet,set]=useState(initial),[editing,edit]=useState(false),[denied,deny]=useState(false)
  const seq=useRef(0)
  const sync=useCallback(async()=>{
    const token=++seq.current
    try{
      const data=await linkedSheet(campaign,initial.id)
      if(token!==seq.current)return
      if(!data.editable||!editing||data.sharedNotes!==sheet.sharedNotes)set(data)
      if(!data.editable||data.sharedNotes!==sheet.sharedNotes)edit(false)
      deny(false)
    }catch(e){if(token===seq.current && (!editing || (e instanceof Error && ['LINK_GONE','MEMBER_REQUIRED','GM_REQUIRED'].includes(e.message)))){deny(true);edit(false)}}
  },[initial.id,sheet.sharedNotes,campaign,editing])
  usePlayEvents(editing?'':campaign,user.id,sync)
  if(denied)return <section className="card"><Link to={back}>Voltar à campanha</Link>
    <p role="alert">Ficha indisponível. Confira o vínculo ou a conexão.</p><button onClick={sync}>Tentar novamente</button></section>
  if(editing && sheet.editable)return <Workspace current={sheet} draft={null} campaign={campaign} back={back}
    campaignName={name} resource={resource} delegated key={sheet.updated_at}
    onRemote={next=>{set(next as Shared);if(!(next as Shared).editable)edit(false)}} onDenied={()=>{deny(true);edit(false)}}/>
  return <><ReadOnly sheet={sheet} back={back} edit={sheet.editable?()=>edit(true):undefined}/></>
}

function Workspace({
  current,
  campaign,
  back,
  draft,
  resource,
  campaignName,
  delegated=false,
  onRemote,onDenied,
}: {
  current: Character | null
  campaign: string
  back: string
  draft: Data | null
  resource?: string
  campaignName?: string
  delegated?: boolean
  onRemote:(next:Character)=>void
  onDenied?:()=>void
}) {
  const user = useUser(),
    navigate = useNavigate()
  const [error, fail] = useState(''),
    [syncError, setSyncError] = useState(''),
    [status, show] = useState('Carregando editor…')
  const started = useRef(false),
    flush = useRef<() => Promise<void>>(async () => {}),
    dirty = useRef(false),
    active = useRef(true)
  const latest = useRef<Data | null>(null)
  const stamp=useRef(current?.updated_at)
  const callbacks=useRef({onRemote,onDenied})
  callbacks.current={onRemote,onDenied}
  const sequence=useRef(0)
  const resync=useCallback(async()=>{
    if(!current)return
    const check=++sequence.current
    const before=stamp.current
    try{
      if (!delegated) {
        const stampOnServer = await api.characterStamp(current.id, user.id)
        if (!active.current || check !== sequence.current) return
        setSyncError('')
        if (stampOnServer === stamp.current || dirty.current || before !== stamp.current) return
      }
      const next=delegated?await linkedSheet(campaign,current.id):await api.character(current.id)
      if(!active.current||check!==sequence.current)return
      setSyncError('')
      if(delegated&&(!(next as Shared).editable||(next as Shared).sharedNotes!==(current as Shared).sharedNotes)){
        callbacks.current.onRemote(next);return
      }
      if(!dirty.current && before===stamp.current && next.updated_at!==before)callbacks.current.onRemote(next)
    }catch(e){
      if(!active.current||check!==sequence.current)return
      if(delegated&&e instanceof Error&&['GM_REQUIRED','LINK_GONE','MEMBER_REQUIRED'].includes(e.message))callbacks.current.onDenied?.()
      else setSyncError('Não foi possível conferir a última versão da ficha.')
    }
  },[current,delegated,campaign,user.id])
  usePlayEvents(current?campaign:'',user.id,resync,!!current&&!delegated)
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    const check = (e: MouseEvent) => {
      if (dirty.current && (e.target as Element)?.closest('a,nav button,.dock .tools .quiet')) {
        e.preventDefault()
        e.stopPropagation()
        void flush.current()
        show('Aguarde o salvamento antes de sair.')
      }
    }
    const timer = setTimeout(() => {
      if (!started.current) fail('O editor demorou para carregar. Recarregue a página.')
    }, 20000)
    const savePending = () => { if (dirty.current) void flush.current() }
    const background = () => { if (document.hidden) savePending() }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('visibilitychange', background)
    window.addEventListener('online', savePending)
    document.addEventListener('click', check, true)
    return () => {
      active.current = false
      clearTimeout(timer)
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('visibilitychange', background)
      window.removeEventListener('online', savePending)
      document.removeEventListener('click', check, true)
      savePending()
    }
  }, [])
  function open(element: HTMLIFrameElement) {
    if (started.current) return
    const host = (element.contentWindow as (Window & { LimiarHost?: EditorHost }) | null)?.LimiarHost
    if (!host) {
      fail('Não foi possível abrir o editor. Atualize esta página.')
      return
    }
    started.current = true
    let previous = '',
      baseline:Data={},
      version = current,
      writing = false,
      delay = 0
    let draftTimer = 0,
      draftQueue = Promise.resolve(),
      draftRevision = 0,
      unsent: Data | null = null,
      submitting = false
    function sendDraft() {
      clearTimeout(draftTimer)
      const data = unsent
      if (!data || submitting) return
      const revision = draftRevision
      unsent = null
      draftQueue = draftQueue
        .then(() => api.storeDraft(user.id, data))
        .then(() => {
          if (draftRevision !== revision) return
          dirty.current = false
          fail('')
          show('Rascunho salvo na conta')
        })
        .catch(() => {
          if (draftRevision === revision) {
            unsent = data
            show('Alterações pendentes')
            fail('O rascunho não foi salvo. Tente salvar novamente.')
          }
        })
    }
    const exit = async () => {
      if (submitting) return
      await flush.current()
      if (active.current && !dirty.current && !submitting) navigate(back)
    }
    flush.current = async () => {
      clearTimeout(delay)
      if (!version) {
        sendDraft()
        await draftQueue
        return
      }
      if (writing || !dirty.current || !latest.current) return
      writing = true
      fail('')
      try {
        while (dirty.current && version) {
          const snapshot: Data = latest.current!
          // A campanha escolhe o rótulo durante a partida, sem mudar outras mesas.
          // O editor preenche campos ausentes de fichas antigas ao abrir. Nunca
          // gravar esses padrões por cima dos valores originais de outro jogador.
          const data: Data = delegated
            ? Object.fromEntries(Object.entries(snapshot).filter(([key,value])=>
                (key!=='notes'||(current as Shared).sharedNotes) && key!=='pointsLabel' &&
                JSON.stringify(value)!==JSON.stringify(baseline[key])))
            : { ...version.data, ...snapshot }
          if(delegated && !Object.keys(data).length){
            if(snapshot===latest.current)dirty.current=false
            continue
          }
          if (resource && !delegated) data.pointsLabel = version.data.pointsLabel ?? 'PD'
          const saved:Pick<Character,'id'|'updated_at'> = delegated?await linkedSheet(campaign,version.id,{name:sheetName(snapshot),data,version:version.updated_at})
            :await api.saveCharacter(user.id, sheetName(snapshot), data, version)
          stamp.current=saved.updated_at
          version = { ...version, ...saved, data:delegated?{...version.data,...data}:data }
          baseline=snapshot
          if (snapshot === latest.current) dirty.current = false
        }
        show(delegated?'Salvo na ficha do agente':'Salvo na conta')
      } catch (e) {
        fail(api.explain(e))
        show('Alterações pendentes')
      } finally {
        writing = false
      }
    }
    const adapter: Adapter = {
      roll: campaign&&current ? async preset=>{
        // O teste deve ler a mesma versão da ficha que o jogador está vendo.
        await flush.current()
        for(let i=0;writing&&i<100;i++)await new Promise(resolve=>setTimeout(resolve,100))
        if(writing||dirty.current)throw Error('Salve as mudanças da ficha antes de rolar.')
        openDice({...preset,agent:current.id})
      }:undefined,
      hideNotes:delegated&&!(current as Shared).sharedNotes,
      appearance: data => api.appearance(user.id, data),
      draft,
      saveDraft(data, now) {
        if (submitting) return
        clearTimeout(draftTimer)
        unsent = structuredClone(data)
        ++draftRevision
        latest.current = unsent
        dirty.current = true
        fail('')
        show('Preparando rascunho…')
        if (now) sendDraft()
        else draftTimer = window.setTimeout(sendDraft, 650)
      },
      owner: user.id,
      campaign: campaignName,
      name: typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name : '',
      exit,
      ready(data) {
        previous = JSON.stringify(clean(data))
        baseline=JSON.parse(previous)
        show(delegated?'Edição autorizada pelo proprietário':'Ficha da conta')
      },
      change(data) {
        if (!previous || !current) return
        const next = JSON.stringify(clean(data))
        if (previous === next) return
        previous = next
        latest.current = JSON.parse(next)
        dirty.current = true
        show('Salvando…')
        clearTimeout(delay)
        delay = window.setTimeout(() => void flush.current(), 500)
      },
      async create(data) {
        try {
          if (!active.current || submitting) return
          sendDraft()
          submitting = true
          await draftQueue
          const result = await api.saveCharacter(user.id, sheetName(data), {
            ...clean(data), pointsLabel: resource ?? data.pointsLabel,
          })
          dirty.current = false
          unsent = null
          await api
            .storeDraft(user.id, null)
            .catch(() => fail('Agente criado. Não foi possível limpar o rascunho.'))
          if (active.current)
            navigate(campaign ? back : '/fichas/' + result.id, {
              replace: true,
              state: campaign ? { choose: result.id } : null,
            })
        } catch (e) {
          submitting = false
          throw new Error(api.explain(e))
        }
      },
    }
    try {
      if (!current) show(draft ? 'Rascunho recuperado' : 'Novo agente')
      const entry = current
        ? {
            ...current,
            data: { ...current.data, pointsLabel: resource ?? current.data.pointsLabel,
              identity: { ...record(current.data.identity), name: current.name } },
          }
        : null
      host.mountPortal(adapter, entry)
    } catch {
      fail('Não foi possível carregar esta ficha. Os dados originais foram mantidos.')
    }
  }
  return (
    <div className="workspace stack">
      <div className="row">
        <Link to={back}>← Voltar {campaign ? 'à campanha' : 'aos agentes'}</Link>
        <small aria-live="polite">{status}</small>
      </div>
      {syncError && <p role="alert">{syncError} <button onClick={resync}>Atualizar</button></p>}
      {error && (
        <div className="actions">
          <p role="alert">{error}</p>
          {dirty.current && (
            <>
              <button onClick={() => void flush.current()}>Tentar salvar</button>
              <button
                onClick={() => {
                  const link = document.createElement('a')
                  link.href = URL.createObjectURL(
                    new Blob([JSON.stringify({ version: 1, [current ? 'character' : 'draft']: latest.current })], {
                      type: 'application/json',
                    }),
                  )
                  link.download = 'alteracoes.json'
                  link.click()
                  setTimeout(() => URL.revokeObjectURL(link.href), 1500)
                }}
              >
                Exportar alterações
              </button>
              <button
                onClick={() => {
                  if (confirm('Descartar as alterações não salvas e recarregar a ficha?')) {
                    dirty.current = false
                    location.reload()
                  }
                }}
              >
                Descartar alterações
              </button>
            </>
          )}
        </div>
      )}
      <iframe
        data-os-agent={delegated?'':current?.id}
        src={editorUrl}
        title={current ? 'Ficha completa' : 'Criação de agente'}
        onLoad={(e) => open(e.currentTarget)}
      />
    </div>
  )
}

const labels: Record<string, string> = {
  AGI:'Agilidade',FOR:'Força',INT:'Intelecto',PRE:'Presença',VIG:'Vigor',sanity:'Sanidade',
  avatar:'Retrato',protection:'Proteção',resistances:'Resistências',proficiencies:'Proficiências',
  equipment:'Equipamento',pointsLabel:'Recurso da ficha',pd:'Limite por turno',attribute:'Atributo',
  modifier:'Modificador',weight:'Peso',photo:'Imagem',requirements:'Requisitos',mode:'Ativação',
  activeItems:'Itens ativos',activations:'Ativações',scene:'Cena',originUse:'Poder de origem',
  publicNotes:'Anotações públicas',affinity:'Afinidade',hpMax:'Vida máxima',damageProfile:'Resistências e vulnerabilidades',
  graphScale:'Escala',dtBonus:'Ajuste da DT',classChoices:'Escolhas de classe',trainingPlan:'Treinamento',
  bonuses:'Bônus',progression:'Progressão de classe',resourceRules:'Regras de recursos',skillFavorites:'Perícias favoritas',
  attributeAdjustments:'Ajustes de atributos',loadAdjustment:'Ajuste de carga',loadPenalty:'Penalidade de carga',
  hp:'Vida',determination:'Determinação',current:'Atual',max:'Máximo',conditions:'Condições',spent:'Gasto por turno',
  turn:'Turno',effects:'Efeitos',cost:'Custo',quantity:'Quantidade',damage:'Dano',type:'Tipo',category:'Categoria',
  attributes: 'Atributos',
  defense: 'Defesa',
  inventory: 'Inventário',
  attacks: 'Armas',
  combatAttacks: 'Ataques',
  progress: 'Progressão',
  skills: 'Perícias',
  description: 'História',
  personality: 'Personalidade',
  notes: 'Anotações compartilhadas',
  appearance: 'Aparência',
  rituals: 'Rituais',
  abilities: 'Habilidades',
  text: 'Proteções',
  combat: 'Combate',
  identity: 'Identidade',
  name: 'Nome',
  training: 'Treino',
  others: 'Outros',
  origin: 'Origem',
  class: 'Classe',
  age: 'Idade',
  player: 'Jogador',
  resources: 'Recursos',
  level: 'Nível',
  nex: 'NEX',
}
function Fields({ v, depth = 0 }: { v: unknown; depth?: number }) {
  if (depth > 12) return <span>…</span>
  if (v == null || v === '') return <>—</>
  if (typeof v === 'boolean') return <>{v ? 'Sim' : 'Não'}</>
  if (typeof v !== 'object') return safeImage(v) ? <img width="90" alt="" src={String(v)} /> : <span>{String(v)}</span>
  if(!Object.keys(v).length)return <small>Nenhum registro.</small>
  return (
    <dl>
      {Object.entries(v).map(([key, item]) => (
        <div key={key}>
          <dt>{Array.isArray(v)?'Nº '+(Number(key)+1):Object.hasOwn(labels, key) ? labels[key] : key}</dt>
          <dd>
            <Fields v={item} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  )
}
function ReadOnly({ sheet, back,edit }: { sheet: Character; back: string;edit?:()=>void }) {
  const a = person(sheet)
  const first=['attributes','skills','inventory','abilities','rituals','publicNotes','notes','combat','combatAttacks','attacks','resources','progress']
  const keys=[...first.filter(k=>Object.hasOwn(sheet.data,k)),...Object.keys(sheet.data).filter(k=>!first.includes(k))]
  return (
    <section className="stack">
      <Link to={back}>← Voltar</Link>
      <p className="overline">Ficha vinculada · Somente leitura</p>
      {edit && <button className="primary" onClick={edit}>Editar ficha</button>}
      <div className="card split">
        <div className="stack">
          {a.avatar && <img width={96} alt="" src={a.avatar} />}
          <h1>{a.name}</h1>
          <p>
            {a.job} · {a.origin} · Nível {a.level} · NEX {a.nex}%
          </p>
          <Bars agent={a} />
        </div>
        <Pentagram values={a.attributes} />
      </div>
      {keys.map(key => (
        <details key={key} className="card readonly">
          <summary>{Object.hasOwn(labels, key) ? labels[key] : key}</summary>
          <Fields v={sheet.data[key]} />
        </details>
      ))}
    </section>
  )
}
