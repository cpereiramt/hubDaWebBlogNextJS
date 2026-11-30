import { getAllFilesFrontMatter } from '@/lib/mdx'
import { PageSeo } from '@/components/SEO'
import ListLayout from '@/layouts/ListLayout'
import { useI18n } from '@/lib/i18n'

export async function getStaticPaths() {
  return {
    paths: ['tutorials', 'troubleshooting'].map((category) => ({ params: { category } })),
    fallback: false,
  }
}

export async function getStaticProps({ params }) {
  const posts = (await getAllFilesFrontMatter('guides')).filter((post) =>
    post.slug.startsWith(params.category + '/')
  )
  return { props: { posts, category: params.category } }
}

export default function Category({ posts, category }) {
  const { t } = useI18n()
  return (
    <>
      <PageSeo title={t[category] + ' | Hub da Web'} description={t.guideIntro} />
      <ListLayout posts={posts} title={t[category]} basePath="/en" showTags={false} />
    </>
  )
}
