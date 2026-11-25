export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmRequest {
  system: string;
  messages: LlmMessage[];
  maxTokens?: number;
  /**
   * JSON Schema que a resposta deve seguir (saída estruturada). Provedores
   * que suportam decodificação restrita garantem o formato; os demais
   * recebem o schema no prompt. Em ambos os casos a resposta é validada
   * depois, pelo guardrail de saída.
   */
  jsonSchema?: Record<string, unknown>;
  /**
   * Aleatoriedade da amostragem. Os modelos Claude atuais NÃO aceitam este
   * parâmetro (retornam 400): o AnthropicProvider o ignora e usa `effort`.
   * Fica na interface para provedores que ainda o suportam.
   */
  temperature?: number;
}

export type LlmStopReason = 'end_turn' | 'max_tokens' | 'refusal' | 'other';

export interface LlmResponse {
  text: string;
  stopReason: LlmStopReason;
  /** Modelo que efetivamente respondeu (pode diferir em caso de fallback). */
  model: string;
  usage: { inputTokens: number; outputTokens: number };
}

/** Contrato mínimo para trocar de provedor sem tocar no pipeline de RAG. */
export interface LlmProvider {
  readonly name: string;
  generate(request: LlmRequest): Promise<LlmResponse>;
}

export class LlmUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'LlmUnavailableError';
  }
}
