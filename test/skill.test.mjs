import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import manifest from '../component/component.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const read = file => readFileSync(new URL('../component/' + file, import.meta.url), 'utf8')
const skill = manifest.skills.find(s => s.id === 'bot-channels')
const guide = read(skill.entry)
const sections = guide.split(/^## (?:English|简体中文)\n/m)

test('guidance can be enabled with neither source connected', () => {
  assert.equal(skill.entry, 'skills/bot-channels/SKILL.md')
  assert.deepEqual(skill.requires ?? [], [])
  assert.deepEqual(skill.optionalRequires ?? [], [])
  assert.equal(sections.length, 3)
  assert.match(sections[0], /^---\nname: bot-channels\ndescription: .*Discord.*Telegram.*\n---\n/)
  assert.doesNotMatch(guide, /https?:\/\/|\$state\.|\$result\.|<script|\b(?:discord|telegram)\.\w+\(/i)
  assert.ok(Buffer.byteLength(guide) <= 32768)
})

for (const { id, entry } of manifest.connectors) {
  test(id + ' keeps every valid native request inaccessible to the Skill caller', () => {
    const { operations } = JSON.parse(read(entry))
    for (const op of operations) {
      const rows = fixtures.filter(x => x.connector === id && x.operation === op.id)
      const denied = rows.find(x => x.caller === 'agent' && x.expect === 'deny')
      assert.ok(denied, op.id)
      assert.ok(!op.availability.includes('agent'), op.id)
      assert.ok(rows.some(x => op.availability.includes(x.caller) && x.expect === 'accept' &&
        isDeepStrictEqual(x.input, denied.input)), 'isolate caller rejection for ' + op.id)
    }
    const view = manifest.views.find(v => v.id === id)
    assert.deepEqual(view.requires, ['connector:' + id])
    const page = JSON.parse(read(view.entry))
    assert.ok((page.chat ?? []).every(card => card.mode === 'entry'))
    for (const op of ['inbox', 'outbox', 'notify', 'subscribe', 'unsubscribe', 'reply']) {
      const action = page.actions.find(a => a.operation === op)
      assert.equal(action.input.resource, id)
      assert.equal(action.name, '@l10n:page.' + op)
    }
  })
}

for (const [locale, body, prompt, destinations, eventID, receipts] of [
  ['en', sections[1], 'Tell my subscribed channel the project is complete.',
    'Eligible destinations', 'Business event ID', 'Delivery receipts'],
  ['zh-Hans', sections[2], '给我订阅的频道发项目完成提醒', '可发目标', '业务事件 ID', '发送回执']
]) {
  test(locale + ' lists eligible targets before review and refreshes receipts afterwards', () => {
    const strings = JSON.parse(read('locales/' + locale + '.json'))
    const name = strings['skill.bot-channels.name']
    assert.ok(name?.trim())
    if (locale === 'en') assert.equal(name, skill.name)
    else assert.match(name, /\p{Script=Han}/u)
    assert.ok(skill.examples.includes(prompt))
    assert.ok(body.includes(prompt))
    for (const key of ['view.discord.name', 'view.telegram.name', 'page.bindcode',
      'page.subscribe', 'page.unsubscribe', 'page.reply']) {
      assert.ok(strings[key] && body.includes(strings[key]), key)
    }
    let cursor = 0
    for (const text of [strings['page.inbox'], strings['page.outbox'], destinations,
      eventID, strings['page.notify'], strings['page.outbox'], receipts]) {
      const at = body.indexOf(text, cursor)
      assert.ok(at >= cursor, 'missing or out of order: ' + text)
      cursor = at + text.length
    }
  })
}

test('both guides keep content private and prohibit delegated sends and uncertain retries', () => {
  assert.match(sections[1], /Never call tools.*approve or send/)
  assert.match(sections[2], /禁止调用工具.*审批或代发/)
  assert.match(sections[1], /tokens.*messages.*IDs.*receipts.*local or cloud/)
  assert.match(sections[2], /令牌.*来信.*编号.*回执.*本地或云端模型/)
  assert.match(sections[1], /timeout or unknown.*without resending/)
  assert.match(sections[2], /超时或结果未知.*勿重发/)
  assert.match(sections[1], /Read status is unavailable/)
  assert.match(sections[2], /不代表已读/)
})
