const fs = require('fs')
const globby = require('globby')
const matter = require('gray-matter')
;(async () => {
  const files = await globby('data/guides/**/*.{md,mdx}')
  const errors = []
  for (const file of files) {
    const { data, content } = matter(fs.readFileSync(file, 'utf8'))
    const match = /^data\/guides\/(tutorials|troubleshooting)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/.exec(
      file
    )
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
