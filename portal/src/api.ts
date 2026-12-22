import { supabase } from './supabase'
import { isId } from './paths'
import { defaults, type Action, type CampaignDoc } from './database'
import type { Acceptance, Campaign, Character, Invite, Preview } from './database'

const messages: Record<string, string> = {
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
export async function character(id: string): Promise<Character> {
  if (!isId(id)) throw new Error('CHARACTER_UNAVAILABLE')
  const { data, error } = await supabase().from('characters').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) throw new Error('CHARACTER_UNAVAILABLE')
  return data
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
    ? db.update(values).eq('id', current.id).eq('updated_at', current.updated_at)
    : db.insert({ ...values, owner_id: owner })
  const { data, error } = await request.select('id,updated_at').maybeSingle()
  if (error?.code === '23514') throw new Error('SIZE')
  if (error) throw error
  if (!data) throw new Error('CONFLICT')
  return data
}
