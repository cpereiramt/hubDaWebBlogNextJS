// Publish approved English guides to DEV Community after successful Hub da Web deployment.
// Designed for Node 22 GitHub Actions. Never print the DEV API key.
'use strict'
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const matter = require('gray-matter')

const GUIDE_RE = /^data\/guides\/(tutorials|troubleshooting)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/
const DEV_API = 'https://dev.to/api'

function changedGuides() {
  const files = execFileSync('git', ['diff', '--diff-filter=AM', '--name-only', 'HEAD^', 'HEAD'], { encoding: 'utf8' })
    .split(/\r?\n/).filter(Boolean)
  return files.filter(file => GUIDE_RE.test(file))
}

function guide(path) {
  const match = GUIDE_RE.exec(path)
  if (!match || !fs.existsSync(path)) throw new Error('Not a published-guide path: ' + path)
  const { data, content } = matter(fs.readFileSync(path, 'utf8'))
  if (data.lang !== 'en' || data.draft !== false || data.category !== match[1] ||
      typeof data.title !== 'string' || !data.title.trim() ||
      typeof data.summary !== 'string' || !data.summary.trim() || !content.trim()) {
    throw new Error('Guide is not a valid public English article: ' + path)
  }
  const tags = (Array.isArray(data.tags) ? data.tags : [])
    .map(tag => String(tag).toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter(Boolean).slice(0, 4)
  const canonical = 'https://hubdaweb.com.br/en/' + match[1] + '/' + match[2] + '/'
  const body = content.trim() + '\n\n---\n\nOriginally published at [Hub da Web](' + canonical + ').\n'
  return { path, canonical, title: data.title.trim(), summary: data.summary.trim(), tags, body }
}

async function request(route, options = {}) {
  const response = await fetch(DEV_API + route, {
    ...options,
    headers: {
      'Accept': 'application/vnd.forem.api-v1+json',
      'api-key': process.env.DEVTO_API_KEY,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) {
    throw new Error('DEV API ' + route.split('?')[0] + ' returned HTTP ' + response.status)
  }
  return response.json()
}

async function findExisting(canonical) {
  for (let page = 1; page <= 20; page++) {
    const articles = await request('/articles/me/all?page=' + page + '&per_page=100')
    if (!Array.isArray(articles)) throw new Error('Invalid DEV articles response')
    const match = articles.find(a => a.canonical_url === canonical)
    if (match) return match
    if (articles.length < 100) return null
  }
  // Fail closed: pagination cap reached, so we cannot prove there is no duplicate.
  throw new Error('More than 2000 DEV articles; duplicate check incomplete')
}

async function checkPublic(canonical) {
  const result = await fetch(canonical, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(20000) })
  if (!result.ok || !result.url.startsWith('https://hubdaweb.com.br/')) {
    throw new Error('Original article is not publicly accessible: HTTP ' + result.status)
  }
}

async function main() {
  const requested = process.env.ARTICLE_PATH
  const candidates = requested ? [requested] : changedGuides()
  if (!candidates.length) {
    console.log('No newly integrated English guide in this commit. Nothing to publish.')
    return
  }
  // Prefer one article per run. Re-run workflow_dispatch for further files.
  const item = guide(candidates[0])
  const dryRun = process.env.DRY_RUN === 'true'
  const publish = process.env.PUBLISH === 'true'
  console.log(JSON.stringify({ candidate: item.path, canonical_url: item.canonical, dry_run: dryRun, published: publish }))
  if (dryRun) { console.log('Dry run: DEV API not called.'); return }
  if (!process.env.DEVTO_API_KEY) throw new Error('Missing DEVTO_API_KEY GitHub Actions secret')
  await checkPublic(item.canonical)
  const prior = await findExisting(item.canonical)
  if (prior) {
    if (publish && !prior.published && Number.isInteger(prior.id)) {
      const updated = await request('/articles/' + prior.id, {
        method: 'PUT', body: JSON.stringify({ article: { published: true } }),
      })
      if (!updated.published || updated.canonical_url !== item.canonical) {
        throw new Error('DEV draft promotion response was incomplete; inspect DEV before retrying')
      }
      console.log(JSON.stringify({ result: 'published-existing-draft', dev_id: updated.id, dev_url: updated.url, published: updated.published }))
      return
    }
    console.log(JSON.stringify({ result: 'already-exists', dev_url: prior.url, published: prior.published }))
    return
  }
  const payload = { article: {
    title: item.title,
    body_markdown: item.body,
    description: item.summary.slice(0, 160),
    canonical_url: item.canonical,
    tags: item.tags.join(','),
    published: publish,
  } }
  const created = await request('/articles', { method: 'POST', body: JSON.stringify(payload) })
  if (!created.id || !created.url || created.canonical_url !== item.canonical) {
    throw new Error('DEV API returned an incomplete article response; check DEV before retrying to avoid duplicates')
  }
  console.log(JSON.stringify({ result: 'created', dev_id: created.id, dev_url: created.url, published: created.published, canonical_url: created.canonical_url }))
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1 })
module.exports = { guide, changedGuides }
