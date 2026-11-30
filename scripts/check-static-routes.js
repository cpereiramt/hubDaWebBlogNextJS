const fs = require('fs')
const assert = require('assert')
const routes = [
  ['index.html', 'en'],
  ['pt-br/index.html', 'pt-BR'],
  ['blog/index.html', 'pt-BR'],
  ['en/tutorials/index.html', 'en'],
  ['en/troubleshooting/index.html', 'en'],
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
console.log('Static route checks passed')
