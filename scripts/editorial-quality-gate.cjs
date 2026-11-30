const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')
const matter = require('gray-matter')

const weights = Object.freeze({
  technicalAccuracy: 30, seo: 20, usefulness: 15, originality: 15,
  readability: 10, references: 5, internalLinks: 5,
})
const guidePattern = /^data\/guides\/(tutorials|troubleshooting)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/
const reviewPattern = /^editorial\/reviews\/(tutorials|troubleshooting)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/
const sha256 = (raw) => crypto.createHash('sha256').update(raw).digest('hex')
const reviewPath = (file) => file.replace(/^data\/guides\//, 'editorial/reviews/').replace(/\.md$/, '.json')
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0
const isHttps = (value) => {
  if (typeof value !== 'string') return false
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password } catch { return false }
}
const prose = (body) => body.replace(/^\s*```[^\n]*\n[\s\S]*?^\s*```[^\n]*$/gm, ' ')
const shingles = (body) => {
  const words = prose(body).toLowerCase().match(/[a-z0-9]+/g) || []
  const set = new Set()
  for (let i = 0; i + 4 < words.length; i++) set.add(words.slice(i, i + 5).join(' '))
  return set
}
const similarity = (a, b) => {
  if (!a.size || !b.size) return 0
  let common = 0
  for (const item of a) if (b.has(item)) common++
  return common / (a.size + b.size - common)
}

function evaluate(raw, review) {
  const { data, content } = matter(raw.toString('utf8'))
  if (data.draft === true) return { status: 'draft', score: null, errors: [] }
  const errors = []
  const body = prose(content)
  if (data.lang !== 'en' || data.draft !== false) errors.push('Expected English non-draft guide')
  if (!nonempty(data.title) || !nonempty(data.summary)) errors.push('Missing title or summary')
  if ((body.match(/^##\s+\S/gm) || []).length < 2) errors.push('Use at least two H2 sections')
  if (/\b(?:TODO|TBD|FIXME|Lorem ipsum)\b/i.test(body)) errors.push('Unresolved editorial placeholder')
  if (/^\s*(?:import\s.+from\s|export\s+(?:default|const|function|let|class)\b)/m.test(body) ||
      /<(?:[A-Z][\w.]*|script|iframe)\b/.test(body)) {
    // HTML/MDX detection is conservative; normal text and fenced code are not executed here.
    errors.push('Potential executable MDX or unsafe HTML outside fenced code')
  }
  if (!review || typeof review !== 'object' || Array.isArray(review)) {
    return { status: 'blocked', score: null, errors: [...errors, 'Missing or invalid review JSON'] }
  }
  if (review.schemaVersion !== 1) errors.push('Invalid review schemaVersion')
  if (review.articleSha256 !== sha256(raw)) errors.push('Review is stale: SHA-256 must match exact article bytes')
  if (!nonempty(review.reviewer) || !nonempty(review.reviewedAt) ||
      Number.isNaN(Date.parse(review.reviewedAt))) errors.push('Missing reviewer or review timestamp')
  let score = 0
  for (const [key, max] of Object.entries(weights)) {
    const criterion = review.criteria && review.criteria[key]
    if (!criterion || !Number.isInteger(criterion.score) || criterion.score < 0 ||
        criterion.score > max || !nonempty(criterion.evidence)) {
      errors.push('Invalid criterion: ' + key + ' (0–' + max + ' and evidence required)')
    } else score += criterion.score
  }
  if (review.criteria && Object.keys(review.criteria).some((key) => !Object.hasOwn(weights, key))) errors.push('Unknown review criterion')
  if (!Array.isArray(review.blockers) || review.blockers.length) errors.push('Review must declare an empty blockers array')
  if (!Array.isArray(review.sources) || !review.sources.length ||
      !review.sources.every((source) => source && isHttps(source.url) &&
        nonempty(source.evidence) && content.includes(source.url))) errors.push('List reviewed HTTPS references present in the article, with evidence')
  const verification = review.codeVerification
  if (!verification || !['executed', 'documentation-based', 'not-applicable'].includes(verification.status) ||
      !nonempty(verification.evidence)) errors.push('Document code verification and its limitations')
  if (verification && verification.status === 'not-applicable' &&
      /^\s*```\S+/m.test(content)) errors.push('Fenced examples require executed or documentation-based verification')
  if (review.criteria && review.criteria.technicalAccuracy &&
      review.criteria.technicalAccuracy.score < 27) errors.push('Technical accuracy must be at least 27/30')
  const status = errors.length || score < 75 ? 'blocked' : score < 90 ? 'revise' : 'approved-for-human-review'
  if (score < 90) errors.push('Editorial score must be at least 90/100')
  return { status, score, errors }
}

function listFiles(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(dir, entry.name)
    if (entry.isDirectory()) return listFiles(name)
    return entry.isFile() ? [name.replace(/\\/g, '/')] : []
  })
}

function main(base) {
  if (!/^[a-f0-9]{40}$/i.test(base || '') || /^0+$/.test(base)) throw new Error('Pass a valid base commit SHA; refusing to skip validation')
  const changed = execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', base, 'HEAD'], { encoding: 'utf8' }).split('\0').filter(Boolean)
  const candidates = new Set()
  for (const file of changed) {
    if (guidePattern.test(file) && fs.existsSync(file)) candidates.add(file)
    if (reviewPattern.test(file)) {
      const guide = file.replace(/^editorial\/reviews\//, 'data/guides/').replace(/\.json$/, '.md')
      if (fs.existsSync(guide)) candidates.add(guide)
    }
  }
  const corpus = listFiles('data/guides').filter((file) => guidePattern.test(file)).map((file) => {
    const parsed = matter(fs.readFileSync(file, 'utf8'))
    return { file, shingles: shingles(parsed.content) }
  })
  let failed = false
  for (const file of candidates) {
    let review
    const raw = fs.readFileSync(file)
    try { review = JSON.parse(fs.readFileSync(reviewPath(file), 'utf8')) } catch {}
    const result = evaluate(raw, review)
    if (result.status !== 'draft') {
      const current = shingles(matter(raw.toString('utf8')).content)
      for (const other of corpus) {
        if (other.file !== file && current.size >= 20 && similarity(current, other.shingles) >= 0.8) {
          result.errors.push('Near-duplicate guide: ' + other.file)
        }
      }
    }
    if (result.errors.some((error) => error.startsWith('Near-duplicate'))) result.status = 'blocked'
    console.log(JSON.stringify({ file, ...result }))
    if (result.errors.length) failed = true
  }
  console.log('Editorial gate: ' + candidates.size + ' changed guide(s) or review(s) checked')
  if (failed) process.exitCode = 1
}

if (require.main === module) {
  try { main(process.argv[2]) } catch (error) { console.error(error.message); process.exitCode = 1 }
}
module.exports = { evaluate, sha256, weights, shingles, similarity, guidePattern }
