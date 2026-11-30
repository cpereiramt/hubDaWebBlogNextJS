# Hub da Web editorial workflow

English is the default interface and new content language. Legacy Portuguese articles stay in data/blog and retain /blog/ URLs. The Portuguese homepage is /pt-br/. Do not translate legacy posts unless explicitly requested.

Create a single Markdown file in data/guides/tutorials/ or data/guides/troubleshooting/ with a lowercase kebab-case filename. Public URL: /en/tutorials/<slug>/ or /en/troubleshooting/<slug>/.

Required frontmatter:
```yaml
---
title: 'How to solve a specific problem'
date: '2026-11-30'
lang: 'en'
category: 'troubleshooting'
tags: ['windows', 'networking']
summary: 'Describe the problem and what the guide accomplishes.'
draft: false
---
```

Write original English content with a specific search intent, applicable versions, prerequisites, diagnostic steps, complete commands or code, verification, alternatives, rollback and official references. Do not claim tests were performed unless they actually were. Do not invent results. Prefer 1,500–3,000 words for complex topics, not as a quota. Review existing content and open PRs first. Use a separate branch and PR; never merge automatically. Run npm run validate:guides and npm run build-static (or confirm CI). Do not add secrets or executable MDX components in automated Markdown.

The category folder determines the URL. Use no duplicate slug within a category. Only non-draft guides are published. Keep references current and distinguish documentation-based verification from executed tests.
