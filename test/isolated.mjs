// Explicit integration test for an unsigned local ZIP and a disposable debug workspace.
// No live connection credentials, browser flow, models, platform requests or existing user profile.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const { AIDES_COMPONENT_CLI: cli, AIDES_DEBUG_SERVER: server } = process.env
const zip = process.argv[2]
assert(zip && isAbsolute(cli) && isAbsolute(server))
const { manageRequest, checkInstallation, planWidgetPlacement, checkWidgetPlacement } =
  await import(new URL('./lib/isolated.mts', pathToFileURL(cli)))
const run = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args]))
assert.equal(run('verify', zip, zip + '.sha256').ok, true)
const { manifest, hostRequirements } = run('inspect', zip)
assert.equal(manifest.id, 'bot-channels')
assert.deepEqual(hostRequirements, { service: 1, ecosystemServices: 2, serviceGroups: 1, widgetPresentation: 1 })

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
await once(listener, 'close')
const home = realpathSync(mkdtempSync(join(tmpdir(), 'bot-channels-check-')))
const data = join(home, 'workspace')
const env = {
  PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home, TMPDIR: home,
  AIDES_DATA_DIR: data, AIDES_TEST_COMPONENT_ROOT: data, AIDES_MODEL_CACHE_DIR: join(home, 'models'),
  AIDES_HOST: '127.0.0.1', AIDES_PORT: String(port)
}
const child = spawn(server, ['serve'], { cwd: home, env, stdio: 'ignore' })
const stopped = once(child, 'exit').catch(() => {})
const interrupt = () => child.kill('SIGTERM')
process.once('SIGINT', interrupt)
process.once('SIGTERM', interrupt)
let token
async function call(route, body, denied = false) {
  const reply = await fetch('http://127.0.0.1:' + port + '/api/v1/' + route, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const context = [route, body?.action, reply.status].join(' ')
  if (denied) {
    assert.ok([400, 403, 409, 422].includes(reply.status), context)
    return reply.status
  }
  assert.ok(reply.ok, context)
  return reply.json()
}

try {
  for (let i = 0; ; i++) {
    assert(i < 100 && child.pid && child.exitCode === null && child.signalCode === null)
    if (await call('health').then(v => v.status === 'ok', () => false)) break
    await delay(100)
  }
  const helper = (...args) => execFileSync(server, args, { env, cwd:home, encoding:'utf8' }).trim()
  const host = await call('pair', { name:'Local test', code:helper('invite') })
  const peer = await call('pair', { name:'Paired test', code:helper('invite') })
  assert(host.token && peer.token && host.deviceID !== peer.deviceID)
  token = host.token
  const area = randomUUID().toUpperCase()
  await call('areas', { name: 'Synthetic planning', icon: 'book', id: area })
  const api = (action, fields, denied) =>
    call('components/manage', manageRequest(action, fields, hostRequirements), denied)
  const catalog = () => api('catalog', { area, localeCapability: 3 })
  const change = async (action, fields, denied) => api(action, { revision: (await catalog()).revision, ...fields }, denied)
  const { workspaceID } = await catalog()
  const registration = await call('device-files', { action:'register', workspace:workspaceID,
    localProof: helper('desktop-proof', workspaceID, host.deviceID),
    profile: { id:host.deviceID, alias:'Local test', enabled:true, version:1, lastSeen:new Date().toISOString() } })
  assert.equal(registration.board.host, host.deviceID)
  const initial = await catalog()
  assert.equal(initial.installations.length, 0)
  const install = manageRequest('install', { revision: initial.revision, zip: readFileSync(zip).toString('base64') }, hostRequirements)
  const legacy = structuredClone(install)
  delete legacy.hostCapabilities.serviceGroups
  const incompatible = await call('components/manage', legacy, true)
  assert.equal((await catalog()).installations.length, 0)
  const { installation, generation } = await call('components/manage', install)
  checkInstallation(await catalog(), hostRequirements, installation, generation)
  const membership = { area, installation, generation, workspaceID }
  await change('join', membership)
  const [installed] = (await catalog()).installations
  assert.deepEqual(installed.languages, ['en', 'zh-Hans'])
  const read = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url)))
  const languages = installed.languages.map(lang => [lang, read('locales/' + lang + '.json')])
  // Gallery samples and their translations are available without a binding.
  // The template must never include a live source, target or operation.
  const templates = Object.fromEntries(manifest.widgets.map(({ id, entry }) => {
    const { size, widgetPresentation } = read(entry)
    return [id, { size, widgetPresentation }]
  }))
  assert.deepEqual(installed.widgetTemplates, templates)
  const olderRequest = structuredClone(manageRequest('catalog', { area, localeCapability: 3 }, hostRequirements))
  delete olderRequest.hostCapabilities.widgetPresentation
  const [older] = (await call('components/manage', olderRequest)).installations
  assert.equal(older.widgetTemplates, undefined)
  assert.equal(older.hostRequirements.widgetPresentation, undefined)
  for (const [lang, names] of languages) {
    const copy = installed.locales[lang]
    for (const { widgetPresentation } of Object.values(templates)) {
      for (const row of widgetPresentation.sample.rows) {
        for (const ref of Object.values(row)) {
          const key = ref.slice('@l10n:'.length)
          assert.ok(names[key])
          assert.equal(copy[key], names[key])
          assert.equal(older.locales[lang][key], undefined)
        }
      }
    }
    for (const group of ['connectors', 'views', 'widgets', 'skills']) {
      for (const item of manifest[group]) {
        const key = group.slice(0, -1) + '.' + item.id + '.name'
        assert.equal(copy[key], names[key])
      }
    }
    for (const source of manifest.connectors) {
      const key = 'connector.' + source.id + '.resourceHint'
      assert.equal(copy[key], names[key])
    }
    assert.equal(copy['page.inbox'], undefined)
    assert.equal(copy['tile.scope'], undefined)
  }

  async function bindSurface(binding) {
    await change('bind', { binding })
    const current = await catalog()
    const matches = current.bindings.filter(b => b.area === area && b.installation === installation &&
      b.kind === binding.kind && b.entry === binding.entry && b.connector === binding.connector)
    assert.equal(matches.length, 1)
    const [row] = matches
    const scope = { area, binding: row.id, version: row.version, presentationVersion: 4 }
    if (row.kind === 'widget') {
      const req = planWidgetPlacement(current, row, randomUUID().toUpperCase())
      if (req) {
        assert.equal(await api('page', scope, true), 403)
        const receipt = await api('widgetLayout', req)
        const placed = await catalog()
        checkWidgetPlacement(placed, req, receipt)
        console.log(row.entry, 'hidden page denied and placement verified')
        return { current: placed, scope }
      }
    }
    return { current, scope }
  }

  for (const { id: entry, entry: definition } of manifest.connectors) {
    const other = entry === 'discord' ? 'telegram' : 'discord'
    const ops = read(definition).operations
    const purposes = installed.connectors[entry].purposeUses
    assert.deepEqual(Object.keys(purposes).sort(), ops.map(op => op.id).sort())
    for (const allowed of Object.values(purposes)) assert.deepEqual(allowed, ['display'])
    const auth = await api('oauthProfiles', {workspaceID, installation, entry})
    assert.deepEqual(auth.manualScopes, ['bot.receive', 'bot.send'])
    const binding = { area, installation, kind: 'connector', entry, enabled: true,
      operations: ['inbox', 'status'], resources: [entry], dataPurposes: ['display'] }
    const bad = await change('bind', { binding: { ...binding, connection: randomUUID().toUpperCase() } }, true)
    assert.equal(bad, 403)
    assert.equal((await catalog()).bindings.length, 0)
    await change('bind', { binding })
    const [connector] = (await catalog()).bindings
    assert.equal(connector.kind, 'connector')
    assert.ok(!connector.connection)
    for (const [kind, operation] of [['view', 'inbox'], ['widget', 'status']]) {
      const surface = { area, installation, kind, entry, enabled: true, connector: connector.id }
      const wrong = await change('bind', { binding: { ...surface, entry: other } }, true)
      assert.equal((await catalog()).bindings.length, 1)
      const { current, scope } = await bindSurface(surface)
      const { page } = await api('page', scope)
      const expected = read(kind + 's/' + entry + '.json')
      if (kind === 'widget') delete expected.widgetPresentation
      assert.deepEqual(page, expected)
      const [active] = current.installations
      const key = kind === 'view' ? 'page.inbox' : 'tile.scope'
      for (const [lang, names] of languages) {
        const copy = active.locales[lang]
        assert.equal(copy[key], names[key])
        if (kind === 'widget') {
          const states = ops.find(op => op.id === 'status').output.properties.status.enum
          const missing = states.filter(state => copy['ui.status.' + state] !== names['ui.status.' + state])
          assert.deepEqual(missing, [], lang)
        }
      }
      const input = { ...scope, operation, source: operation, readOnly: kind === 'widget',
        input: { resource: entry }, requestID: randomUUID().toUpperCase(), timeZone: 'UTC', locale: 'zh-Hans' }
      const denied = await api('invoke', input, true)
      assert.equal(denied, 403)
      const cross = await api('invoke', { ...input, requestID: randomUUID().toUpperCase(),
        operation: kind === 'widget' ? 'inbox' : 'status' }, true)
      await change('remove', { binding: scope.binding })
      assert.equal(await api('page', scope, true), 403)
      const [closed] = (await catalog()).installations
      assert.deepEqual(closed.widgetTemplates, templates)
      for (const [lang, names] of languages) {
        assert.equal(closed.locales[lang][key], undefined)
        assert.equal(closed.locales[lang]['tile.pending'], names['tile.pending'])
      }
      console.log(entry, kind, { unknownAccount: bad, wrongSource: wrong,
        unconnected: denied, wrongOperation: cross, removedPage: 403 })
    }
    await change('remove', { binding: connector.id })
    assert.equal((await catalog()).bindings.length, 0)
  }

  // Synthetic receive-only grants, with the same label and subject on both services.
  // Never create a binding code or chat. No external receiver is scheduled.
  const approved = []
  const subject = '1000000000001'
  for (const { id: entry, entry: definition } of manifest.connectors) {
    const { origin } = read(definition).connections[0]
    const account = { workspaceID, installation, entry, name: 'Synthetic channel', declaration: entry,
      method: 'token', subject, origin, secret: subject + ':offline-' + randomUUID() }
    await change('connect', { ...account, scopes: ['bot.send'] }, true)
    const { connection } = await change('connect', { ...account, scopes: ['bot.receive'] })
    assert.ok(connection)
    const base = { area, installation, entry, enabled: true }
    await change('bind', {binding: { ...base, kind: 'connector', operations: ['inbox','status'],
      resources: [entry], connection, dataPurposes: ['display'] }})
    const connector = (await catalog()).bindings.find(b => b.kind === 'connector' && b.entry === entry)
    assert.equal(connector.connection, connection)
    const requests = []
    for (const [kind, operation] of [['view','inbox'], ['widget','status']]) {
      const { scope: pageScope } = await bindSurface({ ...base, kind, connector: connector.id })
      const request = { ...pageScope, operation,
        input: { resource: entry }, source: operation, readOnly: kind === 'widget', timeZone:'UTC', locale:'en' }
      requests.push(request)
      token = entry === 'discord' ? peer.token : host.token
      console.log('checking', entry, kind, token === host.token ? 'local' : 'paired')
      let result = await api('invoke', { ...request, requestID: randomUUID().toUpperCase() })
      if (kind === 'view') {
        assert.equal(result.status, 'waiting')
        assert.ok(result.approval)
        const scope = { ...pageScope, approval:result.approval }
        const origin = token
        token = origin === host.token ? peer.token : host.token
        const review = await api('approve', { ...scope, inspect:true })
        assert.equal(review.status, 'waiting')
        assert.match(review.reviewDigest, /^[a-fA-F0-9]{64}$/)
        const decision = { ...scope, reviewDigest:review.reviewDigest, allow:true }
        assert.equal(await api('approve', { ...decision, reviewDigest:'0'.repeat(64) }, true), 409)
        assert.deepEqual(await api('approve', decision), {status:'ok'})
        assert.equal(await api('approve', { ...scope, pickup:true }, true), 403)
        token = origin
        result = await api('approve', { ...scope, pickup:true })
        assert.deepEqual(await api('approve', { ...scope, pickup:true }), {status:'ok'})
        console.log(entry, 'cross-device review, stale digest denial and origin-only pickup passed')
      }
      assert.equal(result.status, 'ok')
      if (kind === 'widget') {
        assert.deepEqual(result.data, { pending:0, unknown:0, status:'offline', gap:false, updated:0 })
      } else {
        assert.deepEqual(result.data, { platform:entry, bot:subject, area, status:'offline', gap:false,
          updated:0, proposals:[], bindings:[], messages:[] })
      }
      await api('invoke', { ...request, requestID: randomUUID().toUpperCase(),
        operation: kind === 'widget' ? 'inbox' : 'status' }, true)
      token = host.token
      console.log(entry, kind, 'empty local read and opposite caller refusal passed')
    }
    approved.push({ entry, connection, requests })
  }
  for (const { entry, connection, requests } of approved) {
    await change('disconnect', {workspaceID, connection})
    for (const request of requests) await api('invoke', { ...request, requestID: randomUUID().toUpperCase() }, true)
    token = peer.token
    for (const request of requests) await api('invoke', { ...request, requestID:randomUUID().toUpperCase() }, true)
    token = host.token
    console.log(entry, 'revoked pages denied for both clients')
    if (entry === 'discord') {
      const other = await api('invoke', { ...approved[1].requests[1], requestID:randomUUID().toUpperCase() })
      assert.equal(other.status, 'ok')
      console.log('Telegram still active')
    }
  }
  for (const kind of ['widget','view','connector']) {
    for (const row of (await catalog()).bindings.filter(b => b.kind === kind)) {
      await change('remove', { binding: row.id })
    }
  }

  await change('bind', { binding: { area, installation, kind: 'skill', entry: manifest.id, enabled: true } })
  assert.deepEqual((await catalog()).bindings.map(row => row.kind), ['skill'])
  await change('leave', membership)
  await change('uninstall', { installation })
  const final = await catalog()
  assert.equal(final.installations.length, 0)
  assert.equal(final.bindings.length, 0)
  console.log({ id: manifest.id, incompatible, guidance: true, uninstalled: true })
} finally {
  if (child.exitCode === null && child.signalCode === null && child.pid) {
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
    await stopped
    clearTimeout(timer)
  }
  rmSync(home, { recursive: true, force: true })
}
