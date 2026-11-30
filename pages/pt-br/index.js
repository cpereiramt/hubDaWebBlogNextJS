import Link from '@/components/Link'
import { PageSeo } from '@/components/SEO'
import ListLayout from '@/layouts/ListLayout'
import { getAllFilesFrontMatter } from '@/lib/mdx'
import { useI18n } from '@/lib/i18n'

export async function getStaticProps() {
  const posts = await getAllFilesFrontMatter('blog')
  return { props: { posts: posts.slice(0, 5) } }
}
export default function PortugueseHome({ posts }) {
  const { t } = useI18n()
  return (
    <>
      <PageSeo title="Hub da Web | Tutoriais de tecnologia" description={t.description} />
      <div className="pt-6 pb-8 space-y-4">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-6xl">
          Resolva problemas reais de tecnologia.
        </h1>
        <p className="text-lg text-gray-500 dark:text-gray-400">{t.description}</p>
        <Link href="/blog/" className="text-primary-500 font-semibold">
          {t.all} →
        </Link>
      </div>
      <ListLayout posts={posts} title={t.latest} />
    </>
  )
}
