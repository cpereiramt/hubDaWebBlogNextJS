const fs = require('fs')
const assert = require('assert')
const { tools } = require('../lib/tools/catalog.cjs')
const site = require('../data/siteMetadata')
const routes = [
  ['index.html', 'en'],
  ['pt-br/index.html', 'pt-BR'],
  ['blog/index.html', 'pt-BR'],
  ['en/tutorials/index.html', 'en'],
  ['en/troubleshooting/index.html', 'en'],
  ['en/tools/index.html', 'en'],
  ...tools.map(({ slug }) => ['en/tools/' + slug + '/index.html', 'en']),
  ...tools.map(({ guide }) => ['en/tutorials/' + guide + '/index.html', 'en']),
  ['about/index.html', 'en'],
  ['pt-br/about/index.html', 'pt-BR'],
  ['privacy/index.html', 'en'],
  ['pt-br/privacy/index.html', 'pt-BR'],
]
for (const [file, lang] of routes) {
  const html = fs.readFileSync('out/' + file, 'utf8')
  assert(html.includes('lang="' + lang + '"'), file + ': missing correct language')
  assert(html.includes('rel="canonical"'), file + ': missing canonical')
}
for (const file of ['sitemap.xml', 'feed.xml', 'en/feed.xml', 'ads.txt', 'robots.txt'])
  assert(fs.existsSync('out/' + file), 'Missing ' + file)
const sitemap = fs.readFileSync('out/sitemap.xml', 'utf8')
for (const route of ['/en/tools/', ...tools.map(({ slug }) => '/en/tools/' + slug + '/')]) {
  const html = fs.readFileSync('out' + route + 'index.html', 'utf8')
  assert(sitemap.includes(site.siteUrl + route + '</loc>'), 'Missing sitemap entry: ' + route)
  assert(html.includes(site.siteUrl + route + '"'), 'Missing canonical URL: ' + route)
  assert(
    !html.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'),
    'Unexpected ad script: ' + route
  )
  assert(
    !html.includes('www.googletagmanager.com/gtag/js'),
    'Unexpected analytics script: ' + route
  )
}
console.log('Static route checks passed')
