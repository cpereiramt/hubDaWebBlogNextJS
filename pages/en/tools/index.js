import { PageSeo } from '@/components/SEO'
import Link from '@/components/Link'
import catalog from '@/lib/tools/catalog.cjs'

export default function ToolsIndex() {
  return (
    <>
      <PageSeo
        title="Free Developer Tools | Hub da Web"
        description="Free browser-based utilities for JSON, Base64, timestamps, JWT, URL encoding and cron."
      />
      <section className="py-8 space-y-6">
        <h1 className="text-4xl font-extrabold tracking-tight">Developer Tools</h1>
        <p className="text-lg text-gray-600 dark:text-gray-300">
          Free utilities for everyday development tasks. These tools process input in your browser
          without sending it to a conversion server.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {catalog.tools.map((tool) => (
            <article
              key={tool.slug}
              className="p-6 space-y-3 border rounded-lg dark:border-gray-700"
            >
              <h2 className="text-xl font-bold">
                <Link
                  href={'/en/tools/' + tool.slug + '/'}
                  className="text-primary-500 hover:underline"
                >
                  {tool.title}
                </Link>
              </h2>
              <p>{tool.description}</p>
              <Link
                href={'/en/tools/' + tool.slug + '/'}
                className="text-primary-500 font-semibold"
                aria-label={'Open ' + tool.title}
              >
                Open tool →
              </Link>
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
