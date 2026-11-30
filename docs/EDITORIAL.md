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

## Mandatory editorial quality gate (new or changed English guides)

Before opening a PR, the writer hands the final Markdown to a separate editorial review pass (preferably a different agent or human). Review official sources, applicable versions, commands and expected outcomes, compare existing content, verify internal links, and explicitly distinguish executed tests from documentation-based verification. Correct issues, then review again; never invent evidence. The CI gate checks the review record, not the truth of its claims. A human must approve the PR and check the evidence; do not auto-merge.

For every new or changed non-draft guide, commit a matching JSON file under `editorial/reviews/<category>/<slug>.json`. Compute the SHA-256 of the exact final bytes (Node: `node -e "console.log(require('crypto').createHash('sha256').update(require('fs').readFileSync(process.argv[1])).digest('hex'))" data/guides/tutorials/example.md`). Any article edit requires a new review and digest. Review JSON stays outside published content folders. Example schema (illustrative values, never copy as real evidence):

```json
{
  "schemaVersion": 1,
  "articleSha256": "replace with actual SHA-256",
  "reviewer": "identify actual reviewer or review pass",
  "reviewedAt": "2026-11-30T00:00:00Z",
  "criteria": {
    "technicalAccuracy": {"score": 30, "evidence": "versions, verified commands and limitations"},
    "seo": {"score": 20, "evidence": "specific intent, title and summary assessment"},
    "usefulness": {"score": 15, "evidence": "prerequisites, steps and verification"},
    "originality": {"score": 15, "evidence": "comparison with existing guides"},
    "readability": {"score": 10, "evidence": "English clarity and structure"},
    "references": {"score": 5, "evidence": "actual official sources reviewed"},
    "internalLinks": {"score": 5, "evidence": "links checked or why none are relevant"}
  },
  "blockers": [],
  "sources": [{"url": "https://example.com/docs", "evidence": "specific claim verified against source"}],
  "codeVerification": {"status": "documentation-based", "evidence": "what was checked and why not executed"}
}
```

90–100 plus technical accuracy >= 27/30 and no blockers is eligible for human approval; 75–89 requires revision; below 75 or a failed mandatory check blocks. The gate checks scores and evidence presence, exact digest, reference URL presence, basic Markdown structure/placeholders, and lexical near duplicates (5-word shingles, Jaccard >= 0.8). It does not fetch links, run arbitrary article commands, detect all plagiarism, or independently authenticate the reviewer. Fenced examples require executed or documentation-based verification; use not-applicable only when no code examples exist. Avoid executable MDX/HTML. The Markdown checks are heuristic, not a security sandbox.

Run `node --test tests/editorial/quality-gate.test.cjs` and, after committing the article and review, `node scripts/editorial-quality-gate.cjs <base-commit-sha>`. CI checks changed guides/review records in PRs and production pushes before deployment; existing unchanged guides and legacy Portuguese posts are not retroactively blocked. The existing guide validator and static route checks remain in place. No external API, secret or paid dependency is required.

Repository owner: configure branch protection/ruleset for master requiring the static-build check and human approval where feasible. The gate cannot enforce reviewer independence or protect itself from workflow changes without repository-level controls. Review changes to scripts/workflows separately. For a solo owner, use a manual merge with evidence inspection rather than claiming independent approval. The daily editorial automation must read this document before writing and produce the matching review record; verify its next run. A separate AI review service and automated execution of safe language-specific fixtures are future enhancements.

## Tool companion documentation

Catalog-registered companion documentation lives in `data/tools/tutorials/`, not `data/guides/`. Its existing `/en/tutorials/<slug>/` URL is preserved, but it is excluded from editorial listings and RSS. It requires frontmatter validation, static build and route checks, not editorial scoring or review JSON. Only catalog-registered tool guides may use this directory; editorial articles must remain in `data/guides/`.
