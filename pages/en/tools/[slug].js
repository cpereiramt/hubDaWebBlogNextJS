import { useState } from 'react'
import { PageSeo } from '@/components/SEO'
import Link from '@/components/Link'
import catalog from '@/lib/tools/catalog.cjs'
import transforms from '@/lib/tools/transform.cjs'
import additional from '@/lib/tools/additional.cjs'
import advanced from '@/lib/tools/advanced.cjs'

const field =
  'block w-full mt-2 border rounded-md p-3 bg-white dark:bg-gray-800 dark:border-gray-600'
const button = 'px-4 py-2 border rounded-md font-semibold hover:underline dark:border-gray-600'
const options = {
  'regex-tester': [['test', 'Test JSON input']],
  'sql-formatter': [
    ['postgresql', 'PostgreSQL SELECT'],
    ['mysql', 'MySQL SELECT'],
  ],
  'docker-compose-generator': [['generate', 'Generate service']],
  'github-actions-generator': [
    ['node', 'Node.js CI'],
    ['maven', 'Java Maven CI'],
  ],
  'java-version-comparator': [['compare', 'Compare releases']],
  'jwt-decoder': [['decode', 'Decode (unverified)']],
  'url-encoder-decoder': [
    ['encode', 'Encode component'],
    ['decode', 'Decode component'],
    ['form-encode', 'Encode form value'],
    ['form-decode', 'Decode form value'],
  ],
  'cron-explainer': [['explain', 'Explain schedule']],
  'json-formatter': [
    ['format', 'Format'],
    ['minify', 'Minify'],
    ['validate', 'Validate'],
  ],
  'base64-encoder-decoder': [
    ['encode', 'Encode'],
    ['decode', 'Decode'],
  ],
  'unix-timestamp-converter': [
    ['seconds', 'Unix seconds'],
    ['milliseconds', 'Unix milliseconds'],
    ['iso', 'ISO 8601 date'],
  ],
}

export function getStaticPaths() {
  return { paths: catalog.tools.map(({ slug }) => ({ params: { slug } })), fallback: false }
}
export function getStaticProps({ params }) {
  const tool = catalog.tools.find(({ slug }) => slug === params.slug)
  return tool ? { props: { tool } } : { notFound: true }
}

export default function ToolPage({ tool }) {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState(options[tool.slug][0][0])
  const [variant, setVariant] = useState('standard')
  const [zone, setZone] = useState('UTC')
  const [output, setOutput] = useState(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const isBase64 = tool.slug === 'base64-encoder-decoder'
  const isTimestamp = tool.slug === 'unix-timestamp-converter'
  function resetResult() {
    setOutput(null)
    setError('')
    setStatus('')
  }
  async function run() {
    resetResult()
    setBusy(true)
    try {
      if (tool.slug === 'json-formatter') setOutput(transforms.jsonTransform(input, mode))
      else if (isBase64)
        setOutput(
          mode === 'encode'
            ? transforms.encodeBase64(input, variant)
            : transforms.decodeBase64(input, variant)
        )
      else if (tool.slug === 'jwt-decoder') setOutput(additional.decodeJwt(input))
      else if (tool.slug === 'url-encoder-decoder') setOutput(additional.urlTransform(input, mode))
      else if (tool.slug === 'cron-explainer') setOutput(additional.explainCron(input))
      else if (tool.slug === 'regex-tester') {
        setOutput(await advanced.testRegex(input))
      } else if (tool.slug === 'sql-formatter') setOutput(advanced.formatSql(input, mode))
      else if (tool.slug === 'docker-compose-generator') setOutput(advanced.compose(input))
      else if (tool.slug === 'github-actions-generator') setOutput(advanced.workflow(input, mode))
      else if (tool.slug === 'java-version-comparator') setOutput(advanced.compareJava(input))
      else {
        const result = transforms.convertTimestamp(input, mode, zone)
        setOutput(
          [
            'Unix seconds: ' + result.seconds,
            'Unix milliseconds: ' + result.milliseconds,
            'UTC: ' + result.utc,
            result.zone + ': ' + result.local,
          ].join('\n')
        )
      }
      setStatus('Operation complete.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  function loadExample() {
    resetResult()
    setInput(
      isBase64 && mode === 'decode'
        ? transforms.encodeBase64(tool.example, variant)
        : isTimestamp && mode === 'milliseconds'
        ? '1700000000000'
        : isTimestamp && mode === 'iso'
        ? '2023-11-14T22:13:20Z'
        : tool.slug === 'url-encoder-decoder' && mode === 'decode'
        ? additional.urlTransform(tool.example, 'encode')
        : tool.slug === 'url-encoder-decoder' && mode === 'form-decode'
        ? additional.urlTransform(tool.example, 'form-encode')
        : tool.example
    )
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(output)
      setStatus('Result copied.')
    } catch {
      setStatus('Clipboard unavailable. Select and copy the result manually.')
    }
  }
  return (
    <>
      <PageSeo title={tool.title + ' | Hub da Web'} description={tool.description} />
      <article className="py-8 space-y-6">
        <Link href="/en/tools/" className="text-primary-500">
          ← All tools
        </Link>
        <h1 className="text-4xl font-extrabold tracking-tight">{tool.title}</h1>
        <p className="text-lg">{tool.description}</p>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Local processing only. Inputs are not saved by this tool. Avoid entering secrets on shared
          devices.
        </p>
        <fieldset disabled={busy} className="p-4 space-y-4 border rounded-lg dark:border-gray-700">
          <label htmlFor="operation" className="block font-medium">
            Operation
          </label>
          <select
            id="operation"
            className={field}
            value={mode}
            onChange={(e) => {
              setMode(e.target.value)
              resetResult()
            }}
          >
            {options[tool.slug].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {isBase64 && (
            <div>
              <label htmlFor="variant">Base64 variant</label>
              <select
                id="variant"
                className={field}
                value={variant}
                onChange={(e) => {
                  setVariant(e.target.value)
                  resetResult()
                }}
              >
                <option value="standard">Standard</option>
                <option value="url">URL-safe</option>
              </select>
            </div>
          )}
          {isTimestamp && (
            <div>
              <label htmlFor="timezone">Output time zone (IANA)</label>
              <input
                id="timezone"
                className={field}
                value={zone}
                maxLength={100}
                autoComplete="off"
                onChange={(e) => {
                  setZone(e.target.value)
                  resetResult()
                }}
              />
              <p className="mt-1 text-sm">
                Examples: UTC, America/Cuiaba, America/New_York, Europe/London.
              </p>
            </div>
          )}
          <div>
            <label htmlFor="tool-input" className="font-medium">
              Input
            </label>
            <textarea
              id="tool-input"
              className={field + ' font-mono text-sm'}
              rows={isTimestamp ? 3 : 8}
              value={input}
              maxLength={isTimestamp ? 100 : transforms.MAX_BYTES}
              onChange={(e) => {
                setInput(e.target.value)
                resetResult()
              }}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button + ' bg-primary-500 text-white'} onClick={run}>
              Run
            </button>
            <button type="button" className={button} onClick={loadExample}>
              Load example
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                setInput('')
                resetResult()
              }}
            >
              Clear
            </button>
          </div>
          {error && (
            <p role="alert" className="text-red-700 dark:text-red-300 break-words">
              {error}
            </p>
          )}
          <p role="status" aria-live="polite" className="text-sm">
            {status}
          </p>
          <div>
            <label htmlFor="tool-output" className="font-medium">
              Result
            </label>
            <textarea
              id="tool-output"
              className={field + ' font-mono text-sm'}
              rows={8}
              readOnly
              value={output ?? ''}
              spellCheck={false}
            />
          </div>
          <button type="button" className={button} disabled={output === null} onClick={copy}>
            Copy result
          </button>
        </fieldset>
        <section className="space-y-2">
          <h2 className="text-2xl font-bold">How to use</h2>
          <ol className="pl-6 list-decimal space-y-1">
            <li>Select the operation and applicable options.</li>
            <li>Enter input or load an example.</li>
            <li>Run, review the result and copy it if needed.</li>
          </ol>
        </section>
        <section className="space-y-2">
          <h2 className="text-2xl font-bold">Limitations</h2>
          <p>{tool.limitations}</p>
        </section>
        <section className="space-y-2">
          <h2 className="text-2xl font-bold">Related tutorial</h2>
          <Link href={'/en/tutorials/' + tool.guide + '/'} className="text-primary-500 underline">
            Read the practical guide →
          </Link>
        </section>
      </article>
    </>
  )
}
