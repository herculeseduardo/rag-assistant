import { FakeLlmProvider } from '../ai/providers/fake.provider';
import { RESET_CHUNK, answer, chunk, fakeRetriever } from '../testing/fixtures';
import { ChatService } from './chat.service';
import { MESSAGES } from './messages';
import { SYSTEM_PROMPT } from './prompts';

describe('ChatService', () => {
  it('responde com citações dos trechos recuperados', async () => {
    const llm = new FakeLlmProvider(() =>
      answer({
        answer: 'Segure o reset por 10s.',
        citations: [RESET_CHUNK.id],
      }),
    );
    const service = new ChatService(
      fakeRetriever([{ chunk: RESET_CHUNK, similarity: 0.91 }]),
      llm,
    );

    const result = await service.ask('Como reseto o hub?');

    expect(result.status).toBe('answered');
    expect(result.answer).toBe('Segure o reset por 10s.');
    expect(result.citations).toEqual([
      expect.objectContaining({ id: '03-faq.md#0', source: '03-faq.md' }),
    ]);
    expect(result.meta.retrieved).toEqual([
      { id: '03-faq.md#0', similarity: 0.91 },
    ]);

    const request = llm.requests[0];
    expect(request.system).toBe(SYSTEM_PROMPT);
    expect(request.jsonSchema).toBeDefined();
    expect(request.messages[0].content).toContain(
      '<documento id="03-faq.md#0"',
    );
    expect(request.messages[0].content).toContain(
      '<pergunta_do_cliente>\nComo reseto o hub?',
    );
  });

  it('não chama o LLM quando nenhum trecho passa do limiar de similaridade', async () => {
    const llm = new FakeLlmProvider();
    const service = new ChatService(
      fakeRetriever([{ chunk: RESET_CHUNK, similarity: 0.79 }]),
      llm,
    );

    const result = await service.ask('Qual a capital da França?');

    expect(llm.requests).toHaveLength(0);
    expect(result.status).toBe('no_answer');
    expect(result.answer).toBe(MESSAGES.noContext);
    expect(result.guardrails[0]).toMatchObject({
      guardrail: 'scope',
      action: 'refused',
    });
  });

  it('envia ao LLM só os trechos acima do limiar', async () => {
    const llm = new FakeLlmProvider(() => answer({}));
    const weak = chunk('05-planos-e-precos.md#1', 'Plano gratuito.');
    const service = new ChatService(
      fakeRetriever([
        { chunk: RESET_CHUNK, similarity: 0.9 },
        { chunk: weak, similarity: 0.8 },
      ]),
      llm,
    );

    await service.ask('reset');
    expect(llm.requests[0].messages[0].content).not.toContain(weak.id);
  });

  it('repassa "não sei" sem citações', async () => {
    const service = new ChatService(
      fakeRetriever([{ chunk: RESET_CHUNK, similarity: 0.9 }]),
      new FakeLlmProvider(() =>
        answer({
          answered: false,
          answer: 'Não encontrei essa informação.',
          citations: [RESET_CHUNK.id],
        }),
      ),
    );

    const result = await service.ask('O hub tem bateria?');
    expect(result.status).toBe('no_answer');
    expect(result.citations).toEqual([]);
  });

  it('marca fora de escopo quando o modelo classifica assim', async () => {
    const service = new ChatService(
      fakeRetriever([{ chunk: RESET_CHUNK, similarity: 0.86 }]),
      new FakeLlmProvider(() =>
        answer({ answered: false, out_of_scope: true, answer: 'Só Zenit.' }),
      ),
    );
    expect((await service.ask('Me indica uma série?')).status).toBe(
      'out_of_scope',
    );
  });

  it('descarta resposta que não é JSON', async () => {
    const service = new ChatService(
      fakeRetriever([{ chunk: RESET_CHUNK, similarity: 0.9 }]),
      new FakeLlmProvider(() => 'texto solto'),
    );
    const result = await service.ask('reset');
    expect(result.status).toBe('no_answer');
    expect(result.answer).toBe(MESSAGES.invalidOutput);
  });
});
