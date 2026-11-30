import Link from './Link'
import { useRouter } from 'next/router'
import { useI18n, languageLinks } from '@/lib/i18n'

export default function LanguageSwitch() {
  const { pathname } = useRouter()
  const { locale, t } = useI18n()
  const links = languageLinks(pathname)
  return (
    <nav aria-label={t.language} className="flex items-center space-x-2 text-sm whitespace-nowrap">
      <Link
        href={links.en}
        lang="en"
        aria-current={locale === 'en' ? 'true' : undefined}
        className={locale === 'en' ? 'font-bold underline' : ''}
      >
        EN
      </Link>
      <span aria-hidden="true">/</span>
      <Link
        href={links.pt}
        lang="pt-BR"
        aria-current={locale === 'pt-BR' ? 'true' : undefined}
        className={locale === 'pt-BR' ? 'font-bold underline' : ''}
      >
        PT-BR
      </Link>
    </nav>
  )
}
