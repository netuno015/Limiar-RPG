export const defaults = {
  subtitle: '',
  synopsis: '',
  start: '',
  nextSession: '',
  announcement: '',
  cover: '',
  wall: '',
  icon: '',
  theme: 'Limiar Original',
  primary: '#b398ff',
  secondary: '#51408c',
  opacity: 78,
  blur: 0,
  dark: 45,
  x: 50,
  y: 50,
  zoom: 100,
  players: 6,
  slots: 1,
  multiple: false,
  nex: 0,
  level: 1,
  maxNex: 100,
  rules: '',
  manualPlayers: false,
  manualAgents: false,
  publicInfo: true,
  resource: 'PD',
}
export type Settings = typeof defaults
export type CampaignDoc = { key: string; name: string; description: string; settings: Settings }
export type AgentLink = {
  id: string
  user_id: string
  name: string
  class: string | null
  nex: string | null
  pending: boolean
}
export type AgentStatus = Pick<AgentLink, 'id' | 'user_id' | 'name'> & { stats: Record<string, unknown> }
export type Threat = { id: string; name: string; details: string }
export type Campaign = {
  id: string
  name: string
  description: string
  gm_id: string
  created_at: string
  updated_at: string
  gm_name: string
  count: number
  participants: number
  favorite: boolean
  archived: boolean
  activity: string
  agents: AgentLink[]
  settings: Settings
  members: (Member & { name: string })[]
  requests: { user_id: string; name: string }[]
  notes: string
  diary: string
  threats: Threat[]
  expires?: string
  changes: { at: string; title: string }[]
}
export type Action =
  | 'link'
  | 'unlink'
  | 'approve_agent'
  | 'admit'
  | 'deny'
  | 'notes'
  | 'diary'
  | 'threat'
  | 'delete_threat'
  | 'delete'
  | 'favorite'
  | 'archive'
export type Player = { id: string; display_name: string }
export type Member = {
  campaign_id: string
  user_id: string
  role: 'gm' | 'player'
  character_id: string | null
  joined_at: string
}
export type Character = {
  id: string
  owner_id: string
  name: string
  data: Record<string, unknown>
  created_at: string
  updated_at: string
}
export type Invite = { invite_code: string; expires_at: string }
export type Preview = { name: string; description: string; gm_name: string }
export type Acceptance = { campaign_id: string | null; already_member: boolean }
type CampaignArg = { p_campaign_id: string }
type CodeArg = { p_code: string }
type Rpc<Args, Returns> = { Args: Args; Returns: Returns }
type Table<Row, Write = never> = { Row: Row; Insert: Write; Update: Partial<Write>; Relationships: [] }

export type Database = {
  public: {
    Tables: {
      mural_events: Table<import('./muralApi').Signal>
      campaign_agent_updates: Table<{ id: string; campaign_id: string; revision: string }>
      appearance_libraries: Table<
        { owner_id: string; version: number; library: Record<string, unknown> },
        { owner_id: string; library: Record<string, unknown>; version?: number }
      >
      users: Table<Player & { created_at: string }>
      campaigns: Table<
        Pick<Campaign, 'id' | 'name' | 'description' | 'gm_id' | 'settings' | 'created_at' | 'updated_at'>
      >
      campaign_drafts: Table<
        { owner_id: string; content: CampaignDoc },
        { owner_id: string; content: CampaignDoc }
      >
      character_drafts: Table<
        { owner_id: string; content: Record<string, unknown> },
        { owner_id: string; content: Record<string, unknown> }
      >
      campaign_members: Table<Member>
      characters: Table<Character, { owner_id: string; name: string; data?: Record<string, unknown> }>
    }
    Views: Record<never, never>
    Functions: {
      campaign_play: Rpc<import('./CampaignPlay').PlayRequest, import('./CampaignPlay').PlayReply>
      campaign_agent_status: Rpc<{ p_id: string }, AgentStatus[]>
      mural_read: Rpc<import('./muralApi').Scope, import('./muralApi').Board | import('./muralApi').Listing>
      mural_glyphs: Rpc<{p_campaign:string},import('./sigilModel').Library>
      mural_symbols: Rpc<import('./muralApi').Scope & {p_seen:Record<string,number>},import('./sigilModel').Frame>
      mural_pulse: Rpc<{p_campaign:string;p_board:string;p_x:number|null;p_y:number|null},(import('./muralApi').Point & import('./muralApi').Person)[]>
      mural_surface: Rpc<{p_campaign:string;p_model:import('./muralApi').SurfaceModel;p_revision:number},import('./muralApi').Surface>
      mural_workspace: Rpc<import('./investigationApi').Request, import('./investigationApi').Response>
      mural_light: Rpc<import('./muralApi').Scope, Record<string,import('./muralApi').UvMark[]>>
      mural_file: Rpc<import('./muralApi').Scope & { p_clue: string }, { mime: string; content: string }>
      mural_write: Rpc<import('./muralApi').Mutation, { id: string; version: number;copied?:string;ok?:boolean;uv?:string }>
      handset: Rpc<import('./phone/api').Request,Record<string,unknown>>
      campaign_dice: Rpc<{p_id:string;p_action:string;p_data:Record<string,unknown>},Record<string,unknown>>
      campaign_overview: Rpc<{ p_id: string | null }, Campaign[]>
      save_campaign: Rpc<{ p_id: string | null; p_doc: CampaignDoc }, string>
      campaign_action: Rpc<{ p_id: string; p_action: Action; p_target: string | null; p_body: string }, undefined>
      create_campaign: Rpc<{ p_name: string; p_description: string }, string>
      get_invite: Rpc<CampaignArg, Invite[]>
      regenerate_invite: Rpc<CampaignArg, Invite[]>
      preview_invite: Rpc<CodeArg, Preview[]>
      accept_invite: Rpc<CodeArg, Acceptance[]>
      remove_member: Rpc<CampaignArg & { p_user_id: string }, undefined>
      link_character: Rpc<CampaignArg & { p_character_id: string | null }, undefined>
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
