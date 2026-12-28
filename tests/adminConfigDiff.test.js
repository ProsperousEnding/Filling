import assert from 'node:assert/strict'
import test from 'node:test'
import { parseToml } from '../src/framework/utils/tomlParser.js'
import { createAdminConfigDiff, formatAdminDiffValue } from '../src/site/admin/adminConfigDiff.js'

test('admin config diff reports nested additions, removals and changes', () => {
  const changes = createAdminConfigDiff(
    {
      title: 'Old',
      features: { enabled: true, legacy: 'remove' },
      pages: [{ key: 'about' }]
    },
    {
      title: 'New',
      features: { enabled: false },
      pages: [{ key: 'about' }, { key: 'friends' }]
    }
  )

  assert.deepEqual(
    changes.map(change => [change.path, change.kind]),
    [
      ['title', 'changed'],
      ['features.enabled', 'changed'],
      ['features.legacy', 'removed'],
      ['pages[1]', 'added']
    ]
  )
})

test('admin config diff formats values for compact publish review', () => {
  assert.equal(formatAdminDiffValue(undefined), '未设置')
  assert.equal(formatAdminDiffValue(false), '关闭')
  assert.equal(formatAdminDiffValue(''), '空值')
  assert.equal(formatAdminDiffValue({ name: 'Vue', url: 'https://vuejs.org' }), 'Vue · https://vuejs.org')
  assert.equal(formatAdminDiffValue(['a', 'b']), '共 2 项')
  assert.equal(formatAdminDiffValue('123456', 5), '1234…')
})

const friend = (name, extra = {}) => ({ name, url: `https://${name}.example/`, description: name, ...extra })
const friends = ['a', 'b', 'c', 'd'].map(name => friend(name))
const diffFriends = (before, after) =>
  createAdminConfigDiff({ friend_links: before }, { friend_links: after })
const summarize = changes =>
  changes.map(change => [change.kind, change.path, change.items.at(-1)?.name, change.editPath])

test('deleting a list item is one named row without an edit target', () => {
  assert.deepEqual(summarize(diffFriends(friends, friends.slice(1))), [
    ['removed', 'friend_links[0]', 'a', null]
  ])
  assert.equal(diffFriends(friends, []).length, 4)
  assert.deepEqual(summarize(createAdminConfigDiff({ friend_links: [friends[0]] }, {})), [
    ['removed', 'friend_links[0]', 'a', null]
  ])
})

test('adding a list item at the front does not shift the others', () => {
  assert.deepEqual(summarize(diffFriends(friends, [friend('new'), ...friends])), [
    ['added', 'friend_links[0]', 'new', 'friend_links[0].name']
  ])
  assert.deepEqual(summarize(createAdminConfigDiff({}, { friend_links: [friends[0]] })), [
    ['added', 'friend_links[0]', 'a', 'friend_links[0].name']
  ])
})

test('moving a list item is one row that names its new neighbour', () => {
  const [a, b, c, d] = friends
  const [last, ...others] = diffFriends(friends, [d, a, b, c])
  assert.deepEqual(summarize([last]), [['moved', 'friend_links[0]', 'd', 'friend_links[0].name']])
  assert.equal(last.previous, null)
  assert.equal(others.length, 0)

  const [first, ...rest] = diffFriends(friends, [b, c, a, d])
  assert.equal(first.items[0].name, 'a')
  assert.equal(first.previous.name, 'c')
  assert.equal(rest.length, 0)
})

test('edits use the live index when other items are deleted or moved', () => {
  const [, b, c, d] = friends
  assert.deepEqual(summarize(diffFriends(friends, [d, { ...b, description: 'edited' }, c])), [
    ['removed', 'friend_links[0]', 'a', null],
    ['moved', 'friend_links[0]', 'd', 'friend_links[0].name'],
    ['changed', 'friend_links[1].description', 'b', 'friend_links[1].description']
  ])
})

test('changing a name or an address stays an edit of the same item', () => {
  const [a, b] = friends
  assert.deepEqual(summarize(diffFriends([a, b], [{ ...b, url: 'https://moved.example' }])), [
    ['removed', 'friend_links[0]', 'a', null],
    ['changed', 'friend_links[0].url', 'b', 'friend_links[0].url']
  ])
  assert.deepEqual(summarize(diffFriends([a, b], [a, { ...b, name: 'renamed' }])), [
    ['changed', 'friend_links[1].name', 'renamed', 'friend_links[1].name']
  ])
  assert.deepEqual(
    diffFriends([a], [friend('z')]).map(change => change.kind),
    ['removed', 'added']
  )
})

test('duplicate identities pair by content and never hide a change', () => {
  const [a, b] = friends
  const twin = { ...a, name: 'twin', description: 'other' }
  assert.deepEqual(summarize(diffFriends([a, b, a], [b, a])), [['removed', 'friend_links[0]', 'a', null]])
  assert.deepEqual(summarize(diffFriends([a, twin], [{ ...twin, tags: 'x' }])), [
    ['removed', 'friend_links[0]', 'a', null],
    ['added', 'friend_links[0].tags', 'twin', 'friend_links[0].tags']
  ])
  const [removed] = diffFriends([a, a], [a])
  assert.equal(removed.items[0].duplicate, true)
  assert.equal(diffFriends([a, a], [a, a]).length, 0)
})

test('nested identifiable lists and pages keep readable names and live paths', () => {
  const page = (key, children) => ({ key, title: key.toUpperCase(), children })
  const changes = createAdminConfigDiff(
    { menus: { pages: [page('one', []), page('two', [friend('x'), friend('y')])] } },
    { menus: { pages: [page('two', [friend('y', { description: 'new' })])] } }
  )
  assert.deepEqual(summarize(changes), [
    ['removed', 'menus.pages[0]', 'ONE', null],
    ['removed', 'menus.pages[0].children[0]', 'x', null],
    ['changed', 'menus.pages[0].children[0].description', 'y', 'menus.pages[0].children[0].description']
  ])
  assert.deepEqual(
    changes[2].items.map(item => item.name),
    ['TWO', 'y']
  )
})

test('primitive and unidentified lists are still compared by position', () => {
  const changes = createAdminConfigDiff(
    { tags: ['a', 'b'], sizes: [{ width: 1 }, { width: 2 }] },
    { tags: ['b'], sizes: [{ width: 2 }] }
  )
  assert.deepEqual(
    changes.map(change => [change.path, change.kind]),
    [
      ['tags[0]', 'changed'],
      ['tags[1]', 'removed'],
      ['sizes[0].width', 'changed'],
      ['sizes[1]', 'removed']
    ]
  )
  assert.equal(changes.at(-1).editPath, null)
})

test('first edits inside new optional sections show the specific field', () => {
  const change = createAdminConfigDiff({}, { page_layouts: { home: { columns: 4 } } })
  assert.equal(change.length, 1)
  assert.equal(change[0].path, 'page_layouts.home.columns')
  assert.equal(change[0].after, 4)
})

test('TOML dates compare across parses and edits without losing their type or offset', () => {
  const source = date => parseToml('[[supporters]]\nname = "A"\ndate = ' + date)
  for (const date of ['2026-05-01', '10:00:00', '2026-05-01T10:00:00', '2026-05-01T10:00:00+08:00']) {
    assert.deepEqual(createAdminConfigDiff(source(date), source(date)), [])
    assert.equal(createAdminConfigDiff(source(date), source(JSON.stringify(date))).length, 1)
  }
  const before = source('2026-05-01')
  const after = source('2026-05-02')
  assert.equal(createAdminConfigDiff(before, after)[0].path, 'supporters[0].date')
  after.supporters[0].date = source('2026-05-01').supporters[0].date
  assert.deepEqual(createAdminConfigDiff(before, after), [])
  assert.equal(formatAdminDiffValue(after.supporters[0].date), '2026-05-01')
  assert.equal(createAdminConfigDiff(before, source('2026-05-01T00:00:00')).length, 1)
  assert.equal(
    createAdminConfigDiff(source('2026-05-01T10:00:00+08:00'), source('2026-05-01T02:00:00Z')).length,
    1
  )
})
