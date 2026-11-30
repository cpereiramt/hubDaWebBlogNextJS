const { test } = require('node:test')
const assert = require('node:assert/strict')
const { evaluate, sha256, weights, shingles, similarity } = require('../../scripts/editorial-quality-gate.cjs')
const raw = Buffer.from([
  '---', 'title: Sample guide', 'summary: Sample summary', 'lang: en', 'draft: false', '---',
  '## Setup', 'Install the supported version.', '## Verify', 'Inspect the result.',
  '[Documentation](https://example.com/docs)', '',
].join('\n'))
function review() {
  return {
    schemaVersion: 1, articleSha256: sha256(raw), reviewer: 'reviewer',
    reviewedAt: '2026-11-30T00:00:00Z',
    criteria: Object.fromEntries(Object.entries(weights).map(([key, score]) => [key, { score, evidence: 'Reviewed specific criterion' }])),
    blockers: [], sources: [{ url: 'https://example.com/docs', evidence: 'Reviewed version documentation' }],
    codeVerification: { status: 'not-applicable', evidence: 'No code examples' },
  }
}
test('accepts valid review for human approval', () => {
  const result = evaluate(raw, review())
  assert.equal(result.status, 'approved-for-human-review')
  assert.equal(result.score, 100)
  assert.deepEqual(result.errors, [])
})
test('blocks missing review, stale digest, blockers and invalid score', () => {
  assert.equal(evaluate(raw, null).status, 'blocked')
  const stale = evaluate(Buffer.concat([raw, Buffer.from('Changed text')]), review())
  assert.ok(stale.errors.some((e) => e.includes('stale')))
  const blocked = review(); blocked.blockers = ['Incorrect command']
  assert.equal(evaluate(raw, blocked).status, 'blocked')
  const invalid = review(); invalid.criteria.seo.score = 21
  assert.equal(evaluate(raw, invalid).status, 'blocked')
})
test('requires revision below 90 and blocks poor technical accuracy', () => {
  const low = review(); low.criteria.seo.score = 9
  assert.equal(evaluate(raw, low).status, 'revise')
  assert.ok(evaluate(raw, low).errors.length)
  const technical = review(); technical.criteria.technicalAccuracy.score = 26
  assert.equal(evaluate(raw, technical).status, 'blocked')
})
test('blocks references absent from article and unexplained code verification', () => {
  const missing = review(); missing.sources[0].url = 'https://example.com/missing'
  assert.equal(evaluate(raw, missing).status, 'blocked')
  const code = Buffer.concat([raw, Buffer.from('\n```bash\necho ok\n```\n')])
  const checked = review(); checked.articleSha256 = sha256(code)
  assert.equal(evaluate(code, checked).status, 'blocked')
  checked.codeVerification = { status: 'documentation-based', evidence: 'Reviewed command documentation; not executed' }
  assert.equal(evaluate(code, checked).status, 'approved-for-human-review')
})
test('allows unpublished drafts and detects identical prose shingles', () => {
  assert.equal(evaluate(Buffer.from(raw.toString().replace('draft: false', 'draft: true')), null).status, 'draft')
  assert.equal(similarity(shingles('one two three four five six seven'), shingles('one two three four five six seven')), 1)
  assert.equal(similarity(shingles('one two three four five'), shingles('six seven eight nine ten')), 0)
})

test('editorial gate covers articles but not separately stored tool documentation', () => {
  const { guidePattern } = require('../../scripts/editorial-quality-gate.cjs')
  assert.ok(guidePattern.test('data/guides/tutorials/example.md'))
  assert.ok(guidePattern.test('data/guides/troubleshooting/example.md'))
  assert.equal(guidePattern.test('data/tools/tutorials/format-and-validate-json.md'), false)
})
