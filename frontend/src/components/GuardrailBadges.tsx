import type { GuardrailEvent } from '../types'

const LABELS: Record<GuardrailEvent['guardrail'], string> = {
  input_validation: 'Validação',
  pii: 'Dados pessoais',
  prompt_injection: 'Prompt injection',
  scope: 'Escopo',
  output_validation: 'Validação da resposta',
}

const ACTIONS: Record<GuardrailEvent['action'], string> = {
  masked: 'mascarado',
  blocked: 'bloqueado',
  refused: 'recusado',
  rejected: 'rejeitado',
  flagged: 'sinalizado',
}

const STYLES: Record<GuardrailEvent['action'], string> = {
  masked: 'bg-sky-50 text-sky-800 ring-sky-200',
  flagged: 'bg-amber-50 text-amber-800 ring-amber-200',
  refused: 'bg-violet-50 text-violet-800 ring-violet-200',
  blocked: 'bg-rose-50 text-rose-800 ring-rose-200',
  rejected: 'bg-rose-50 text-rose-800 ring-rose-200',
}

export function GuardrailBadges({ events }: { events: GuardrailEvent[] }) {
  if (!events.length) return null
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Guardrails acionados">
      {events.map((e, i) => (
        <li
          key={i}
          title={e.detail}
          className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STYLES[e.action]}`}
        >
          🛡 {LABELS[e.guardrail]}: {ACTIONS[e.action]}
          <span className="ml-1 font-normal opacity-75">({e.detail})</span>
        </li>
      ))}
    </ul>
  )
}
