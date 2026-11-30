import siteMetadata from '@/data/siteMetadata'
import { useI18n, navigation } from '@/lib/i18n'
import LanguageSwitch from './LanguageSwitch'
import Link from './Link'
import SectionContainer from './SectionContainer'
import Footer from './Footer'
import MobileNav from './MobileNav'
import ThemeSwitch from './ThemeSwitch'
import Image from 'next/image'

const LayoutWrapper = ({ children }) => {
  const { locale, t, isPortuguese } = useI18n()
  const headerNavLinks = navigation(locale)
  return (
    <SectionContainer>
      <div className="flex flex-col justify-between min-h-screen">
        <a href="#main-content" className="skip-link">
          {t.skipToContent}
        </a>
        <header className="flex items-center justify-between py-10">
          <div>
            <Link href={isPortuguese ? '/pt-br/' : '/'} aria-label="Hub da Web">
              <div className="flex items-center justify-between">
                <div className="mr-3">
                  <Image
                    src={'/static/images/logo_hubdaweb_blog.png'}
                    alt={t.logo}
                    width="100"
                    height="100"
                  />
                </div>
                {typeof siteMetadata.headerTitle === 'string' ? (
                  <div className="hidden h-6 text-2xl font-semibold sm:block">
                    {siteMetadata.headerTitle}
                  </div>
                ) : (
                  siteMetadata.headerTitle
                )}
              </div>
            </Link>
          </div>
          <div className="flex items-center text-base leading-5">
            <div className="hidden lg:block">
              {headerNavLinks.map((link) => (
                <Link
                  key={link.title}
                  href={link.href}
                  className="p-1 font-medium text-gray-900 sm:p-4 dark:text-gray-100"
                >
                  {link.title}
                </Link>
              ))}
            </div>
            <LanguageSwitch />
            <ThemeSwitch />
            <MobileNav />
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="mb-auto">
          {children}
        </main>
        <Footer />
      </div>
    </SectionContainer>
  )
}

export default LayoutWrapper
