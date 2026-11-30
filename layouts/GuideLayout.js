import Link from '@/components/Link'
import PageTitle from '@/components/PageTitle'
import { BlogSeo } from '@/components/SEO'
import siteMetadata from '@/data/siteMetadata'
import formatDate from '@/lib/utils/formatDate'
import TOCInline from '@/components/TOCInline'
import { useI18n } from '@/lib/i18n'

export default function GuideLayout({ frontMatter, category, toc = [], children }) {
  const { t, locale } = useI18n()
  const { slug, title, date, tags = [] } = frontMatter
  return (
    <>
      <BlogSeo {...frontMatter} url={siteMetadata.siteUrl + '/en/' + slug + '/'} />
      <article>
        <header className="pt-6 pb-8 space-y-4 border-b dark:border-gray-700">
          <Link href={'/en/' + category + '/'} className="text-primary-500">
            {t[category]}
          </Link>
          <PageTitle>{title}</PageTitle>
          <p className="text-sm text-gray-500">
            {t.published}: <time dateTime={date}>{formatDate(date, locale)}</time>
          </p>
          <p className="text-gray-500">{tags.join(' · ')}</p>
        </header>
        <div className="pt-8 pb-8 prose dark:prose-dark max-w-none">
          {toc.length > 0 && <TOCInline toc={toc} asDisclosure />}
          {children}
        </div>
        <Link href={'/en/' + category + '/'} className="text-primary-500">
          ← {t.back}
        </Link>
      </article>
    </>
  )
}
