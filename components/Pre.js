import { useEffect, useRef, useState } from 'react'
import { useI18n } from '@/lib/i18n'

const Pre = (props) => {
  const { t } = useI18n()
  const textInput = useRef(null)
  const timer = useRef(null)
  const [status, setStatus] = useState('')

  useEffect(() => () => clearTimeout(timer.current), [])

  const onCopy = async () => {
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(textInput.current.innerText)
      setStatus(t.copied)
    } catch {
      setStatus(t.copyFailed)
    }
    timer.current = setTimeout(() => setStatus(''), 2500)
  }

  return (
    <div className="relative">
      <div className="flex justify-end">
        <button
          type="button"
          className="px-3 py-2 text-sm font-medium text-white bg-gray-700 rounded"
          onClick={onCopy}
        >
          {t.copy}
        </button>
      </div>
      <span className="sr-only" role="status">
        {status}
      </span>
      <pre ref={textInput}>{props.children}</pre>
    </div>
  )
}

export default Pre
