const { test } = require('node:test')
const assert = require('node:assert/strict')
const { generateKeyPairSync, verify } = require('node:crypto')
const { windows, assertion, gaRequest, rowsFromGA, rowsFromGSC, config, collect } = require('../../scripts/analytics/collect.cjs')

const now = new Date('2026-11-29T12:00:00Z')
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const credentials = {
  type: 'service_account',
  client_email: 'fixture@example.invalid',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
}
const cfg = { credentials, property: '123', site: 'sc-domain:hubdaweb.com.br', sheet: 'fixture' }

test('completed reporting windows have 7 and 28 inclusive dates', () => {
  assert.deepEqual(windows(now), [
    { startDate: '2026-11-20', endDate: '2026-11-26' },
    { startDate: '2026-10-30', endDate: '2026-11-26' },
  ])
})

test('assertion is signed, short lived, and scoped', () => {
  const [head, payload, sig] = assertion(credentials, now.getTime()).split('.')
  assert(verify('RSA-SHA256', Buffer.from(head + '.' + payload), publicKey, Buffer.from(sig, 'base64url')))
  const claims = JSON.parse(Buffer.from(payload, 'base64url'))
  assert.equal(claims.aud, 'https://oauth2.googleapis.com/token')
  assert.equal(claims.exp - claims.iat, 3600)
  assert.match(claims.scope, /analytics.readonly/)
  assert.match(claims.scope, /webmasters.readonly/)
})

test('GA request filters the site and limits breakdowns', () => {
  const body = gaRequest(windows(now)[0], 'pagePath', ['screenPageViews'])
  assert.deepEqual(body.dimensionFilter.filter.inListFilter.values, ['hubdaweb.com.br', 'www.hubdaweb.com.br'])
  assert.equal(body.limit, '25')
})

test('normalizes GA and GSC rows without treating absent data as zero', () => {
  const w = windows(now)[0]
  assert.deepEqual(rowsFromGA({ metricHeaders: [{ name: 'sessions' }], rows: [] }, 's', 'r', w, 'totals'), [])
  assert.deepEqual(rowsFromGA({ metricHeaders: [{ name: 'sessions' }], rows: [{ metricValues: [{ value: '5' }] }] }, 's', 'r', w, 'totals')[0].slice(-3), ['total', 'sessions', 5])
  assert.equal(rowsFromGSC({ rows: [{ keys: ['=1+1'], clicks: 1, impressions: 10, ctr: 0.1, position: 3 }] }, 's', 'r', w, 'queries')[0][6], '=1+1')
})

test('configuration fails closed when secrets are missing', () => {
  assert.throws(() => config({}), /Missing configuration/)
})

test('collect writes a single RAW append with mocked APIs and no real credentials', async () => {
  const calls = []
  const fetcher = async (url, options) => {
    calls.push({ url, options })
    const data = url.includes('oauth2') ? { access_token: 'fixture-token' }
      : url.includes('analyticsdata') ? { metricHeaders: [{ name: 'sessions' }], rows: [{ metricValues: [{ value: '1' }] }] }
      : url.includes('searchAnalytics') ? { rows: [{ clicks: 1, impressions: 2, ctr: 0.5, position: 3 }] }
      : {}
    return { ok: true, json: async () => data }
  }
  assert.equal(await collect(cfg, { now, runId: 'fixture', fetcher }), 32)
  const writes = calls.filter((call) => call.url.includes('sheets.googleapis.com'))
  assert.equal(writes.length, 1)
  assert.match(writes[0].url, /valueInputOption=RAW/)
  assert.equal(JSON.parse(writes[0].options.body).values.length, 32)
})

test('API failure prevents partial writes', async () => {
  let written = false
  const fetcher = async (url) => {
    if (url.includes('sheets.googleapis.com')) written = true
    if (url.includes('oauth2')) return { ok: true, json: async () => ({ access_token: 'fixture' }) }
    return { ok: false, status: 403 }
  }
  await assert.rejects(collect(cfg, { now, fetcher }), /HTTP 403/)
  assert.equal(written, false)
})
