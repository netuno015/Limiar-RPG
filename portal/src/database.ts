export type Campaign = { id: string; name: string; description: string; gm_id: string; created_at: string }
export type Player = { id: string; display_name: string }
export type Member = {
  campaign_id: string; user_id: string; role: 'gm' | 'player'
  character_id: string | null; joined_at: string
}
export type Character = { id: string; owner_id: string; name: string; data: Record<string, unknown>; created_at: string }
export type Invite = { invite_code: string; expires_at: string }
export type Preview = { name: string; description: string; gm_name: string }
export type Acceptance = { campaign_id: string; already_member: boolean }
type CampaignArg = { p_campaign_id: string }
type CodeArg = { p_code: string }
type Rpc<Args, Returns> = { Args: Args; Returns: Returns }
type Table<Row, Write = never> = { Row: Row; Insert: Write; Update: Partial<Write>; Relationships: [] }

export type Database = {
  public: {
    Tables: {
      users: Table<Player & { created_at: string }>
      campaigns: Table<Campaign & { invite_code: string; invite_expires_at: string }>
      campaign_members: Table<Member>
      characters: Table<Character, { name: string; data?: Record<string, unknown> }>
    }
    Views: Record<never, never>
    Functions: {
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
