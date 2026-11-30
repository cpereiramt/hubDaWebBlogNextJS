const tools = [
  {
    slug: 'json-formatter',
    title: 'JSON Formatter & Validator',
    description: 'Format, minify and validate JSON in your browser.',
    example: '{"name":"Hub da Web","active":true,"tags":["Java","React"]}',
    guide: 'format-and-validate-json',
    limitations: 'JavaScript JSON.parse keeps the last duplicate key and may round large numbers. Not suitable for lossless editing or signed payloads. Input limit: 256 KiB; nesting limit: 64 levels.',
  },
  {
    slug: 'base64-encoder-decoder',
    title: 'Base64 Encoder & Decoder',
    description: 'Encode and decode UTF-8 text with standard or URL-safe Base64.',
    example: 'Hello, café!',
    guide: 'encode-and-decode-base64',
    limitations: 'Base64 is not encryption. Only UTF-8 text is supported. Standard Base64 requires padding when needed; URL-safe accepts canonical padded or unpadded input. Input limit: 256 KiB; large encoded results may exceed the decode input limit.',
  },
  {
    slug: 'unix-timestamp-converter',
    title: 'Unix Timestamp Converter',
    description: 'Convert Unix seconds, milliseconds and ISO 8601 dates with explicit time zones.',
    example: '1700000000',
    guide: 'convert-unix-timestamps',
    limitations: 'Choose seconds or milliseconds explicitly. ISO dates require seconds and Z or a numeric offset. Leap seconds and dates outside JavaScript Date range are unsupported. Time zone formatting uses browser Intl data.',
  },
  {
    slug: "jwt-decoder",
    title: "JWT Decoder",
    description: "Inspect compact JWT headers and claims locally without verifying signatures.",
    example: "eyJhbGciOiJub25lIn0.eyJzdWIiOiJleGFtcGxlIn0.",
    guide: "decode-jwt-claims",
    limitations: "Decoding is not authentication. No signature, issuer, audience or expiration validation. Compact three-part tokens only.",
  },
  {
    slug: "url-encoder-decoder",
    title: "URL Encoder & Decoder",
    description: "Encode or decode URL components and form values.",
    example: "hello world & café",
    guide: "encode-url-components",
    limitations: "Component mode is not whole-URL encoding. Form mode uses plus for spaces. Malformed percent escapes are rejected.",
  },
  {
    slug: "cron-explainer",
    title: "Cron Explainer",
    description: "Inspect numeric five-field cron schedules and their allowed values.",
    example: "*/15 9-17 * * 1-5",
    guide: "understand-five-field-cron",
    limitations: "Numeric five-field Unix cron only. No seconds, names, macros or next-run prediction. Time zone and daylight saving behavior depend on the scheduler.",
  },
]
const isToolsPath = (path = '') => /^\/en\/tools(?:\/|$)/.test(path.split(/[?#]/)[0])
module.exports = { tools, isToolsPath }
