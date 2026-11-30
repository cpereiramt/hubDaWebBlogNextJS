const { sign } = require('node:crypto')

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SCOPES = [
  'https://www.googleapis.com/auth/analytics.readonly',
  'https://www.googleapis.com/auth/webmasters.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
]
const HOSTS = ['hubdaweb.com.br', 'www.hubdaweb.com.br']
const HEADER = [
  'snapshot_utc', 'run_id', 'source', 'report', 'start_date', 'end_date',
  'dimension', 'metric', 'value',
]

function dateOffset(now, days) {
  const date = new Date(now)
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}

function windows(now) {
  return [7, 28].map((days) => ({
    startDate: dateOffset(now, days + 2),
    endDate: dateOffset(now, 3),
  }))
}

function assertion(credentials, now = Date.now()) {
  const iat = Math.floor(now / 1000)
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({
    iss: credentials.client_email,
    scope: SCOPES.join(' '),
    aud: TOKEN_URL,
    iat,
    exp: iat + 3600,
  })
  return unsigned + '.' + sign('RSA-SHA256', Buffer.from(unsigned), credentials.private_key).toString('base64url')
}

async function request(url, options, label, fetcher = fetch) {
  // Do not log response bodies, URLs, query data or credentials.
  let response
  try {
    response = await fetcher(url, { ...options, signal: AbortSignal.timeout(30000) })
  } catch {
    throw new Error(label + ': network failure or timeout')
  }
  if (!response.ok) throw new Error(label + ': HTTP ' + response.status)
  try {
    return await response.json()
  } catch {
    throw new Error(label + ': invalid JSON response')
  }
}

async function getToken(credentials, fetcher = fetch) {
  const result = await request(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: assertion(credentials),
    }),
  }, 'Google OAuth', fetcher)
  if (typeof result.access_token !== 'string' || !result.access_token) {
    throw new Error('Google OAuth: missing access token')
  }
  return result.access_token
}

function gaRequest(window, dimension, metrics) {
  return {
    dateRanges: [window],
    dimensions: dimension ? [{ name: dimension }] : [],
    metrics: metrics.map((name) => ({ name })),
    dimensionFilter: {
      filter: { fieldName: 'hostName', inListFilter: { values: HOSTS, caseSensitive: false } },
    },
    ...(dimension ? { limit: '25', orderBys: [{ metric: { metricName: metrics[0] }, desc: true }] } : {}),
  }
}

function rowsFromGA(result, snapshot, runId, window, report) {
  if (!Array.isArray(result.metricHeaders)) throw new Error('GA4: missing metric headers')
  return (result.rows || []).flatMap((row) =>
    result.metricHeaders.map((header, i) => [
      snapshot, runId, 'GA4', report, window.startDate, window.endDate,
      (row.dimensionValues || []).map((v) => v.value).join(' / ') || 'total',
      header.name, Number(row.metricValues[i].value),
    ])
  )
}

function rowsFromGSC(result, snapshot, runId, window, report) {
  return (result.rows || []).flatMap((row) =>
    ['clicks', 'impressions', 'ctr', 'position'].map((metric) => [
      snapshot, runId, 'GSC', report, window.startDate, window.endDate,
      (row.keys || []).join(' / ') || 'total', metric, row[metric],
    ])
  )
}

function config(env) {
  const required = ['GOOGLE_ANALYTICS_CREDENTIALS', 'GA4_PROPERTY_ID', 'GSC_SITE_URL', 'METRICS_SHEET_ID']
  const missing = required.filter((name) => !env[name])
  if (missing.length) throw new Error('Missing configuration: ' + missing.join(', '))
  let credentials
  try {
    credentials = JSON.parse(env.GOOGLE_ANALYTICS_CREDENTIALS)
  } catch {
    throw new Error('Invalid service account JSON')
  }
  if (!credentials.client_email || !credentials.private_key || credentials.type !== 'service_account') {
    throw new Error('Invalid service account credentials')
  }
  if (!/^\d+$/.test(env.GA4_PROPERTY_ID)) throw new Error('GA4_PROPERTY_ID must be numeric')
  if (!/^[A-Za-z0-9_-]+$/.test(env.METRICS_SHEET_ID)) throw new Error('Invalid spreadsheet ID')
  if (!['sc-domain:hubdaweb.com.br', 'https://hubdaweb.com.br/', 'https://www.hubdaweb.com.br/'].includes(env.GSC_SITE_URL)) {
    throw new Error('GSC_SITE_URL must be the verified Hub da Web property')
  }
  return { credentials, property: env.GA4_PROPERTY_ID, site: env.GSC_SITE_URL, sheet: env.METRICS_SHEET_ID }
}

async function collect(cfg, { now = new Date(), runId = 'manual', fetcher = fetch } = {}) {
  const token = await getToken(cfg.credentials, fetcher)
  const snapshot = now.toISOString()
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  const post = (url, body, label) => request(url, {
    method: 'POST', headers, body: JSON.stringify(body),
  }, label, fetcher)
  const ga = 'https://analyticsdata.googleapis.com/v1beta/properties/' + cfg.property + ':runReport'
  const gsc = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(cfg.site) + '/searchAnalytics/query'
  const rows = []
  for (const window of windows(now)) {
    for (const [report, dimension, metrics] of [
      ['totals', null, ['sessions', 'activeUsers', 'screenPageViews', 'engagedSessions', 'engagementRate']],
      ['pages', 'pagePath', ['screenPageViews', 'activeUsers']],
      ['countries', 'country', ['sessions', 'activeUsers']],
      ['channels', 'sessionDefaultChannelGroup', ['sessions', 'engagedSessions']],
    ]) {
      const data = await post(ga, gaRequest(window, dimension, metrics), 'GA4 ' + report)
      rows.push(...rowsFromGA(data, snapshot, runId, window, report))
    }
    for (const [report, dimensions] of [['totals', []], ['pages', ['page']], ['queries', ['query']]]) {
      const data = await post(gsc, {
        ...window, dimensions, type: 'web', dataState: 'final', rowLimit: 25,
      }, 'GSC ' + report)
      rows.push(...rowsFromGSC(data, snapshot, runId, window, report))
    }
  }
  if (!rows.length) return 0
  // Append once; no automatic retry to avoid duplicate writes after ambiguous failures.
  // RAW prevents formulas originating from search queries or page titles.
  const target = 'https://sheets.googleapis.com/v4/spreadsheets/' + cfg.sheet +
    '/values/' + encodeURIComponent('Snapshots!A:I') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS'
  await post(target, { majorDimension: 'ROWS', values: rows }, 'Sheets append')
  return rows.length
}

if (require.main === module) {
  Promise.resolve().then(() => collect(config(process.env), {
    runId: (process.env.GITHUB_RUN_ID || 'local') + ':' + (process.env.GITHUB_RUN_ATTEMPT || '1'),
  })).then((count) => console.log('Metrics collection completed; rows written: ' + count))
    .catch((error) => {
      // Errors constructed above contain no response data. Other errors are intentionally redacted.
      const safe = /^(Missing configuration:|Invalid service account|Invalid spreadsheet ID|GA4_PROPERTY_ID must|GSC_SITE_URL must|Google OAuth:|GA4 |GSC |Sheets append:|GA4:)/.test(error.message)
      console.error(safe ? error.message : 'Metrics collection failed; inspect configuration and permissions')
      process.exitCode = 1
    })
}

module.exports = { HEADER, windows, assertion, gaRequest, rowsFromGA, rowsFromGSC, config, collect }
