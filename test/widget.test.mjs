import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import fixtures from './fixtures/contracts.json' with { type: 'json' }
import manifest from '../component/component.json' with { type: 'json' }
import en from '../component/locales/en.json' with { type: 'json' }
import zh from '../component/locales/zh-Hans.json' with { type: 'json' }

const load = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url)))
const flatten = controls => controls.flatMap(c => [c, ...flatten(c.children ?? [])])
const visible = ['gap', 'pending', 'status', 'unknown', 'updated']

for (const id of ['discord', 'telegram']) {
  const entry = manifest.widgets.find(item => item.id === id)
  const card = load(entry.entry)
  const controls = flatten(card.layout)
  const values = controls.filter(c => c.source)
  const connector = load(manifest.connectors.find(item => item.id === id).entry)
  const op = connector.operations.find(item => item.id === 'status')

  test(id + ' previews three sizes with source-specific synthetic counts and no inbox data', () => {
    assert.equal(card.size, 'medium')
    const { version, variants, sample } = card.widgetPresentation
    assert.equal(version, 1)
    assert.deepEqual(variants, {small: {maxRows: 1}, medium: {maxRows: 3}, large: {maxRows: 6}})
    const fields = ['pending', 'status', 'unknown', 'updated']
    assert.deepEqual(sample.rows, fields.map(field => ({
      title: '@l10n:tile.' + field,
      value: field === 'status'
        ? '@l10n:ui.status.' + (id === 'discord' ? 'ready' : 'connecting')
        : '@l10n:widget.' + id + '.sample.' + field
    })))
    for (const dict of [en, zh]) {
      const count = dict[sample.rows[0].value.slice(6)]
      assert.equal(parseInt(count, 10), id === 'discord' ? 4 : 2)
    }
  })

  test(id + ' reads only the local projection and navigates only to its own inbox', () => {
    assert.deepEqual(entry.requires, ['connector:' + id])
    assert.equal(card.presentationVersion, 4)
    assert.equal(card.target, id)
    const destination = manifest.views.find(v => v.id === card.target)
    assert.deepEqual(destination.requires, entry.requires)
    assert.deepEqual(load(destination.entry).dataSources ?? [], [])
    for (const key of ['actions', 'chat', 'refresh', 'configuration', 'state']) assert.ok(!(key in card))
    assert.deepEqual(card.dataSources, [
      { id: 'status', operation: 'status', name: card.title, input: { resource: id } }
    ])
    assert.deepEqual(connector.operations.filter(o => o.availability.includes('widget')), [op])
    assert.deepEqual(op.availability, ['widget'])
    assert.equal(op.execution.action, 'read')
    assert.equal(op.execution.profile.id, id)
    assert.deepEqual(op.input.properties.resource.enum, [id])
  })

  test(id + ' renders two counts, connection, possible loss and local receiver time only', () => {
    for (const node of controls) {
      assert.ok(['row', 'stat', 'text', 'badge'].includes(node.type))
      for (const key of ['arguments', 'action', 'target', 'asset', 'reference', 'documents']) {
        assert.ok(!(key in node))
      }
    }
    assert.deepEqual(values.flatMap(v => v.fields).sort(), visible)
    for (const node of values) {
      assert.equal(node.source, 'status')
      assert.equal(node.fields.length, 1)
      const [field] = node.fields
      const column = node.columns[field]
      assert.deepEqual(Object.keys(node.columns), [field])
      assert.equal(column.label, '@l10n:tile.' + field)
      if (['pending', 'unknown'].includes(field)) {
        assert.equal(node.type, 'stat')
        assert.equal(node.title, column.label)
        assert.equal(column.format, 'decimal')
        assert.equal(column.scale, 0)
      } else if (field === 'updated') {
        assert.equal(column.format, 'dateTime')
        assert.equal(column.timeZone, 'local')
      } else {
        assert.equal(column.format, 'text')
      }
    }
    const outputs = fixtures.filter(f => f.connector === id && f.caller === 'widget' &&
      f.operation === 'status' && f.expect === 'accept' && f.output).map(f => f.output)
    assert.ok(outputs.some(o => o.updated === 0 && !o.gap && o.unknown === 0 && o.pending === 0))
    assert.ok(outputs.some(o => o.updated > 0 && o.gap && o.unknown > 0 && o.pending > 0))
    for (const output of outputs) {
      const tainted = { ...output, body: 'PRIVATE', chat: 'PRIVATE', sender: 'PRIVATE', bot: 'PRIVATE' }
      const projected = Object.fromEntries(values.map(({ fields: [key] }) => [key, tainted[key]]))
      assert.deepEqual(projected, output)
    }
  })

  test(id + ' localizes every label and all five receiver states without treating zero as proof', () => {
    assert.equal(card.title, '@l10n:widget.' + id + '.name')
    assert.equal(entry.name, en[card.title.slice(6)])
    const keys = new Set([...JSON.stringify(card).matchAll(/@l10n:([.\w-]+)/g)].map(m => m[1]))
    for (const status of op.output.properties.status.enum) keys.add('ui.status.' + status)
    for (const key of keys) {
      assert.ok(en[key]?.trim() && zh[key]?.trim(), key)
      assert.notEqual(en[key], zh[key], key)
    }
    assert.ok(controls.some(node => node.text === '@l10n:tile.scope'))
    assert.match(en['tile.scope'], /zero does not confirm delivery/i)
    assert.match(zh['tile.scope'], /零条不代表已送达/)
    for (const dict of [en, zh]) {
      const states = op.output.properties.status.enum.map(s => dict['ui.status.' + s])
      assert.equal(new Set(states).size, 5)
    }
  })
}
