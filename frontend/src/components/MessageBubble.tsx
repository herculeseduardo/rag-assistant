import type { ChatMessage, ChatStatus } from '../types'
import { Citations } from './Citations'
import { GuardrailBadges } from './GuardrailBadges'

const STATUS: Record<ChatStatus, { label: string; className: string }> = {
  answered: {
    label: 'Respondido com base na documentação',
    className: 'text-emerald-700',
  },
  no_answer: {
    label: 'Sem resposta na documentação',
    className: 'text-amber-700',
  },
  out_of_scope: { label: 'Fora do escopo', className: 'text-violet-700' },
  blocked: { label: 'Bloqueado por segurança', className: 'text-rose-700' },
  help: { label: 'Atendimento', className: 'text-sky-700' },
}

/** Markdown mínimo: listas e negrito, sem HTML arbitrário (evita XSS). */
function renderText(text: string) {
  return text.split('\n').map((line, i) => {
    const parts = line
      .split(/(\*\*[^*]+\*\*)/g)
      .map((p, j) => (p.startsWith('**') && p.endsWith('**') ? <strong key={j}>{p.slice(2, -2)}</strong> : p))
    return (
      <p key={i} className={line.trim() === '' ? 'h-2' : undefined}>
        {parts}
      </p>
    )
  })
}

export function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-white">
          {message.text}
        </div>
      </div>
    )
  }

  if (message.role === 'error') {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
        {message.text}
      </div>
    )
  }

  const { result } = message
  const status = STATUS[result.status]
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3 text-slate-900">
        <p className={`mb-1 text-xs font-semibold uppercase tracking-wide ${status.className}`}>{status.label}</p>
        {result.meta.rewrittenQuestion && (
          <p className="mb-1.5 text-xs italic text-slate-500">Entendi como: “{result.meta.rewrittenQuestion}”</p>
        )}
        <div className="space-y-1 leading-relaxed">{renderText(result.answer)}</div>
        <Citations citations={result.citations} />
        <GuardrailBadges events={result.guardrails} />
        <p className="mt-2 text-xs text-slate-400">
          {result.meta.latencyMs} ms
          {result.meta.model && ` · ${result.meta.model}`}
          {result.meta.retrieved.length > 0 &&
            ` · melhor similaridade ${result.meta.retrieved[0].similarity.toFixed(3)}`}
        </p>
      </div>
    </div>
  )
}
