import { randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

export async function muralDatabase(t,{deferMigration}={}){
  const db=new PGlite({extensions:{pgcrypto}})
  t.after(()=>db.close())
  const query=async(sql,args=[])=>(await db.query(sql,args)).rows
  const rpc=async(fn,...args)=>(await query(`select * from public.${fn}(${args.map((_,i)=>'$'+(i+1))})`,args))[0]
  async function login(id) {
    await db.exec('reset role')
    await query("select set_config('request.jwt.claim.sub',$1,false)",[id||''])
    await db.exec(id?'set role authenticated':'set role anon')
  }
  await db.exec(`create schema extensions;create extension pgcrypto schema extensions;
    create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,anon; create publication supabase_realtime;`)
  const folder=new URL('../../supabase/migrations/',import.meta.url)
  for(const file of (await readdir(folder)).filter(f=>f.endsWith('.sql')&&(!deferMigration||f<deferMigration)).sort()) await db.exec(await readFile(new URL(file,folder),'utf8'))
  const ids=Array.from({length:4},()=>randomUUID()),[gm,one,two,out]=ids
  for(const id of ids)await query('insert into auth.users values ($1,$2)',[id,{display_name:'Agente'}])
  await login(gm)
  const {create_campaign:campaign}=await rpc('create_campaign','Dossiê','')
  const {create_campaign:other}=await rpc('create_campaign','Outra','')
  const {invite_code:code}=await rpc('get_invite',campaign)
  for (const uid of [one,two]) {await login(uid);await rpc('accept_invite',code)}
  await login(gm)
  return {db,query,rpc,login,gm,one,two,out,campaign,other}
}
