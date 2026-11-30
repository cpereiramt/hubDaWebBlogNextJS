import { getAllFilesFrontMatter, getFileBySlug } from '@/lib/mdx'
import catalog from '@/lib/tools/catalog.cjs'
import { MDXLayoutRenderer } from '@/components/MDXComponents'

export async function getStaticPaths() {
  const posts = [
    ...(await getAllFilesFrontMatter('guides')),
    ...(await getAllFilesFrontMatter('tools')),
  ]
  return {
    paths: posts
      .filter((post) => /^(tutorials|troubleshooting)\/.+/.test(post.slug))
      .map((post) => {
        const [category, ...slug] = post.slug.split('/')
        return { params: { category, slug } }
      }),
    fallback: false,
  }
}

export async function getStaticProps({ params }) {
  const slug = [params.category, ...params.slug].join('/')
  const isToolGuide =
    params.category === 'tutorials' &&
    catalog.tools.some(({ guide }) => guide === params.slug.join('/'))
  const post = await getFileBySlug(isToolGuide ? 'tools' : 'guides', slug)
  return { props: { post, category: params.category } }
}

export default function Guide({ post, category }) {
  return (
    <MDXLayoutRenderer
      layout="GuideLayout"
      mdxSource={post.mdxSource}
      toc={post.toc}
      frontMatter={post.frontMatter}
      category={category}
    />
  )
}
