const fs = require('fs')
const globby = require('globby')
const matter = require('gray-matter')
const { tools } = require('../lib/tools/catalog.cjs')
;(async () => {
  const files = await globby(['data/guides/**/*.{md,mdx}', 'data/tools/**/*.{md,mdx}'])
  const errors = []
  const toolPaths = new Set(tools.map(({ guide }) => `data/tools/tutorials/${guide}.md`))
  for (const file of toolPaths)
    if (!files.includes(file)) errors.push(file + ': missing tool documentation')
  for (const file of files) {
    const { data, content } = matter(fs.readFileSync(file, 'utf8'))
    const match = /^data\/(?:guides|tools)\/(tutorials|troubleshooting)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/.exec(
      file
    )
    if (file.startsWith('data/tools/') && (!toolPaths.has(file) || data.draft !== false))
      errors.push(file + ': unregistered or unpublished tool documentation')
    if (
      file.startsWith('data/guides/') &&
      toolPaths.has(file.replace('data/guides/', 'data/tools/'))
    )
      errors.push(file + ': conflicts with tool documentation route')
    if (!match || data.category !== match[1]) errors.push(file + ': invalid category or filename')
    if (
      data.lang !== 'en' ||
      typeof data.title !== 'string' ||
      !data.title.trim() ||
      typeof data.summary !== 'string' ||
      !data.summary.trim() ||
      !data.date ||
      Number.isNaN(Date.parse(data.date)) ||
      !Array.isArray(data.tags) ||
      !data.tags.length ||
      !data.tags.every((tag) => typeof tag === 'string' && tag.trim()) ||
      typeof data.draft !== 'boolean' ||
      !content.trim()
    )
      errors.push(file + ': invalid required frontmatter or empty article')
  }
  if (errors.length) throw new Error(errors.join('\n'))
  console.log('Validated ' + files.length + ' English guides')
})().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
