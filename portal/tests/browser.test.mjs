import assert from 'node:assert/strict'
import { before, after, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright'

// Exercita a distribuição do Pages. A rede é interceptada para não enviar e-mails ou criar contas reais.
const origin = 'https://netuno015.github.io'
const base = '/Limiar-RPG/conta'
const root = origin + base
const code = randomUUID()
const campaignId = randomUUID()
const user = { id: randomUUID(), aud: 'authenticated', role: 'authenticated', email: 'teste@example.invalid', user_metadata: {display_name:'Agente'} }
const campaign = { id: campaignId, name: 'Ecos do Limiar', description: 'Uma investigação', gm_id: randomUUID() }
let browser
before(async () => { browser = await chromium.launch() })
after(async () => { await browser?.close() })

async function session(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(5000)
  const calls = [], errors = [], unexpected = []
  let invite = code
  const group = { ...campaign, gm_id: options.master ? user.id : campaign.gm_id }
  const roster = [{ user_id: user.id, role: options.master ? 'gm' : 'player', joined_at:new Date().toISOString() }]
  if (options.master) roster.push({ user_id: campaign.gm_id, role: 'player', joined_at:new Date().toISOString() })
  page.on('pageerror', err => errors.push(err.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
  })
  const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor(Date.now()/1000) + 3600
  const token = b64({alg:'HS256',typ:'JWT'}) + '.' + b64({sub:user.id, role:'authenticated',exp}) + '.dGVzdA'
  let joined = options.member || false
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === origin) {
      const path = url.pathname.slice(base.length)
      const files = { '/':'conta/index.html', '/assets/portal.js':'conta/assets/portal.js', '/assets/index.css':'conta/assets/index.css' }
      const file = files[path]
      if (!file && !url.pathname.startsWith(base + '/')) { unexpected.push(url.pathname); return route.abort() }
      return route.fulfill({
        status: file ? 200 : 404,
        contentType: file?.endsWith('.js') ? 'text/javascript' : file?.endsWith('.css') ? 'text/css' : 'text/html',
        body: await readFile(new URL('../../' + (file || '404.html'), import.meta.url))
      })
    }
    if (!url.hostname.endsWith('.supabase.co')) { unexpected.push(url.origin); return route.abort() }
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers':'*', 'access-control-allow-methods':'GET,POST,OPTIONS' }
    if (req.method() === 'OPTIONS') return route.fulfill({status:204, headers})
    const path = url.pathname
    calls.push(path)
    const respond = (json, status = 200) => route.fulfill({status, headers, json})
    if (path === '/auth/v1/signup') {
      const body = req.postDataJSON()
      if (body.data.display_name !== 'Júlia' || !body.code_challenge || url.searchParams.get('redirect_to') !== root + '/auth/callback') unexpected.push('PKCE')
      return respond(user)
    }
    if (path === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'pkce' && !req.postDataJSON().code_verifier) unexpected.push('verifier')
      return respond({ access_token:token,refresh_token:'local-test',expires_in:3600,token_type:'bearer',user })
    }
    if (path === '/auth/v1/user') return respond(user)
    if (path === '/auth/v1/logout') return route.fulfill({status:204, headers})
    if (req.headers().authorization !== 'Bearer ' + token) unexpected.push('sem sessão')
    if (path === '/rest/v1/rpc/create_campaign') return respond(group.id)
    if (path === '/rest/v1/rpc/remove_member') {
      roster.pop()
      return route.fulfill({status:204, headers})
    }
    if (['/rest/v1/rpc/get_invite','/rest/v1/rpc/regenerate_invite'].includes(path)) {
      if (!options.master) unexpected.push('acesso de jogador ao convite')
      if (path.endsWith('/regenerate_invite')) invite = randomUUID()
      return respond([{invite_code:invite, expires_at:new Date(Date.now()+3600000).toISOString()}])
    }
    if (path === '/rest/v1/rpc/preview_invite') {
      if (req.postDataJSON().p_code !== code) return respond({message:'INVITE_UNAVAILABLE'},400)
      return respond([{name: campaign.name, description: campaign.description, gm_name:'Helena'}])
    }
    if (path === '/rest/v1/rpc/accept_invite') {
      if (options.revoked) return respond({message:'INVITE_UNAVAILABLE'},400)
      const previous = joined
      joined = true
      return respond([{campaign_id:campaign.id,already_member:previous}])
    }
    if (path === '/rest/v1/campaigns') {
      if (url.searchParams.get('select')?.includes('invite_code')) unexpected.push('invite_code')
      return respond(url.searchParams.has('id') && req.headers().accept?.includes('object') ? group : [group])
    }
    if (path === '/rest/v1/campaign_members') return respond(roster)
    if (path === '/rest/v1/users') return respond([{id:user.id,display_name:'Júlia'}])
    if (path === '/rest/v1/characters') return respond([])
    unexpected.push(path)
    return route.abort()
  })
  return { page, calls }
}

async function login(page) {
  await page.getByLabel('E-mail').fill(user.email)
  await page.getByLabel('Senha').fill('credencial local de ensaio')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
}
test('convite protegido, sessão recarregada, aceite, retorno amigável e saída', async t => {
  const { page, calls } = await session(t)
  await page.goto(root + '/convite/' + code)
  await page.getByText('Seu convite será aberto após o acesso.').waitFor()
  assert.equal(page.url(), root + '/login?redirect=/convite/' + code)
  assert.deepEqual(calls, [])
  await login(page)
  const accept = page.getByRole('button',{name:'Aceitar Convite'})
  await accept.waitFor()
  assert.equal(page.url(),root + '/convite/' + code)
  await page.reload()
  await accept.click()
  await page.getByText(/Convite aceito/).waitFor()
  assert.equal(page.url(),root + '/campanhas/' + campaign.id)
  assert.equal(await page.getByText('Regenerar convite').count(),0)
  await page.goto(root + '/convite/' + code)
  await accept.click()
  await page.getByText(/já faz parte/).waitFor()
  await page.getByRole('button',{name:'Sair'}).click()
  await page.getByRole('heading',{name:'Entrar no Limiar'}).waitFor()
  assert.ok(calls.includes('/auth/v1/logout'))
  assert.ok(calls.includes('/auth/v1/user'))
})
test('cadastro com PKCE retoma convite e trata revogação no aceite', async t => {
  const { page } = await session(t,{revoked:true})
  await page.goto(root + '/convite/' + code)
  await page.getByRole('button',{name:'Criar conta'}).click()
  await page.getByLabel('Nome de jogador').fill('Júlia')
  await page.getByLabel('E-mail').fill(user.email)
  await page.getByLabel('Senha').fill('senha fictícia para teste')
  await page.getByRole('button',{name:'Cadastrar'}).click()
  await page.getByText(/Verifique seu e-mail/).waitFor()
  await page.goto(root + '/auth/callback?code=test-confirmation')
  await page.getByRole('button',{name:'Aceitar Convite'}).click()
  await page.getByText(/inválido, expirou ou foi revogado/).waitFor()
  assert.equal(page.url(),root + '/convite/' + code)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false)
})
test('guardas não expõem fichas e recusam redirecionamento externo', async t => {
  const { page, calls } = await session(t)
  for (const path of ['/fichas','/fichas/'+randomUUID(),'/campanhas/nova','/dashboard']) {
    await page.goto(root + path)
    await page.getByRole('heading',{name:'Entrar no Limiar'}).waitFor()
    assert.equal(page.url(),root + '/login?redirect=' + path)
  }
  assert.deepEqual(calls, [])
  await page.goto(root + '/login?redirect=https://outro.invalid')
  await login(page)
  await page.getByRole('heading',{name:'Campanhas',exact:true}).waitFor()
  assert.equal(page.url(), root + '/dashboard')
  await page.goto(root + '/convite/' + randomUUID())
  await page.getByText(/inválido, expirou ou foi revogado/).waitFor()
  await page.goto(root + '/convite/bad')
  await page.getByText(/inválido, expirou ou foi revogado/).waitFor()
  assert.equal(calls.filter(p => p.endsWith('preview_invite')).length, 1)
})

test('mestre cria campanha, renova link e remove jogador', async t => {
  const { page, calls } = await session(t, {master:true})
  page.on('dialog', dialog => dialog.accept())
  await page.goto(root + '/campanhas/nova')
  await login(page)
  await page.getByLabel('Nome').fill(campaign.name)
  await page.getByRole('button',{name:'Criar campanha'}).click()
  const link = page.getByLabel('Link de convite')
  assert.equal(await link.inputValue(),root + '/convite/' + code)
  await page.getByRole('button',{name:'Regenerar convite'}).click()
  await page.getByText(/Novo convite gerado/).waitFor()
  assert.notEqual(await link.inputValue(), root + '/convite/' + code)
  await page.getByRole('button',{name:'Remover',exact:true}).click()
  await page.getByText(/Participante removido/).waitFor()
  assert.ok(calls.includes('/rest/v1/rpc/remove_member'))
})
