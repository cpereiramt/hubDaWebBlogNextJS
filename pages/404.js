import Link from '@/components/Link'
import { useI18n } from '@/lib/i18n'
export default function NotFound() {
  const { t, isPortuguese } = useI18n()
  return (
    <div className="py-12 space-y-5">
      <h1 className="text-6xl font-bold">404</h1>
      <p>{t.notFound}</p>
      <p>{t.notFoundDescription}</p>
      <Link href={isPortuguese ? '/pt-br/' : '/'} className="text-primary-500">
        {t.home}
      </Link>
    </div>
  )
}
