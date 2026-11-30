const MAX_BYTES = 256 * 1024
const encoder = new TextEncoder()
function checkInput(input) {
  if (typeof input !== 'string') throw new Error('Enter text.')
  if (input.length > MAX_BYTES || encoder.encode(input).length > MAX_BYTES)
    throw new Error('Input exceeds the 256 KiB limit.')
}
function jsonTransform(input, mode = 'format') {
  checkInput(input)
  if (!['format', 'minify', 'validate'].includes(mode)) throw new Error('Unknown JSON operation.')
  let value
  try {
    value = JSON.parse(input)
  } catch (error) {
    // Parser errors may contain input excerpts; display locally only.
    throw new Error('Invalid JSON: ' + error.message)
  }
  const stack = [[value, 0]]
  while (stack.length) {
    const [item, depth] = stack.pop()
    if (depth > 64) throw new Error('JSON nesting exceeds 64 levels.')
    if (typeof item === 'number' && !Number.isFinite(item)) throw new Error('Number outside the supported finite range.')
    if (item !== null && typeof item === 'object') {
      for (const child of Object.values(item)) stack.push([child, depth + 1])
    }
  }
  if (mode === 'validate') return 'Valid JSON within supported limits.'
  const result = JSON.stringify(value, null, mode === 'format' ? 2 : 0)
  if (result.length > 4 * 1024 * 1024) throw new Error('Formatted output exceeds the 4 MiB character limit.')
  return result
}
function encodeBase64(input, variant = 'standard') {
  checkInput(input)
  if (!['standard', 'url'].includes(variant)) throw new Error('Unknown Base64 variant.')
  for (let i = 0; i < input.length; i++) {
    const unit = input.charCodeAt(i)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = input.charCodeAt(++i)
      if (!(next >= 0xdc00 && next <= 0xdfff)) throw new Error('Invalid Unicode surrogate.')
    } else if (unit >= 0xdc00 && unit <= 0xdfff) throw new Error('Invalid Unicode surrogate.')
  }
  let binary = ''
  for (const byte of encoder.encode(input)) binary += String.fromCharCode(byte)
  const result = btoa(binary)
  return variant === 'url' ? result.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : result
}
function decodeBase64(input, variant = 'standard') {
  checkInput(input)
  if (!['standard', 'url'].includes(variant)) throw new Error('Unknown Base64 variant.')
  const value = input.trim()
  const pattern = variant === 'url' ? /^[A-Za-z0-9_-]*={0,2}$/ : /^[A-Za-z0-9+/]*={0,2}$/
  if (!pattern.test(value) || value.length % 4 === 1 || (value.includes('=') && value.length % 4))
    throw new Error('Invalid Base64 alphabet, length or padding.')
  if (variant === 'standard' && value.length % 4) throw new Error('Standard Base64 requires padding.')
  const standard = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = standard.padEnd(Math.ceil(standard.length / 4) * 4, '=')
  let binary
  try { binary = atob(padded) } catch { throw new Error('Invalid Base64.') }
  if (btoa(binary) !== padded) throw new Error('Non-canonical Base64 padding bits.')
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      Uint8Array.from(binary, (character) => character.charCodeAt(0))
    )
  } catch { throw new Error('Decoded data is not valid UTF-8 text.') }
}
function parseIso(input) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/.exec(input)
  if (!match) throw new Error('Use ISO 8601 with seconds and Z or an offset, e.g. 2026-01-01T12:00:00Z.')
  const [, y, m, d, h, min, sec, fraction, zone] = match
  const date = new Date(0)
  date.setUTCFullYear(Number(y), Number(m) - 1, Number(d))
  date.setUTCHours(Number(h), Number(min), Number(sec), Number((fraction || '').padEnd(3, '0')))
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(m) - 1 ||
      date.getUTCDate() !== Number(d) || date.getUTCHours() !== Number(h) ||
      date.getUTCMinutes() !== Number(min) || date.getUTCSeconds() !== Number(sec))
    throw new Error('Invalid calendar date or time.')
  if (zone === 'Z') return date.getTime()
  const hours = Number(zone.slice(1, 3))
  const minutes = Number(zone.slice(4))
  if (hours > 23 || minutes > 59) throw new Error('Invalid UTC offset.')
  return date.getTime() - (zone[0] === '+' ? 1 : -1) * (hours * 60 + minutes) * 60000
}
function convertTimestamp(input, mode = 'seconds', zone = 'UTC') {
  checkInput(input)
  if (input.length > 100 || typeof zone !== 'string' || zone.length > 100)
    throw new Error('Timestamp or time zone is too long.')
  const value = input.trim()
  let ms
  if (mode === 'iso') ms = parseIso(value)
  else {
    if (!['seconds', 'milliseconds'].includes(mode) || !/^[+-]?\d+$/.test(value))
      throw new Error('Enter an integer and select the correct Unix timestamp unit.')
    const number = Number(value)
    if (!Number.isSafeInteger(number)) throw new Error('Timestamp is outside the safe integer range.')
    ms = mode === 'seconds' ? number * 1000 : number
  }
  if (!Number.isSafeInteger(ms) || Math.abs(ms) > 8640000000000000)
    throw new Error('Timestamp is outside the supported date range.')
  const date = new Date(ms)
  let local
  try {
    local = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone.trim(), year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
      timeZoneName: 'shortOffset', hourCycle: 'h23',
    }).format(date)
  } catch { throw new Error('Use a supported IANA time zone, e.g. UTC or America/Cuiaba.') }
  return { seconds: ms / 1000, milliseconds: ms, utc: date.toISOString(), local, zone: zone.trim() }
}
module.exports = { MAX_BYTES, jsonTransform, encodeBase64, decodeBase64, convertTimestamp }
