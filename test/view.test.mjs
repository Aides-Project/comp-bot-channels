import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import cases from './fixtures/contracts.json' with { type: 'json' }

const read = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url)))
const viewOps = ['bindcode', 'confirm', 'inbox', 'mute', 'unbind', 'dismiss',
  'outbox', 'subscribe', 'unsubscribe', 'notify', 'reply']

for (const source of ['discord', 'telegram']) {
  const page = read('views/' + source + '.json')
  const { operations } = read('connectors/' + source + '.json')
  const allowed = operations.filter(op => op.availability.includes('view'))

  test(source + ' has a passive setup preview and no implicit requests or Chat projection', () => {
    assert.equal(page.presentationVersion, 4)
    assert.equal(page.title, '@l10n:view.' + source + '.name')
    assert.equal(page.accessibility, '@l10n:page.' + source + '.access')
    assert.equal(page.emptyState, '@l10n:page.empty')
    assert.equal(page.errorState, '@l10n:page.error')
    for (const key of ['dataSources', 'configuration', 'refresh', 'navigation', 'target', 'chat']) {
      assert.ok(!Object.hasOwn(page, key), key)
    }
    // Even a renderer without the dedicated native panel cannot offer a raw
    // recipient form, post a message or render untrusted text from the inbox.
    assert.deepEqual(page.layout[0], { type: 'binding', title: page.title })
    const texts = page.layout.slice(1)
    for (const node of texts) {
      assert.deepEqual(Object.keys(node).sort(), ['text', 'type'])
      assert.equal(node.type, 'text')
      assert.match(node.text, /^@l10n:page\./)
    }
    for (const key of [source + '.setup', 'link', source + '.audience', 'privacy']) {
      assert.ok(texts.some(node => node.text === '@l10n:page.' + key))
    }
  })

  test(source + ' exposes exactly the reviewed View operations with no preselected target', () => {
    assert.deepEqual(allowed.map(op => op.id).sort(), viewOps.toSorted())
    assert.deepEqual(page.actions.map(action => action.id).sort(), viewOps.toSorted())
    const empty = {}
    for (const op of allowed) {
      const input = { resource: source }
      for (const key of op.input.required) {
        if (key === 'resource') continue
        input[key] = '$state.' + key
        empty[key] = op.input.properties[key].type === 'boolean' ? false : ''
      }
      assert.deepEqual(page.actions.find(action => action.id === op.id),
        { id: op.id, operation: op.id, name: '@l10n:page.' + op.id, input })
    }
    assert.deepEqual(page.state, empty)
  })

  test(source + ' preserves each reviewed request and cannot redirect it through page state', () => {
    for (const { id, input } of page.actions) {
      const examples = cases.filter(row => row.connector === source && row.caller === 'view' &&
        row.operation === id && row.expect === 'accept' && row.output)
      assert.ok(examples.length, id)
      for (const { input: expected } of examples) {
        const state = { ...expected, resource: source === 'discord' ? 'telegram' : 'discord' }
        const actual = Object.fromEntries(Object.entries(input).map(([key, ref]) =>
          [key, ref.startsWith('$state.') ? state[ref.slice(7)] : ref]))
        assert.deepEqual(actual, expected)
        if (id === 'confirm') assert.equal(typeof actual.consent, 'boolean')
        if (id === 'confirm' || ['subscribe', 'unsubscribe', 'notify', 'reply'].includes(id)) {
          if (source === 'telegram') {
            assert.equal(actual.sender, actual.chat)
            assert.equal(actual.guild, id === 'confirm' ? '' : undefined)
          } else if (id !== 'confirm') {
            assert.match(actual.guild, /^[1-9][0-9]*$/)
          }
        }
      }
    }
  })
}
