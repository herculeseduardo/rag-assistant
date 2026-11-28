// Espelha backend/src/chat/chat.types.ts
export type ChatStatus = 'answered' | 'no_answer' | 'out_of_scope' | 'blocked' | 'help'

export interface Citation {
  id: string
  source: string
  title: string
  section: string
  excerpt: string
}

export interface GuardrailEvent {
  guardrail: 'input_validation' | 'pii' | 'prompt_injection' | 'scope' | 'output_validation'
  stage: 'input' | 'retrieval' | 'output'
  action: 'masked' | 'blocked' | 'refused' | 'rejected' | 'flagged'
  detail: string
}

export interface ChatResult {
  status: ChatStatus
  answer: string
  citations: Citation[]
  guardrails: GuardrailEvent[]
  meta: {
    latencyMs: number
    model?: string
    usage?: { inputTokens: number; outputTokens: number }
    retrieved: { id: string; similarity: number }[]
    rewrittenQuestion?: string
  }
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export type ChatMessage =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'assistant'; result: ChatResult }
  | { id: string; role: 'error'; text: string }
