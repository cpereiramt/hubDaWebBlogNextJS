import Head from 'next/head'
import { useRouter } from 'next/router'
import siteMetadata from '@/data/siteMetadata'
import { localeForPath, equivalentPages } from '@/lib/i18n'

function canonicalPath(path) {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  return clean === '/blog/page/1' ? '/blog/' : clean === '/' ? '/' : clean + '/'
}

function seoInfo(router) {
  return {
    canonical: siteMetadata.siteUrl + canonicalPath(router.asPath),
    locale: localeForPath(router.pathname),
    equivalents: equivalentPages(router.pathname),
  }
}

export const PageSeo = ({ title, description }) => {
  const router = useRouter()
  const { canonical, locale, equivalents } = seoInfo(router)
  return (
    <Head>
      <title>{`${title}`}</title>
      <meta name="robots" content="follow, index" />
      <meta property="og:locale" content={locale.replace('-', '_')} />
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {equivalents && (
        <link rel="alternate" hrefLang="en" href={siteMetadata.siteUrl + equivalents.en} />
      )}
      {equivalents && (
        <link rel="alternate" hrefLang="pt-BR" href={siteMetadata.siteUrl + equivalents.pt} />
      )}
      <meta property="og:url" content={canonical} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={siteMetadata.title} />
      <meta property="og:description" content={description} />
      <meta property="og:title" content={title} />
      <meta property="og:image" content={`${siteMetadata.siteUrl}${siteMetadata.socialBanner}`} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content={siteMetadata.twitter} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={`${siteMetadata.siteUrl}${siteMetadata.socialBanner}`} />
    </Head>
  )
}

export const TagSeo = ({ title, description }) => {
  const router = useRouter()
  const { canonical, locale, equivalents } = seoInfo(router)
  return (
    <Head>
      <title>{`${title}`}</title>
      <meta name="robots" content="follow, index" />
      <meta property="og:locale" content={locale.replace('-', '_')} />
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {equivalents && (
        <link rel="alternate" hrefLang="en" href={siteMetadata.siteUrl + equivalents.en} />
      )}
      {equivalents && (
        <link rel="alternate" hrefLang="pt-BR" href={siteMetadata.siteUrl + equivalents.pt} />
      )}
      <meta property="og:url" content={canonical} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={siteMetadata.title} />
      <meta property="og:description" content={description} />
      <meta property="og:title" content={title} />
      <meta property="og:image" content={`${siteMetadata.siteUrl}${siteMetadata.socialBanner}`} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content={siteMetadata.twitter} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={`${siteMetadata.siteUrl}${siteMetadata.socialBanner}`} />
      <link
        rel="alternate"
        type="application/rss+xml"
        title={`${description} - RSS feed`}
        href={`${siteMetadata.siteUrl}${router.asPath}/feed.xml`}
      />
    </Head>
  )
}

export const BlogSeo = ({ authorDetails, title, summary, date, lastmod, url, images = [] }) => {
  const router = useRouter()
  const { canonical, locale } = seoInfo(router)
  const publishedAt = new Date(date).toISOString()
  const modifiedAt = new Date(lastmod || date).toISOString()
  let imagesArr =
    images.length === 0
      ? [siteMetadata.socialBanner]
      : typeof images === 'string'
      ? [images]
      : images

  const featuredImages = imagesArr.map((img) => {
    return {
      '@type': 'ImageObject',
      url: `${siteMetadata.siteUrl}${img}`,
    }
  })

  let authorList
  if (authorDetails) {
    authorList = authorDetails.map((author) => {
      return {
        '@type': 'Person',
        name: author.name,
      }
    })
  } else {
    authorList = {
      '@type': 'Person',
      name: siteMetadata.author,
    }
  }

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    headline: title,
    image: featuredImages,
    datePublished: publishedAt,
    dateModified: modifiedAt,
    author: authorList,
    publisher: {
      '@type': 'Organization',
      name: siteMetadata.author,
      logo: {
        '@type': 'ImageObject',
        url: `${siteMetadata.siteUrl}${siteMetadata.siteLogo}`,
      },
    },
    description: summary,
    inLanguage: locale,
  }

  return (
    <>
      <Head>
        <title>{`${title}`}</title>
        <meta name="robots" content="follow, index" />
        <meta property="og:locale" content={locale.replace('-', '_')} />
        <meta name="description" content={summary} />
        <meta property="og:url" content={canonical} />
        <meta property="og:type" content="article" />
        <meta property="og:site_name" content={siteMetadata.title} />
        <meta property="og:description" content={summary} />
        <meta property="og:title" content={title} />
        {featuredImages.map((img) => (
          <meta property="og:image" content={img.url} key={img.url} />
        ))}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:site" content={siteMetadata.twitter} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={summary} />
        <meta name="twitter:image" content={featuredImages[0].url} />
        {date && <meta property="article:published_time" content={publishedAt} />}
        {lastmod && <meta property="article:modified_time" content={modifiedAt} />}
        <link rel="canonical" href={canonical} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData, null, 2) }}
        />
      </Head>
    </>
  )
}
