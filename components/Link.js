/* eslint-disable jsx-a11y/anchor-has-content */
import Link from 'next/link'
import { useRouter } from 'next/router'
import catalog from '@/lib/tools/catalog.cjs'

const CustomLink = ({ href, ...rest }) => {
  const { pathname } = useRouter()
  const isInternalLink = href && href.startsWith('/')
  const isAnchorLink = href && href.startsWith('#')

  if (isInternalLink && (catalog.isToolsPath(pathname) || catalog.isToolsPath(href))) {
    return <a href={href} {...rest} />
  }

  if (isInternalLink) {
    return (
      <Link legacyBehavior href={href}>
        <a {...rest} />
      </Link>
    )
  }

  if (isAnchorLink) {
    return <a href={href} {...rest} />
  }

  return <a target="_blank" rel="noopener noreferrer" href={href} {...rest} />
}

export default CustomLink
