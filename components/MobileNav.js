import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import Link from './Link'
import { useI18n, navigation } from '@/lib/i18n'

const MobileNav = () => {
  const { locale, t } = useI18n()
  const { asPath } = useRouter()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef(null)

  useEffect(() => {
    setOpen(false)
  }, [asPath])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <div className="relative lg:hidden">
      <button
        ref={buttonRef}
        type="button"
        className="w-10 h-10 ml-1 mr-1 rounded"
        aria-label={t.menu}
        aria-expanded={open}
        aria-controls="mobile-navigation"
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true">{open ? '✕' : '☰'}</span>
      </button>
      <nav
        id="mobile-navigation"
        aria-label={t.menu}
        hidden={!open}
        className="absolute right-0 z-10 w-64 p-3 bg-white border rounded shadow-lg dark:bg-gray-800 dark:border-gray-700"
      >
        {navigation(locale).map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="block px-3 py-3 font-medium text-gray-900 dark:text-gray-100"
            onClick={() => setOpen(false)}
          >
            {link.title}
          </Link>
        ))}
      </nav>
    </div>
  )
}

export default MobileNav
