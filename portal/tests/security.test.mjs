import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
const legacyId = randomUUID(),
  legacySheet = randomUUID()
const [gm, player, third, stranger] = Array.from({ length: 4 }, () => randomUUID())
const query = async (sql, args = []) => (await db.query(sql, args)).rows
const rpc = (name, ...args) =>
  query(`select * from public.${name}(${args.map((_, i) => '$' + (i + 1)).join(',')})`, args)

async function asUser(id) {
  await db.exec('reset role')
  await query("select set_config('request.jwt.claim.sub', $1, false)", [id || ''])
  await db.exec(id ? 'set role authenticated' : 'set role anon')
}

before(async () => {
  // O Supabase provisiona auth.users e auth.uid(). As demais tabelas e as políticas são as da migração real.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
    grant usage on schema auth to authenticated, anon;
  `)
  await query('insert into auth.users values ($1, $2)', [gm, { display_name: 'Helena' }])
  await db.exec(
    await readFile(new URL('../../supabase/migrations/202612180001_portal.sql', import.meta.url), 'utf8'),
  )
  await query("insert into characters(id,owner_id,name,data) values($1,$2,'Antiga',$3)", [
    legacySheet,
    gm,
    { notes: 'X'.repeat(14000) },
  ])
  await query("insert into campaigns(id,gm_id,name) values($1,$2,'Antiga')", [legacyId, gm])
  await query("insert into campaign_members(campaign_id,user_id,role,character_id) values($1,$2,'gm',$3)", [
    legacyId,
    gm,
    legacySheet,
  ])
  await db.exec(
    await readFile(
      new URL('../../supabase/migrations/20261222221531_portal_agentes_campanhas.sql', import.meta.url),
      'utf8',
    ),
  )
  for (const id of [player, third, stranger]) {
    await query('insert into auth.users values ($1, $2)', [id, { display_name: 'Agente', role: 'gm' }])
  }
})
after(async () => {
  await db.close()
})

async function create() {
  await asUser(gm)
  const [{ create_campaign: id }] = await rpc('create_campaign', 'Limiar', 'Investigação')
  const [{ invite_code: code }] = await rpc('get_invite', id)
  return { id, code }
}

test('anônimo não lê tabelas nem chama funções do portal', async () => {
  await asUser(null)
  for (const table of [
    'characters',
    'users',
    'campaigns',
    'campaign_members',
    'campaign_agents',
    'campaign_drafts',
    'character_drafts',
  ]) {
    await assert.rejects(query('select * from ' + table + ' limit 1'), /permission denied/)
  }
  await assert.rejects(rpc('preview_invite', randomUUID()), /permission denied/)
  await assert.rejects(rpc('create_campaign', 'Olá', ''), /permission denied/)
  await assert.rejects(rpc('campaign_overview', null), /permission denied/)
  await assert.rejects(rpc('campaign_action', legacyId, 'delete', null, ''), /permission denied/)
})

test('prévia mínima e aceite idempotente preservam o mestre e não expõem o convite', async () => {
  const { id, code } = await create()
  assert.equal((await rpc('accept_invite', code))[0].already_member, true)
  await asUser(player)
  assert.deepEqual(await query('select name from campaigns where id=$1', [id]), [])
  assert.deepEqual(await rpc('preview_invite', code), [
    { name: 'Limiar', description: 'Investigação', gm_name: 'Helena' },
  ])
  assert.deepEqual(await rpc('accept_invite', code), [{ campaign_id: id, already_member: false }])
  assert.equal((await rpc('accept_invite', code))[0].already_member, true)
  assert.deepEqual(await query('select role from campaign_members where campaign_id=$1 order by role', [id]), [
    { role: 'gm' },
    { role: 'player' },
  ])
  assert.equal((await query('select display_name from users where id=$1', [gm]))[0].display_name, 'Helena')
  await assert.rejects(query('select invite_code from campaigns'), /permission denied/)
  await assert.rejects(query("update campaign_members set role='gm'"), /permission denied/)
  await assert.rejects(query('delete from campaign_members'), /permission denied/)
  await assert.rejects(query('update campaigns set invite_code=gen_random_uuid()'), /permission denied/)
  await assert.rejects(rpc('get_invite', id), /GM_REQUIRED/)
  await assert.rejects(rpc('regenerate_invite', id), /GM_REQUIRED/)
  await assert.rejects(rpc('remove_member', id, gm), /GM_REQUIRED/)
})

test('rotação entre prévia e aceite, expiração e código desconhecido impedem a entrada', async () => {
  const { id, code } = await create()
  await asUser(stranger)
  await rpc('preview_invite', code)
  await asUser(gm)
  const [{ invite_code: next }] = await rpc('regenerate_invite', id)
  assert.notEqual(next, code)
  await asUser(stranger)
  await assert.rejects(rpc('accept_invite', code), /INVITE_UNAVAILABLE/)
  await assert.rejects(rpc('preview_invite', randomUUID()), /INVITE_UNAVAILABLE/)
  await db.exec('reset role')
  await query("update campaigns set invite_expires_at=now()-interval '1 minute' where id=$1", [id])
  await asUser(stranger)
  for (const action of ['preview_invite', 'accept_invite'])
    await assert.rejects(rpc(action, next), /INVITE_UNAVAILABLE/)
  assert.deepEqual(await query('select * from campaign_members where campaign_id=$1', [id]), [])
})

test('somente o dono edita ou vincula a ficha e só o mestre da campanha expulsa jogadores', async () => {
  const { id, code } = await create()
  await asUser(player)
  await rpc('accept_invite', code)
  const [{ id: sheet }] = await query("insert into characters(name) values ('Iris') returning id")
  await rpc('link_character', id, sheet)
  await asUser(third)
  await assert.rejects(
    query("insert into characters(owner_id,name) values ($1,'Fora da conta')", [player]),
    /row-level security/,
  )
  await rpc('accept_invite', code)
  assert.deepEqual(await query('select * from characters where id=$1', [sheet]), [])
  await assert.rejects(rpc('link_character', id, sheet), /CHARACTER_UNAVAILABLE/)
  await rpc('create_campaign', 'Outra campanha', '')
  await assert.rejects(rpc('remove_member', id, player), /GM_REQUIRED/)
  await asUser(gm)
  assert.equal((await query('select name from characters where id=$1', [sheet]))[0].name, 'Iris')
  assert.deepEqual(await query("update characters set name='Intruso' where id=$1 returning name", [sheet]), [])
  await assert.rejects(rpc('remove_member', id, gm), /CANNOT_REMOVE_GM/)
  await rpc('remove_member', id, player)
  assert.deepEqual(await query('select * from characters where id=$1', [sheet]), [])
  await asUser(player)
  assert.equal((await query('select name from characters where id=$1', [sheet]))[0].name, 'Iris')
  assert.deepEqual(await query('select name from campaigns where id=$1', [id]), [])
  await assert.rejects(rpc('accept_invite', code), /INVITE_UNAVAILABLE/)
})

const settings = {
  players: 2,
  slots: 2,
  multiple: true,
  level: 1,
  nex: 5,
  maxNex: 50,
  manualPlayers: true,
  manualAgents: true,
  publicInfo: false,
  resource: 'PD',
  primary: '#ee0077',
  secondary: '#000090',
  x: 45,
  y: 65,
  zoom: 125,
  opacity: 77,
  dark: 40,
  blur: 3,
}
const change = (id, op, target = null, body = '') => rpc('campaign_action', id, op, target, body)
const view = async (id) => (await rpc('campaign_overview', id))[0].campaign_overview[0]

test('preserva vínculo e notas anteriores à migração e isola rascunhos de agentes', async () => {
  await asUser(gm)
  assert.equal((await view(legacyId)).agents[0].id, legacySheet)
  assert.equal((await query('select data from characters where id=$1', [legacySheet]))[0].data.notes.length, 14000)
  await query(
    "insert into character_drafts(content) values ('{}') on conflict(owner_id) do update set content=excluded.content",
  )
  await query(
    "insert into character_drafts(owner_id,content) values ($1,'{}') on conflict(owner_id) do update set owner_id=excluded.owner_id,content=excluded.content",
    [gm],
  )
  await assert.rejects(query('update character_drafts set owner_id=$1', [player]), /row-level security/)
  await asUser(third)
  assert.deepEqual(await query('select * from character_drafts'), [])
  assert.deepEqual(await query('delete from character_drafts returning owner_id'), [])
  await assert.rejects(
    query("insert into character_drafts(owner_id,content) values($1,'{}')", [player]),
    /row-level security/,
  )
})

test('rascunho privado, criação idempotente, limites, aprovações e privacidade das ameaças e fichas', async () => {
  await asUser(gm)
  const doc = { key: randomUUID(), name: 'Floresta', description: 'Mistério', settings }
  await query(
    'insert into campaign_drafts(content) values ($1) on conflict(owner_id) do update set content=excluded.content',
    [doc],
  )
  await asUser(player)
  assert.deepEqual(await query('select * from campaign_drafts'), [])
  await asUser(gm)
  const [{ save_campaign: id }] = await rpc('save_campaign', null, doc)
  assert.equal((await rpc('save_campaign', null, doc))[0].save_campaign, id)
  assert.deepEqual(await query('select * from campaign_drafts'), [])
  assert.deepEqual((await view(id)).settings, settings)
  const [{ invite_code: code }] = await rpc('get_invite', id)
  await change(id, 'threat', null, JSON.stringify({ name: 'Sombra', details: 'Privado' }))
  await change(id, 'diary', null, 'Início')
  await asUser(player)
  assert.equal((await rpc('preview_invite', code))[0].description, '')
  assert.equal((await rpc('accept_invite', code))[0].campaign_id, null)
  assert.equal(await view(id), undefined)
  await assert.rejects(change(id, 'link', randomUUID()), /MEMBER_REQUIRED/)
  await asUser(gm)
  assert.equal((await view(id)).requests.length, 1)
  await change(id, 'admit', player)
  await asUser(player)
  assert.equal((await view(id)).diary, 'Início')
  assert.equal((await view(id)).threats, undefined)
  await assert.rejects(rpc('save_campaign', id, doc), /GM_REQUIRED/)
  for (const op of ['admit', 'threat', 'delete', 'approve_agent', 'notes', 'diary'])
    await assert.rejects(change(id, op), /GM_REQUIRED/)
  const items = await query(
    "insert into characters(name,data) values ('A',$1),('B','{}'),('C','{}'),('D',$2) returning id",
    [{ progress: { nex: 15 }, notes: 'Reservado' }, { progress: { nex: 80 } }],
  )
  const [a, b, c, d] = items.map((i) => i.id)
  await assert.rejects(change(id, 'link', d), /INCOMPATIBLE/)
  await change(id, 'link', a)
  await change(id, 'link', a)
  await change(id, 'link', b)
  await assert.rejects(rpc('link_character', id, c), /AGENT_LIMIT/)
  await asUser(gm)
  assert.equal((await view(id)).agents.length, 2)
  assert.equal((await view(id)).threats[0].name, 'Sombra')
  assert.deepEqual(await query('select * from characters where id=$1', [a]), [])
  await change(id, 'approve_agent', a)
  assert.equal((await query('select data from characters where id=$1', [a]))[0].data.notes, 'Reservado')
  await assert.rejects(
    rpc('save_campaign', id, { ...doc, settings: { ...settings, multiple: false } }),
    /LIMIT_CONFLICT/,
  )
  await rpc('save_campaign', id, { ...doc, settings: { ...settings, manualPlayers: false, publicInfo: true } })
  await asUser(third)
  await rpc('accept_invite', code)
  assert.equal((await view(id)).agents.length, 1)
  assert.ok(!JSON.stringify(await view(id)).includes('Reservado'))
  assert.deepEqual(await query('select * from characters where id=$1', [a]), [])
  await assert.rejects(change(id, 'link', a), /CHARACTER_UNAVAILABLE/)
  await assert.rejects(change(id, 'unlink', a), /CHARACTER_UNAVAILABLE/)
  await asUser(stranger)
  await assert.rejects(rpc('accept_invite', code), /PLAYER_LIMIT/)
  await asUser(player)
  await change(id, 'unlink', a)
  assert.equal((await query('select data from characters where id=$1', [a]))[0].data.notes, 'Reservado')
  await asUser(gm)
  assert.deepEqual(await query('select * from characters where id=$1', [a]), [])
  await change(id, 'delete')
  await asUser(player)
  assert.equal((await query('select data from characters where id=$1', [b])).length, 1)
})
