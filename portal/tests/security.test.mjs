import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
const [gm, player, third, stranger] = Array.from({ length: 4 }, () => randomUUID())
const query = async (sql, args = []) => (await db.query(sql, args)).rows
const rpc = (name, ...args) => query(`select * from public.${name}(${args.map((_, i) => '$' + (i + 1)).join(',')})`, args)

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
  await db.exec(await readFile(new URL('../../supabase/migrations/202612180001_portal.sql', import.meta.url), 'utf8'))
  for (const id of [player, third, stranger]) {
    await query('insert into auth.users values ($1, $2)', [id, { display_name: 'Agente', role: 'gm' }])
  }
})
after(async () => { await db.close() })

async function create() {
  await asUser(gm)
  const [{ create_campaign: id }] = await rpc('create_campaign', 'Limiar', 'Investigação')
  const [{ invite_code: code }] = await rpc('get_invite', id)
  return { id, code }
}

test('anônimo não lê tabelas nem chama funções do portal', async () => {
  await asUser(null)
  for (const table of ['characters', 'users', 'campaigns', 'campaign_members']) {
    await assert.rejects(query('select * from ' + table + ' limit 1'), /permission denied/)
  }
  await assert.rejects(rpc('preview_invite', randomUUID()), /permission denied/)
  await assert.rejects(rpc('create_campaign', 'Olá', ''), /permission denied/)
})

test('prévia mínima e aceite idempotente preservam o mestre e não expõem o convite', async () => {
  const { id, code } = await create()
  assert.equal((await rpc('accept_invite', code))[0].already_member, true)
  await asUser(player)
  assert.deepEqual(await query('select name from campaigns where id=$1', [id]), [])
  assert.deepEqual(await rpc('preview_invite', code), [{ name: 'Limiar', description: 'Investigação', gm_name: 'Helena' }])
  assert.deepEqual(await rpc('accept_invite', code), [{ campaign_id: id, already_member: false }])
  assert.equal((await rpc('accept_invite', code))[0].already_member, true)
  assert.deepEqual(await query('select role from campaign_members where campaign_id=$1 order by role', [id]), [{role:'gm'}, {role:'player'}])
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
  const [{invite_code: next}] = await rpc('regenerate_invite', id)
  assert.notEqual(next, code)
  await asUser(stranger)
  await assert.rejects(rpc('accept_invite', code), /INVITE_UNAVAILABLE/)
  await assert.rejects(rpc('preview_invite', randomUUID()), /INVITE_UNAVAILABLE/)
  await db.exec('reset role')
  await query("update campaigns set invite_expires_at=now()-interval '1 minute' where id=$1", [id])
  await asUser(stranger)
  for (const action of ['preview_invite','accept_invite']) await assert.rejects(rpc(action, next), /INVITE_UNAVAILABLE/)
  assert.deepEqual(await query('select * from campaign_members where campaign_id=$1', [id]), [])
})

test('somente o dono edita ou vincula a ficha e só o mestre da campanha expulsa jogadores', async () => {
  const { id, code } = await create()
  await asUser(player)
  await rpc('accept_invite', code)
  const [{id: sheet}] = await query("insert into characters(name) values ('Iris') returning id")
  await rpc('link_character', id, sheet)
  await asUser(third)
  await rpc('accept_invite', code)
  assert.deepEqual(await query('select * from characters where id=$1',[sheet]), [])
  await assert.rejects(rpc('link_character', id, sheet), /CHARACTER_UNAVAILABLE/)
  await rpc('create_campaign', 'Outra campanha', '')
  await assert.rejects(rpc('remove_member', id, player), /GM_REQUIRED/)
  await asUser(gm)
  assert.equal((await query('select name from characters where id=$1', [sheet]))[0].name, 'Iris')
  assert.deepEqual(await query("update characters set name='Intruso' where id=$1 returning name",[sheet]), [])
  await assert.rejects(rpc('remove_member', id, gm), /CANNOT_REMOVE_GM/)
  await rpc('remove_member', id, player)
  assert.deepEqual(await query('select * from characters where id=$1',[sheet]), [])
  await asUser(player)
  assert.equal((await query('select name from characters where id=$1', [sheet]))[0].name, 'Iris')
  assert.deepEqual(await query('select name from campaigns where id=$1',[id]), [])
  await assert.rejects(rpc('accept_invite', code), /INVITE_UNAVAILABLE/)
})
