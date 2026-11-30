import fs from 'fs'
import Link from '@/components/Link'
import { PageSeo } from '@/components/SEO'
import ListLayout from '@/layouts/ListLayout'
import { getAllFilesFrontMatter } from '@/lib/mdx'
import generateRss from '@/lib/generate-rss'
import { useI18n } from '@/lib/i18n'

export async function getStaticProps() {
  const posts = await getAllFilesFrontMatter('guides')
  fs.mkdirSync('public/en', { recursive: true })
  fs.writeFileSync('public/en/feed.xml', generateRss(posts, 'en/feed.xml', 'en', '/en'))
  return { props: { posts: posts.slice(0, 10) } }
}

export default function Home({ posts }) {
  const { t } = useI18n()
  return (
    <>
      <PageSeo title="Hub da Web | Practical Tech Guides" description={t.description} />
      <div className="pt-6 pb-8 space-y-4">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-6xl">
          Solve real tech problems.
        </h1>
        <p className="text-lg text-gray-500 dark:text-gray-400">{t.description}</p>
        <div className="flex flex-wrap gap-4">
          <Link href="/en/tutorials/" className="text-primary-500 font-semibold">
            {t.tutorials} →
          </Link>
          <Link href="/en/troubleshooting/" className="text-primary-500 font-semibold">
            {t.troubleshooting} →
          </Link>
          <Link href="/en/tools/" className="text-primary-500 font-semibold">
            {t.tools} →
          </Link>
          <Link href="/blog/" lang="pt-BR" className="text-primary-500 font-semibold">
            {t.archive} →
          </Link>
        </div>
      </div>
      <ListLayout posts={posts} title={t.latest} basePath="/en" showTags={false} />
    </>
  )
}
