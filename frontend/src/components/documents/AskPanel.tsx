import { useState } from 'react'
import {
  AlertTriangle,
  HelpCircle,
  Loader2,
  Quote,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react'

import type { ApiError } from '../../api/client'
import type { DocumentCategory, DocumentDetail } from '../../api/types'
import { useAskDocument } from '../../hooks/useDocuments'
import { cn } from '../../lib/cn'
import { Button } from '../ui'

interface AskPanelProps {
  document: DocumentDetail
}

interface Exchange {
  id: string
  question: string
  status: 'loading' | 'answered' | 'error'
  answer?: string
  supported?: boolean
  excerpts?: string[]
  errorMessage?: string
}

const DEFAULT_QUESTIONS = [
  'What are the most important tactical findings?',
  'Which players are discussed?',
  'What defensive weaknesses are identified?',
  'What matchups should the coaching staff prioritize?',
  'What statistics support the conclusions?',
]

const CATEGORY_QUESTIONS: Partial<Record<DocumentCategory, string[]>> = {
  scouting_report: [
    'What are the opponent’s biggest tactical tendencies?',
    'Which players should we game-plan around?',
    'What defensive weaknesses are identified?',
    'How do they defend the pick-and-roll?',
    'What matchups should the staff prioritize?',
  ],
  player_evaluation: [
    'What are this player’s biggest strengths?',
    'Which weaknesses are highlighted?',
    'How is their shooting described?',
    'What role does the report project for them?',
    'What statistics support the evaluation?',
  ],
  game_plan: [
    'What are the primary offensive priorities?',
    'What defensive coverages are called for?',
    'Which matchups are emphasized?',
    'What adjustments are planned for the second half?',
    'What are the keys to the game?',
  ],
  playbook: [
    'Which sets are described?',
    'What are the primary scoring options in each set?',
    'What actions are used out of timeouts?',
    'Which plays target a mismatch?',
    'What counters are included?',
  ],
  statistics: [
    'What are the standout statistics?',
    'Which trends does the data highlight?',
    'What do the numbers say about efficiency?',
    'Which players lead the key metrics?',
    'What conclusions do the statistics support?',
  ],
  team_analysis: [
    'What are the team’s biggest strengths?',
    'Where is the team most vulnerable?',
    'How is their offensive identity described?',
    'What lineup insights are included?',
    'What statistics support the analysis?',
  ],
}

function suggestedQuestions(category: string | null): string[] {
  if (!category) return DEFAULT_QUESTIONS
  return CATEGORY_QUESTIONS[category as DocumentCategory] ?? DEFAULT_QUESTIONS
}

export function AskPanel({ document }: AskPanelProps) {
  const askMutation = useAskDocument()
  const [question, setQuestion] = useState('')
  const [exchanges, setExchanges] = useState<Exchange[]>([])

  const canAsk = Boolean(document.extracted_text && document.extracted_text.trim())
  const busy = askMutation.isPending

  const runAsk = async (id: string, prompt: string) => {
    setExchanges((prev) =>
      prev.map((exchange) =>
        exchange.id === id
          ? { ...exchange, status: 'loading', errorMessage: undefined }
          : exchange,
      ),
    )
    try {
      const result = await askMutation.mutateAsync({ id: document.id, question: prompt })
      setExchanges((prev) =>
        prev.map((exchange) =>
          exchange.id === id
            ? {
                ...exchange,
                status: 'answered',
                answer: result.answer,
                supported: result.supported,
                excerpts: result.excerpts,
              }
            : exchange,
        ),
      )
    } catch (error) {
      const message = (error as ApiError)?.message ?? 'Something went wrong. Please try again.'
      setExchanges((prev) =>
        prev.map((exchange) =>
          exchange.id === id ? { ...exchange, status: 'error', errorMessage: message } : exchange,
        ),
      )
    }
  }

  const submit = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed || busy || !canAsk) return
    const id = crypto.randomUUID()
    setExchanges((prev) => [...prev, { id, question: trimmed, status: 'loading' }])
    setQuestion('')
    void runAsk(id, trimmed)
  }

  if (!canAsk) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-sand-50 px-5 py-10 text-center">
        <HelpCircle className="mx-auto h-6 w-6 text-ink-400" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-ink-900">Q&amp;A isn’t available yet</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-500">
          Asking questions needs extracted text from this document. Once processing extracts
          its text, you can ask questions here.
        </p>
      </div>
    )
  }

  const suggestions = suggestedQuestions(document.category)

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-court-500/20 bg-court-500/5 px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-medium text-court-700">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Grounded in this document
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink-600">
          Answers are drawn only from this document’s text — not outside knowledge. If it
          isn’t covered here, you’ll get an explicit “not found” response.
        </p>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit(question)
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask a question about this document…"
          aria-label="Ask a question about this document"
          maxLength={1000}
          disabled={busy}
          className="h-10 flex-1 rounded-lg border border-line bg-paper px-3 text-sm text-ink-900 placeholder:text-ink-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30 disabled:opacity-60"
        />
        <Button
          type="submit"
          disabled={busy || !question.trim()}
          isLoading={busy}
          leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
        >
          Ask
        </Button>
      </form>

      {exchanges.length === 0 ? (
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-ink-400">
            Suggested questions
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => submit(suggestion)}
                className="rounded-full border border-line bg-paper px-3 py-1.5 text-left text-sm text-ink-700 transition-colors hover:border-court-400 hover:text-court-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ol className="space-y-4" aria-live="polite">
          {exchanges.map((exchange) => (
            <li key={exchange.id} className="space-y-2">
              <p className="flex items-start gap-2 text-sm font-semibold text-ink-900">
                <HelpCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-court-500"
                  aria-hidden="true"
                />
                {exchange.question}
              </p>
              <ExchangeAnswer exchange={exchange} onRetry={() => void runAsk(exchange.id, exchange.question)} />
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function ExchangeAnswer({ exchange, onRetry }: { exchange: Exchange; onRetry: () => void }) {
  if (exchange.status === 'loading') {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2.5 text-sm text-ink-500">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Searching this document…
      </div>
    )
  }

  if (exchange.status === 'error') {
    return (
      <div className="rounded-lg border border-red-600/20 bg-red-50 px-3 py-2.5">
        <p className="flex items-center gap-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {exchange.errorMessage}
        </p>
        <div className="mt-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onRetry}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Try again
          </Button>
        </div>
      </div>
    )
  }

  const supported = exchange.supported === true

  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2.5',
        supported ? 'border-line bg-paper' : 'border-amber-600/20 bg-amber-50',
      )}
    >
      <p
        className={cn(
          'text-sm leading-relaxed',
          supported ? 'text-ink-700' : 'text-amber-800',
        )}
      >
        {exchange.answer}
      </p>

      {supported && exchange.excerpts && exchange.excerpts.length > 0 ? (
        <div className="mt-3 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-ink-400">
            Supporting excerpts
          </p>
          <ul className="space-y-1.5">
            {exchange.excerpts.map((excerpt, index) => (
              <li
                key={index}
                className="flex gap-2 rounded-md bg-sand-100 px-2.5 py-1.5 text-xs italic leading-relaxed text-ink-600"
              >
                <Quote className="mt-0.5 h-3 w-3 shrink-0 text-ink-400" aria-hidden="true" />
                <span>{excerpt}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
