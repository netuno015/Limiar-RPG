import { supabase } from './supabase'
import { isId } from './paths'
import type { Acceptance, Campaign, Character, Invite, Member, Preview } from './database'

const messages: Record<string, string> = {
  INVITE_UNAVAILABLE: 'Este convite é inválido, expirou ou foi revogado. Peça outro link ao mestre.',
  GM_REQUIRED: 'Apenas o mestre desta campanha pode fazer isso.',
  MEMBER_REQUIRED: 'Você não faz parte desta campanha.',
  CANNOT_REMOVE_GM: 'O mestre não pode ser removido.',
  CHARACTER_UNAVAILABLE: 'Selecione uma ficha da sua conta.',
  AUTH_REQUIRED: 'Entre novamente para continuar.'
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
const fields = 'id,name,description,gm_id,created_at'

export async function campaigns(): Promise<Campaign[]> {
  const { data, error } = await supabase().from('campaigns').select(fields).order('created_at', { ascending: false })
  if (error) throw error
  return data
}
export async function createCampaign(name: string, description: string) {
  const { data, error } = await supabase().rpc('create_campaign', { p_name: name.trim(), p_description: description.trim() })
  if (error || !data) throw error || new Error('MEMBER_REQUIRED')
  return data
}
export async function readCampaign(id: string) {
  if (!isId(id)) throw new Error('MEMBER_REQUIRED')
  const db = supabase()
  const campaign = await db.from('campaigns').select(fields).eq('id', id).maybeSingle()
  if (campaign.error) throw campaign.error
  if (!campaign.data) throw new Error('MEMBER_REQUIRED')
  const roster = await db.from('campaign_members').select('*').eq('campaign_id', id).order('joined_at')
  if (roster.error) throw roster.error
  const profiles = await db.from('users').select('id,display_name').in('id', roster.data.map(m => m.user_id))
  if (profiles.error) throw profiles.error
  const names = new Map(profiles.data.map(p => [p.id, p.display_name]))
  return { ...campaign.data, members: roster.data.map((m: Member) => ({ ...m, name: names.get(m.user_id) || 'Agente' })) }
}
export async function invitation(id: string, regenerate = false): Promise<Invite> {
  const { data, error } = await supabase().rpc(regenerate ? 'regenerate_invite' : 'get_invite', { p_campaign_id: id })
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
export async function linkCharacter(id: string, character: string | null) {
  const { error } = await supabase().rpc('link_character', { p_campaign_id: id, p_character_id: character })
  if (error) throw error
}
export async function characters(owner: string) {
  const { data, error } = await supabase().from('characters').select('id,name').eq('owner_id', owner).order('name')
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
export async function saveCharacter(name: string, notes: string, current?: Character) {
  const db = supabase().from('characters')
  const values = { name: name.trim(), data: { ...current?.data, notes } }
  const req = current ? db.update(values).eq('id', current.id) : db.insert(values)
  const { data, error } = await req.select('id').single()
  if (error) throw error
  return data.id
}
