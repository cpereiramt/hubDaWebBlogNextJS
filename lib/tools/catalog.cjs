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
]
const isToolsPath = (path = '') => /^\/en\/tools(?:\/|$)/.test(path.split(/[?#]/)[0])
module.exports = { tools, isToolsPath }
