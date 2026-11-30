const fs = require('fs')
const path = require('path')
const globby = require('globby')
const matter = require('gray-matter')
const site = require('../data/siteMetadata')
const { tools } = require('../lib/tools/catalog.cjs')
;(async () => {
  const routes = new Set([
    '/',
    '/pt-br/',
    '/about/',
    '/pt-br/about/',
    '/privacy/',
    '/pt-br/privacy/',
    '/projects/',
    '/pt-br/projects/',
    '/blog/',
    '/tags/',
    '/en/tutorials/',
    '/en/troubleshooting/',
    '/en/tools/',
    ...tools.map(({ slug }) => '/en/tools/' + slug + '/'),
  ])
  const posts = await globby([
    'data/blog/**/*.{md,mdx}',
    'data/guides/**/*.{md,mdx}',
    'data/tools/**/*.{md,mdx}',
  ])
  const tags = new Set()
  let legacyCount = 0
  for (const file of posts) {
    const { data } = matter(fs.readFileSync(file, 'utf8'))
    if (data.draft === true) continue
    const route = file
      .replace(/^data\/blog\//, '/blog/')
      .replace(/^data\/(?:guides|tools)\//, '/en/')
      .replace(/\.mdx?$/, '/')
    routes.add(route)
    if (file.startsWith('data/blog/')) legacyCount++
  }
  for (let n = 2; n <= Math.ceil(legacyCount / 5); n++) routes.add('/blog/page/' + n + '/')
  for (const file of await globby('public/tags/**/feed.xml'))
    tags.add('/' + path.dirname(file).replace(/^public\//, '') + '/')
  tags.forEach((route) => routes.add(route))
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [...routes]
      .sort()
      .map((route) => '  <url><loc>' + site.siteUrl + route.replace(/&/g, '&amp;') + '</loc></url>')
      .join('\n') +
    '\n</urlset>\n'
  fs.writeFileSync('public/sitemap.xml', xml)
  if (fs.existsSync('out')) fs.writeFileSync('out/sitemap.xml', xml)
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
