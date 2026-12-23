'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { guide } = require('../../scripts/devto/publish.cjs')

test('published troubleshooting guide has correct canonical URL', () => {
  const item = guide('data/guides/troubleshooting/fix-windows-11-port-already-in-use-powershell.md')
  assert.equal(item.canonical, 'https://hubdaweb.com.br/en/troubleshooting/fix-windows-11-port-already-in-use-powershell/')
  assert.match(item.body, /Originally published at \[Hub da Web\]/)
  assert.equal(item.tags.length <= 4, true)
  assert.equal(item.body.startsWith('---'), false)
})

test('rejects paths outside published English guides', () => {
  assert.throws(() => guide('data/blog/legacy-post.md'), /Not a published-guide path/)
  assert.throws(() => guide('../data/guides/tutorials/x.md'), /Not a published-guide path/)
})

test('rejects non-existent article before contacting API', () => {
  assert.throws(() => guide('data/guides/tutorials/this-does-not-exist.md'), /Not a published-guide path/)
})
