import Markdown from 'react-markdown'
import type { Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { cn } from '../../lib/cn'

const COMPONENTS: Components = {
  h1: ({ children }) => (
    <h1 className="mt-6 mb-3 text-xl font-semibold text-ink-900 first:mt-0">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-6 mb-2.5 text-lg font-semibold text-ink-900 first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-5 mb-2 text-base font-semibold text-ink-900 first:mt-0">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-4 mb-1.5 text-sm font-semibold text-ink-900 first:mt-0">{children}</h4>
  ),
  p: ({ children }) => <p className="my-3 text-sm leading-relaxed text-ink-700">{children}</p>,
  ul: ({ children }) => (
    <ul className="my-3 list-disc space-y-1.5 pl-5 text-sm text-ink-700">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-3 list-decimal space-y-1.5 pl-5 text-sm text-ink-700">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-ink-900">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  hr: () => <hr className="my-5 border-line" />,
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="font-medium text-court-700 underline underline-offset-2 hover:text-court-600"
    >
      {children}
    </a>
  ),
  code: ({ className, children }) => {
    // Fenced blocks arrive with a `language-*` class; inline code has none.
    const isBlock = typeof className === 'string' && className.includes('language-')
    if (isBlock) {
      return <code className={cn('font-mono text-[0.8125rem]', className)}>{children}</code>
    }
    return (
      <code className="rounded bg-sand-100 px-1.5 py-0.5 font-mono text-[0.8em] text-ink-900">
        {children}
      </code>
    )
  },
  pre: ({ children }) => (
    <pre className="my-3 overflow-x-auto rounded-lg border border-line bg-navy-900 px-4 py-3 text-bone-100">
      {children}
    </pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-court-400 pl-4 text-sm italic text-ink-500">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-line">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-sand-100">{children}</thead>,
  th: ({ children }) => (
    <th className="border-b border-line px-3 py-2 text-left font-semibold text-ink-900">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-line px-3 py-2 align-top text-ink-700">{children}</td>
  ),
}

interface MarkdownViewProps {
  content: string
  className?: string
}

/**
 * Renders Markdown with GitHub-flavored extensions (tables, strikethrough,
 * task lists). Raw HTML is never executed: we do not enable `rehype-raw`, so
 * any embedded HTML is treated as plain text by react-markdown.
 */
export function MarkdownView({ content, className }: MarkdownViewProps) {
  return (
    <div className={cn('max-w-none', className)}>
      <Markdown remarkPlugins={[remarkGfm]} skipHtml components={COMPONENTS}>
        {content}
      </Markdown>
    </div>
  )
}
