const { MAX_BYTES, decodeBase64 } = require('./transform.cjs')
function bounded(input) {
  if (typeof input !== 'string' || new TextEncoder().encode(input).length > MAX_BYTES)
    throw new Error('Input exceeds supported text limit.')
}
function decodeJwt(input) {
  bounded(input)
  const parts = input.trim().split('.')
  if (parts.length !== 3 || !parts[0] || !parts[1] ||
      !parts.every(part => /^[A-Za-z0-9_-]*$/.test(part)))
    throw new Error('Expected a three-part compact JWT.')
  const parse = part => {
    const value = JSON.parse(decodeBase64(part, 'url'))
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('Expected a JSON object.')
    return value
  }
  return JSON.stringify({ warning: 'UNVERIFIED: do not trust these claims.', header: parse(parts[0]), payload: parse(parts[1]) }, null, 2)
}
function urlTransform(input, mode) {
  bounded(input)
  switch (mode) {
    case 'encode': return encodeURIComponent(input)
    case 'decode': return decodeURIComponent(input)
    case 'form-encode': return new URLSearchParams([['v', input]]).toString().slice(2)
    case 'form-decode': return decodeURIComponent(input.replace(/\+/g, ' '))
    default: throw new Error('Unknown URL operation.')
  }
}
function cronField(field, min, max) {
  const values = new Set()
  for (const item of field.split(',')) {
    const match = /^(\*|\d{1,2}(?:-\d{1,2})?)(?:\/(\d{1,2}))?$/.exec(item)
    if (!match) throw new Error('Unsupported cron field: ' + field)
    const [, range, stepText] = match
    const step = stepText === undefined ? 1 : Number(stepText)
    if (step < 1 || step > max - min + 1) throw new Error('Invalid cron step.')
    if (stepText && range !== '*' && !range.includes('-')) throw new Error('Steps require a wildcard or range.')
    const [start, end = start] = range === '*' ? [min, max] : range.split('-').map(Number)
    if (start < min || end > max || start > end) throw new Error('Cron value outside field range.')
    for (let i = start; i <= end; i += step) values.add(i)
  }
  return [...values].sort((a,b) => a-b)
}
function explainCron(input) {
  bounded(input)
  if (input.length > 256) throw new Error('Cron expression too long.')
  const fields = input.trim().split(/\s+/)
  if (fields.length !== 5) throw new Error('Expected five numeric cron fields.')
  const specs = [['Minute',0,59],['Hour',0,23],['Day of month',1,31],['Month',1,12],['Day of week (0 or 7 = Sunday)',0,7]]
  const lines = specs.map(([name,min,max],i) => name + ': ' + cronField(fields[i],min,max).join(', '))
  return [...lines, 'Day matching: traditional cron uses OR when both day fields are restricted; wildcard handling varies by scheduler.', 'Time zone and DST depend on the scheduler. No next-run prediction.'].join('\n')
}
module.exports = { decodeJwt, urlTransform, explainCron }
