import visualPath from '../../tests/visual-temp.cjs'
import { liveInvestigation,largeInvestigation } from './liveBoard.browser.mjs'
import { progressiveSymbols } from './symbols.browser.mjs'
import { phoneSession,phoneVoice,phoneMedia } from './phone.browser.mjs'
import assert from 'node:assert/strict'
import { before, after, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { chromium } from 'playwright'
import { muralDatabase } from './muralDb.mjs'

// Exercita a distribuição do Pages. A rede é interceptada para não enviar e-mails ou criar contas reais.
const origin = 'https://netuno015.github.io'
const base = '/Limiar-RPG/conta'
const root = origin + base
const code = randomUUID()
const inviteCallback = root + '/auth/callback/convite/' + code
const campaignId = randomUUID()
const user = {
  id: randomUUID(),
  aud: 'authenticated',
  role: 'authenticated',
  email: 'teste@example.invalid',
  user_metadata: { display_name: 'Agente' },
}
const campaign = { id: campaignId, name: 'Ecos do Limiar', description: 'Uma investigação', gm_id: randomUUID() }
let browser
before(async () => {
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
})

test('o HTML do Pages referencia a versão compilada do portal e restringe conexões em produção', async () => {
  const html = await readFile(new URL('../../conta/index.html', import.meta.url), 'utf8')
  const js = await readFile(new URL('../../conta/assets/portal.js', import.meta.url), 'utf8')
  const version = createHash('sha256').update(js.replaceAll('\r\n', '\n')).digest('hex').slice(0, 16)
  assert.ok(html.includes(base + '/assets/portal.js?v=' + version + '"'))
  const css = await readFile(new URL('../../conta/assets/index.css', import.meta.url), 'utf8')
  const styleVersion = createHash('sha256').update(css.replaceAll('\r\n', '\n')).digest('hex').slice(0, 16)
  assert.ok(html.includes(base + '/assets/index.css?v=' + styleVersion + '"'))
  for (const icon of ['favicon.ico', 'limiar-aba.svg']) {
    assert.ok(html.includes(`rel="icon" href="${base}/${icon}"`))
    assert.deepEqual(
      await readFile(new URL('../../conta/' + icon, import.meta.url)),
      await readFile(new URL('../../assent/aba/' + icon, import.meta.url)),
    )
  }
  assert.doesNotMatch(html, /localhost|127\.0\.0\.1/)
})

async function session(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(5000)
  const calls = [],
    errors = [],
    unexpected = [],
    redirects = []
  let invite = code
  const group = {
    ...campaign,
    gm_id: options.master ? user.id : campaign.gm_id,
    gm_name: 'Júlia',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    settings: {},
    agents: [],
    requests: [],
    threats: [],
    count: 0,
    participants: 2,
  }
  const sheets = options.sheets || []
  let draft = null
  let characterDraft = null
  const roster = [
    { user_id: user.id, role: options.master ? 'gm' : 'player', joined_at: new Date().toISOString() },
  ]
  if (options.master) roster.push({ user_id: campaign.gm_id, role: 'player', joined_at: new Date().toISOString() })
  page.on('pageerror', (err) => errors.push(err.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
  })
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token =
    b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: user.id, role: 'authenticated', exp }) + '.dGVzdA'
  let joined = options.member || false
  await page.routeWebSocket('**/realtime/**', options.socket || (() => {}))
  await page.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === origin) {
      const path = url.pathname.slice(base.length)
      const files = {
        '/': 'conta/index.html',
        '/auth/recovery/': 'conta/auth/recovery/index.html',
        '/auth/callback/': 'conta/auth/callback/index.html',
        '/favicon.ico': 'conta/favicon.ico',
        '/limiar-aba.svg': 'conta/limiar-aba.svg',
        '/assets/portal.js': 'conta/assets/portal.js',
        '/assets/index.css': 'conta/assets/index.css',
        '/assets/limiar.webp': 'conta/assets/limiar.webp',
        '/assets/eclipse.webp': 'conta/assets/eclipse.webp',
        '/assets/retrato.jpg': 'conta/assets/retrato.jpg',
        '/assets/limiar.svg': 'conta/assets/limiar.svg',
        '/assets/mural-cork.webp': 'conta/assets/mural-cork.webp',
        '/assets/mural-chalk.webp': 'conta/assets/mural-chalk.webp',
      }
      const types = {
        woff2: 'font/woff2',
        js: 'text/javascript',
        css: 'text/css',
        webp: 'image/webp',
        svg: 'image/svg+xml',
        ico: 'image/x-icon',
        jpg: 'image/jpeg',
        png: 'image/png',
      }
      files['/assets/horror.jpg'] = 'conta/assets/horror.jpg'
      const file =
        files[path] ||
        (url.pathname === '/Limiar-RPG/'
          ? 'index.html'
          : /^\/Limiar-RPG\/assent\/(?:(?:aba|fontes)\/)?[\w.-]+\.(?:css|js|webp|jpg|svg|ico|png|woff2)$/.test(url.pathname)
            ? url.pathname.slice('/Limiar-RPG/'.length)
            : null)
      if (!file && !url.pathname.startsWith(base + '/')) {
        unexpected.push(url.pathname)
        return route.abort()
      }
      return route.fulfill({
        status: file ? 200 : 404,
        contentType: types[file?.split('.').at(-1)] || 'text/html',
        body: await readFile(new URL('../../' + (file || '404.html'), import.meta.url)),
      })
    }
    if (!url.hostname.endsWith('.supabase.co')) {
      unexpected.push(url.origin)
      return route.abort()
    }
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const path = url.pathname
    calls.push(path)
    const respond = (json, status = 200) => route.fulfill({ status, headers, json })
    if (path === '/rest/v1/appearance_libraries') {
      if (req.method() === 'GET') return respond(options.themes ? [options.themes] : [])
      const body = req.postDataJSON()
      if (req.method() === 'POST' && options.themes) return respond({ code: '23505' }, 409)
      if (req.method() === 'PATCH' && url.searchParams.get('version') !== 'eq.' + options.themes?.version)
        return respond([])
      options.themes = { version: body.version ?? 1, library: body.library }
      return respond({ version: options.themes.version }, 200)
    }
    if (path === '/auth/v1/recover') {
      redirects.push(url.searchParams.get('redirect_to'))
      const request = req.postDataJSON()
      if (!request.code_challenge || request.email !== user.email) unexpected.push('recuperação')
      if (options.rateLimit) return respond({ error_code: 'over_email_send_rate_limit', msg: 'Rate limit' }, 429)
      return respond({})
    }
    if (path === '/auth/v1/signup' || path === '/auth/v1/resend') {
      const body = req.postDataJSON()
      redirects.push(url.searchParams.get('redirect_to'))
      if (path.endsWith('/resend')) {
        if (body.type !== 'signup' || body.email !== user.email) unexpected.push('reenvio')
        return respond({})
      }
      if (body.data.display_name !== 'Júlia' || !body.code_challenge) unexpected.push('PKCE')
      return respond(user)
    }
    if (path === '/auth/v1/token' || path === '/auth/v1/verify') {
      if (path.endsWith('/verify')) {
        const body = req.postDataJSON()
        if (body.token_hash === 'expirado') return respond({ error_code: 'otp_expired', msg: 'Expired' }, 403)
        const valid = body.type === 'email' ? 'pkce_verificacao' : body.type === 'recovery' ? 'pkce_reset' : null
        if (!valid || body.token_hash !== valid) unexpected.push('OTP')
      }
      if (options.unconfirmed && url.searchParams.get('grant_type') === 'password') {
        return respond({ error_code: 'email_not_confirmed', msg: 'Email not confirmed' }, 400)
      }
      if (url.searchParams.get('grant_type') === 'pkce' && !req.postDataJSON().code_verifier)
        unexpected.push('verifier')
      return respond({
        access_token: token,
        refresh_token: 'local-test',
        expires_in: 3600,
        token_type: 'bearer',
        user,
      })
    }
    if (path === '/auth/v1/user') {
      if (req.method() === 'PUT') {
        if (req.headers().authorization !== 'Bearer ' + token || !req.postDataJSON().password)
          unexpected.push('senha sem verificação')
        if (!options.updates) unexpected.push('troca indevida')
        else options.updates.push('update')
        if (options.weak && options.updates.length === 1)
          return respond({ error_code: 'same_password', msg: 'Use another password' }, 422)
      }
      return respond(user)
    }
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204, headers })
    if (req.headers().authorization !== 'Bearer ' + token) unexpected.push('sem sessão')
    if(path==='/rest/v1/rpc/campaign_dice'){
      if(!options.wall)return respond({pending:[]})
      try{return respond(await options.wall('campaign_dice',req.postDataJSON()))}
      catch(e){return respond({message:e.message,code:'P0001'},400)}
    }
    if(path==='/rest/v1/rpc/handset'){
      if(!options.phone)return respond({devices:[]})
      try{return respond(await options.phone(req.postDataJSON()))}
      catch(e){return respond({message:e.message,code:'P0001'},400)}
    }
    if (path === '/rest/v1/mural_events' || path.startsWith('/rest/v1/rpc/mural_')) {
      if (!options.wall && path === '/rest/v1/mural_events') return respond([])
      if (options.wall) {
        try {
          const result = await options.wall(path.split('/').pop(), req.postDataJSON())
          return respond(result)
        } catch (error) {
          return respond({message:error.message,code:'P0001'},400)
        }
      }
    }
    if (path === '/rest/v1/character_drafts') {
      if (req.method() === 'POST') {
        if (options.draftOffline) return respond({message:'offline'},503)
        characterDraft = req.postDataJSON().content
        return route.fulfill({ status: 201, headers })
      }
      if (req.method() === 'DELETE') {
        characterDraft = null
        return route.fulfill({ status: 204, headers })
      }
      return respond(characterDraft ? [{ content: characterDraft }] : [])
    }
    if (path === '/rest/v1/campaign_drafts') {
      if (req.method() === 'POST') {
        draft = req.postDataJSON().content
        return route.fulfill({ status: 201, headers })
      }
      return respond(draft ? [{ content: draft }] : [])
    }
    if (path === '/rest/v1/rpc/save_campaign') {
      Object.assign(group, req.postDataJSON().p_doc)
      draft = null
      return respond(group.id)
    }
    if(path==='/rest/v1/rpc/campaign_play'){
      const {p_id,p_action,p_data}=req.postDataJSON()
      assert.equal(p_id,group.id)
      if(options.play){
        try{return respond(await options.play(p_action,p_data))}
        catch(error){return respond({message:error.message,code:'P0001'},400)}
      }
      if(p_action==='sheet'&&options.master){
        const item=sheets.find(s=>s.id===p_data.id&&group.agents.some(a=>a.id===s.id&&!a.pending))
        if(item)return respond({...item,data:{...item.data,notes:undefined},editable:false})
        return respond({message:'LINK_GONE'},403)
      }
      if(p_action!=='read')unexpected.push(p_action)
      return respond({mode:options.master?'classic':null,links:{},turns:null})
    }
    if (path === '/rest/v1/rpc/campaign_agent_status') {
      if (!options.master || req.postDataJSON().p_id !== group.id) unexpected.push('painel fora da mesa do mestre')
      if (options.panelError) return respond({message:'denied'},403)
      if (options.panel) return respond(await options.panel())
      return respond(group.agents.filter(link => !link.pending).map(link => {
        const sheet = sheets.find(s => s.id === link.id)
        return {id:link.id, user_id:link.user_id, name:link.name, stats:sheet?.data ?? {}}
      }))
    }
    if (path === '/rest/v1/rpc/campaign_overview') {
      return respond([
        { ...group, count: group.agents.length, members: roster.map((m) => ({ ...m, name: 'Jogador' })) },
      ])
    }
    if (path === '/rest/v1/rpc/campaign_action') {
      const { p_action, p_target } = req.postDataJSON()
      if (p_action === 'link') group.agents.push({ ...sheets.find((s) => s.id === p_target), user_id: user.id })
      else if (p_action === 'unlink') group.agents = group.agents.filter((a) => a.id !== p_target)
      else unexpected.push(p_action)
      return route.fulfill({ status: 204, headers })
    }
    if (path === '/rest/v1/rpc/create_campaign') return respond(group.id)
    if (path === '/rest/v1/rpc/remove_member') {
      roster.pop()
      return route.fulfill({ status: 204, headers })
    }
    if (['/rest/v1/rpc/get_invite', '/rest/v1/rpc/regenerate_invite'].includes(path)) {
      if (!options.master) unexpected.push('acesso de jogador ao convite')
      if (path.endsWith('/regenerate_invite')) invite = randomUUID()
      return respond([{ invite_code: invite, expires_at: new Date(Date.now() + 3600000).toISOString() }])
    }
    if (path === '/rest/v1/rpc/preview_invite') {
      if (req.postDataJSON().p_code !== code) return respond({ message: 'INVITE_UNAVAILABLE' }, 400)
      return respond([{ name: campaign.name, description: campaign.description, gm_name: 'Helena' }])
    }
    if (path === '/rest/v1/rpc/accept_invite') {
      if (options.revoked) return respond({ message: 'INVITE_UNAVAILABLE' }, 400)
      const previous = joined
      joined = true
      return respond([{ campaign_id: campaign.id, already_member: previous }])
    }
    if (path === '/rest/v1/campaigns') {
      if (url.searchParams.get('select')?.includes('invite_code')) unexpected.push('invite_code')
      return respond(url.searchParams.has('id') && req.headers().accept?.includes('object') ? group : [group])
    }
    if (path === '/rest/v1/campaign_members') return respond(roster)
    if (path === '/rest/v1/users') return respond([{ id: user.id, display_name: 'Júlia' }])
    if (path === '/rest/v1/characters') {
      const id = url.searchParams.get('id')?.slice(3)
      const marker = url.searchParams.get('data->>localImport')?.slice(3)
      if (req.method() === 'GET') {
        if (!id && url.searchParams.get('owner_id') !== 'eq.' + user.id)
          unexpected.push('sem filtro de proprietário')
        if (id && options.failReadback) return respond({ message:'offline' }, 500)
        if (id && options.reads) options.reads.push(url.searchParams.get('select'))
        if (marker) return respond(sheets.filter(s => s.owner_id === user.id && s.data.localImport === marker))
        return respond(
          sheets.filter((s) =>
            !id ? s.owner_id === user.id : s.id === id && (options.master || s.owner_id === user.id),
          ),
        )
      }
      const row = id ? sheets.find((s) => s.id === id) : { id: randomUUID(), owner_id: user.id }
      if (req.method() === 'DELETE') {
        if (url.searchParams.get('owner_id') !== 'eq.' + user.id) unexpected.push('exclusão sem proprietário')
        if (!id || row?.owner_id !== user.id || url.searchParams.get('updated_at') !== 'eq.' + row.updated_at)
          return respond([])
        sheets.splice(sheets.indexOf(row),1)
        return respond({id})
      }
      if (id && url.searchParams.get('updated_at') !== 'eq.' + row.updated_at)
        unexpected.push('sem controle de versão')
      Object.assign(row, req.postDataJSON(), { updated_at: new Date().toISOString() })
      if (!id) sheets.push(row)
      return respond(row)
    }
    unexpected.push(path)
    return route.abort()
  })
  return { page, calls, redirects, group, sheets }
}

test('a marca do portal carrega em tela estreita, sem fundo opaco ou recursos externos', async (t) => {
  const { page } = await session(t)
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto(root + '/')
  const brand = page.getByRole('link', { name: 'Limiar RPG', exact: true })
  const images = await brand.locator('img').evaluateAll(async (nodes) => {
    await Promise.all(nodes.map((node) => node.decode()))
    return nodes.map((node) => [node.alt, node.naturalWidth > 0])
  })
  assert.deepEqual(images, [
    ['', true],
    ['LIMIAR', true],
  ])
  assert.equal(await brand.evaluate((node) => node.getBoundingClientRect().right <= innerWidth), true)
  assert.equal(
    await brand.locator('.brand-mark').evaluate((node) => {
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(node, 0, 0)
      return ctx.getImageData(0, 0, 1, 1).data[3]
    }),
    0,
  )
})

async function login(page) {
  await page.getByLabel('E-mail').fill(user.email)
  await page.getByLabel('Senha').fill('credencial local de ensaio')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}
test('convite protegido, sessão recarregada, aceite, retorno amigável e saída', async (t) => {
  const { page, calls } = await session(t)
  await page.goto(root + '/convite/' + code)
  await page.getByText('Seu convite será aberto após o acesso.').waitFor()
  assert.equal(page.url(), root + '/login?redirect=/convite/' + code)
  assert.deepEqual(calls, [])
  await login(page)
  const accept = page.getByRole('button', { name: 'Aceitar Convite' })
  await accept.waitFor()
  assert.equal(page.url(), root + '/convite/' + code)
  await page.reload()
  await accept.click()
  await page.getByText(/Convite aceito/).waitFor()
  assert.equal(page.url(), root + '/campanhas/' + campaign.id)
  assert.equal(await page.getByText('Regenerar convite').count(), 0)
  await page.goto(root + '/convite/' + code)
  await accept.click()
  await page.getByText(/já faz parte/).waitFor()
  await page.getByRole('button', { name: 'Sair' }).click()
  await page.getByRole('heading', { name: 'Entrar no Limiar' }).waitFor()
  assert.ok(calls.includes('/auth/v1/logout'))
  assert.ok(calls.includes('/auth/v1/user'))
})
async function register(page, path) {
  await page.goto(root + path)
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await page.getByLabel('Nome de jogador').fill('Júlia')
  await page.getByLabel('E-mail').fill(user.email)
  await page.getByLabel('Senha').fill('senha fictícia para teste')
  await page.getByRole('button', { name: 'Cadastrar' }).click()
  await page.getByText(/Verifique seu e-mail/).waitFor()
}
test('cadastro com PKCE retoma convite e trata revogação no aceite', async (t) => {
  const { page, redirects } = await session(t, { revoked: true })
  await register(page, '/convite/' + code)
  assert.deepEqual(redirects, [inviteCallback])
  await page.goto(redirects[0] + '?code=test-confirmation')
  await page.getByRole('button', { name: 'Aceitar Convite' }).click()
  await page.getByText(/inválido, expirou ou foi revogado/).waitFor()
  assert.equal(page.url(), root + '/convite/' + code)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
})
test('cadastro sem convite usa callback exato e recebe PKCE na Site URL', async (t) => {
  const { page, calls, redirects } = await session(t)
  await register(page, '/fichas')
  assert.deepEqual(redirects, [root + '/auth/callback'])
  await page.goto(root + '/?code=test-confirmation')
  await page.waitForURL(root + '/agentes')
  await page.getByText('E-mail confirmado com sucesso!').waitFor()
  assert.equal(calls.filter((p) => p === '/auth/v1/token').length, 1)
})
test('modelo do Supabase confirma em outro navegador e mantém o convite sem armazenamento anterior', async (t) => {
  const original = await session(t)
  await register(original.page, '/convite/' + code)
  const template = await readFile(new URL('../../supabase/templates/confirmation.html', import.meta.url), 'utf8')
  const link = template
    .match(/href="([^"]+)"/)[1]
    .replace('{{ if .RedirectTo }}{{ .RedirectTo }}{{ else }}{{ .SiteURL }}{{ end }}', original.redirects[0])
    .replace('{{ .TokenHash }}', 'pkce_verificacao')
    .replace('&amp;', '&')
  const { page, calls } = await session(t)
  await page.goto(link)
  const button = page.getByRole('button', { name: 'Confirmar e-mail' })
  await button.waitFor()
  assert.equal(page.url(), inviteCallback)
  assert.deepEqual(calls, [])
  await button.click()
  await page.getByRole('button', { name: 'Aceitar Convite' }).waitFor()
  await page.getByText('E-mail confirmado com sucesso!').waitFor()
  assert.equal(page.url(), root + '/convite/' + code)
  assert.equal(calls.filter((p) => p === '/auth/v1/verify').length, 1)
  assert.ok(!calls.includes('/rest/v1/rpc/accept_invite'))
})
test('um segundo link na mesma aba substitui a confirmação anterior, mesmo quando muda só o fragmento', async (t) => {
  const { page, calls } = await session(t)
  await page.goto(inviteCallback + '#token_hash=anterior&type=email')
  await page.getByRole('button', { name: 'Confirmar e-mail' }).waitFor()
  await page.goto(inviteCallback + '#error=access_denied&error_code=otp_expired')
  await page.getByRole('alert').waitFor()
  assert.equal(page.url(), inviteCallback)
  assert.deepEqual(calls, [])
  await page.goto(inviteCallback + '#token_hash=pkce_verificacao&type=email')
  await page.getByRole('button', { name: 'Confirmar e-mail' }).click()
  await page.waitForURL(root + '/convite/' + code)
  assert.equal(calls.filter((p) => p === '/auth/v1/verify').length, 1)
})
test('PKCE em navegador sem verificador permite continuar com senha e voltar ao convite', async (t) => {
  const { page } = await session(t)
  await page.goto(inviteCallback + '?code=outro-navegador')
  await page.getByRole('alert').waitFor()
  assert.equal(page.url(), inviteCallback)
  await page.getByRole('link', { name: 'Ir para o login' }).click()
  await login(page)
  await page.waitForURL(root + '/convite/' + code)
})
test('erro no fragmento é removido e login por senha mantém o convite', async (t) => {
  const { page, calls } = await session(t)
  await page.goto(inviteCallback + '#error=access_denied&error_code=otp_expired&error_description=privado')
  await page.getByRole('alert').waitFor()
  assert.equal(page.url(), inviteCallback)
  assert.deepEqual(calls, [])
  await page.getByRole('link', { name: 'Ir para o login' }).click()
  await login(page)
  await page.getByRole('button', { name: 'Aceitar Convite' }).waitFor()
  assert.equal(page.url(), root + '/convite/' + code)
})
test('conta pendente recebe opção de reenvio com o mesmo destino permitido', async (t) => {
  const { page, redirects } = await session(t, { unconfirmed: true })
  await page.goto(root + '/convite/' + code)
  await login(page)
  await page.getByRole('button', { name: 'Reenviar confirmação' }).click()
  await page.getByText(/link mais recente/).waitFor()
  assert.deepEqual(redirects, [inviteCallback])
})
const resetPath = root + '/auth/recovery'
async function requestRecovery(page) {
  await page.goto(root + '/convite/' + code)
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click()
  await page.getByLabel('E-mail').fill(user.email)
  await page.getByRole('button', { name: 'Enviar link de recuperação' }).click()
}
async function resetPassword(page, repeat = 'nova senha de teste') {
  await page.getByLabel('Nova senha', { exact: true }).fill('nova senha de teste')
  await page.getByLabel('Repita a senha').fill(repeat)
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
}
test('recuperação pelo template em outro aparelho não abre sessão da conta e só consome o link uma vez', async t => {
  const original = await session(t)
  await requestRecovery(original.page)
  await original.page.getByText(/Se houver uma conta/).waitFor()
  assert.deepEqual(original.redirects, [resetPath])
  const template = await readFile(new URL('../../supabase/templates/recovery.html', import.meta.url), 'utf8')
  const link = template.match(/href="([^"]+)"/)[1]
    .replace('{{ if .RedirectTo }}{{ .RedirectTo }}{{ else }}{{ .SiteURL }}{{ end }}', original.redirects[0])
    .replace('{{ .TokenHash }}', 'pkce_reset').replace('&amp;', '&')
  const updates = []
  const { page, calls } = await session(t, { updates, weak: true })
  await page.setViewportSize({ width: 320, height: 670 })
  await page.goto(link)
  await resetPassword(page, 'outra senha de teste')
  await page.getByText(/precisam ser iguais/).waitFor()
  assert.deepEqual(calls, [])
  assert.equal(page.url(), resetPath)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await resetPassword(page)
  await page.getByText(/diferente da anterior/).waitFor()
  await resetPassword(page)
  await page.getByText(/Senha alterada com sucesso/).waitFor()
  assert.equal(calls.filter(p => p === '/auth/v1/verify').length, 1)
  assert.equal(updates.length, 2)
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('local-test')), false)
  await page.getByText('Ir para o login').click()
  await page.getByRole('heading', { name: 'Entrar no Limiar' }).waitFor()
})
test('recuperação PKCE na mesma aba permite voltar ao convite pelo login', async t => {
  const updates = []
  const { page, redirects } = await session(t, { updates })
  await requestRecovery(page)
  await page.getByText(/Se houver uma conta/).waitFor()
  await page.goto(redirects[0] + '?code=reset-pkce')
  await resetPassword(page)
  await page.getByText(/Senha alterada com sucesso/).waitFor()
  assert.equal(updates.length, 1)
  await page.getByText('Ir para o login').click()
  await login(page)
  await page.waitForURL(root + '/convite/' + code)
})
test('recuperação não usa a sessão já aberta nem aceita retorno ambíguo', async t => {
  const { page, calls } = await session(t)
  await page.goto(root + '/login')
  await login(page)
  await page.waitForURL(root + '/agentes')
  for (const fragment of ['#token_hash=pkce_verificacao&type=email', '?code=x#token_hash=y&type=recovery',
    '#token_hash=x&token_hash=y&type=recovery', '#access_token=antigo&refresh_token=antigo']) {
    await page.goto(resetPath + fragment)
    await page.getByText(/Link inválido/).waitFor()
    assert.equal(page.url(), resetPath)
  }
  assert.ok(!calls.includes('/auth/v1/verify'))
  await page.goto(resetPath + '#token_hash=expirado&type=recovery')
  await resetPassword(page)
  await page.getByText(/Link inválido/).waitFor()
  await page.goto(root + '/agentes')
  await page.getByRole('button', { name: 'Sair' }).waitFor()
  assert.ok(!calls.includes('/auth/v1/logout'))
})
test('recuperação com limite de envio permite tentar novamente', async t => {
  const { page } = await session(t, { rateLimit: true })
  await requestRecovery(page)
  await page.getByText(/Muitas solicitações/).waitFor()
  assert.ok(await page.getByRole('button', { name: 'Enviar link de recuperação' }).isEnabled())
})
test('raiz oficial direciona confirmações e recuperação sem reter o segredo no endereço', async t => {
  const { page, calls } = await session(t)
  const site = origin + '/Limiar-RPG/'
  await page.goto(site + '#token_hash=expirado&type=email')
  await page.getByRole('button', { name: 'Confirmar e-mail' }).click()
  await page.getByRole('alert').waitFor()
  assert.equal(page.url(), root + '/auth/callback')
  assert.equal(await page.getByText(/E-mail confirmado com sucesso/).count(), 0)
  await page.goto(site + '#token_hash=pkce_reset&type=recovery')
  await page.getByRole('heading', { name: 'Redefinir senha' }).waitFor()
  assert.equal(page.url(), resetPath)
  assert.equal(calls.filter(p => p === '/auth/v1/verify').length, 1)
})
test('páginas estáticas de retorno preservam a verificação e limpam o histórico', async t => {
  const { page, calls } = await session(t)
  await page.goto(root + '/auth/callback/#token_hash=pkce_verificacao&type=email')
  await page.getByRole('button', { name: 'Confirmar e-mail' }).waitFor()
  assert.equal(page.url(), root + '/auth/callback')
  await page.getByRole('link', { name: 'Limiar RPG' }).click()
  await page.getByText('Entrar no Limiar').waitFor()
  await page.goBack()
  await page.getByRole('alert').waitFor()
  await page.goto(resetPath + '/#token_hash=pkce_reset&type=recovery')
  await page.getByLabel('Nova senha', {exact:true}).waitFor()
  assert.equal(page.url(), resetPath)
  assert.deepEqual(calls, [])
})
test('login mantém somente o parâmetro de campanha válido no link da ficha', async t => {
  const { page } = await session(t)
  const path = '/fichas/' + randomUUID()
  for (const param of ['?campanha=' + campaignId, '?campanha=//outra.invalid', '?campanha=' + campaignId + '&x=2']) {
    await page.goto(root + path + param)
    await page.getByRole('heading', { name: 'Entrar no Limiar' }).waitFor()
    assert.equal(new URL(page.url()).searchParams.get('redirect'), path + (param === '?campanha=' + campaignId ? param : ''))
  }
})
test('guardas não expõem fichas e recusam redirecionamento externo', async (t) => {
  const { page, calls } = await session(t)
  for (const path of ['/fichas', '/fichas/' + randomUUID(), '/campanhas/nova', '/dashboard']) {
    await page.goto(root + path)
    await page.getByRole('heading', { name: 'Entrar no Limiar' }).waitFor()
    assert.equal(page.url(), root + '/login?redirect=' + path)
  }
  assert.deepEqual(calls, [])
  await page.goto(root + '/login?redirect=https://outro.invalid')
  await login(page)
  await page.getByRole('heading', { name: 'Agentes', exact: true }).waitFor()
  assert.equal(page.url(), root + '/agentes')
  await page.goto(root + '/convite/' + randomUUID())
  await page.getByText(/inválido, expirou ou foi revogado/).waitFor()
  await page.goto(root + '/convite/bad')
  await page.getByText(/inválido, expirou ou foi revogado/).waitFor()
  assert.equal(calls.filter((p) => p.endsWith('preview_invite')).length, 1)
})

test('mestre cria campanha, renova link e remove jogador', async (t) => {
  const { page, calls } = await session(t, { master: true })
  page.on('dialog', (dialog) => dialog.accept())
  await page.goto(root + '/campanhas/nova')
  await login(page)
  await page.getByLabel('Nome da campanha').fill(campaign.name)
  await page.getByLabel('Sinopse').fill('Rastros na mata')
  await page
    .getByLabel('Capa', { exact: true })
    .setInputFiles(fileURLToPath(new URL('../../assent/horror.jpg', import.meta.url)))
  await page.getByRole('button', { name: 'Remover', exact: true }).waitFor()
  await capture(page, 'wizard-mobile')
  await page.getByRole('button', { name: 'Salvar rascunho' }).click()
  await page.getByText('Rascunho salvo na conta').waitFor()
  await page.reload()
  assert.equal(await page.getByLabel('Nome da campanha').inputValue(), campaign.name)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Sangue' }).click()
  await page.setViewportSize({ width: 1280, height: 860 })
  await capture(page, 'wizard')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Permitir múltiplos personagens').check()
  await page.getByLabel('Agentes por jogador').fill('2')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Criar campanha' }).click()
  await page.getByRole('heading', { name: campaign.name, level: 1 }).waitFor()
  await page.reload()
  await page.getByText('Rastros na mata').waitFor()
  assert.equal(await page.locator('.campaign').evaluate((el) => el.style.getPropertyValue('--tint')), '#ff777b')
  assert.match(await page.locator('.banner .art img').getAttribute('src'), /^data:image\/webp/)
  await page.getByRole('button', { name: 'Configurações', exact: true }).click()
  await page.getByRole('link', { name: 'Editar campanha' }).click()
  await page.getByLabel('Subtítulo').fill('Novo capítulo')
  await page.getByRole('button', { name: /04.*Revisão/ }).click()
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await page.getByText('Configurações salvas.').waitFor()
  await page.reload()
  await page.getByText('Novo capítulo').waitFor()
  await page.getByRole('button', { name: 'Convidar jogador' }).click()
  const link = page.getByLabel('Link de convite')
  assert.equal(await link.inputValue(), root + '/convite/' + code)
  await page.getByRole('button', { name: 'Regenerar convite' }).click()
  await page.getByText(/Novo convite gerado/).waitFor()
  assert.notEqual(await link.inputValue(), root + '/convite/' + code)
  await page.getByRole('button', { name: 'Jogadores', exact: true }).click()
  await page.getByRole('button', { name: 'Remover', exact: true }).click()
  await page.getByText(/Participante removido/).waitFor()
  assert.ok(calls.includes('/rest/v1/rpc/remove_member'))
})

async function capture(page, name) {
  if (process.env.LIMIAR_CAPTURE)
    await page.screenshot({ path:visualPath('portal-' + name + '.png'), fullPage: true, animations: 'disabled' })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, name)
}
test('login, sessão restaurada, criação dentro da campanha, confirmação, edição e desvinculação sem excluir', async (t) => {
  const { page, calls, sheets } = await session(t, { master: true })
  const button = (name) => page.getByRole('button', { name, exact: true })
  // O aviso de uma gravação anterior ainda pode estar visível durante o próximo evento do iframe.
  const saved = (matches) => page.waitForResponse(response => {
    const request = response.request()
    return response.ok() && request.method() === 'PATCH' &&
      new URL(response.url()).pathname === '/rest/v1/characters' && matches(request.postDataJSON().data)
  })
  await page.goto(root + '/')
  await login(page)
  await page.waitForURL(root + '/agentes')
  await page.getByText('Sua jornada começa aqui').waitFor()
  await capture(page, 'inicio')
  await page.reload()
  await page.getByText('Sua jornada começa aqui').waitFor()
  await page.getByRole('link', { name: 'Campanhas', exact: true }).click()
  await page.getByRole('link', { name: 'Acessar', exact: true }).click()
  await button('Adicionar agente').waitFor()
  await capture(page, 'campanha')
  await button('Adicionar agente').click()
  await button('Criar novo agente').click()
  const editor = page.frameLocator('iframe')
  await editor.getByLabel('Nome do personagem').fill('Iara da Ponte')
  await editor.locator('[data-wizard=origin]').click()
  await editor.locator('[data-origin=investigador]').click()
  await editor.getByRole('button',{name:'Confirmar origem'}).click()
  await editor.locator('[data-wizard=save]').click()
  await page.getByText('Rascunho salvo na conta').waitFor()
  await page.reload()
  assert.equal(await editor.getByLabel('Nome do personagem').inputValue(), 'Iara da Ponte')
  await editor.locator('.origin-inline').getByText('Investigador').waitFor()
  await editor.locator('[data-wizard=next]').click()
  await editor.locator('[data-wizard=class][data-option=Combatente]').click()
  await editor.locator('[data-wizard=next]').click()
  await editor.locator('[data-wizard=suggest]').click()
  await editor.locator('[data-wizard=next]').click()
  await editor.locator('[data-wizard=next]').click()
  await editor.locator('[data-wizard=create]').click()
  await button('Confirmar vinculação').waitFor()
  assert.equal(page.url(), root + '/campanhas/' + campaign.id)
  assert.equal(sheets.length, 1)
  assert.equal(sheets[0].data.resources.hp.max, 23)
  assert.equal(sheets[0].data.trainingPlan.originId, 'investigador')
  assert.equal(sheets[0].data.skills.percepcao.training, 5)
  assert.equal(sheets[0].data.abilities[0].name, 'Faro para Pistas')
  await button('Cancelar').click()
  await page.locator('.choice[aria-pressed=true]').waitFor()
  await capture(page, 'selecao')
  await page.setViewportSize({ width: 1350, height: 900 })
  await capture(page, 'painel')
  await button('Vincular agente').click()
  await button('Confirmar vinculação').click()
  await page.getByText('Agente vinculado à campanha.').waitFor()
  await button('Adicionar agente').click()
  assert.ok(await page.locator('.choice').isDisabled())
  await button('Fechar').click()
  assert.equal(calls.filter((p) => p.endsWith('/campaign_action')).length, 1)
  await page.locator('.campaign-roster').getByLabel('Vida 23 de 23').waitFor()
  await page.locator('.campaign-roster').getByLabel('Sanidade 12 de 12').waitFor()
  page.on('dialog', (d) => d.accept())
  await button('Desvincular').click()
  await page.getByText('Vínculo removido. A ficha foi mantida.').waitFor()
  await page.getByRole('link', { name: 'Agentes', exact: true }).click()
  await page.getByRole('heading', { name: 'Iara da Ponte' }).waitFor()
  await capture(page, 'agentes')
  await page.getByRole('link', { name: 'Acessar ficha' }).click()
  await editor.locator('#character-title').getByText('Iara da Ponte').waitFor()
  const training = editor.getByRole('combobox', { name: 'Treino de Luta', exact: true })
  await training.selectOption('15')
  await Promise.all([
    saved(data => data.text.protection === 'Colete' && data.skills.luta.manualTraining === 15),
    editor.locator('[data-free=protection]').fill('Colete'),
  ])
  await page.getByText('Salvo na conta').waitFor()
  assert.equal(sheets[0].data.text.protection, 'Colete')
  assert.equal(sheets[0].data.skills.luta.manualTraining, 15)
  await editor.getByRole('tab', { name: 'Rituais', exact: true }).click()
  await editor.getByRole('button', { name: 'Biblioteca de rituais' }).click()
  const book = editor.locator('.grimoire')
  await book.locator('[data-entry]').first().waitFor()
  await book.getByLabel('Buscar ritual').fill('eletrocussao')
  await Promise.all([
    saved(data => data.rituals?.some(item => item.name === 'Eletrocussão')),
    book.getByText('Adicionar à ficha', { exact: true }).click(),
  ])
  await book.getByText('Já está na ficha').waitFor()
  await page.keyboard.press('Escape')
  await page.getByText('Salvo na conta').waitFor()
  assert.equal(sheets[0].data.rituals[0].versions.normal.formula, '3d6')
  await page.reload()
  await editor.getByRole('tab', { name: 'Rituais', exact: true }).click()
  await editor.locator('.ritual-card').getByText('Eletrocussão').waitFor()
  await editor.locator('[data-free=protection]').waitFor()
  assert.equal(await editor.locator('[data-free=protection]').inputValue(), 'Colete')
  assert.equal(await editor.locator('#identity-content .origin-link').innerText(), 'Investigador')
  assert.equal(await training.inputValue(), '15')
  await editor.locator('.origin-link').click()
  await editor.locator('[data-origin=policial]').click()
  assert.match(await editor.locator('.origin-diff').innerText(), /Defesa/)
  await Promise.all([
    saved(data => data.trainingPlan?.originId === 'policial'),
    editor.getByRole('button', { name: 'Confirmar origem' }).click(),
  ])
  await page.getByText('Salvo na conta').waitFor()
  assert.equal(sheets[0].data.skills.pontaria.training,5)
  assert.equal(sheets[0].data.skills.investigacao.training,0)
  assert.equal(sheets[0].data.rituals[0].versions.normal.formula, '3d6')
  await button('Sair').click()
  await login(page)
  await page.getByRole('link', { name: 'Acessar ficha' }).click()
  assert.equal(await training.inputValue(), '15')
  assert.equal(await editor.locator('#identity-content .origin-link').innerText(), 'Policial')
})

test('falha do rascunho impede saída, mantém o editor ativo e salva a versão mais recente ao reconectar', async t => {
  const options = { draftOffline: true }
  const { page } = await session(t, options)
  await page.goto(root + '/agentes/novo')
  await login(page)
  const frame = page.frameLocator('iframe')
  const name = frame.getByLabel('Nome do personagem')
  await name.fill('Rascunho A')
  await frame.locator('[data-wizard=exit]').click()
  await page.getByText(/rascunho não foi salvo/).waitFor()
  assert.equal(page.url(), root + '/agentes/novo')
  const prevented = await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', {cancelable:true})))
  assert.ok(prevented)
  await name.fill('Rascunho B')
  options.draftOffline = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await page.getByText('Rascunho salvo na conta').waitFor()
  await page.reload()
  assert.equal(await name.inputValue(), 'Rascunho B')
  await frame.locator('[data-wizard=exit]').click()
  await page.waitForURL(root + '/agentes')
})
test('ao reconectar a ficha do dono consulta só a versão e recarrega apenas quando mudou', async t => {
  const item = { id:randomUUID(), owner_id:user.id, name:'Antes', updated_at:new Date().toISOString(), data:{} }
  const reads = []
  const { page } = await session(t, { sheets:[item], reads })
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, 'any', { value: undefined })
    Object.defineProperty(AbortSignal, 'timeout', { value: undefined })
  })
  await page.goto(root + '/fichas/' + item.id)
  await login(page)
  const title = page.frameLocator('iframe').locator('#character-title')
  await title.getByText('Antes').waitFor()
  const version = page.waitForResponse(r => new URL(r.url()).searchParams.get('select') === 'updated_at')
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await version
  assert.equal(reads.filter(s => s === '*').length, 1)
  item.name = 'Depois'
  item.updated_at = new Date().toISOString()
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await title.getByText('Depois').waitFor()
  assert.equal(reads.filter(s => s === '*').length, 2)
})
test('ficha básica mantém notas longas ao editar, mestre só lê e jogador alheio é bloqueado', async (t) => {
  const item = {
    id: randomUUID(),
    name: 'Agente antiga',
    owner_id: user.id,
    updated_at: new Date().toISOString(),
    data: { notes: 'a'.repeat(14000) },
  }
  const own = await session(t, { sheets: [item] })
  const path = root + '/fichas/' + item.id
  await own.page.goto(path)
  await login(own.page)
  const editor = own.page.frameLocator('iframe')
  await editor.locator('#character-title').getByText(item.name).waitFor()
  await editor.locator('[data-free=protection]').fill('Leve')
  await own.page.getByText('Salvo na conta').waitFor()
  assert.equal(item.data.notes.length, 14000)
  const other = { ...item, owner_id: randomUUID() }
  const master = await session(t, { master: true, sheets: [other] })
  master.group.agents=[{id:other.id,user_id:other.owner_id,pending:false,name:other.name}]
  await master.page.goto(path + '?campanha=' + campaign.id)
  await login(master.page)
  await master.page.getByText('Ficha vinculada · Somente leitura').waitFor()
  assert.equal(master.page.url(),path + '?campanha=' + campaign.id)
  assert.ok(master.calls.includes('/rest/v1/rpc/campaign_play'))
  assert.ok(!master.calls.includes('/rest/v1/characters'))
  assert.equal(await master.page.locator('iframe').count(), 0)
  const player = await session(t, { sheets: [other] })
  await player.page.goto(path)
  await login(player.page)
  await player.page.getByText('Selecione uma ficha da sua conta.').waitFor()
  assert.equal(await player.page.getByText(item.name).count(), 0)
  await player.page.getByRole('button', { name: 'Sair' }).click()
  await login(player.page)
  await player.page.waitForURL(root + '/agentes')
  await player.page.getByText('Sua jornada começa aqui').waitFor()
})

test('temas privados em dois navegadores, conflito de versão e isolamento entre fichas', async t => {
  const options = { sheets: ['Lia', 'Caio'].map(name => ({
    id:randomUUID(), name, owner_id:user.id, updated_at:new Date().toISOString(), data:{},
  })) }
  const open = async (page, index) => {
    await page.goto(root + '/fichas/' + options.sheets[index].id)
    await login(page)
    const frame = page.frameLocator('iframe')
    await frame.locator('[data-action="theme"]').click()
    await frame.locator('#appearance-tab-skills').click()
    await frame.locator('[data-layer="individual"]').click()
    return frame
  }
  const one = await session(t, options)
  const editor = await open(one.page,0)
  await editor.locator('#theme-target').selectOption('character')
  await editor.locator('[data-style="color"]').fill('#FACC15')
  await editor.locator('[data-theme-action="apply"]').click()
  await editor.locator('.appearance-dialog').waitFor({state:'hidden'})
  assert.equal(options.themes.version,1)
  assert.equal(options.themes.library.characters[options.sheets[0].id].skills.byKey.luta.bonus,'#FACC15')
  assert.deepEqual(options.sheets[0].data,{})
  const second = await session(t, options)
  const other = await open(second.page,0)
  await other.locator('[data-style="color"][value="#FACC15"]').waitFor()
  await other.locator('[data-style="color"]').fill('#AC14D3')
  await other.locator('[data-theme-action="apply"]').click()
  await other.locator('.appearance-dialog').waitFor({state:'hidden'})
  assert.equal(options.themes.version,2)
  await editor.locator('[data-action="theme"]').click()
  await editor.locator('[data-theme-action="apply"]').click()
  await editor.getByText(/temas mudaram em outro dispositivo/).waitFor()
  assert.equal(options.themes.version,2)
  const separate = await session(t, options)
  const another = await open(separate.page,1)
  await another.locator('[data-theme-action="apply"]:enabled').waitFor()
  assert.notEqual(await another.locator('[data-style="color"]').inputValue(),'#AC14D3')
})

test('perfil mantém a escala após recarregar e cabe em celular estreito', async t => {
  const { page } = await session(t)
  await page.setViewportSize({width:320,height:720})
  await page.goto(root + '/')
  await login(page)
  await page.getByTitle('Perfil e configurações').click()
  const scale = page.getByRole('slider')
  await scale.press('End')
  await page.getByText(/Escala do portal · 125%/).waitFor()
  await page.getByRole('button',{name:'Fechar',exact:true}).click()
  for (const width of [320,360,390,430,768,1112,1366]) {
    await page.setViewportSize({width,height:720})
    await capture(page,'perfil-zoom-'+width)
  }
  await page.setViewportSize({width:320,height:720})
  await page.reload()
  await page.getByTitle('Perfil e configurações').click()
  assert.equal(await scale.inputValue(),'125')
  await page.getByRole('button',{name:'Voltar a 100%'}).click()
  await page.getByText(/Escala do portal · 100%/).waitFor()
})
test('páginas de agentes, campanhas, regras e ameaças privadas em oito resoluções', async t => {
  const data = [['Maya Duarte','Combatente','Militar'],['Theo Lima','Especialista','Investigador'],['Íris Alves','Ocultista','Acadêmica']]
  const sheets = data.map(([name,job,origin],i) => ({
    id:randomUUID(), name, owner_id:user.id, updated_at:new Date().toISOString(),
    data:{ identity:{ class:job,origin }, progress:{level:4,nex:20},
      resources:{hp:{current:24-i*4,max:32},determination:{current:10+i*2,max:16}} },
  }))
  const {page,group} = await session(t,{sheets,master:true})
  group.threats = [{ id:randomUUID(), name:'Sentinela', details:'LIMIAR/AMEACA/1\n'+JSON.stringify({
    notes:'Informação privada',element:'Energia',vd:'40',hp:'60',defense:'17',type:'Criatura',size:'Grande',
  }) }]
  await page.goto(root+'/')
  await login(page)
  await page.getByRole('heading',{name:sheets[0].name}).waitFor()
  async function check(name) {
    for (const [width,height] of [[360,800],[390,844],[430,932],[768,1024],[1366,768],[1920,1080],[2560,1440],[3840,2160]]) {
      await page.setViewportSize({width,height})
      await page.evaluate(() => document.fonts.ready)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+width)
      if (width === 1366 || width === 390) await capture(page,name+'-'+width)
    }
  }
  await check('biblioteca')
  await page.keyboard.press('Control+k')
  await page.getByLabel('Pesquisar no Limiar').fill('iris')
  await page.getByRole('link',{name:'Íris Alves'}).waitFor()
  await page.getByRole('button',{name:'Fechar',exact:true}).click()
  await page.getByRole('dialog').waitFor({state:'hidden'})
  await page.getByRole('link',{name:'Campanhas',exact:true}).click()
  await page.getByRole('link',{name:'Acessar',exact:true}).waitFor()
  await check('campanhas')
  await page.getByRole('link',{name:'Acessar',exact:true}).click()
  await page.getByRole('button',{name:'Adicionar agente'}).waitFor()
  await check('mesa')
  await page.getByRole('link',{name:'Regras de classe'}).click()
  await page.getByRole('button',{name:'Ocultista'}).click()
  await page.getByText('NEX 99%').waitFor()
  await check('regras')
  await page.getByRole('link',{name:'Ameaças'}).click()
  await page.getByRole('heading',{name:'Sentinela'}).waitFor()
  await check('ameacas')
  await page.getByRole('button',{name:'Apresentar criatura'}).click()
  assert.doesNotMatch(await page.getByRole('dialog').innerText(), /Informação privada|Vida|Defesa|VD/)
})

test('agente local só é copiado após confirmação, sem sessão de mesa, e pode ser vinculado sem duplicar', async t => {
  const {page,sheets,group,calls} = await session(t,{master:true})
  const local = {
    id:'agente-local-1', identity:{name:'Nina',class:'Especialista'}, notes:'Notas da Nina',
    campaignId:'outra-mesa', ownerToken:'segredo-local', progress:{level:1}, skills:{luta:{training:5}},
    abilities:[{name:'Leitura',id:'leitura',category:'paranormal',power:{key:'sensitivo',element:'conhecimento'}}],
  }
  const stored = JSON.stringify({characters:[
    local, {...local,id:'ficha-de-exemplo'}, {...local,id:'outra-conta',cloud:true},
    {...local,id:'agente-alto',identity:{name:'NEX elevado'},progress:{level:20,nex:99}},
  ],liveSessions:{[local.id]:{ownerToken:'segredo-local'}}})
  group.settings.maxNex=30
  await page.goto(root + '/')
  await page.evaluate(raw=>localStorage.setItem('limiar-rpg-v1',raw),stored)
  await login(page)
  await page.getByRole('button',{name:'Agora não'}).click()
  await page.getByRole('link',{name:'Campanhas',exact:true}).click()
  await page.getByRole('link',{name:'Acessar',exact:true}).click()
  const button = name=>page.getByRole('button',{name,exact:true})
  await button('Adicionar agente').click()
  await button('Usar agente local').click()
  const nina=page.locator('.choice').filter({hasText:'Nina'})
  await nina.waitFor()
  assert.equal(await nina.count(),1)
  assert.ok(await page.locator('.choice').filter({hasText:'NEX elevado'}).isDisabled())
  await nina.click()
  await button('Copiar para a conta e vincular').click()
  await button('Cancelar').click()
  assert.equal(sheets.length,0)
  await button('Copiar para a conta e vincular').click()
  await button('Copiar e vincular').click()
  await page.getByText('Agente vinculado à campanha.').waitFor()
  assert.equal(sheets.length,1)
  assert.equal(sheets[0].owner_id,user.id)
  assert.equal(sheets[0].data.notes,local.notes)
  assert.equal(sheets[0].data.abilities[0].name,'Leitura')
  assert.equal(sheets[0].data.abilities[0].power.key,'sensitivo')
  assert.doesNotMatch(JSON.stringify(sheets),/segredo-local|outra-mesa|agente-local-1/)
  assert.equal(group.agents[0].id,sheets[0].id)
  assert.equal(await page.evaluate(()=>localStorage.getItem('limiar-rpg-v1')),stored)
  await button('Adicionar agente').click()
  await button('Usar agente local').click()
  await page.getByText(/Já copiado para a conta/).waitFor()
  assert.equal(await page.locator('.choice:enabled').count(),0)
  assert.equal(calls.filter(p=>p.endsWith('/campaign_action')).length,1)
})

const localKey = 'limiar-rpg-v1'
const avatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yUxkAAAAASUVORK5CYII='
function deviceAgent(id, name) {
  return {
    id, identity:{name, class:'Ocultista',avatar}, notes:'Sala 17', ownerToken:'local-privado',
    attributes:{AGI:2,FOR:1,INT:3,PRE:2,VIG:1}, skills:{luta:{training:5,others:2}},
    abilities:[{id:'talento',name:'Leitura'}], rituals:[{id:'ritual',name:'Sinal'}],
    inventory:[{id:'item',name:'Amuleto',quantity:2}],
  }
}
async function importSession(t,options={}) {
  const result = await session(t,options)
  const {page}=result
  const device = {active:'local-luz',profile:'Maria',characters:[
    deviceAgent('local-luz','Luz'), deviceAgent('local-sol','Sol'), deviceAgent('ficha-de-exemplo','Exemplo')
  ]}
  await page.setViewportSize({width:320,height:690})
  await page.goto(root+'/')
  await page.evaluate(([key,device])=>localStorage.setItem(key, JSON.stringify(device)),[localKey,device])
  await login(page)
  const dialog=page.getByRole('dialog',{name:'Importar fichas locais'})
  await dialog.waitFor()
  const button=name=>page.getByRole('button',{name,exact:true})
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),localKey)
  return {...result,button,dialog,device,stored}
}

test('transferência individual e em lote preserva conteúdo e remove somente o original autorizado',async t=>{
  const {page,button,dialog,device,stored,sheets}=await importSession(t)
  assert.equal(sheets.length,0)
  assert.equal(await dialog.getByRole('checkbox').count(),2)
  assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
  await dialog.getByLabel('Luz').check()
  if(process.env.AGENT_SNAPSHOTS) await page.screenshot({path:visualPath('transfer-mobile.png'),animations:'disabled'})
  await button('Transferir selecionadas (1)').click()
  await dialog.getByText('Salva e conferida na conta').waitFor()
  if(process.env.AGENT_SNAPSHOTS) await page.screenshot({path:visualPath('transferred-mobile.png'),animations:'disabled'})
  assert.deepEqual(await stored(),device)
  assert.equal(sheets.length,1)
  const {data}=sheets[0]
  assert.equal(data.identity.avatar,avatar)
  assert.equal(data.attributes.INT,3)
  assert.equal(data.skills.luta.training,5)
  assert.equal(data.skills.luta.others,2)
  assert.equal(data.abilities[0].name,'Leitura')
  assert.equal(data.rituals[0].name,'Sinal')
  assert.equal(data.inventory[0].quantity,2)
  assert.equal(data.notes,'Sala 17')
  assert.doesNotMatch(JSON.stringify(sheets),/local-privado|local-luz/)
  await button('Remover cópia local').click()
  await button('Cancelar').click()
  assert.deepEqual(await stored(),device)
  await button('Remover cópia local').click()
  await button('Excluir permanentemente').click()
  await dialog.getByText(/Cópia local removida/).waitFor()
  assert.deepEqual(await stored(),{...device,active:'local-sol',characters:device.characters.slice(1)})
  await button('Transferir todas (1)').click()
  await dialog.getByText('Salva e conferida na conta').waitFor()
  await button('Fechar janela').click()
  await button('Gerenciar Sol').waitFor()
  await button('Gerenciar Luz').waitFor()
  assert.equal(sheets.length,2)
  await button('Importar fichas locais').click()
  await dialog.getByText('Salva e conferida na conta').waitFor()
  assert.equal(await dialog.getByRole('checkbox').count(),0)
  assert.equal(sheets.length,2)
  await button('Fechar janela').click()
  await page.reload()
  await button('Gerenciar Sol').waitFor()
  assert.equal(sheets.length,2)
})

test('transferir todas mantém originais e isola falhas de tamanho na conta', async t=>{
  const {page,button,dialog,device,stored,sheets}=await importSession(t)
  await button('Agora não').click()
  await page.setViewportSize({width:1280,height:800})
  device.characters[0].identity.avatar='data:image/png;base64,'+'A'.repeat(1600000)
  await page.evaluate(([key,device])=>localStorage.setItem(key, JSON.stringify(device)),[localKey,device])
  await button('Importar fichas locais').click()
  await button('Transferir todas (2)').click()
  await dialog.getByText(/excedeu o limite da conta/).waitFor()
  await dialog.getByText('Salva e conferida na conta').waitFor()
  if(process.env.AGENT_SNAPSHOTS) await page.screenshot({path:visualPath('transfer-desktop.png'),animations:'disabled'})
  assert.equal((await stored()).characters[0].identity.avatar.length,device.characters[0].identity.avatar.length)
  assert.equal(sheets.length,1)
  assert.equal(sheets[0].name,'Sol')
})

test('importação reconhece cópia antiga da campanha sem sobrescrever as edições online', async t=>{
  const localImport=randomUUID()
  const existing={id:randomUUID(),name:'Luz editada',owner_id:user.id,data:{localImport,notes:'Nova'},updated_at:new Date().toISOString()}
  const {page,sheets}=await session(t,{sheets:[existing]})
  await page.goto(root+'/')
  await page.evaluate(([source, key, marker])=>{
    localStorage.setItem('limiar-rpg-v1',JSON.stringify({characters:[source]}))
    localStorage.setItem(key,marker)
  },[deviceAgent('local-luz','Luz'),'limiar-copia-v1:'+user.id+':local:local-luz',localImport])
  await login(page)
  await page.getByRole('button',{name:'Importar fichas locais'}).click()
  const dialog=page.getByRole('dialog',{name:'Importar fichas locais'})
  await dialog.getByText(/As versões são diferentes/).waitFor()
  assert.equal(await dialog.getByRole('checkbox').count(),0)
  assert.equal(await dialog.getByRole('button',{name:'Remover cópia local'}).count(),0)
  assert.equal(sheets.length,1)
  assert.equal(sheets[0].data.notes,'Nova')
})

test('falha na conferência e nova tentativa não duplicam a ficha e edições impedem apagar o original',async t=>{
  const options={failReadback:true}
  const {page,button,dialog,device,stored,sheets}=await importSession(t,options)
  await dialog.getByLabel('Luz').check()
  await button('Transferir selecionadas (1)').click()
  await dialog.getByRole('alert').waitFor({timeout:15000})
  assert.equal(sheets.length,1)
  assert.deepEqual(await stored(),device)
  assert.equal(await button('Remover cópia local').count(),0)
  options.failReadback=false
  await button('Transferir selecionadas (1)').click()
  await button('Remover cópia local').click()
  assert.equal(sheets.length,1)
  sheets[0].data.notes='Mudou na conta'
  await button('Excluir permanentemente').click()
  await dialog.getByText(/confirmar uma cópia idêntica/).waitFor()
  assert.deepEqual(await stored(),device)
  sheets[0].data.notes='Sala 17'
  await button('Remover cópia local').click()
  device.characters[0].notes='Mudou localmente'
  await page.evaluate(([key,device])=>localStorage.setItem(key, JSON.stringify(device)),[localKey,device])
  await button('Excluir permanentemente').click()
  await dialog.getByText(/A ficha local mudou/).waitFor()
  assert.deepEqual(await stored(),device)
})

test('exclusão online exige confirmação, trata versão desatualizada e atualiza a lista',async t=>{
  const make=name=>({id:randomUUID(),name,owner_id:user.id,data:{},updated_at:new Date().toISOString()})
  const {page,sheets}=await session(t,{sheets:[make('Luz'),make('Sol')]})
  await page.goto(root+'/')
  await login(page)
  const button=name=>page.getByRole('button',{name,exact:true})
  async function ask() {
    await button('Gerenciar Luz').click()
    await button('Excluir agente').click()
    await page.getByText('Tem certeza de que deseja excluir o agente “Luz”? Todos os dados dessa ficha serão perdidos permanentemente.').waitFor()
  }
  await ask()
  await button('Cancelar').click()
  assert.equal(sheets.length,2)
  await ask()
  const version=sheets[0].updated_at
  sheets[0].updated_at='2025-11-17T10:00:00Z'
  await button('Excluir permanentemente').click()
  await page.getByText(/A ficha mudou ou não está mais disponível/).waitFor()
  assert.equal(sheets.length,2)
  await button('Cancelar').click()
  sheets[0].updated_at=version
  await ask()
  await button('Excluir permanentemente').click()
  await page.getByText(/foi excluído da conta/).waitFor()
  await button('Gerenciar Sol').waitFor()
  assert.equal(await button('Gerenciar Luz').count(),0)
  assert.deepEqual(sheets.map(s=>s.name),['Sol'])
})

test('cartões da campanha atualizam PV, PE, SAN e DT pelo canal do mestre sem abrir a ficha',async t=>{
  const env=await muralDatabase(t)
  const sheet={
    identity:{class:'Combatente'}, trainingPlan:{originId:'vitima'}, attributes:{PRE:3},
    progress:{level:2,nex:10,pd:2},dtBonus:1,
    resources:{hp:{current:14,max:20},determination:{current:5,max:8}},
    combat:{conditions:[{dtDelta:-1}],originUse:{loss:4}},
    abilities:[{id:'poder',power:{key:'rituais-eficientes'}}],
    inventory:[{id:'item',quantity:1,effects:[{id:'attr',target:'attribute',key:'PRE',value:1,equipped:false}]}],
  }
  await env.login(env.one)
  const [{id}]=await env.query("insert into public.characters(owner_id,name,data) values($1,'Helena',$2) returning id",[env.one,sheet])
  await env.rpc('campaign_action',env.campaign,'link',id,'')
  await env.login(env.gm)
  let notify
  const socket=ws=>ws.onMessage(raw=>{
    const [join,ref,topic,event,request]=JSON.parse(String(raw))
    const response={}
    if(event==='phx_join'){
      const changes=request.config.postgres_changes.map((c,i)=>({...c,id:i+1}))
      response.postgres_changes=changes
      if(changes.some(c=>c.table==='campaign_agent_updates')){
        assert.ok(changes.every(c=>c.filter==='campaign_id=eq.'+campaign.id))
        notify=()=>{
          const data={schema:'public',table:'campaign_agent_updates',type:'UPDATE',columns:[],record:{},old_record:{}}
          ws.send(JSON.stringify([join,null,topic,'postgres_changes',{ids:[changes.find(c=>c.event==='UPDATE').id],data}]))
        }
      }
    }
    if(ref)ws.send(JSON.stringify([join,ref,topic,'phx_reply',{status:'ok',response}]))
  })
  const options={master:true,member:true,socket,panel:async()=>{
    const rows=await env.query('select * from public.campaign_agent_status($1)',[env.campaign])
    if(!rows.length)return []
    return [...rows,{id:'dois',name:'Dante',user_id:env.two,stats:{...sheet,
      identity:{class:'Ocultista'},trainingPlan:{originId:'cultista-arrependido'},resources:{hp:{current:2,max:15},determination:{current:12,max:12}}}}]
  }}
  const {page,group,calls}=await session(t,options)
  page.setDefaultTimeout(12000)
  group.agents=[{id,name:'Helena',user_id:env.one},{id:'pendente',user_id:env.two,pending:true,name:'Pendente'}]
  await page.goto(root+'/')
  await login(page)
  await page.getByRole('link',{name:'Campanhas',exact:true}).click()
  await page.getByRole('link',{name:'Acessar',exact:true}).click()
  await page.locator('.tabs').getByRole('button',{name:'Agentes',exact:true}).click()
  const panel=page.locator('.campaign-roster')
  const card=panel.locator('article').filter({hasText:'Helena'})
  await panel.getByText('Ao vivo').waitFor()
  await card.getByLabel('Vida 14 de 20').waitFor()
  await card.getByLabel('Pontos de esforço 5 de 8').waitFor()
  await card.getByLabel('Sanidade 13 de 17').waitFor()
  assert.equal(await card.locator('.agent-dt strong').textContent(),'21')
  assert.equal(await panel.locator('article').filter({hasText:'Pendente'}).locator('.agent-vitals,.agent-dt').count(),0)
  for(const width of [1440,320,390]){
    await page.setViewportSize({width,height:850})
    await panel.scrollIntoViewIfNeeded()
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if(process.env.AGENT_SNAPSHOTS)await panel.screenshot({path:visualPath('status-'+width+'.png'),animations:'disabled'})
  }
  sheet.resources.hp.current=0
  sheet.resources.determination.current=0
  sheet.combat.originUse.loss=8
  sheet.dtBonus=3
  await env.login(env.one)
  await env.query('update public.characters set data=$1 where id=$2',[sheet,id])
  await env.login(env.gm)
  notify()
  await card.getByLabel('Vida 0 de 20').waitFor()
  await card.getByLabel('Pontos de esforço 0 de 8').waitFor()
  await card.getByLabel('Sanidade 9 de 17').waitFor()
  assert.equal(await card.locator('.agent-dt strong').textContent(),'23')
  assert.equal(await card.locator('.hp .agent-track i').evaluate(el=>el.style.width),'0%')
  options.panelError=true
  notify()
  await panel.getByRole('alert').waitFor()
  assert.equal(await panel.locator('.agent-vitals').count(),0)
  options.panelError=false
  await panel.getByRole('button',{name:'Tentar novamente'}).click()
  await card.getByLabel('Vida 0 de 20').waitFor()
  assert.equal(page.url(),root+'/campanhas/'+campaign.id)
  assert.ok(calls.includes('/rest/v1/rpc/campaign_agent_status'))
})

test('jogador não consulta o painel nem vê os indicadores na campanha, mesmo sendo dono da ficha',async t=>{
  const {page,group,calls}=await session(t,{member:true})
  group.agents=[{id:randomUUID(),user_id:user.id,name:'Lua',pending:false,class:'Ocultista',nex:35}]
  await page.goto(root+'/')
  await login(page)
  await page.getByRole('link',{name:'Campanhas',exact:true}).click()
  await page.getByRole('link',{name:'Acessar',exact:true}).click()
  await page.locator('.tabs').getByRole('button',{name:'Agentes',exact:true}).click()
  await page.locator('.campaign-roster').getByText('Lua').waitFor()
  assert.equal(await page.locator('.agent-vitals,.agent-dt').count(),0)
  assert.equal(calls.includes('/rest/v1/rpc/campaign_agent_status'),false)
})

test('falha de consulta do combate termina o carregamento e permite atualizar', async t => {
  let offline = true
  const { page } = await session(t, { master:true, member:true, play:async()=>{
    if (offline) throw new Error('MEMBER_REQUIRED')
    return { mode:'classic', links:{}, turns:{ order:[], round:0, position:0, revision:null } }
  } })
  await page.goto(root+'/campanhas/'+campaign.id)
  await login(page)
  await page.getByRole('button',{name:'Combate',exact:true}).click()
  const retry = page.getByRole('alert').getByRole('button',{name:'Atualizar'})
  await retry.waitFor()
  assert.equal(await page.getByText('Consultando turnos…').count(),0)
  offline = false
  await retry.click()
  await page.getByRole('button',{name:'Iniciar combate'}).waitFor()
})
test('controle da campanha persiste modos, turnos e edição autorizada sem anotações privadas',async t=>{
  const env=await muralDatabase(t)
  const {query,login:asUser,campaign:cid,gm,one,rpc}=env
  await asUser(one)
  const original={notes:'Anotação particular',publicNotes:'Entregar a carta',identity:{name:'Vitória',class:'Combatente'},attributes:{PRE:2},progress:{nex:5,pd:1,level:1},
    resources:{hp:{current:20,max:20},determination:{current:3,max:5}},combat:{spent:1},abilities:[{name:'Eco'}]}
  const [{id}]=await query("insert into public.characters(owner_id,name,data) values ($1,'Vitória',$2) returning id",[one,original])
  await rpc('campaign_action',cid,'link',id,'')
  const play=async(action,fields)=>(await rpc('campaign_play',cid,action,fields)).campaign_play
  await play('access',{id,field:'edit',value:true})
  await asUser(gm)
  let signal
  const socket=ws=>ws.onMessage(raw=>{
    const [join,ref,topic,event,request]=JSON.parse(String(raw))
    const response={}
    if(event==='phx_join'){
      const changes=request.config.postgres_changes.map((c,i)=>({...c,id:i+1}))
      response.postgres_changes=changes
      const channel=changes.find(c=>c.table==='play_events'&&c.event==='UPDATE')
      if(channel)signal=()=>{
        const data={schema:'public',table:'play_events',type:'UPDATE',columns:[],record:{},old_record:{}}
        ws.send(JSON.stringify([join,null,topic,'postgres_changes',{ids:[channel.id],data}]))
      }
    }
    if(ref)ws.send(JSON.stringify([join,ref,topic,'phx_reply',{status:'ok',response}]))
  })
  const {page,group}=await session(t,{master:true,member:true,socket,play,panel:()=>query('select * from public.campaign_agent_status($1)',[cid])})
  group.agents=[{id,user_id:one,name:'Vitória',pending:false}]
  page.setDefaultTimeout(10000)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await page.goto(root+'/')
  await login(page)
  await page.getByRole('link',{name:'Campanhas',exact:true}).click()
  await page.getByRole('link',{name:'Acessar',exact:true}).click()
  await page.locator('.tabs').getByRole('button',{name:'Agentes',exact:true}).click()
  const agent=page.locator('.roster-agent')
  await page.getByLabel('Modelo da campanha').selectOption('pd')
  await agent.getByLabel('Pontos de determinação 3 de 5').waitFor()
  if(process.env.MURAL_SNAPSHOTS)await page.screenshot({path:visualPath('modelo-pd.png'),animations:'disabled'})
  assert.equal(await agent.locator('.sanity').count(),0)
  await page.getByLabel('Modelo de Vitória').selectOption('classic')
  await agent.locator('.sanity').waitFor()
  await click('Combate')
  await page.getByLabel('Iniciativa de Vitória').fill('14')
  await click('Iniciar combate')
  await click('Próximo turno')
  await page.getByText('Rodada 2').waitFor()
  page.once('dialog',d=>d.dismiss())
  await click('Resetar turnos')
  await page.getByText('Rodada 2').waitFor()
  page.once('dialog',d=>d.accept())
  await click('Resetar turnos')
  await page.getByText('Rodada 1').waitFor()
  await page.locator('.tabs').getByRole('button',{name:'Agentes',exact:true}).click()
  await agent.locator('.sanity').waitFor()
  assert.equal(await page.getByLabel('Modelo de Vitória').inputValue(),'classic')
  await page.getByRole('link',{name:'Abrir ficha'}).click()
  await page.getByText('Ficha vinculada · Somente leitura').waitFor()
  assert.doesNotMatch(await page.content(),/Anotação particular/)
  await page.getByText('Anotações públicas',{exact:true}).click()
  await page.getByText('Entregar a carta',{exact:true}).waitFor()
  await page.getByText('Habilidades',{exact:true}).first().click()
  await page.getByText('Eco',{exact:true}).first().waitFor()
  await click('Editar ficha')
  const editor=page.frameLocator('iframe')
  await editor.locator('[data-free=protection]').fill('Couro')
  await page.getByText('Salvo na ficha do agente').waitFor()
  if(await editor.locator('#mobile-play').isVisible())await editor.locator('#mobile-play').click()
  await editor.locator('#tab-descricao').click()
  assert.equal(await editor.locator('[data-description=notes]').count(),0)
  assert.equal(await editor.locator('[data-description=publicNotes]').inputValue(),'Entregar a carta')
  await editor.locator('[data-description=publicNotes]').fill('Carta entregue')
  await page.getByText('Salvo na ficha do agente').waitFor()
  await asUser(one)
  const [{data}]=await query('select data from public.characters where id=$1',[id])
  assert.equal(data.notes,original.notes)
  assert.equal(data.text.protection,'Couro')
  assert.equal(data.publicNotes,'Carta entregue')
  assert.deepEqual(data.abilities,original.abilities)
  assert.deepEqual(data.resources,original.resources)
  await play('access',{id,field:'edit',value:false})
  await asUser(gm)
  signal()
  await page.getByText('Ficha vinculada · Somente leitura').waitFor()
  assert.equal(await page.getByRole('button',{name:'Editar ficha'}).count(),0)
  assert.equal(await page.locator('iframe').count(),0)
  await rpc('campaign_action',cid,'unlink',id,'')
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await page.getByText('Ficha indisponível.',{exact:false}).waitFor()
  assert.doesNotMatch(await page.content(),/Carta entregue/)
})

test('ferramentas do mural controlam câmera, grupos, desenho, enigmas e apresentação',async t=>{
  const {env,enter,notifyPlayer}=await muralSession(t)
  const {campaign:cid,rpc}=env
  const {id}=(await rpc('mural_write',cid,null,null,'create',{name:'Anomalia'})).mural_write
  for(const [i,title] of ['Porta','Chave'].entries()){
    await rpc('mural_write',cid,id,i+1,'clue',{title,body:'A frase secreta',visibility:'revealed',kind:'note',x:100+i*300,y:180})
  }
  const gm=await enter(true),player=await enter(false)
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
  const act=name=>click(gm,name)
  const done=()=>gm.getByText('Alterações salvas',{exact:true}).waitFor()
  await act('Murais')
  await gm.locator('.mural-cover').click()
  const door=gm.locator('.mural-pin').filter({hasText:'Porta'})
  const key=gm.locator('.mural-pin').filter({hasText:'Chave'})
  await door.waitFor()
  await act('Câmera e ferramentas')
  await act('Seleção múltipla')
  await door.click();await key.click()
  await act('Agrupar');await done()
  const left=async p=>p.evaluate(el=>parseInt(el.style.left))
  const x=await left(door)
  await door.press('ArrowRight')
  await done()
  assert.equal(await left(door),x+10)
  assert.equal(await left(key),x+310)
  await gm.keyboard.press('Control+z')
  await gm.getByText('Alteração desfeita',{exact:true}).waitFor()
  assert.equal(await left(door),x)
  await gm.keyboard.press('Control+y')
  await gm.getByText('Alteração refeita',{exact:true}).waitFor()
  assert.equal(await left(key),x+310)
  await act('Câmera e ferramentas')
  await act('Desenhar')
  const box=await gm.locator('.mural-viewport').boundingBox()
  await gm.mouse.move(box.x+130,box.y+210)
  await gm.mouse.down()
  await gm.mouse.move(box.x+200,box.y+110,{steps:10});await gm.mouse.up()
  await done()
  await gm.locator('.studio-ink polyline').waitFor()
  await act('Desenhar')
  await act('Minimapa')
  await gm.locator('.studio-map').waitFor()
  const viewport=gm.locator('.mural-viewport')
  await gm.locator('.studio-map').click()
  await gm.waitForFunction(()=>document.querySelector('.mural-viewport').scrollLeft>2000)
  await act('Enquadrar pistas')
  await gm.waitForFunction(()=>document.querySelector('.mural-viewport').scrollLeft<2000)
  const start=await viewport.evaluate(el=>el.scrollLeft)
  await gm.keyboard.down('d');await gm.waitForTimeout(180);await gm.keyboard.up('d')
  assert.ok(await viewport.evaluate(el=>el.scrollLeft)>start)
  await act('Enquadrar pistas')
  await gm.mouse.move(box.x+145,box.y+260)
  await gm.mouse.down({button:'middle'})
  await gm.mouse.move(box.x+65,box.y+260,{steps:4})
  await gm.mouse.up({button:'middle'})
  assert.ok(await viewport.evaluate(el=>el.scrollLeft)>start+70)
  await act('Enquadrar pistas')
  await gm.mouse.move(box.x+197,box.y+217)
  const underCursor=()=>viewport.evaluate(el=>{
    const r=el.getBoundingClientRect(),plane=el.querySelector('.mural-plane').getBoundingClientRect()
    return [(r.left+197-plane.left)*4100/plane.width,(r.top+217-plane.top)*2900/plane.height]
  })
  const beforeZoom=await underCursor()
  await gm.mouse.wheel(0,-100)
  await gm.waitForFunction(()=>document.querySelector('.mural-zoom').innerText.indexOf('100%')===-1)
  const afterZoom=await underCursor()
  assert.ok(afterZoom.every((v,i)=>Math.abs(v-beforeZoom[i])<2))
  await act('Tela cheia')
  await act('Sair da tela cheia')
  await act('Enquadrar pistas')
  await door.click()
  await act('Bloquear posição');await done()
  await gm.getByText('Etiqueta, UV e proteção').click()
  await gm.getByLabel('Mensagem UV').fill('CONFIDENCIAL')
  await act('Salvar mensagem UV');await done()
  await gm.getByText('Etiqueta, UV e proteção').click()
  await gm.getByLabel('Senha do enigma').fill('luz')
  await act('Proteger pista');await done()
  await act('Salvar e apresentar')
  await gm.getByText('Mural apresentado aos jogadores conectados.').waitFor()
  notifyPlayer('INSERT')
  await click(player,'Porta')
  await player.getByLabel('Senha do enigma').fill('luz')
  await click(player,'Desbloquear pista')
  await click(player,'Lanterna UV')
  await player.getByText('CONFIDENCIAL').waitFor()
  await act('Apresentar pista')
  await gm.getByText('Pista apresentada ao público autorizado.').waitFor()
  notifyPlayer('UPDATE')
  await player.getByText(/O mestre destacou/).waitFor()
  if(process.env.MURAL_SNAPSHOTS)await gm.screenshot({path:visualPath('studio-control.png')})
})

async function muralSession(t){
  const env=await muralDatabase(t)
  let notifyPlayer,notifyDice, delayed=false,failRead
  // Exercita a inscrição do SDK sem conexão ao projeto real. A notificação
  // só dispara uma leitura, e a resposta vem das políticas do Postgres local.
  const socket=ws=>ws.onMessage(raw=>{
    const [join,ref,topic,event,request]=JSON.parse(String(raw))
    const response={}
    if(event==='phx_join'){
      const changes=request.config.postgres_changes.map((item,i)=>({...item,id:i+1}))
      assert.deepEqual(changes.map(c=>c.event),['INSERT','UPDATE'])
      const table=changes[0].table
      assert.ok(['mural_events','dice_events'].includes(table))
      assert.ok(changes.every(c=>c.table===table && c.filter==='user_id=eq.'+user.id))
      response.postgres_changes=changes
      const publish=type=>{
        const data={schema:'public',table,type,columns:[],record:{},old_record:{}}
        ws.send(JSON.stringify([join,null,topic,'postgres_changes',{ids:[changes.find(c=>c.event===type).id],data}]))
      }
      if(table==='dice_events')notifyDice=publish
      else notifyPlayer=publish
    }
    if(ref)ws.send(JSON.stringify([join,ref,topic,'phx_reply',{status:'ok',response}]))
  })
  let serial=Promise.resolve()
  const wall=uid=>(command,body)=>{
    const work=serial.then(async()=>{
      await env.login(uid)
      if(command==='mural_events')return env.query('select * from public.mural_events')
      if(command==='campaign_dice'){
        assert.equal(body.p_id,campaignId)
        return (await env.rpc(command,env.campaign,body.p_action,body.p_data)).campaign_dice
      }
      if(command==='handset'){
        assert.equal(body.p_campaign,campaignId)
        const payload=(await env.rpc('handset',env.campaign,body.p_device,body.p_action,body.p_data)).handset
        if(payload.devices)for(const row of payload.devices)row.campaign=campaignId
        return payload
      }
      const {p_board,p_viewer,p_clue,p_action,p_version,p_data}=body
      if(failRead===uid&&command==='mural_read'&&p_board){failRead=null;throw new Error('mural_offline')}
      assert.equal(body.p_campaign,campaignId)
      const params=command==='mural_pulse'?[p_board,body.p_x,body.p_y]:command==='mural_surface'?[body.p_model,body.p_revision]:
        command==='mural_glyphs'?[]:command==='mural_symbols'?[p_board,p_viewer,body.p_seen]:
        ['mural_read','mural_light'].includes(command)?[p_board,p_viewer]:command==='mural_file'?[p_board,p_clue,p_viewer]:
        command==='mural_workspace'?[p_board,p_action,p_data]:[p_board,p_version,p_action,p_data]
      assert.ok(['mural_read','mural_light','mural_file','mural_write','mural_workspace','mural_surface','mural_pulse','mural_glyphs','mural_symbols'].includes(command))
      const result=(await env.rpc(command,env.campaign,...params))[command]
      if(delayed && p_action==='clue'){
        delayed=false
        await new Promise(resolve=>setTimeout(resolve,1400))
      }
      return result
    })
    serial=work.catch(()=>{})
    return work
  }
  const enter=async (master,uid=env.one,phone=false)=>{
    const exec=wall(master?env.gm:uid)
    const {page}=await session(t,{master,member:true,wall:exec,phone:phone?body=>exec('handset',body):undefined,socket:master?undefined:socket})
    page.setDefaultTimeout(12000)
    page.on('dialog',d=>d.accept())
    if(master)await page.setViewportSize({width:1440,height:900})
    await page.goto(root+'/')
    await login(page)
    await page.getByRole('link',{name:'Campanhas',exact:true}).click()
    const ready=page.waitForResponse(r=>r.url().includes('/mural_events'))
    await page.getByRole('link',{name:'Acessar',exact:true}).click()
    await ready
    await page.getByRole('button',{name:'Murais',exact:true}).waitFor()
    return page
  }
  return {env,wall,enter,delay:()=>{delayed=true},currentPlayerSignal:()=>notifyPlayer,notifyPlayer:kind=>notifyPlayer(kind),notifyDice:kind=>notifyDice(kind),failNext:uid=>{failRead=uid}}
}

test('Limpar chat de dados · mestre e jogador, confirmação, seleção e sincronização',async t=>{
  const {env,enter,notifyDice}=await muralSession(t)
  const seed=async(action,data)=>(await env.rpc('campaign_dice',env.campaign,action,{nonce:randomUUID(),...data})).campaign_dice
  await seed('chat',{message:'Preservar a conversa'})
  for(const formula of ['1d4','2d6','3d8','4d10'])await seed('roll',{kind:'free',formula})
  const gm=await enter(true),player=await enter(false)
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
  const modal=p=>p.getByRole('dialog',{name:'Limpar chat de dados?',exact:true})
  const roll=(p,formula)=>p.locator('.dx-cards article').filter({has:p.getByText(formula,{exact:true})})
  const send=async(p,text)=>{
    await p.getByLabel('Mensagem ou rolagem').fill(text)
    await click(p,'Enviar')
    await roll(p,text).waitFor()
  }
  const hidden=async(p,formula)=>roll(p,formula).waitFor({state:'detached'})
  const layout=async p=>assert.ok(await modal(p).evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().width<innerWidth))
  for(const p of [gm,player]){
    await click(p,'Dados e chat da campanha')
    await roll(p,'4d10').waitFor()
    assert.equal(await p.getByTitle('Limpar chat',{exact:true}).count(),1)
    assert.equal(await p.locator('.dx-cards article').filter({hasText:'Preservar a conversa'}).getByRole('button').count(),0)
  }
  await click(player,'Limpar chat')
  await layout(player)
  assert.equal(await modal(player).getByText('Limpar para todos').count(),0)
  assert.equal(await modal(player).getByRole('radio').count(),0)
  await player.keyboard.press('Escape')
  await modal(player).waitFor({state:'detached'})
  await click(roll(player,'2d6'),'Ocultar rolagem')
  await click(modal(player),'Limpar para mim')
  await hidden(player,'2d6')
  await player.getByText('Rolagem ocultada só para você.').waitFor()
  await click(gm,'Atualizar dados')
  await roll(gm,'2d6').waitFor()
  await click(roll(gm,'4d10'),'Remover rolagem')
  await click(modal(gm),'Cancelar')
  await roll(gm,'4d10').waitFor()
  await click(gm,'Limpar chat')
  await modal(gm).getByLabel('Selecionar rolagens').check()
  assert.equal(await modal(gm).getByRole('button',{name:'Limpar para todos'}).isDisabled(),true)
  for(const f of ['1d4','4d10'])await modal(gm).getByRole('checkbox',{name:new RegExp(f)}).check()
  await layout(gm)
  await click(modal(gm),'Limpar para todos')
  await hidden(gm,'4d10')
  await gm.getByText('Rolagens selecionadas ocultadas para todos.').waitFor()
  notifyDice('UPDATE')
  await hidden(player,'1d4')
  await hidden(player,'4d10')
  await roll(player,'3d8').waitFor()
  assert.equal(await player.locator('.dx-tray').count(),0)
  await click(gm,'Limpar chat')
  await modal(gm).getByLabel(/Sessão atual/).check()
  await send(player,'1d12')
  await click(modal(gm),'Limpar para todos')
  await hidden(gm,'3d8')
  await roll(gm,'1d12').waitFor()
  notifyDice('UPDATE')
  await hidden(player,'3d8')
  for(const p of [gm,player]){
    await p.getByText('Preservar a conversa').waitFor()
    await roll(p,'1d12').waitFor()
  }
  await click(player,'Limpar chat')
  await click(modal(player),'Limpar para mim')
  await player.getByText('Chat limpo só para você.').waitFor()
  await hidden(player,'1d12')
  assert.equal(await player.locator('.dx-tray').count(),0)
  await player.reload()
  await click(player,'Dados e chat da campanha')
  await player.getByText('Preservar a conversa').waitFor()
  assert.equal(await player.locator('.dx-cards code').count(),0)
  await click(player,'Histórico')
  await roll(player,'2d6').waitFor()
  assert.equal(await player.locator('.dx-cards article').count(),5)
  assert.equal(await player.getByRole('button',{name:'Limpar chat'}).count(),0)
  await click(gm,'Limpar chat')
  await click(modal(gm),'Limpar para todos')
  await hidden(gm,'1d12')
  await gm.getByText('Chat limpo para todos.').waitFor()
  await gm.getByText('Preservar a conversa').waitFor()
})

test('Dados nativos · mestre e agente no chat, pedido, repetição e animação',async t=>{
  const {env,enter,notifyDice}=await muralSession(t)
  await env.login(env.one)
  const [{id}]=await env.query('insert into public.characters(owner_id,name,data) values($1,$2,$3) returning id',
    [env.one,'Laura',{attributes:{PRE:3,INT:2},skills:{percepcao:{training:5}}}])
  await env.rpc('campaign_action',env.campaign,'link',id,'')
  const master=await enter(true),player=await enter(false)
  const click=(p,n)=>p.getByRole('button',{name:n,exact:true}).click()
  await click(master,'Dados e chat da campanha')
  await click(master,'Mestre')
  await click(master,'Selecionar todos')
  await click(master,'Solicitar teste')
  await master.getByText('Teste enviado.').waitFor()
  notifyDice('INSERT')
  await player.locator('.dx-alert button').click()
  await click(player,'Rolar Percepção')
  await player.locator('.dx-cards code').filter({hasText:'3#d20+5'}).waitFor()
  const values=await player.locator('.dx-cards article').first().locator('.dx-rows b').allTextContents()
  assert.equal(values.length,3)
  assert.equal(await player.locator('.dx-tray canvas').getAttribute('aria-label'),'Dados '+values.join(', '))
  for(const cmd of ['2d6+1d8+5','/private 1d4','/gm d100','/secret d10','Sem ruídos']){
    await player.getByLabel('Mensagem ou rolagem').fill(cmd)
    await click(player,'Enviar')
    await player.waitForFunction(()=>document.querySelector('.dx-chat input')?.value==='')
  }
  await click(master,'Chat')
  await click(master,'Atualizar dados')
  await master.getByText('Sem ruídos').waitFor()
  assert.equal(await master.locator('.dx-cards code').filter({hasText:'1d4'}).count(),0)
  await master.locator('.dx-cards code').filter({hasText:'d100'}).waitFor()
  for(const [cmd,expected] of [['/r 4d6kh3','4d6kh3'],['/roll 2d20kl1','2d20kl1'],['/initiative','Iniciativa'],
    ['/attack','Ataque'],['/sanity','Vontade'],['/damage 2d8+1 fogo','2d8+1'],['/heal 1d6','1d6'],['/repeat','1d6']]){
    await player.getByLabel('Mensagem ou rolagem').fill(cmd)
    await click(player,'Enviar')
    await player.waitForFunction(()=>document.querySelector('.dx-chat input')?.value==='')
    await player.locator('.dx-cards article').first().getByText(expected,{exact:true}).waitFor()
  }
  await player.getByLabel('Mensagem ou rolagem').fill('/help')
  await click(player,'Enviar')
  await player.getByText('/initiative · /sanity',{exact:true}).waitFor()
  await click(player,'Rolar')
  await player.getByLabel('Expressão',{exact:true}).fill('2#d20+2')
  await click(player,'Rolar 2#d20+2')
  const result=player.locator('.dx-cards code').filter({hasText:'2#d20+2'})
  await result.waitFor()
  await click(player.locator('.dx-cards article').first(),'Repetir')
  await result.nth(1).waitFor()
  await click(player,'Histórico')
  await player.locator('.dx-stats').waitFor()
  assert.ok(await player.locator('.dx-body').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
})

test('Dados nativos · seis temas, preferências legadas e navegação sem atalhos obsoletos',async t=>{
  const {enter}=await muralSession(t)
  const page=await enter(false)
  const key='limiar-dados-'+user.id
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const themes=page.locator('.dx-themes button')
  const active=page.locator('.dx-themes button[aria-pressed=true]')
  const options=async()=>{
    await click('Dados e chat da campanha')
    await click('Opções')
    assert.deepEqual(await page.locator('.dx-shell nav button').allTextContents(),['Chat','Rolar','Histórico','Opções','Ajuda'])
    assert.deepEqual(await themes.allTextContents(),['Limiar','Sangue','Morte','Energia','Conhecimento','Medo'])
  }
  await options()
  assert.equal(await active.innerText(),'Limiar')
  for(const theme of ['Obsidiana','Celestial']){
    await page.evaluate(({key,theme})=>localStorage.setItem(key,JSON.stringify({theme,color:'#232323',sound:true,finish:'Cristal'})),{key,theme})
    await page.reload()
    await options()
    assert.equal(await active.innerText(),'Limiar')
    const prefs=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key)
    assert.equal(prefs.theme,'Limiar')
    assert.equal(prefs.color,'')
    assert.equal(prefs.sound,true)
    assert.equal(prefs.finish,'Cristal')
  }
  await click('Energia')
  await page.reload()
  await options()
  assert.equal(await active.innerText(),'Energia')
})

test('Dados nativos · clicar na perícia da ficha vinculada lê o treino no servidor',async t=>{
  const {env,wall}=await muralSession(t)
  await env.login(env.one)
  const data={identity:{name:'Agente Íris'},attributes:{INT:3,PRE:2,FOR:1,VIG:1,AGI:1},skills:{investigacao:{training:5,others:0}}}
  const [{id}]=await env.query('insert into public.characters(owner_id,name,data) values($1,$2,$3) returning id',[env.one,'Agente Íris',data])
  await env.rpc('campaign_action',env.campaign,'link',id,'')
  const sheets=[{id,name:'Agente Íris',owner_id:user.id,updated_at:new Date().toISOString(),data}]
  const {page,group}=await session(t,{member:true,sheets,wall:wall(env.one)})
  group.agents=[{id,user_id:user.id,pending:false,name:sheets[0].name}]
  await page.goto(root+'/fichas/'+id+'?campanha='+campaignId)
  await login(page)
  const frame=page.frameLocator('iframe')
  await frame.locator('#mobile-skills').click()
  await frame.locator('[data-action=roll-skill][data-value=investigacao]').first().click()
  const tray=page.getByRole('dialog',{name:'Dados da campanha'})
  await tray.getByLabel('Bônus',{exact:true}).fill('2')
  await tray.getByRole('button',{name:/Rolar Investigação/}).click()
  await tray.getByText('3#d20+7',{exact:true}).waitFor()
  await tray.getByRole('button',{name:'Fechar dados'}).click()
  await page.reload()
  await page.getByRole('button',{name:'Dados e chat da campanha'}).click()
  await tray.getByText('3#d20+7',{exact:true}).waitFor()
})

test('investigação viva sincroniza dossiês, desenhos, eventos privados, retomada e cursores',async t=>liveInvestigation(await muralSession(t)))
test('símbolos progressivos no mural do mestre e do jogador',async t=>progressiveSymbols(await muralSession(t)))
test('Aplicativos · mestre personaliza a tela, agente retoma nota e recebe e-mail de NPC',async t=>{
 const {env,enter,notifyPlayer}=await muralSession(t)
 const {rpc,one,gm,campaign,query,login}=env
 await login(one)
 const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[one,'Ariadne'])
 await rpc('campaign_action',campaign,'link',id,'')
 await login(gm)
 await rpc('handset',campaign,null,'npc',{label:'Central'})
 const master=await enter(true,one,true),p=await enter(false,one,true)
 const click=(scope,name)=>scope.getByRole('button',{name,exact:true}).click()
 await click(p,'Abrir smartphone')
 const phone=p.locator('.ph-device'),panel=master.locator('.os-console')
 await click(phone,'Notas')
 await phone.getByLabel('Texto da nota').fill('Seguir o rastro')
 await click(phone,'Minimizar aplicativo')
 await click(phone,'Retomar Notas')
 assert.equal(await phone.getByLabel('Texto da nota').inputValue(),'Seguir o rastro')
 await phone.getByText(/Salva · versão/).waitFor()
 await click(phone,'Início do celular')
 await click(master,'Gerenciamento de Dispositivos')
 await click(panel,'Aplicativos')
 await panel.getByRole('checkbox',{name:/Ariadne/}).check()
 await panel.getByRole('combobox',{name:'Aplicativo',exact:true}).selectOption('mail')
 await panel.getByRole('combobox',{name:'Acesso',exact:true}).selectOption('installed')
 await panel.getByLabel('Nome personalizado').fill('Correio')
 await click(panel,'Salvar configuração')
 await panel.locator('button:enabled').filter({hasText:'Restaurar anterior'}).waitFor()
 notifyPlayer('UPDATE')
 await click(phone,'Correio')
 await click(panel,'Usar linha · Central')
 const npc=master.locator('.ph-device')
 await click(npc,'Serviços da campanha')
 await click(npc,'E-mail')
 await click(npc,'+ Criar')
 await npc.getByLabel('Título',{exact:true}).fill('Ofício 21')
 await npc.getByPlaceholder('Descrição ou mensagem').fill('Busca autorizada')
 await npc.getByText('Participantes · 0').click()
 await npc.getByRole('checkbox',{name:/Ariadne/}).check()
 await click(npc,'Enviar e-mail')
 await npc.getByText('Busca autorizada').waitFor()
 notifyPlayer('UPDATE')
 await phone.getByText('Busca autorizada').waitFor()
 await click(phone,'Marcar como lido')
 await click(phone,'Responder')
 assert.match(await phone.getByLabel('Título',{exact:true}).inputValue(),/Ofício 21/)
 await p.setViewportSize({width:375,height:740})
 assert.ok(await phone.evaluate(e=>e.scrollWidth<=e.clientWidth+2))
})
test('OS 2 · compra no aparelho, terminal e isolamento da internet externa',async t=>{
 const {env,enter,notifyPlayer}=await muralSession(t)
 const {rpc,one,gm,campaign,query,login}=env
 await login(one)
 const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[one,'Matheus Rodrigues'])
 await rpc('campaign_action',campaign,'link',id,'')
 const [agent]=(await rpc('handset',campaign,null,'list',{})).handset.devices
 await query('reset role')
 await query('insert into limiar_private.mobile_special(agent) values($1)',[id])
 await login(gm)
 await rpc('handset',campaign,null,'m2_adjust',{targets:[agent.id],mode:'set',cents:500000,nonce:randomUUID()})
 await rpc('handset',campaign,null,'m2_product',{title:'Lanterna',category:'Ferramentas',seller:'Museu',deep:false,cents:15000,stock:6,weight:1,nonce:randomUUID()})
 const master=await enter(true,one,true),p=await enter(false,one,true)
 const click=(scope,name)=>scope.getByRole('button',{name,exact:true}).click()
 await click(master,'Gerenciamento de Dispositivos')
 const panel=master.locator('.os-console')
 await click(panel,'Economia')
 await panel.getByText('Catálogo da campanha',{exact:true}).waitFor()
 await p.setViewportSize({width:390,height:810})
 await click(p,'Abrir smartphone')
 const phone=p.locator('.ph-device')
 await phone.locator('.v2-island').waitFor()
 await click(phone,'Ajustes')
 await phone.getByText('Aparência e Personalização').click()
 await phone.getByRole('combobox',{name:'Superfície',exact:true}).selectOption('energy')
 await phone.locator('.ph-upload input[type=file]').setInputFiles({name:'painel.png',mimeType:'image/png',buffer:Buffer.from(avatar.split(',')[1],'base64')})
 await phone.getByRole('combobox',{name:'Imagem da galeria',exact:true}).locator('option:checked').filter({hasText:'painel.png'}).waitFor({state:'attached'})
 await click(phone,'Salvar aparência')
 await phone.locator('.v2-background[data-skin=energy][style*="blob:"]').first().waitFor()
 await click(phone,'Início do celular')
 await click(phone,'Loja')
 await phone.getByRole('button',{name:'Detalhes de Lanterna',exact:true}).waitFor()
 await phone.getByText('75 produtos',{exact:true}).waitFor()
 await click(phone,'Detalhes de Lanterna')
 await click(phone,'Adicionar ao carrinho')
 await click(phone,'Carrinho · 1')
 await click(phone,'Conferir e pagar')
 await phone.getByText('Entregue',{exact:true}).waitFor()
 assert.ok(await phone.evaluate(e=>e.scrollWidth<=e.clientWidth+2))
 await click(phone,'Início do celular')
 await click(phone,'Limiar OS')
 await click(phone,'Limiar Bank')
 const total=phone.locator('.v2-total')
 await total.filter({hasText:'4.850,00'}).waitFor()
 await panel.getByRole('checkbox',{name:/Matheus Rodrigues/}).check()
 await panel.getByLabel('Valor em reais').fill('0,55')
 await click(panel,'Confirmar movimentação')
 await panel.getByText(/Matheus Rodrigues.*4.850,55/).first().waitFor()
 notifyPlayer('UPDATE')
 await total.filter({hasText:'4.850,55'}).waitFor()
 await click(phone,'Início do celular')
 await click(phone,'Limiar OS')
 await click(phone,'Terminal')
 const input=phone.getByLabel('Comando narrativo')
 await input.fill('who')
 await input.press('Tab')
 assert.equal((await input.inputValue()).trim(),'whoami')
 await input.press('Enter')
 await phone.locator('pre[aria-live]').filter({hasText:'matheus_rodrigues'}).waitFor()
 await input.fill('roll 2d6+3')
 await input.press('Enter')
 const dice=p.getByRole('dialog',{name:'Dados da campanha'})
 await click(dice,'Rolar 2d6+3')
 await dice.locator('.dx-cards article').first().getByText('2d6+3',{exact:true}).waitFor()
 await click(dice,'Fechar dados')
 await click(phone,'Início do celular')
 await click(phone,'Limiar OS')
 await click(phone,'DeepWeb')
 await phone.getByRole('button',{name:'Detalhes de Coração Pulsante',exact:true}).waitFor()
 await phone.getByText('50 produtos',{exact:true}).waitFor()
 await click(phone,'Detalhes de Coração Pulsante')
 await phone.getByText('Detecta presenças próximas.',{exact:true}).waitFor({state:'attached'})
 await click(phone,'Início do celular')
 await click(phone,'Navegador')
 await click(phone,'Internet real')
 await p.route('https://example.org/**',route=>route.fulfill({contentType:'text/html',body:'<p>Externo</p>'}))
 await phone.getByLabel('Endereço externo').fill('https://example.org/')
 await click(phone,'Acessar')
 const frame=phone.locator('iframe')
 await frame.contentFrame().getByText('Externo').waitFor()
 assert.equal(await frame.getAttribute('sandbox'),'allow-scripts')
 assert.equal(await frame.getAttribute('referrerpolicy'),'no-referrer')
 await login(one)
 const wallet=(await rpc('handset',campaign,agent.id,'m2_wallet',{})).handset
 assert.equal(wallet.balance,485055)
})
test('Relógio da campanha · painel do mestre, celular, sincronização e reconexão',async t=>{
 const {env,enter,notifyPlayer,currentPlayerSignal}=await muralSession(t)
 const {one,two,campaign,login,rpc,query}=env
 for(const uid of [one,two]){
   await login(uid)
   const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[uid,uid===one?'Iris':'Luiz'])
   await rpc('campaign_action',campaign,'link',id,'')
 }
 const [second]=(await rpc('handset',campaign,null,'list',{})).handset.devices
 await login(env.gm)
 await rpc('handset',campaign,null,'control',{targets:[second.id],offset:120})
 const gm=await enter(true,one,true),player=await enter(false,one,true)
 const click=(scope,name)=>scope.getByRole('button',{name,exact:true}).click()
 const panel=gm.getByRole('region',{name:'Relógio da campanha'})
 const phone=player.locator('.ph-device')
 await click(player,'Abrir smartphone')
 await phone.locator('.ph-home').waitFor()
 const firstSignal=currentPlayerSignal()
 const other=await enter(false,two,true)
 await click(other,'Abrir smartphone')
 await other.locator('.ph-home').waitFor()
 assert.notEqual(currentPlayerSignal(),firstSignal)
 const face=time=>phone.locator('.ph-face').getByText(time,{exact:true})
 const shown=async time=>{
   await panel.locator('time').filter({hasText:time}).waitFor()
   firstSignal('UPDATE')
   notifyPlayer('UPDATE')
   await face(time).waitFor()
   await other.locator('.ph-face').getByText(time,{exact:true}).waitFor()
   assert.ok((await phone.getByLabel('Trocar linha').innerText()).includes(time))
 }
 assert.equal(await player.getByRole('button',{name:'Gerenciamento de Dispositivos'}).count(),0)
 await click(gm,'Gerenciamento de Dispositivos')
 await click(panel,'Pausar tempo')
 await panel.getByText('Tempo pausado para todos.').waitFor()
 await panel.getByLabel('Nova hora').fill('23:58')
 await click(panel,'Definir horário')
 await shown('23:58')
 for(const width of [1440,390,320]){
   await gm.setViewportSize({width,height:820})
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1))
 }
 await panel.getByLabel('Intervalo em minutos').fill('0')
 assert.equal(await panel.getByRole('button',{name:'Avançar'}).isDisabled(),true)
 await panel.getByLabel('Intervalo em minutos').fill('7')
 await click(panel,'Avançar')
 await shown('00:05')
 await click(panel,'Retroceder')
 await shown('23:58')
 await player.reload()
 await click(player,'Abrir smartphone')
 await face('23:58').waitFor()
 await click(phone,'Relógio')
 await phone.getByText('Relógio da campanha · Pausado').waitFor()
 await click(panel,'Retomar tempo')
 await panel.getByText('Tempo retomado para todos.').waitFor()
 notifyPlayer('UPDATE')
 await phone.getByText('Relógio da campanha · Em curso').waitFor()
 await player.evaluate(()=>{const now=Date.now;Date.now=()=>now()+180000})
 await player.waitForTimeout(1200)
 assert.equal(await phone.locator('h2').filter({hasText:'23:58'}).count(),1)
 await click(phone,'Início do celular')
 await click(phone,'Ajustes')
 await phone.locator('input[type=password]').fill('1432')
 await click(phone,'Definir PIN e bloquear')
 await phone.locator('.ph-lock').waitFor()
 await panel.getByLabel('Nova hora').fill('09:42')
 await click(panel,'Definir horário')
 await panel.locator('time').filter({hasText:'09:42'}).waitFor()
 notifyPlayer('UPDATE')
 await phone.locator('.ph-lock').getByText('09:42',{exact:true}).waitFor()
 await click(panel,'Usar horários individuais')
 await panel.getByText('Horários individuais restaurados.').waitFor()
})

test('smartphone do agente integra NPC, PIN, mensagens e aplicativos',async t=>phoneSession(await muralSession(t)))
test('Limiar OS · prévia isolada, cena ao vivo e entrega de aparelho desbloqueável',async t=>{
 const {env,enter,notifyPlayer}=await muralSession(t)
 const {rpc,one,gm,campaign,query,login}=env
 await login(one)
 const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[one,'Olívia'])
 await rpc('campaign_action',campaign,'link',id,'')
 await login(gm)
 await rpc('handset',campaign,null,'npc',{label:'Lucas'})
 const master=await enter(true,one,true),p=await enter(false,one,true)
 const click=(scope,name)=>scope.getByRole('button',{name,exact:true}).click()
 await click(master,'Gerenciamento de Dispositivos')
 await click(p,'Abrir smartphone')
 const phone=p.locator('.ph-device'),panel=master.locator('.os-console')
 await click(panel,'Manifestações')
 await panel.getByRole('checkbox',{name:/Olívia/}).check()
 await click(panel,'Mensagem impossível')
 await panel.getByLabel('Texto da manifestação').fill('Eco do arquivo')
 await panel.getByLabel('Duração (s)').fill('80')
 await click(panel,'Simulador')
 await panel.locator('.os-preview').getByText('Eco do arquivo').waitFor()
 assert.equal(await phone.locator('.os-scene').count(),0)
 await click(panel,'Editor de sequências')
 await click(panel,'Executar agora')
 await panel.getByText('Encerrar e restaurar').waitFor()
 notifyPlayer('UPDATE')
 await phone.getByText('Eco do arquivo').waitFor()
 await click(panel,'Encerrar e restaurar')
 await panel.getByText('Encerrar e restaurar').waitFor({state:'hidden'})
 notifyPlayer('UPDATE')
 await phone.getByText('Eco do arquivo').waitFor({state:'hidden'})
 await click(panel,'Dispositivos')
 await panel.getByLabel('Título do item').fill('Telefone de Lucas')
 await panel.getByLabel('Senha narrativa').fill('floresta')
 await panel.getByRole('checkbox',{name:/Olívia/}).check()
 await panel.getByLabel('Publicar para a seleção').check()
 await panel.getByLabel(/Conteúdo ·/).fill('Chave no porão')
 await click(panel,'Salvar item')
 await panel.locator('.os-entry').getByText(/Telefone de Lucas/).waitFor()
 notifyPlayer('UPDATE')
 await click(phone,'Aparelhos')
 await phone.getByText(/Telefone de Lucas/).click()
 await phone.getByLabel('Senha narrativa').fill('floresta')
 await click(phone,'Desbloquear')
 await phone.getByText('Chave no porão').waitFor()
 assert.ok(await phone.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 await master.setViewportSize({width:375,height:740})
 assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+2))
})
test('chamada WebRTC entre duas sessões transmite áudio e encerra as trilhas',async t=>phoneVoice(await muralSession(t)))
test('mídias do smartphone, loja, rede, efeitos temporários e reconexão',async t=>phoneMedia(await muralSession(t)))
test('mural com 150 pistas navega além da origem e libera recursos ao fechar',async t=>largeInvestigation(await muralSession(t)))

test('jogadores investigam em duas sessões, debatem e apresentam sem expor o caderno',async t=>{
  const {env,enter,notifyPlayer}=await muralSession(t)
  const {rpc,campaign,login,one,two,query}=env
  const {id}=(await rpc('mural_write',campaign,null,null,'create',{name:'Caso 17',allow_notes:true})).mural_write
  await rpc('mural_write',campaign,id,1,'present',{})
  await rpc('mural_workspace',campaign,id,'permission',{value:true})
  for(const [uid,name] of [[one,'Lia'],[two,'Theo']]){
    await login(uid)
    const [agent]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[uid,name])
    await rpc('campaign_action',campaign,'link',agent.id,'')
  }
  const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  const a=await enter(false),b=await enter(false,two)
  const act=name=>click(a,name)
  const panel=a.locator('.mural-panel')
  const back=()=>act('Voltar às ferramentas')
  const shot=async name=>{
    if(process.env.MURAL_SNAPSHOTS)await a.screenshot({path:visualPath('caso-'+name+'.png'),animations:'disabled'})
  }
  await click(a,'Murais')
  await a.locator('.mural-cover').click()
  await act('D20 · Dados e chat')
  await a.getByLabel('Mensagem ou rolagem').waitFor()
  await act('Fechar dados')
  await act('Investigar')
  await shot('ferramentas')
  await act('Caderno pessoal')
  await panel.getByLabel('Anotação privada').fill('Meu diário particular')
  await act('Salvar no caderno')
  await panel.getByText('Meu diário particular').waitFor()
  await act('Enviar em segredo')
  await panel.getByLabel('Destinatário').selectOption({index:1})
  await panel.getByLabel('Mensagem privada').fill('Encontre-me na ponte.')
  await act('Enviar segredo')
  await panel.locator('.case-private').waitFor({state:'hidden'})
  await back()
  await act('Adicionar pista')
  for(const title of ['Hospital','Chave']){
    await panel.getByLabel('Título',{exact:true}).fill(title)
    await panel.getByLabel('Texto da pista').fill('Registro '+title)
    await act('Publicar pista')
    await a.locator('.mural-pin').filter({hasText:title}).waitFor()
  }
  await act('↶ Desfazer')
  await a.locator('.mural-pin').filter({hasText:'Chave'}).waitFor({state:'hidden'})
  await act('↷ Refazer')
  await a.locator('.mural-pin').filter({hasText:'Chave'}).waitFor()
  await back()
  await act('Objetivos')
  await panel.getByLabel('Novo objetivo').fill('Entrevistar o médico')
  await act('Adicionar objetivo')
  await panel.getByRole('checkbox',{name:'Entrevistar o médico'}).click()
  await panel.getByText(/1 de 1 objetivos/).waitFor()
  await back()
  await act('Deduções')
  await panel.getByLabel('Hospital').check()
  await panel.getByLabel('Chave').check()
  await panel.getByLabel('Conclusão').fill('A chave abre o hospital.')
  await act('Compartilhar dedução')
  await panel.locator('.case-card').getByText('A chave abre o hospital.').waitFor()
  await shot('deducao')
  await act('Apresentar')
  await a.getByRole('dialog',{name:'Apresentação da dedução'}).waitFor()
  notifyPlayer('UPDATE')
  const slide=b.getByRole('dialog',{name:'Apresentação da dedução'})
  await slide.getByText('A chave abre o hospital.').waitFor()
  await click(slide,'Concordo 0')
  await slide.getByText(/Concordo/).filter({hasText:'1'}).waitFor()
  await click(slide,'Complementos · 0')
  await slide.getByLabel('Complementar a discussão').fill('Vi uma porta azul.')
  await click(slide,'Enviar complemento')
  await slide.locator('.case-reply').getByText('Vi uma porta azul.').waitFor()
  await click(slide,'Voltar ao mural')
  await click(b,'Investigar')
  await click(b,'Segredos')
  await b.getByText('Encontre-me na ponte.').waitFor()
  assert.doesNotMatch(await b.locator('.mural-window').innerText(),/Meu diário particular/)
  await act('Voltar ao mural')
  await act('Fechar painel')
  await a.locator('.mural-pin').filter({hasText:'Hospital'}).click()
  await act('Favoritar')
  await panel.getByLabel('Comentário',{exact:true}).fill('A porta azul está fechada.')
  await act('Comentar')
  await panel.locator('.case-card').getByText('A porta azul está fechada.').waitFor()
  await panel.getByText('Conectar evidências').click()
  await panel.getByLabel('Outra evidência').selectOption({index:1})
  await panel.getByLabel('Descrição da conexão').fill('Fechadura')
  await act('Criar conexão')
  await a.locator('.mural-wires path').waitFor({state:'attached'})
  assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
})

test('imagens livres em WebP podem ser ajustadas pelo jogador autorizado sem perder transparência',async t=>{
  const {env,enter}=await muralSession(t)
  const {rpc,campaign}=env
  const {id}=(await rpc('mural_write',campaign,null,null,'create',{name:'Sombra',allow_notes:true})).mural_write
  await rpc('mural_write',campaign,id,1,'present',{})
  await rpc('mural_workspace',campaign,id,'permission',{value:true})
  const page=await enter(false)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await click('Murais')
  await page.locator('.mural-cover').click()
  assert.equal(await page.locator('.mural-options').count(),0)
  await click('Investigar')
  await click('Adicionar pista')
  const webp=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=80;c.height=120
    const ctx=c.getContext('2d')
    ctx.fillStyle='#cea3e5';ctx.fillRect(25,12,30,96)
    return c.toDataURL('image/webp').split(',')[1]
  })
  await page.getByLabel('Tipo de pista').selectOption('free')
  await page.getByLabel('Título',{exact:true}).fill('Selo')
  await page.locator('input[type=file]').setInputFiles({name:'selo.webp',mimeType:'image/webp',buffer:Buffer.alloc(100)})
  await click('Publicar pista')
  await page.getByText(/Arquivo inválido/).waitFor()
  await page.locator('input[type=file]').setInputFiles({name:'selo.webp',mimeType:'image/webp',buffer:Buffer.from(webp,'base64')})
  await click('Publicar pista')
  await page.waitForSelector('.loose[style*="width: 200px"] img')
  const pixels=await page.locator('.loose img').evaluate(img=>{
    const c=document.createElement('canvas')
    const ctx=c.getContext('2d')
    ctx.drawImage(img,0,0)
    return [0,40].map(x=>ctx.getImageData(x,45,1,1).data[3])
  })
  assert.deepEqual(pixels,[0,255])
  await click('Fechar painel')
  await click('Selo')
  await page.getByRole('slider',{name:'Rotação'}).press('ArrowRight')
  await page.getByText('Alterações salvas',{exact:true}).waitFor()
  if(process.env.MURAL_SNAPSHOTS)await page.screenshot({path:visualPath('mural-webp.png')})
  await click('Fechar painel')
  await click('Fechar mural')
  await page.locator('.mural-cover').click()
  await page.waitForSelector('.loose[style*="1deg"] img')
  await click('Selo')
  assert.equal(await page.getByRole('slider',{name:'Rotação'}).inputValue(),'1')
})

test('aparência sincronizada tem prévia, cancelamento e sons locais sem mover as pistas',async t=>{
  const {env,enter,notifyPlayer}=await muralSession(t)
  const {rpc,campaign}=env
  const board=(await rpc('mural_write',campaign,null,null,'create',{name:'Os desaparecidos do vale'})).mural_write.id
  const view=async()=>(await rpc('mural_read',campaign,board,null)).mural_read
  const save=async(action,data)=>rpc('mural_write',campaign,board,(await view()).version,action,data)
  const content=(await readFile(new URL('../../conta/assets/retrato.jpg',import.meta.url))).toString('base64')
  await save('clue',{kind:'note',title:'Último avistamento',body:'A câmera parou às 23h40. Quem ainda tinha a chave?',visibility:'revealed',x:320,y:290})
  await save('clue',{kind:'photo',title:'A testemunha',mime:'image/jpeg',content,visibility:'revealed',x:650,y:160})
  await save('clue',{kind:'document',title:'Registro da portaria',body:'02 JAN   •   Entrada norte\n00h10   —   Sem registro de saída.',visibility:'revealed',x:965,y:355})
  await save('clue',{kind:'note',title:'Ponto de encontro',body:'Estação velha, na margem do rio. Investigar o túnel.',visibility:'revealed',x:630,y:555})
  const [a,b,c,d]=(await view()).clues.sort((a,b)=>a.y-b.y)
  await save('connect',{a:a.id,b:b.id,color:'#eb5368'})
  await save('connect',{a:a.id,b:c.id,color:'#eb5368'})
  await save('connect',{a:c.id,b:d.id,color:'#57badb',pattern:'dash'})
  await save('present',{})
  const gm=await enter(true),player=await enter(false)
  const btn=(page,name)=>page.getByRole('button',{name,exact:true})
  const pick=name=>gm.getByRole('radio',{name,exact:true})
  const open=async()=>btn(await gm.locator('.mural-window').count()?gm.locator('.mural-window'):gm.locator('.mural-shelf'),'Aparência do mural').click()
  const apply=()=>btn(gm,'Aplicar à campanha').click()
  const stage=(page,key)=>page.locator('.mural-stage[data-surface='+key+']').waitFor()
  const shot=async(page,name)=>{
    if(process.env.MURAL_SNAPSHOTS){
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:visualPath('surface-'+name+'.png'),animations:'disabled'})
    }
  }
  for(const page of [gm,player]){
    await btn(page,'Murais').click()
    await page.locator('.mural-cover').waitFor()
    if(page===player)assert.equal(await btn(page,'Aparência do mural').count(),0)
    if(page===gm){
      await open()
      assert.equal(await pick('Cortiça').isChecked(),true)
      await pick('Cortiça').press('ArrowRight')
      assert.equal(await pick('Quadro Negro').isChecked(),true)
      await shot(gm,'picker')
      await btn(gm,'Cancelar').click()
    }
    await page.locator('.mural-cover').click()
    await stage(page,'cork')
    await page.locator('.mural-pin.photo img').evaluate(img=>img.decode())
  }
  await shot(gm,'cork')
  const coords=()=>player.locator('.mural-pin').evaluateAll(pins=>pins.map(el=>[el.dataset.clue,el.style.cssText]))
  const positions=await coords()
  assert.equal(await btn(player,'Aparência do mural').count(),0)
  await player.evaluate(()=>{
    window.clips=[]
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      const data=this.buffer.getChannelData(0)
      window.clips.push(data.reduce((s,n)=>s+n*n,0))
      return start.apply(this,args)
    }
  })
  const toggle=()=>btn(player,'Câmera e ferramentas').click()
  await toggle()
  const sound=player.getByLabel('Sons do mural')
  assert.equal(await sound.isChecked(),false)
  await sound.check()
  await toggle()
  await open()
  await pick('Quadro Negro').check()
  await apply()
  await stage(gm,'chalk')
  notifyPlayer('UPDATE')
  await stage(player,'chalk')
  assert.deepEqual(await coords(),positions)
  await shot(gm,'chalk')
  await shot(player,'player')
  await player.locator('.mural-pin.note').first().click()
  await btn(player,'Fechar painel').click()
  assert.equal(await player.evaluate(()=>window.clips.length),2)
  await gm.setViewportSize({width:360,height:800})
  await open()
  await pick('Normal').check()
  await shot(gm,'mobile')
  assert.ok(await gm.locator('.surface-picker').evaluate(el=>el.closest('dialog').scrollWidth<=el.closest('dialog').clientWidth+1))
  await apply()
  await stage(gm,'normal')
  notifyPlayer('UPDATE')
  await stage(player,'normal')
  assert.deepEqual(await coords(),positions)
  await player.locator('.mural-pin.photo').click()
  await btn(player,'Fechar painel').click()
  await toggle()
  await sound.uncheck()
  await toggle()
  await player.locator('.mural-pin.photo').click()
  const clips=await player.evaluate(()=>window.clips)
  assert.equal(clips.length,3)
  assert.equal(new Set(clips).size,3)
  assert.ok(clips.every(energy=>energy>0))
  await gm.reload()
  await btn(gm,'Murais').click()
  await gm.locator('.mural-cover').click()
  await stage(gm,'normal')
  await open()
  assert.equal(await pick('Normal').isChecked(),true)
})

test('lanterna na imagem acompanha foco, toque, camadas, alfinete, giro e atualização em outra sessão',async t=>{
  const {env,enter,notifyPlayer}=await muralSession(t)
  const {rpc,campaign}=env
  const board=(await rpc('mural_write',campaign,null,null,'create',{name:'Arquivo 07'})).mural_write.id
  const view=async()=>(await rpc('mural_read',campaign,board,null)).mural_read
  async function save(action,data){
    return rpc('mural_write',campaign,board,(await view()).version,action,data)
  }
  const base=await browser.newPage()
  const content=await base.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=1200;c.height=600
    const g=c.getContext('2d')
    g.fillStyle='#151b24';g.fillRect(0,0,c.width,c.height)
    g.fillStyle='#516079';g.font='32px monospace';g.fillText('ARQUIVO 07  /  ANEXO B',40,70)
    g.strokeStyle='#2b364a'
    for(let x=0;x<1200;x+=50)g.strokeRect(x,0,50,600)
    return c.toDataURL().split(',')[1]
  })
  await base.close()
  await save('clue',{kind:'photo',title:'Negativo',image_style:'free',mime:'image/png',content,visibility:'revealed',x:300,y:200})
  const photo=(await view()).clues[0]
  await save('arrange',{id:photo.id,revision:photo.image.revision,free:true,size:520,angle:0,layer:3})
  await save('clue',{kind:'note',title:'Sinal',body:'Examinar a imagem',visibility:'revealed',x:750,y:210})
  const note=(await view()).clues.find(c=>c.id!==photo.id)
  await save('connect',{a:photo.id,b:note.id,color:'#de3149'})
  await save('present',{})
  const gm=await enter(true),player=await enter(false)
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
  const shot=async(p,name)=>{if(process.env.MURAL_SNAPSHOTS)await p.screenshot({path:visualPath(name+'.png')})}
  for(const page of [gm,player]){
    await click(page,'Murais')
    await page.locator('.mural-cover').click()
    await page.waitForSelector('.loose[style*="height: 260px"] img')
  }
  const pin=gm.locator('.mural-pin.loose')
  const wire=gm.locator('.mural-wires path')
  const focus=player.locator('.uv-switch')
  assert.match(await wire.getAttribute('d'),/410,160/)
  await pin.click()
  await click(gm,'Tinta UV na imagem')
  await click(gm,'+ Texto UV')
  await gm.getByLabel('Texto invisível').fill('CHAVE UV')
  await gm.getByLabel('Texto invisível').press('u')
  assert.equal(await gm.locator('.uv-switch').getAttribute('aria-pressed'),'false')
  await gm.getByLabel('Texto invisível').fill('CHAVE UV')
  const surface=gm.locator('.uv-surface')
  const r=await surface.boundingBox()
  await gm.mouse.click(r.x+.5*r.width,r.y+.29*r.height)
  await click(gm,'Desenhar UV')
  await gm.mouse.move(r.x+.19*r.width,r.y+.68*r.height)
  await gm.mouse.down()
  await gm.mouse.move(r.x+.81*r.width,r.y+.68*r.height,{steps:26})
  await gm.mouse.up()
  await click(gm,'Mover')
  await gm.getByLabel('Rotação UV',{exact:true}).press('ArrowRight')
  await gm.getByLabel('Tamanho UV',{exact:true}).press('ArrowRight')
  await shot(gm,'uv-editor')
  await click(gm,'Testar luz')
  await gm.mouse.move(r.x+.5*r.width,r.y+.29*r.height)
  await surface.locator('.uv-ink[style*="opacity: 1"]').waitFor()
  await click(gm,'Salvar tinta UV')
  await gm.locator('.uv-editor').waitFor({state:'hidden'})
  notifyPlayer('UPDATE')
  await player.locator('.loose .mural-thumb[data-uv=true]').waitFor()
  assert.equal(await player.locator('.uv-ink').count(),0)
  assert.ok(!(await player.content()).includes('CHAVE UV'))
  await player.keyboard.press('u')
  await player.locator('.uv-switch[aria-pressed=true]').waitFor()
  const screen=player.locator('.loose .uv-ink')
  await screen.waitFor({state:'attached'})
  const slider=player.getByLabel('Tamanho do foco UV')
  await slider.press('Home')
  const bbox=await screen.boundingBox()
  const px=bbox.x+.26*bbox.width,py=bbox.y+.68*bbox.height
  await player.mouse.move(px,py)
  await player.waitForFunction(()=>getComputedStyle(document.querySelector('.loose .uv-ink')).opacity==='1')
  assert.match(await screen.evaluate(el=>getComputedStyle(el).maskImage),/radial-gradient/)
  const frame=await player.screenshot()
  const levels=await player.evaluate(async({src,x,y,far})=>{
    const img=new Image()
    img.src='data:image/png;base64,'+src
    await img.decode()
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
    return [x,far].map(z=>Math.max(...ctx.getImageData(z-2,y-4,5,9).data.filter((_,i)=>i%4===1)))
  },{src:frame.toString('base64'),x:Math.round(px),y:Math.round(py),far:Math.round(bbox.x+.74*bbox.width)})
  assert.ok(levels[0]>120&&levels[1]<90,'luz local '+levels)
  await shot(player,'uv-jogador')
  const before=await screen.evaluate(el=>el.style.getPropertyValue('--spot'))
  await screen.evaluate((el,{x,y})=>el.closest('.mural-viewport').dispatchEvent(new PointerEvent('pointermove',{
    pointerType:'touch',isPrimary:true,clientX:x,clientY:y,bubbles:true})),{x:px+15,y:py})
  await player.waitForFunction(v=>document.querySelector('.loose .uv-ink').style.getPropertyValue('--spot')!==v,before)
  await player.waitForFunction(()=>document.querySelector('.uv-beam').style.opacity==='1')
  await screen.evaluate(el=>el.closest('.mural-viewport').dispatchEvent(new PointerEvent('pointerup',{
    pointerType:'touch',isPrimary:true,bubbles:true})))
  await player.waitForFunction(()=>document.querySelector('.uv-beam').style.opacity==='0')
  await player.mouse.move(2,2)
  await player.waitForFunction(()=>getComputedStyle(document.querySelector('.loose .uv-ink')).opacity==='0')
  await focus.click()
  await focus.click()
  assert.equal(await slider.inputValue(),'36')
  await slider.press('u')
  await player.locator('.mural-pin.loose').click()
  await click(player,'Ampliar fotografia')
  await player.locator('.mural-photo img').evaluate(img=>img.decode())
  await click(player,'Girar 90°')
  await player.keyboard.press('u')
  await player.locator('.mural-photo.uv-on .uv-ink').waitFor({state:'attached'})
  assert.equal(await focus.getAttribute('aria-pressed'),'false')
  await player.locator('.mural-photo').hover()
  await player.locator('.uv-examine .uv-beam[style*="opacity: 1"]').waitFor()
  await player.keyboard.press('Escape')
  await click(player,'Fechar painel')
  await focus.click()
  const change=async(label,value)=>{
    await gm.getByLabel(label,{exact:true}).evaluate((el,v)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v)
      el.dispatchEvent(new Event('input',{bubbles:true}))
    },value)
    await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  }
  await change('Cor do alfinete','#22ccee')
  notifyPlayer('UPDATE')
  await player.locator('.uv-tack[style*="22ccee"]').waitFor()
  await gm.getByLabel('Ligar barbantes ao alfinete').uncheck()
  await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  assert.match(await wire.getAttribute('d'),/410,290/)
  await gm.getByLabel('Ligar barbantes ao alfinete').check()
  await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  await change('Rotação',90)
  assert.match(await wire.getAttribute('d'),/540,290/)
  await gm.getByLabel('Exibir alfinete').uncheck()
  await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  assert.equal(await pin.locator('.uv-tack').count(),0)
  await gm.getByLabel('Estilo da imagem').selectOption('photo')
  await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  notifyPlayer('UPDATE')
  await player.locator('.mural-pin.photo .uv-ink').waitFor({state:'attached'})
  await click(gm,'Tinta UV na imagem')
  await gm.setViewportSize({width:390,height:844})
  assert.equal(await gm.locator('.uv-editor option').count(),2)
  await gm.getByLabel('Texto invisível').fill('OUTRO ENIGMA')
  await shot(gm,'uv-editor-mobile')
  assert.ok(await gm.locator('.uv-editor').evaluate(el=>el.closest('dialog').scrollWidth<=el.closest('dialog').clientWidth+1))
  await click(gm,'Excluir camada')
  await click(gm,'Excluir camada')
  await click(gm,'Salvar tinta UV')
  await gm.locator('.uv-editor').waitFor({state:'hidden'})
  notifyPlayer('UPDATE')
  await player.locator('.mural-pin.photo .uv-ink').waitFor({state:'detached'})
})

test('imagens livres sincronizam o enquadramento e a exclusão confirmada com o celular',async t=>{
  const {enter,notifyPlayer}=await muralSession(t)
  const gm=await enter(true), player=await enter(false)
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
  const shot=async(page,file)=>{
    if(process.env.MURAL_SNAPSHOTS)await page.screenshot({path:visualPath(file+'.png')})
  }
  await click(gm,'Murais')
  await click(gm,'Criar mural')
  await gm.getByLabel('Nome do mural').fill('O sinal')
  await gm.locator('dialog form .primary').click()
  await gm.locator('.mural-stage').waitFor()
  await click(gm,'Nova pista')
  const png=await gm.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=300;c.height=150
    const ctx=c.getContext('2d')
    ctx.strokeStyle='#e3b568';ctx.lineWidth=6
    ctx.beginPath();ctx.ellipse(150,75,142,68,0,0,2*Math.PI);ctx.stroke()
    ctx.beginPath();ctx.arc(150,75,60,0,2*Math.PI);ctx.stroke()
    ctx.fillStyle='#f7e5bf';ctx.beginPath();ctx.arc(150,75,19,0,2*Math.PI);ctx.fill()
    return c.toDataURL().split(',')[1]
  })
  await gm.getByLabel('Tipo de pista').selectOption('photo')
  await gm.locator('input[type=file]').setInputFiles({name:'sinal.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})
  await gm.getByLabel('Tipo de pista').selectOption('free')
  await gm.getByLabel('Título',{exact:true}).fill('Olho dourado')
  await gm.getByLabel('Visibilidade').selectOption('revealed')
  await click(gm,'Salvar pista')
  const pin=gm.locator('.mural-pin.loose')
  await gm.waitForSelector('.loose[style*="height: 150px"] img')
  assert.deepEqual(await pin.evaluate(el=>{
    const css=getComputedStyle(el)
    return [el.textContent,css.borderWidth,css.padding,css.backgroundColor,css.boxShadow,getComputedStyle(el,'::before').display]
  }),['','0px','0px','rgba(0, 0, 0, 0)','none','none'])
  await click(gm,'Salvar e apresentar')
  await gm.getByText('Mural apresentado aos jogadores conectados.').waitFor()
  notifyPlayer('INSERT')
  await player.waitForSelector('.loose[style*="height: 150px"] img')
  const {x,y,width,height}=await pin.boundingBox()
  const left=await pin.evaluate(el=>el.offsetLeft)
  await gm.mouse.move(x+width/2,y+height/2)
  await gm.mouse.down()
  await gm.mouse.move(x+width/2+70,y+height/2+45,{steps:5})
  await gm.mouse.up()
  await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  assert.equal(await pin.evaluate(el=>el.offsetLeft),left+70)
  await pin.click()
  const adjust=async (label,value)=>{
    await gm.getByRole('slider',{name:label}).evaluate((el,n)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,n)
      el.dispatchEvent(new Event('input',{bubbles:true}))
    },value)
  }
  await adjust('Tamanho',360)
  await adjust('Rotação',-35)
  await adjust('Camada',4)
  await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  await shot(gm,'mural-livre')
  const style=gm.getByLabel('Estilo da imagem')
  await style.selectOption('photo')
  await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  await gm.locator('.mural-pin.photo strong').getByText('Olho dourado').waitFor()
  await style.selectOption('free')
  await gm.getByText('Alterações salvas',{exact:true}).waitFor()
  notifyPlayer('UPDATE')
  await player.waitForSelector('.loose[style*="height: 180px"][style*="-35deg"] img')
  await player.waitForFunction(()=>{
    const rect=document.querySelector('.loose').getBoundingClientRect()
    return rect.left>=0 && rect.right<=innerWidth
  })
  assert.deepEqual(await player.locator('.loose').evaluate(el=>[el.offsetWidth,el.offsetLeft,el.style.zIndex]),[360,left+70,'55'])
  await shot(player,'mural-livre-celular')
  await click(player,'Olho dourado')
  await player.locator('.mural-panel').waitFor()
  assert.equal(await player.getByLabel('Estilo da imagem').count(),0)
  await click(gm,'Fechar painel')
  await click(gm,'Fechar mural')
  await gm.locator('.mural-cover').getByText('Publicado · 1 pista').waitFor()
  const remove=async()=>{
    await click(gm,'Gerenciar mural O sinal')
    await click(gm,'Excluir mural')
    await gm.getByText(/Tem certeza de que deseja excluir permanentemente/).waitFor()
  }
  await remove()
  await click(gm,'Cancelar')
  await gm.locator('.mural-cover').waitFor()
  await remove()
  await click(gm,'Excluir permanentemente')
  await gm.getByText('Mural “O sinal” excluído.').waitFor()
  notifyPlayer('UPDATE')
  await player.locator('.mural-window .mural-warning').waitFor()
  assert.equal(await player.locator('.mural-pin,.mural-panel').count(),0)
  await click(player,'Fechar mural')
  await click(player,'Murais')
  await player.getByText('Nenhum mural publicado').waitFor()
  assert.equal(await gm.locator('.mural-cover').count(),0)
})

test('mestre prepara pistas e apresenta a visão autorizada no celular sem sair da campanha', async t=>{
  const {env,wall,enter,notifyPlayer,delay}=await muralSession(t)
  const gm=await enter(true), player=await enter(false)
  const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  const shot=async(page,file)=>{
    if(process.env.MURAL_SNAPSHOTS)await page.screenshot({path:visualPath(file+'.png')})
  }
  const update=async page=>{await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))}
  await click(gm,'Murais')
  await click(gm,'Criar mural')
  await gm.getByLabel('Nome do mural').fill('Sanatório abandonado')
  await gm.getByLabel('Descrição',{exact:true}).fill('A última noite do plantão de Helena.')
  await gm.getByLabel('Permitir teorias e anotações dos jogadores').check()
  await gm.locator('dialog form .primary').click()
  await gm.locator('.mural-stage').waitFor()
  const add=async(title,body,visibility='secret',image=false)=>{
    await click(gm,'Nova pista')
    if(image) {
      await gm.getByLabel('Tipo de pista').selectOption('photo')
      await gm.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('../../conta/assets/retrato.jpg',import.meta.url)))
    }
    await gm.getByLabel('Título',{exact:true}).fill(title)
    await gm.locator('.mural-panel textarea').fill(body)
    await gm.getByLabel('Visibilidade').selectOption(visibility)
    if(visibility==='individual')await gm.locator('.mural-people label').filter({hasText:env.one.slice(0,6)}).locator('input').check()
    await click(gm,'Salvar pista')
    await gm.locator('.mural-pin').filter({hasText:title}).waitFor()
    await gm.locator('.mural-panel').waitFor({state:'hidden'})
  }
  await add('Último plantão','O livro de visitas termina em 18 de abril. A última página foi arrancada.','revealed')
  await add('Chave do porão','A chave estava costurada no casaco.')
  await add('Retrato de Helena','A moldura traz o nome dela.','individual',true)
  await gm.locator('.mural-pin').filter({hasText:'Chave do porão'}).click()
  await click(gm,'Editar pista')
  delay()
  await gm.locator('.mural-panel textarea').fill('A chave estava no forro.')
  await gm.locator('.mural-status').filter({hasText:'Salvando…'}).waitFor()
  await gm.locator('.mural-panel textarea').fill('A chave estava costurada no forro do casaco.')
  await gm.locator('.mural-pin').filter({hasText:'forro do casaco'}).waitFor()
  await click(gm,'Fechar painel')
  const pin=gm.locator('.mural-pin').filter({hasText:'Último plantão'})
  const rect=await pin.boundingBox()
  await gm.mouse.move(rect.x+40,rect.y+45)
  await gm.mouse.down()
  await gm.mouse.move(rect.x+110,rect.y+280,{steps:12})
  await gm.mouse.up()
  await gm.waitForFunction(()=>[...document.querySelectorAll('.mural-pin')].some(node=>parseInt(node.style.top)>200))
  await gm.locator('.mural-status').filter({hasText:'Salvando'}).waitFor({state:'hidden'})
  await pin.click()
  for(const title of ['Chave do porão','Retrato de Helena']){
    const key=await gm.locator('.mural-pin').filter({hasText:title}).getAttribute('data-clue')
    await gm.getByLabel('Conectar a').selectOption(key)
    await click(gm,'Conectar')
    await gm.getByLabel('Remover fio de '+title).waitFor()
  }
  await shot(gm,'mural-gm')
  await click(gm,'Visualizar como jogador')
  await gm.locator('.mural-pin').first().waitFor()
  assert.equal(await gm.locator('.mural-pin').count(),1)
  assert.equal(await gm.locator('.mural-wires path').count(),0)
  await gm.getByLabel('Visualizar como',{exact:true}).selectOption(env.one)
  await gm.locator('.mural-wires path').waitFor()
  assert.equal(await gm.locator('.mural-pin').count(),2)
  await click(gm,'Voltar ao mestre')
  await click(gm,'Salvar e apresentar')
  await gm.getByText('Mural apresentado aos jogadores conectados.').waitFor()
  assert.equal(typeof notifyPlayer,'function')
  notifyPlayer('INSERT')
  await player.locator('.mural-window .mural-pin').first().waitFor()
  assert.equal(await player.locator('.mural-pin').count(),2)
  assert.equal(await player.locator('.mural-wires path').count(),1)
  assert.doesNotMatch(await player.locator('.mural-window').innerText(),/Chave do porão|Nova pista|Histórico/)
  await player.locator('.mural-pin img').evaluate(img=>img.decode())
  await shot(player,'mural-mobile')
  await click(player,'Retrato de Helena')
  await click(player,'Ampliar fotografia')
  await player.locator('.mural-photo img').evaluate(img=>img.decode())
  await click(player,'Ampliar imagem')
  await click(player,'Girar 90°')
  await click(player,'Destacar detalhe')
  await player.locator('.mural-photo img').click()
  await player.locator('.case-frame i').waitFor()
  await click(player,'Desfazer destaque')
  assert.equal(await player.locator('.case-frame i').count(),0)
  await player.keyboard.press('Escape')
  await click(player,'Fechar painel')
  await click(player,'Teorias · 0')
  await player.getByLabel('Mensagem',{exact:true}).fill('O livro foi trocado.')
  await click(player,'Publicar')
  await player.locator('.mural-entry').getByText('O livro foi trocado.').waitFor()
  await gm.locator('.mural-pin').filter({hasText:'Chave do porão'}).click()
  await click(gm,'Revelar a todos')
  await gm.locator('.mural-panel').getByText('Revelada',{exact:true}).waitFor()
  notifyPlayer('UPDATE')
  await player.locator('.mural-pin').filter({hasText:'Chave do porão'}).waitFor()
  await player.locator('.mural-discovery').getByText('Nova pista · Chave do porão').click()
  await player.locator('.mural-panel').getByText('A chave estava costurada no forro do casaco.').waitFor()
  await click(gm,'Ocultar pista')
  await gm.locator('.mural-panel').getByText('Secreta',{exact:true}).waitFor()
  await update(player)
  await player.locator('.mural-pin').filter({hasText:'Chave do porão'}).waitFor({state:'detached'})
  assert.doesNotMatch(await player.locator('.mural-window').innerText(),/Chave do porão|forro do casaco/)
  await click(gm,'Arquivar')
  await click(gm,'Arquivo · 1')
  await gm.locator('.mural-row').filter({hasText:'Chave do porão'}).waitFor()
  await click(gm,'Fechar mural')
  await gm.locator('.mural-cover').getByText('Publicado · 2 pistas').waitFor()
  await shot(gm,'mural-list')
  await gm.locator('.mural-cover').click()
  await gm.locator('.mural-pin').filter({hasText:'Último plantão'}).waitFor()
  assert.ok(await gm.locator('.mural-pin').filter({hasText:'Último plantão'}).evaluate(el=>parseInt(el.style.top)>200))
  await click(gm,'Histórico')
  await gm.locator('.mural-entry').filter({hasText:'Apresentou o mural'}).waitFor()
  await click(gm.locator('.mural-toolbar'),'Configurações')
  await gm.getByLabel('Visível na campanha').uncheck()
  await gm.getByLabel('Nome do mural').fill('Alteração ainda privada')
  await gm.waitForTimeout(1200)
  assert.equal(await gm.locator('.mural-name h2').innerText(),'Sanatório abandonado')
  await click(gm,'Fechar painel')
  await click(gm.locator('.mural-toolbar'),'Configurações')
  const other=await session(t,{master:true,member:true,wall:wall(env.gm)})
  await other.page.goto(root+'/')
  await login(other.page)
  await other.page.getByRole('link',{name:'Campanhas',exact:true}).click()
  await other.page.getByRole('link',{name:'Acessar',exact:true}).click()
  await click(other.page,'Murais')
  await other.page.locator('.mural-cover').click()
  await click(other.page.locator('.mural-toolbar'),'Configurações')
  await other.page.getByLabel('Nome do mural').fill('Segunda sessão')
  await click(other.page,'Salvar configurações')
  await other.page.locator('.mural-name').getByText('Segunda sessão').waitFor()
  await update(gm)
  await gm.getByLabel('Nome do mural').fill('Texto que deve ser preservado no formulário')
  await gm.locator('.mural-warning').filter({hasText:/Outra sessão/}).waitFor()
  assert.equal(await gm.getByLabel('Nome do mural').inputValue(),'Texto que deve ser preservado no formulário')
  await click(gm,'Recarregar')
  await gm.locator('.mural-name').getByText('Segunda sessão').waitFor()
  // Arquivos de teste locais. O WAV é um segundo de silêncio.
  const wav=Buffer.alloc(8044,128)
  wav.write('RIFF');wav.writeUInt32LE(8036,4);wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(8000,24);wav.writeUInt32LE(8000,28)
  wav.writeUInt16LE(1,32);wav.writeUInt16LE(8,34)
  wav.write('data',36);wav.writeUInt32LE(8000,40)
  for(const [kind,title,file] of [
    ['audio','Gravação da recepção',{name:'rec.wav',mimeType:'audio/wav',buffer:wav}],
    ['document','Registro de visitas',{name:'registro.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')}],
  ]){
    await click(gm,'Nova pista')
    await gm.getByLabel('Tipo de pista').selectOption(kind)
    await gm.locator('input[type=file]').setInputFiles(file)
    await gm.getByLabel('Título',{exact:true}).fill(title)
    await gm.getByLabel('Visibilidade').selectOption('revealed')
    await click(gm,'Salvar pista')
    await gm.locator('.mural-pin').filter({hasText:title}).waitFor()
    notifyPlayer('UPDATE')
    await player.locator('.mural-discovery').getByText('Nova pista · '+title).click()
    if(kind==='audio'){
      await player.waitForFunction(()=>document.querySelector('audio')?.duration===1)
      assert.ok(await player.locator('audio').evaluate(el=>el.controls && el.src.startsWith('blob:')))
      await player.locator('audio').evaluate(async el=>{el.muted=true;await el.play()})
      await player.waitForFunction(()=>document.querySelector('audio')?.currentTime>0)
    }else{
      await click(player,'Ampliar documento')
      const pdf=player.getByRole('link',{name:'Abrir PDF ampliado'})
      await pdf.waitFor()
      assert.match(await pdf.getAttribute('href'),/^blob:/)
      await player.keyboard.press('Escape')
    }
    await click(player,'Fechar painel')
  }
  await click(gm,'Fechar mural')
})
