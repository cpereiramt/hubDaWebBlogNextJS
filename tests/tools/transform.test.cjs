const test = require('node:test')
const assert = require('node:assert/strict')
const { MAX_BYTES, jsonTransform, encodeBase64, decodeBase64, convertTimestamp } = require('../../lib/tools/transform.cjs')
const { tools, isToolsPath } = require('../../lib/tools/catalog.cjs')
test('formats, minifies and validates JSON', () => {
  assert.equal(jsonTransform('{"a":1}'), '{\n  "a": 1\n}')
  assert.equal(jsonTransform(' { "a": 1 } ', 'minify'), '{"a":1}')
  assert.equal(jsonTransform('null', 'validate'), 'Valid JSON within supported limits.')
})
test('invalid, deep and oversized JSON', () => {
  for (const value of ['', '{', '{"x":1,}', 'undefined']) assert.throws(() => jsonTransform(value), /Invalid JSON/)
  assert.throws(() => jsonTransform('é'.repeat(MAX_BYTES)), /limit/)
  assert.throws(() => jsonTransform('['.repeat(66) + '0' + ']'.repeat(66)), /nesting/)
  assert.throws(() => jsonTransform('1e400'), /finite/)
})
test('Base64 UTF-8, BOM, empty input, and URL-safe round trips', () => {
  for (const value of ['', 'café 😀 中文', '\uFEFFhello', '\uFFFF']) {
    for (const variant of ['standard', 'url']) assert.equal(decodeBase64(encodeBase64(value, variant), variant), value)
  }
  assert.equal(encodeBase64('hello'), 'aGVsbG8=')
  assert.equal(decodeBase64('aGVsbG8', 'url'), 'hello')
})
test('rejects malformed Base64, noncanonical bits, binary and broken Unicode', () => {
  for (const value of ['A', 'aGVsbG8', '====', 'AB==', 'a===', 'a+b_']) assert.throws(() => decodeBase64(value))
  assert.throws(() => decodeBase64('/w=='), /UTF-8/)
  assert.throws(() => encodeBase64('\ud800'), /surrogate/)
  assert.throws(() => decodeBase64('A'.repeat(MAX_BYTES + 1)), /limit/)
})
test('Unix epoch, negative milliseconds and explicit units', () => {
  assert.equal(convertTimestamp('0').utc, '1970-01-01T00:00:00.000Z')
  assert.equal(convertTimestamp('-1', 'milliseconds').seconds, -0.001)
  assert.equal(convertTimestamp('1700000000').milliseconds, 1700000000000)
  assert.equal(convertTimestamp('1700000000000', 'milliseconds').utc, '2023-11-14T22:13:20.000Z')
})
test('ISO offsets, leap day and IANA zone', () => {
  assert.equal(convertTimestamp('2024-02-29T12:00:00+02:00', 'iso', 'America/Cuiaba').utc, '2024-02-29T10:00:00.000Z')
  assert.equal(convertTimestamp('2024-02-29T12:00:00.123Z', 'iso').milliseconds % 1000, 123)
})
test('rejects invalid date, offset, zone, fractional and out-of-range input', () => {
  for (const value of ['2023-02-29T12:00:00Z', '2024-01-01T24:00:00Z', '2024-01-01T00:00:00', '2024-01-01T00:00:00+24:00']) assert.throws(() => convertTimestamp(value, 'iso'))
  for (const value of ['', '1.2', '9007199254740992', '8640000000000001']) assert.throws(() => convertTimestamp(value, 'milliseconds'))
  assert.throws(() => convertTimestamp('0', 'seconds', 'Invalid/Zone'))
})
test('catalog and tools boundary', () => {
  assert.equal(tools.length, 11)
  assert.equal(new Set(tools.map(t => t.slug)).size, 11)
  assert.equal(isToolsPath('/en/tools/json-formatter/'), true)
  assert.equal(isToolsPath('/en/tools?foo=1'), true)
  assert.equal(isToolsPath('/en/toolsmith'), false)
})

const { decodeJwt, urlTransform, explainCron } = require('../../lib/tools/additional.cjs')
test('JWT inspection never asserts verification', () => {
  const result = JSON.parse(decodeJwt('eyJhbGciOiJub25lIn0.eyJzdWIiOiJleGFtcGxlIn0.'))
  assert.equal(result.payload.sub, 'example')
  assert.match(result.warning, /UNVERIFIED/)
  assert.throws(() => decodeJwt('a.b'))
})
test('URL component and form round trips', () => {
  for (const [encode, decode] of [['encode','decode'],['form-encode','form-decode']]) {
    assert.equal(urlTransform(urlTransform('café + &',encode),decode),'café + &')
  }
  assert.throws(() => urlTransform('%ZZ','decode'))
})
test('cron field validation and steps', () => {
  assert.match(explainCron('*/15 9-17 * * 1-5'), /Minute: 0, 15, 30, 45/)
  for (const value of ['* * * *','60 * * * *','*/0 * * * *','* * * * MON']) assert.throws(() => explainCron(value))
})

const { formatSql, compose, workflow, compareJava } = require('../../lib/tools/advanced.cjs')
test('SQL preserves literals and rejects unsupported syntax', () => {
  assert.equal(formatSql("select 'from' from t where id=1;", 'postgresql'), "select 'from'\nfrom t\nwhere id=1;")
  assert.throws(() => formatSql('select * from t; drop table t','mysql'))
  assert.throws(() => formatSql('select /* comment */ 1','mysql'))
})
test('Compose binds loopback and rejects invalid ports', () => {
  assert.match(compose('{"service":"web","image":"nginx:alpine","hostPort":8080,"containerPort":80}'), /127\.0\.0\.1:8080:80/)
  assert.throws(() => compose('{"service":"web","image":"nginx","hostPort":0,"containerPort":80}'))
})
test('CI templates and Java milestones', () => {
  assert.match(workflow('master','node'), /npm ci/)
  assert.match(workflow('main','maven'), /mvn -B verify/)
  assert.throws(() => workflow('main\nrun: evil','node'))
  assert.match(compareJava('8, 21'), /Virtual threads/)
  assert.throws(() => compareJava('8, 99'))
})
