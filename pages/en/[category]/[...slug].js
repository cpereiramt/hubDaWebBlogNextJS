import { getAllFilesFrontMatter, getFileBySlug } from '@/lib/mdx'
import { MDXLayoutRenderer } from '@/components/MDXComponents'

export async function getStaticPaths() {
  const posts = await getAllFilesFrontMatter('guides')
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
  const post = await getFileBySlug('guides', slug)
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
