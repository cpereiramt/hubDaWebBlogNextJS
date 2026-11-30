import { escape } from '@/lib/utils/htmlEscaper'

import siteMetadata from '@/data/siteMetadata'

const generateRssItem = (post, basePath) => `
  <item>
    <guid>${siteMetadata.siteUrl}${basePath}/${post.slug}/</guid>
    <title>${escape(post.title)}</title>
    <link>${siteMetadata.siteUrl}${basePath}/${post.slug}/</link>
    ${post.summary && `<description>${escape(post.summary)}</description>`}
    <pubDate>${new Date(post.date).toUTCString()}</pubDate>
    <author>${siteMetadata.email} (${siteMetadata.author})</author>
    ${post.tags && post.tags.map((t) => `<category>${escape(t)}</category>`).join('')}
  </item>
`

const generateRss = (posts, page = 'feed.xml', locale = 'pt-BR', basePath = '/blog') => `
  <rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
    <channel>
      <title>${escape(siteMetadata.title)}</title>
      <link>${siteMetadata.siteUrl}${locale === 'en' ? '/' : '/blog/'}</link>
      <description>${escape(
        locale === 'en' ? siteMetadata.description : 'Tutoriais de tecnologia'
      )}</description>
      <language>${locale}</language>
      <managingEditor>${siteMetadata.email} (${siteMetadata.author})</managingEditor>
      <webMaster>${siteMetadata.email} (${siteMetadata.author})</webMaster>
      ${
        posts.length
          ? `<lastBuildDate>${new Date(posts[0].date).toUTCString()}</lastBuildDate>`
          : ''
      }
      <atom:link href="${siteMetadata.siteUrl}/${page}" rel="self" type="application/rss+xml"/>
      ${posts.map((post) => generateRssItem(post, basePath)).join('')}
    </channel>
  </rss>
`
export default generateRss
