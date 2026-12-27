import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import manifest from '../component/component.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const providers = {discord: 'https://discord.com', telegram: 'https://api.telegram.org'}
const actions = {
  bindcode: 'create', confirm: 'update', inbox: 'read', mute: 'update',
  unbind: 'delete', dismiss: 'delete', outbox: 'read', subscribe: 'update',
  unsubscribe: 'update', notify: 'send', reply: 'send', status: 'read'
}
const read = entry => JSON.parse(readFileSync(new URL('../component/' + entry, import.meta.url)))

test('stable identity, host minimum and independent source declarations', () => {
  assert.equal(manifest.id, 'bot-channels')
  assert.equal(manifest.version, '1.0.0')
  assert.equal(manifest.minAidesVersion, '0.8.6')
  assert.equal(manifest.schemaVersion, 1)
  assert.deepEqual(manifest.connectors.map(c => c.id), Object.keys(providers))
  for (const connector of manifest.connectors) {
    assert.equal(connector.entry, 'connectors/' + connector.id + '.json')
    assert.equal(connector.requires, undefined)
  }
})

for (const [id,origin] of Object.entries(providers)) {
  const connector = read('connectors/' + id + '.json')
  const ops = Object.fromEntries(connector.operations.map(o => [o.id, o]))
  test(id + ' binds one fixed resource to a single host profile', () => {
    assert.deepEqual(connector.connections, [{id, origin}])
    assert.deepEqual(connector.resources, [{id, type:'resource'}])
    assert.equal(connector.operations.length, Object.keys(actions).length)
    for (const [key,action] of Object.entries(actions)) {
      const op = ops[key]
      assert.deepEqual(op.execution, {adapter:'host', version:1, capability:'service', action, profile:{id}})
      assert.deepEqual(op.availability, [key === 'status' ? 'widget' : 'view'])
      assert.deepEqual(op.effects, [action === 'send' ? 'create' : action, 'outbound'])
      assert.equal(op.connection, id)
      assert.deepEqual(op.resources, [id])
      assert.deepEqual(op.input.properties.resource, {type:'string', format:'resource', enum:[id]})
      assert.equal(op.input.additionalProperties, false)
      assert.equal(op.output.additionalProperties, false)
      assert.deepEqual(Object.keys(op.input.properties).sort(), op.input.required.toSorted())
    }
  })

  test(id + ' requires explicit consent and complete outbound target assertions', () => {
    assert.deepEqual(ops.confirm.input.properties.consent, {type:'boolean'})
    assert.ok(ops.confirm.input.required.includes('guild'))
    const peer = ['binding','bot','sender','chat','resource']
    if (id === 'discord') peer.push('guild')
    const fields = {
      subscribe: ['event','fields','template','duration'], unsubscribe: ['subscription'],
      notify: ['event','eventID','subscription','body'], reply: ['eventID','body']
    }
    for (const [key, keys] of Object.entries(fields)) {
      assert.deepEqual(ops[key].input.required.toSorted(), [...peer,...keys].sort())
      if (id === 'discord') assert.ok(ops[key].input.properties.guild.minLength > 0)
    }
    assert.deepEqual(ops.subscribe.input.properties.fields.enum, ['status'])
    assert.deepEqual(ops.subscribe.input.properties.template.enum.toSorted(), ['status.en','status.zh'])
    assert.deepEqual(ops.subscribe.input.properties.duration.enum.toSorted(), ['1d','1h','7d'])
    assert.deepEqual(ops.notify.input.properties.event.enum, ops.subscribe.input.properties.event.enum)
    assert.ok(ops.notify.output.properties.status.enum.includes('unknown'))
    assert.equal(ops.outbox.output.properties.deliveries.items.properties.body, undefined)
  })

  test(id + ' keeps message expiry in the inbox and private content off the widget', () => {
    const messages = ops.inbox.output.properties.messages
    assert.equal(messages.maxItems, 50)
    assert.deepEqual(messages.items.properties.expires, {type:'integer', minimum:0})
    const summary = ops.status.output
    const visible = ['gap','pending','status','unknown','updated']
    assert.deepEqual(Object.keys(summary.properties).sort(), visible)
    assert.deepEqual(summary.required.toSorted(), visible)
    assert.deepEqual(summary.properties.status.enum.toSorted(), ['conflict','connecting','offline','paused','ready'])
    assert.deepEqual(ops.status.input.required, ['resource'])
  })

  test(id + ' covers every operation with output, caller and cross-source cases', () => {
    for (const [key, op] of Object.entries(ops)) {
      const cases = fixtures.filter(row => row.connector === id && row.operation === key)
      assert.ok(cases.some(row => row.expect === 'accept' && row.output), key)
      const invalid = cases.filter(row => row.expect === 'deny')
      assert.ok(invalid.some(row => row.output), key)
      assert.ok(invalid.some(row => row.input.resource !== id), key)
      for (const caller of ['view','widget','agent','automation']) {
        if (!op.availability.includes(caller)) assert.ok(invalid.some(row => row.caller === caller), key)
      }
    }
  })
}

test('operator registration covers only the documented Discord commands', () => {
  const commands = JSON.parse(readFileSync(new URL('../docs/discord-commands.json', import.meta.url)))
  const expected = {bind:['code'],deliver:['text'],receipt:['id'],unsubscribe:[]}
  assert.deepEqual(commands.map(c => c.name), Object.keys(expected))
  for (const command of commands) {
    assert.equal(command.type, 1)
    assert.deepEqual(command.integration_types, [0,1])
    assert.deepEqual(command.contexts, [0,1])
    assert.deepEqual(command.options.filter(o => o.required).map(o => o.name), expected[command.name])
  }
  const bind = commands[0].options
  assert.equal(bind[0].min_length, 10)
  assert.equal(bind[0].max_length, 10)
  assert.deepEqual(bind.filter(o => o.name === 'notify').map(o => [o.type, o.required]), [[5,false]])
})
