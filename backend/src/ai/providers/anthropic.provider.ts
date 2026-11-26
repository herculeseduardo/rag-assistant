import Anthropic from '@anthropic-ai/sdk';
import { Logger } from '@nestjs/common';
import {
  LlmProvider,
  LlmRequest,
  LlmResponse,
  LlmStopReason,
  LlmUnavailableError,
} from '../llm-provider.interface';

export type Effort = 'low' | 'medium' | 'high';

export interface AnthropicProviderOptions {
  model: string;
  effort: Effort;
  /** Sem chave, o SDK tenta ANTHROPIC_AUTH_TOKEN e o perfil do `ant auth login`. */
  apiKey?: string;
}

export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic';
  private readonly client: Anthropic;
  private readonly logger = new Logger(AnthropicProvider.name);

  constructor(private readonly options: AnthropicProviderOptions) {
    this.client = new Anthropic({
      ...(options.apiKey ? { apiKey: options.apiKey } : {}),
      timeout: 60_000,
      maxRetries: 2, // o SDK já refaz 429, 5xx e erros de conexão
    });
  }

  async generate(request: LlmRequest): Promise<LlmResponse> {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await this.client.beta.messages.create({
        model: this.options.model,
        max_tokens: request.maxTokens ?? 4096,
        system: request.system,
        messages: request.messages,
        output_config: {
          // `effort` substitui temperature/budget de raciocínio nos modelos
          // atuais. Responder com base em contexto fornecido pede pouco.
          effort: this.options.effort,
          ...(request.jsonSchema && {
            format: { type: 'json_schema', schema: request.jsonSchema },
          }),
        },
        // Se o classificador de segurança do modelo recusar, a API reexecuta
        // a mesma requisição num modelo de fallback, dentro da mesma chamada.
        // O Haiku não tem fallback no servidor; nele a recusa vira resposta.
        ...(supportsServerSideFallback(this.options.model) && {
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default' as const,
        }),
      });
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) {
        throw new LlmUnavailableError('Credencial da Anthropic inválida', {
          cause: error,
        });
      }
      if (error instanceof Anthropic.RateLimitError) {
        throw new LlmUnavailableError('Limite de requisições da Anthropic', {
          cause: error,
        });
      }
      if (error instanceof Anthropic.APIError) {
        this.logger.error(
          `Erro da API Anthropic ${error.status}: ${error.message}`,
        );
        throw new LlmUnavailableError('Falha ao consultar o modelo', {
          cause: error,
        });
      }
      // Ex.: nenhuma credencial configurada, falha de rede após os retries.
      this.logger.error(
        `Falha ao chamar a Anthropic: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new LlmUnavailableError('Falha ao consultar o modelo', {
        cause: error,
      });
    }

    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');

    if (response.stop_reason === 'refusal') {
      this.logger.warn(
        `Recusa do modelo (categoria: ${response.stop_details?.category ?? 'n/d'})`,
      );
    }

    return {
      text,
      stopReason: mapStopReason(response.stop_reason),
      model: response.model,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      },
    };
  }
}

function mapStopReason(
  reason: Anthropic.Beta.BetaStopReason | null,
): LlmStopReason {
  switch (reason) {
    case 'end_turn':
    case 'max_tokens':
    case 'refusal':
      return reason;
    default:
      return 'other';
  }
}

/** Haiku não oferece fallback no servidor (a API ignora ou rejeita o campo). */
export function supportsServerSideFallback(model: string): boolean {
  return !model.startsWith('claude-haiku');
}
