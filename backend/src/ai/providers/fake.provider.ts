import {
  LlmProvider,
  LlmRequest,
  LlmResponse,
} from '../llm-provider.interface';

type Responder = (request: LlmRequest) => Partial<LlmResponse> | string;

/**
 * Provedor de mentira para testes e para rodar sem chave: devolve o que o
 * `responder` mandar e guarda as requisições para inspeção.
 */
export class FakeLlmProvider implements LlmProvider {
  readonly name = 'fake';
  readonly requests: LlmRequest[] = [];

  constructor(private responder: Responder = () => '') {}

  respondWith(responder: Responder) {
    this.responder = responder;
  }

  generate(request: LlmRequest): Promise<LlmResponse> {
    this.requests.push(request);
    const out = this.responder(request);
    const partial = typeof out === 'string' ? { text: out } : out;
    return Promise.resolve({
      text: '',
      stopReason: 'end_turn',
      model: 'fake-model',
      usage: { inputTokens: 0, outputTokens: 0 },
      ...partial,
    });
  }
}
