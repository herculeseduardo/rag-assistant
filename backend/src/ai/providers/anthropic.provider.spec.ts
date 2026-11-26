import Anthropic from '@anthropic-ai/sdk';
import { LlmUnavailableError } from '../llm-provider.interface';
import { AnthropicProvider } from './anthropic.provider';

function setup(
  result: Partial<Anthropic.Beta.BetaMessage> | Error,
  model = 'claude-opus-5-5',
) {
  const provider = new AnthropicProvider({
    model,
    effort: 'low',
    apiKey: 'test-key',
  });
  const create = jest.fn(() =>
    result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
  );
  (
    provider as unknown as {
      client: { beta: { messages: { create: typeof create } } };
    }
  ).client = { beta: { messages: { create } } };
  return { provider, create };
}

const okMessage = {
  model: 'claude-opus-5-5',
  stop_reason: 'end_turn',
  stop_details: null,
  content: [
    { type: 'thinking', thinking: '', signature: 'x' },
    { type: 'text', text: '{"answered":' },
    { type: 'text', text: 'true}' },
  ],
  usage: { input_tokens: 100, output_tokens: 20 },
} as unknown as Anthropic.Beta.BetaMessage;

describe('AnthropicProvider', () => {
  it('não envia fallback para o Haiku, que não tem fallback no servidor', async () => {
    const { provider, create } = setup(okMessage, 'claude-haiku-5-5');
    await provider.generate({
      system: 'sys',
      messages: [{ role: 'user', content: 'oi' }],
    });
    const params = (create.mock.calls[0] as unknown[])[0] as Record<
      string,
      unknown
    >;
    expect(params.model).toBe('claude-haiku-5-5');
    expect(params).not.toHaveProperty('fallbacks');
    expect(params).not.toHaveProperty('betas');
  });

  it('envia effort, schema e fallback, e nunca temperature', async () => {
    const { provider, create } = setup(okMessage);
    const schema = { type: 'object' };

    const res = await provider.generate({
      system: 'sys',
      messages: [{ role: 'user', content: 'oi' }],
      jsonSchema: schema,
      temperature: 0.2,
    });

    const params = (create.mock.calls[0] as unknown[])[0] as Record<
      string,
      unknown
    >;
    expect(params).toMatchObject({
      model: 'claude-opus-5-5',
      system: 'sys',
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema },
      },
      fallbacks: 'default',
      betas: ['server-side-fallback-2026-07-01'],
    });
    expect(params).not.toHaveProperty('temperature');

    // junta só os blocos de texto, ignorando o bloco de thinking
    expect(res).toEqual({
      text: '{"answered":true}',
      stopReason: 'end_turn',
      model: 'claude-opus-5-5',
      usage: { inputTokens: 100, outputTokens: 20 },
    });
  });

  it('propaga recusa do modelo como stopReason refusal', async () => {
    const { provider } = setup({
      ...okMessage,
      stop_reason: 'refusal',
      content: [],
    });
    const res = await provider.generate({ system: 's', messages: [] });
    expect(res.stopReason).toBe('refusal');
    expect(res.text).toBe('');
  });

  it('converte erros da API em LlmUnavailableError', async () => {
    const apiError = new Anthropic.APIError(
      500,
      undefined,
      'boom',
      new Headers(),
    );
    const { provider } = setup(apiError);
    await expect(
      provider.generate({ system: 's', messages: [] }),
    ).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it('converte falta de credencial em LlmUnavailableError', async () => {
    const { provider } = setup(
      new Error('Could not resolve authentication method.'),
    );
    await expect(
      provider.generate({ system: 's', messages: [] }),
    ).rejects.toBeInstanceOf(LlmUnavailableError);
  });
});
