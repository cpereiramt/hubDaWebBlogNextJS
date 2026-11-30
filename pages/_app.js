import '@/css/tailwind.css'

import { ThemeProvider } from 'next-themes'
import Head from 'next/head'
import { useEffect } from 'react'
import { useRouter } from 'next/router'
import catalog from '@/lib/tools/catalog.cjs'
import { useI18n } from '@/lib/i18n'

import Analytics from '@/components/analytics'
import LayoutWrapper from '@/components/LayoutWrapper'

export default function App({ Component, pageProps }) {
  const { locale } = useI18n()
  const { pathname } = useRouter()
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
  return (
    <ThemeProvider attribute="class">
      <Head>
        <meta content="width=device-width, initial-scale=1" name="viewport" />
      </Head>
      {!catalog.isToolsPath(pathname) && <Analytics />}
      <LayoutWrapper>
        <Component {...pageProps} />
      </LayoutWrapper>
    </ThemeProvider>
  )
}
