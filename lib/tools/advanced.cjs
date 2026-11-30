function bounded(input, max = 32768) {
  if (typeof input !== 'string' || input.length > max) throw new Error('Input too long.')
}
function testRegex(input) {
  bounded(input, 65536)
  const data = JSON.parse(input)
  if (!data || typeof data.pattern !== 'string' || data.pattern.length > 1024 ||
      typeof data.text !== 'string' || data.text.length > 32768 ||
      typeof data.flags !== 'string' || !/^[dgimsuvy]*$/.test(data.flags))
    throw new Error('Provide JSON with pattern, flags and text within limits.')
  return new Promise((resolve, reject) => {
    const worker = new Worker('/tools-regex-worker.js')
    const finish = (error, result) => {
      clearTimeout(timer)
      worker.terminate()
      if (error) reject(new Error(error))
      else resolve(result)
    }
    const timer = setTimeout(() => finish('Regex exceeded the one-second time limit.'), 1000)
    worker.onmessage = ({ data }) => finish(data.error, data.result)
    worker.onerror = () => finish('Regex worker failed.')
    try { worker.postMessage(data) } catch { finish('Unable to start regex test.') }
  })
}
function formatSql(input, dialect) {
  bounded(input)
  if (!['postgresql','mysql'].includes(dialect)) throw new Error('Unsupported dialect.')
  // Deliberately narrow grammar: reject ambiguous quoting, comments and vendor syntax.
  const token = /'(?:''|[^'\\])*'|[A-Za-z_][A-Za-z_0-9]*|\d+(?:\.\d+)?|<=|>=|<>|!=|[(),.;=<>+*/%-]|\s+/gy
  const parts = []
  let pos = 0
  while (pos < input.length) {
    token.lastIndex = pos
    const m = token.exec(input)
    if (!m) throw new Error('Unsupported SQL syntax at character ' + pos)
    pos = token.lastIndex
    if (!/^\s+$/.test(m[0])) parts.push(m[0])
  }
  if (!/^select$/i.test(parts[0] || '') || /--|\/\*|#|\\/.test(input) ||
      parts.slice(0,-1).includes(';') || parts.some(t => /^(insert|update|delete|drop|alter|create|union|with|into)$/i.test(t)))
    throw new Error('Only a single simple SELECT is supported.')
  // Preserve token spelling and original whitespace except before top-level clauses.
  // Never alter literals, identifiers or operators; do not attempt semantic validation.
  const clauses = new Set(['FROM','WHERE','GROUP','HAVING','ORDER','LIMIT','OFFSET','JOIN','LEFT','RIGHT','INNER','CROSS'])
  let depth = 0
  let result = ''
  token.lastIndex = 0
  let m
  while ((m = token.exec(input))) {
    const t = m[0]
    if (t === '(') depth++
    if (t === ')') depth--
    if (depth < 0) throw new Error('Unbalanced parentheses.')
    if (depth === 0 && clauses.has(t.toUpperCase()) && /\s$/.test(result))
      result = result.replace(/[ \t\r\n]+$/, '') + '\n'
    result += t
  }
  if (depth !== 0) throw new Error('Unbalanced parentheses.')
  return result.trim()
}
function compose(input) {
  bounded(input, 4096)
  const d = JSON.parse(input)
  if (!d || typeof d.service !== 'string' || !/^[a-z][a-z0-9_-]{0,62}$/.test(d.service) ||
      typeof d.image !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_./:@-]{0,199}$/.test(d.image) ||
      ![d.hostPort,d.containerPort].every(p => Number.isInteger(p) && p >= 1 && p <= 65535))
    throw new Error('Provide service, image, hostPort and containerPort.')
  return ['services:', '  ' + d.service + ':', '    image: ' + JSON.stringify(d.image),
    '    ports:', '      - "127.0.0.1:' + d.hostPort + ':' + d.containerPort + '"'].join('\n') + '\n'
}
function workflow(input, mode) {
  bounded(input, 100)
  const branch = input.trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(branch) || !['node','maven'].includes(mode))
    throw new Error('Enter a simple branch name and choose a template.')
  const lines = ['name: CI','on:','  push:','    branches: [' + JSON.stringify(branch) + ']',
    '  pull_request:','    branches: [' + JSON.stringify(branch) + ']','permissions:','  contents: read',
    'jobs:','  test:','    runs-on: ubuntu-latest','    steps:','      - uses: actions/checkout@v4']
  if (mode === 'node') lines.push('      - uses: actions/setup-node@v4','        with:',
    '          node-version: "22"','      - run: npm ci','      - run: npm test')
  else lines.push('      - uses: actions/setup-java@v4','        with:','          distribution: temurin',
    '          java-version: "21"','      - run: mvn -B verify')
  return lines.join('\n') + '\n'
}
const java = {
  8: ['LTS line','Lambdas, streams, java.time'],
  11: ['LTS line','Standard HTTP client, local-variable syntax for lambda parameters'],
  17: ['LTS line','Sealed classes; records and pattern matching for instanceof available'],
  21: ['LTS line','Virtual threads, record patterns, pattern matching for switch'],
  25: ['LTS line','Compact source files and instance main methods, scoped values']
}
function compareJava(input) {
  bounded(input, 100)
  const versions = input.trim().split(/\s*,\s*/)
  if (versions.length !== 2 || versions.some(v => !Object.hasOwn(java,v)))
    throw new Error('Enter two releases from 8, 11, 17, 21, 25.')
  return versions.map(v => 'Java ' + v + '\n' + java[v].join('\n')).join('\n\n') +
    '\n\nMilestones are selective. Check vendor support and framework compatibility before upgrading.'
}
module.exports = { testRegex, formatSql, compose, workflow, compareJava }
