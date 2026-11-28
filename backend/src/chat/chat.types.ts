export type ChatStatus =
  /** Respondido com base na documentação, com citações. */
  | 'answered'
  /** No escopo, mas a documentação não tem a resposta ("não sei"). */
  | 'no_answer'
  /** Assunto fora do escopo do atendimento. */
  | 'out_of_scope'
  /** Barrado por um guardrail de segurança. */
  | 'blocked'
  /** Cumprimento ou "o que você faz?": apresentação fixa, sem LLM. */
  | 'help';

/** Um turno anterior da conversa, como o frontend envia. Não é confiável. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface Citation {
  id: string;
  source: string;
  title: string;
  section: string;
  excerpt: string;
}

/** Registro de cada guardrail que agiu na requisição (vai para a UI e o log). */
export interface GuardrailEvent {
  guardrail:
    | 'input_validation'
    | 'pii'
    | 'prompt_injection'
    | 'scope'
    | 'output_validation';
  stage: 'input' | 'retrieval' | 'output';
  action: 'masked' | 'blocked' | 'refused' | 'rejected' | 'flagged';
  detail: string;
}

export interface ChatResult {
  status: ChatStatus;
  answer: string;
  citations: Citation[];
  guardrails: GuardrailEvent[];
  meta: {
    latencyMs: number;
    model?: string;
    usage?: { inputTokens: number; outputTokens: number };
    retrieved: { id: string; similarity: number }[];
    /** Pergunta reescrita a partir do histórico, quando houve reescrita. */
    rewrittenQuestion?: string;
  };
}
