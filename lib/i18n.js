import { useRouter } from 'next/router'

export const messages = {
  en: {
    home: 'Home',
    tutorials: 'Tutorials',
    tools: 'Tools',
    troubleshooting: 'Troubleshooting',
    archive: 'Portuguese archive',
    tags: 'Tags',
    about: 'About',
    privacy: 'Privacy policy',
    projects: 'Projects',
    latest: 'Latest practical guides',
    description: 'Step-by-step tutorials and troubleshooting guides for real technology problems.',
    search: 'Search articles',
    empty: 'No articles found.',
    published: 'Published on',
    read: 'Read guide',
    all: 'All articles',
    previous: 'Previous',
    next: 'Next',
    of: 'of',
    menu: 'Toggle menu',
    theme: 'Toggle color theme',
    logo: 'Hub da Web logo',
    language: 'Language',
    back: 'Back to articles',
    authors: 'Authors',
    name: 'Name',
    avatar: 'Author avatar',
    discuss: 'Discuss on Twitter',
    github: 'View on GitHub',
    previousArticle: 'Previous article',
    nextArticle: 'Next article',
    toc: 'Table of contents',
    copy: 'Copy code',
    copied: 'Code copied',
    copyFailed: 'Unable to copy code. Select it manually.',
    skipToContent: 'Skip to content',
    more: 'Learn more',
    noTags: 'No tags found.',
    tagDescription: 'Browse topics covered by the blog.',
    notFound: 'Page not found.',
    notFoundDescription: 'Return to the home page to find our guides.',
    draft: 'Under construction',
    archiveIntro: 'Browse the original Portuguese articles.',
    category: 'Category',
    guideIntro: 'Find practical, step-by-step solutions.',
    themeCredit: 'Tailwind Next.js theme',
    close: 'Close menu',
    linkTo: 'Link to',
  },
  'pt-BR': {
    home: 'Início',
    tutorials: 'Tutoriais',
    tools: 'Ferramentas (EN)',
    troubleshooting: 'Solução de problemas',
    archive: 'Arquivo em português',
    tags: 'Tags',
    about: 'Sobre mim',
    privacy: 'Política de privacidade',
    projects: 'Projetos',
    latest: 'Últimos artigos',
    description: 'Tutoriais e soluções passo a passo para problemas reais de tecnologia.',
    search: 'Procurar artigos',
    empty: 'Nenhum artigo encontrado.',
    published: 'Publicado em',
    read: 'Leia aqui',
    all: 'Todos os artigos',
    previous: 'Anterior',
    next: 'Próximo',
    of: 'de',
    menu: 'Alternar menu',
    theme: 'Alternar tema',
    logo: 'Logo do Hub da Web',
    language: 'Idioma',
    back: 'Voltar aos artigos',
    authors: 'Autores',
    name: 'Nome',
    avatar: 'Foto do autor',
    discuss: 'Discutir no Twitter',
    github: 'Ver no GitHub',
    previousArticle: 'Artigo anterior',
    nextArticle: 'Próximo artigo',
    toc: 'Sumário',
    copy: 'Copiar código',
    copied: 'Código copiado',
    copyFailed: 'Não foi possível copiar. Selecione o código manualmente.',
    skipToContent: 'Ir para o conteúdo',
    more: 'Veja mais',
    noTags: 'Nenhuma tag encontrada.',
    tagDescription: 'Explore os assuntos do blog.',
    notFound: 'Página não encontrada.',
    notFoundDescription: 'Volte à página inicial para encontrar nossos artigos.',
    draft: 'Em construção',
    archiveIntro: 'Explore os artigos originais em português.',
    category: 'Categoria',
    guideIntro: 'Encontre soluções práticas, passo a passo.',
    themeCredit: 'Tema Tailwind Next.js',
    close: 'Fechar menu',
    linkTo: 'Link para',
  },
}

export function localeForPath(path = '/') {
  return /^\/(pt-br|blog|tags)(\/|$)/.test(path) ? 'pt-BR' : 'en'
}

export function useI18n() {
  const { pathname } = useRouter()
  const locale = localeForPath(pathname)
  return { locale, t: messages[locale], isPortuguese: locale === 'pt-BR' }
}

export function navigation(locale) {
  return locale === 'pt-BR'
    ? [
        { href: '/pt-br/', title: messages[locale].home },
        { href: '/blog/', title: messages[locale].all },
        { href: '/tags/', title: messages[locale].tags },
        { href: '/en/tools/', title: messages[locale].tools },
        { href: '/pt-br/projects/', title: messages[locale].projects },
        { href: '/pt-br/about/', title: messages[locale].about },
      ]
    : [
        { href: '/en/tutorials/', title: messages.en.tutorials },
        { href: '/en/troubleshooting/', title: messages.en.troubleshooting },
        { href: '/en/tools/', title: messages.en.tools },
        { href: '/blog/', title: messages.en.archive },
        { href: '/projects/', title: messages.en.projects },
        { href: '/about/', title: messages.en.about },
      ]
}

export function languageLinks(path) {
  if (path === '/' || path === '/pt-br') return { en: '/', pt: '/pt-br/' }
  if (path === '/about' || path === '/pt-br/about') return { en: '/about/', pt: '/pt-br/about/' }
  if (path === '/projects' || path === '/pt-br/projects')
    return { en: '/projects/', pt: '/pt-br/projects/' }
  if (path === '/privacy' || path === '/pt-br/privacy')
    return { en: '/privacy/', pt: '/pt-br/privacy/' }
  return { en: '/', pt: '/pt-br/' }
}

export function equivalentPages(path) {
  const paths = [
    '/',
    '/pt-br',
    '/about',
    '/pt-br/about',
    '/projects',
    '/pt-br/projects',
    '/privacy',
    '/pt-br/privacy',
  ]
  return paths.includes(path) ? languageLinks(path) : null
}
