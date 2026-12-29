import { supabase } from './supabase'
import { isId } from './paths'
import { defaults, type Action, type CampaignDoc } from './database'
import type { Acceptance, Campaign, Character, Invite, Preview } from './database'

type Appearance = { version: number; library: Record<string, unknown> }
export async function appearance(owner: string, update?: Appearance): Promise<Appearance> {
  const table = () => supabase().from('appearance_libraries')
  const read = async () => {
    const { data, error } = await table().select('library,version').eq('owner_id', owner).maybeSingle()
    if (error) throw new Error('Não foi possível recuperar os temas da conta.')
    return data ?? { version: 0, library: { default: null, characters: {}, saved: [] } }
  }
  if (!update) return read()
  const { version, library } = update
  // A primeira gravação compete pela chave primária. As seguintes exigem a versão lida.
  const write = version === 0 ? table().insert({ owner_id: owner, library })
    : table().update({ version: version + 1, library }).eq('owner_id', owner).eq('version', version)
  const { data, error } = await write.select('version').maybeSingle()
  if (error && error.code !== '23505') {
    if (!navigator.onLine || error.message.includes('Failed to fetch')) throw new TypeError('Sem conexão.')
    throw new Error('Não foi possível salvar os temas. Confira a conexão e o tamanho da biblioteca.')
  }
  if (!data) throw Object.assign(new Error('Conflito de versões'), { data: { current: await read() } })
  return { version: data.version, library }
}

const messages: Record<string, string> = {
  EDIT_DENIED: 'O proprietário não autorizou a edição desta ficha ou revogou a permissão.',
  LINK_GONE: 'Confira se o agente ainda está vinculado e aprovado nesta campanha.',
  PLAY_CONFLICT: 'Os turnos mudaram em outra janela. Atualize o combate antes de continuar.',
  PLAYER_LIMIT: 'Esta campanha já atingiu o limite de jogadores.',
  AGENT_LIMIT: 'Você atingiu o limite de agentes nesta campanha. Desvincule um agente para abrir uma vaga.',
  INCOMPATIBLE: 'O NEX do agente supera o máximo permitido para entrada.',
  LIMIT_CONFLICT: 'O novo limite é menor que o número de jogadores ou de agentes vinculados e pendentes.',
  BAD_SETTINGS: 'Revise as configurações, os limites e as imagens da campanha.',
  REQUEST_GONE: 'Esta solicitação já foi atendida. Atualize a página.',
  CONFLICT: 'A ficha mudou em outro dispositivo. Exporte suas alterações e recarregue antes de continuar.',
  SIZE: 'A ficha excedeu o limite da conta. Reduza as imagens e tente novamente.',
  INVITE_UNAVAILABLE: 'Este convite é inválido, expirou ou foi revogado. Peça outro link ao mestre.',
  GM_REQUIRED: 'Apenas o mestre desta campanha pode fazer isso.',
  MEMBER_REQUIRED: 'Você não faz parte desta campanha.',
  CANNOT_REMOVE_GM: 'O mestre não pode ser removido.',
  CHARACTER_UNAVAILABLE: 'Selecione uma ficha da sua conta.',
  LOCAL_CHANGED: 'Essa ficha já foi copiada. Reabra a seleção e escolha a cópia da conta.',
  LOCAL_ACCESS: 'Não foi possível ler as fichas locais. Confira se o navegador permite armazenamento neste site.',
  LOCAL_STALE: 'A ficha local mudou. Reabra a importação para conferir a versão mais recente.',
  LOCAL_SESSION: 'Há uma mesa vinculada a esta ficha local. Desvincule a mesa antes de remover a cópia.',
  VERIFY_COPY: 'Não foi possível confirmar uma cópia idêntica na conta. A ficha local foi mantida.',
  DELETE_CONFLICT: 'A ficha mudou ou não está mais disponível. Atualize a lista antes de tentar novamente.',
  AUTH_REQUIRED: 'Entre novamente para continuar.',
}

export function explain(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    if (Object.hasOwn(messages, error.message)) return messages[error.message]!
  }
  return 'Não foi possível concluir a operação. Confira sua conexão e tente novamente.'
}
function first<T>(rows: T[] | null, reason: string): T {
  if (!rows?.[0]) throw new Error(reason)
  return rows[0]
}

export async function campaigns(id: string | null = null): Promise<Campaign[]> {
  const { data, error } = await supabase().rpc('campaign_overview', { p_id: id })
  if (error) throw error
  return (data || []).map((row) => ({ ...row, settings: cleanSettings(row.settings) }))
}

export async function playerNames(ids: string[]) {
  const result = new Map<string, string[]>()
  if (!ids.length) return result
  const { data } = await supabase().from('campaign_members')
    .select('campaign_id,user_id').eq('role', 'player').in('campaign_id', ids.slice(0, 40))
  if (!data?.length) return result
  const members = [...new Set(data.map(m => m.user_id))].slice(0, 100)
  const names = await supabase().from('users').select('id,display_name').in('id', members)
  const lookup = new Map(names.data?.map(row => [row.id, row.display_name]))
  for (const row of data) {
    const label = lookup.get(row.user_id)
    if (!label) continue
    const list = result.get(row.campaign_id) || []
    if (list.length < 4) list.push(label)
    result.set(row.campaign_id, list)
  }
  return result
}
function cleanSettings(input: unknown) {
  const valid =
    input && typeof input === 'object'
      ? Object.entries(input).filter(
          ([k, v]) => Object.hasOwn(defaults, k) && typeof v === typeof defaults[k as keyof typeof defaults],
        )
      : []
  return { ...defaults, ...Object.fromEntries(valid) } as typeof defaults
}
export async function readCampaign(id: string) {
  if (!isId(id)) throw new Error('MEMBER_REQUIRED')
  return first(await campaigns(id), 'MEMBER_REQUIRED')
}
export async function saveCampaign(doc: CampaignDoc, id: string | null = null) {
  const { data, error } = await supabase().rpc('save_campaign', { p_id: id, p_doc: doc })
  if (error || !data) throw error || new Error('BAD_SETTINGS')
  return data
}
export async function draft() {
  const { data, error } = await supabase().from('campaign_drafts').select('content').maybeSingle()
  if (error) throw error
  const d = data?.content
  if (!d || !isId(d.key) || typeof d.name !== 'string' || typeof d.description !== 'string') return null
  return { ...d, settings: cleanSettings(d.settings) }
}
export async function saveDraft(owner: string, content: CampaignDoc) {
  const { error } = await supabase()
    .from('campaign_drafts')
    .upsert({ owner_id: owner, content }, { onConflict: 'owner_id' })
  if (error) throw error
}
export async function characterDraft() {
  const { data, error } = await supabase().from('character_drafts').select('content').maybeSingle()
  if (error) throw error
  return data?.content || null
}
export async function storeDraft(owner: string, content: Record<string, unknown> | null) {
  const table = supabase().from('character_drafts')
  const { error } = await (content
    ? table.upsert({ owner_id: owner, content }, { onConflict: 'owner_id' })
    : table.delete().eq('owner_id', owner))
  if (error) throw error
}
export async function action(id: string, op: Action, target: string | null = null, body = '') {
  const { error } = await supabase().rpc('campaign_action', {
    p_id: id,
    p_action: op,
    p_target: target,
    p_body: body,
  })
  if (error) throw error
}
export async function invitation(id: string, regenerate = false): Promise<Invite> {
  const { data, error } = await supabase().rpc(regenerate ? 'regenerate_invite' : 'get_invite', {
    p_campaign_id: id,
  })
  if (error) throw error
  return first(data, 'GM_REQUIRED')
}
export async function preview(code: string): Promise<Preview> {
  if (!isId(code)) throw new Error('INVITE_UNAVAILABLE')
  const { data, error } = await supabase().rpc('preview_invite', { p_code: code })
  if (error) throw error
  return first(data, 'INVITE_UNAVAILABLE')
}
export async function accept(code: string): Promise<Acceptance> {
  if (!isId(code)) throw new Error('INVITE_UNAVAILABLE')
  const { data, error } = await supabase().rpc('accept_invite', { p_code: code })
  if (error) throw error
  return first(data, 'INVITE_UNAVAILABLE')
}
export async function removeMember(id: string, user: string) {
  const { error } = await supabase().rpc('remove_member', { p_campaign_id: id, p_user_id: user })
  if (error) throw error
}
export async function characters(owner: string) {
  const { data, error } = await supabase()
    .from('characters')
    .select('*')
    .eq('owner_id', owner)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return data
}
export async function characterStamp(id: string, owner: string) {
  if (!isId(id) || !isId(owner)) throw new Error('CHARACTER_UNAVAILABLE')
  const { data, error } = await supabase().from('characters').select('updated_at')
    .eq('id', id).eq('owner_id', owner).maybeSingle()
  if (error) throw error
  if (!data) throw new Error('CHARACTER_UNAVAILABLE')
  return data.updated_at
}

export async function character(id: string): Promise<Character> {
  if (!isId(id)) throw new Error('CHARACTER_UNAVAILABLE')
  const { data, error } = await supabase().from('characters').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) throw new Error('CHARACTER_UNAVAILABLE')
  return data
}

export async function importedCharacter(owner: string, marker: string) {
  const { data, error } = await supabase().from('characters').select('*')
    .eq('owner_id', owner).eq('data->>localImport', marker).maybeSingle()
  if (error) throw error
  return data
}

export async function deleteCharacter(owner: string, agent: Character) {
  if (agent.owner_id !== owner || !isId(agent.id) || !agent.updated_at) throw new Error('CHARACTER_UNAVAILABLE')
  const { data, error } = await supabase().from('characters').delete()
    .eq('owner_id', owner).eq('id', agent.id).eq('updated_at', agent.updated_at)
    .select('id').maybeSingle()
  if (error) throw error
  if (data?.id !== agent.id) throw new Error('DELETE_CONFLICT')
}

export async function saveCharacter(
  owner: string,
  name: string,
  content: Record<string, unknown>,
  current?: Character,
) {
  const db = supabase().from('characters')
  const values = { name: name.trim(), data: content }
  if (new Blob([JSON.stringify(values)]).size > 1600000) throw new Error('SIZE')
  const request = current
      ? db.update(values).eq('owner_id', owner).eq('id', current.id).eq('updated_at', current.updated_at)
    : db.insert({ ...values, owner_id: owner })
  const { data, error } = await request.select('id,updated_at').maybeSingle()
  if (error?.code === '23514') throw new Error('SIZE')
  if (error) throw error
  if (!data) throw new Error('CONFLICT')
  return data
}
