import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appUrl, confirmationPath } from '../src/urls.ts'

const origin = 'https://portal.example.test'
const base = '/Limiar-RPG/conta'
const local = 'http://localhost:5173'

test('a URL pública preserva a subpasta e aceita configuração explícita do build', () => {
  assert.equal(appUrl(undefined, origin, base, false).href, origin + base + '/')
  assert.equal(appUrl(' ', origin, '', false).href, origin + '/')
  assert.equal(appUrl(origin, local, base, false).href, origin + base + '/')
  assert.equal(appUrl(origin + '/rpg/', local, base, false).href, origin + '/rpg/')
  assert.equal(appUrl('', local, '', true).href, local + '/')
})

test('produção recusa configuração inválida, loopback ou origem sem HTTPS', () => {
  for (const value of [local, 'https://localhost.', 'https://dev.localhost', 'https://127.1',
    'https://[::1]', 'https://[::ffff:127.0.0.1]', 'http://example.test', 'https://user@example.test',
    origin + '/?next=x', origin + '/#x', 'javascript:alert(1)', '//outro.invalid']) {
    assert.throws(() => appUrl(value, origin, base, false))
    assert.throws(() => appUrl('', value, base, false))
  }
})

test('somente o UUID do convite pode ampliar o caminho de confirmação', () => {
  const invite = '/convite/11c8f04a-fb10-4ee0-8911-1d7e612358cb'
  assert.equal(confirmationPath(invite), '/auth/callback' + invite)
  for (const value of ['//outro.invalid', '/convite/errado', invite + '/..', invite + '?redirect=x', '/dashboard']) {
    assert.equal(confirmationPath(value), '/auth/callback')
  }
})
