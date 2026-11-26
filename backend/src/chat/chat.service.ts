import { Inject, Injectable, Logger } from '@nestjs/common';
import { LLM_PROVIDER } from '../ai/llm-provider.interface';
import type { LlmProvider } from '../ai/llm-provider.interface';
import { GuardrailsService } from '../guardrails/guardrails.service';
import { RetrieverService } from '../retrieval/retriever.service';
import { SearchResult } from '../retrieval/vector-store.service';
import { ChatResult, Citation, GuardrailEvent } from './chat.types';
import { isHelpRequest } from './help-intent';
import { MESSAGES } from './messages';
import { ANSWER_JSON_SCHEMA, SYSTEM_PROMPT, buildUserMessage } from './prompts';

/**
 * Orquestra o fluxo de RAG com guardrails:
 *
 *  pergunta
 *   → [entrada] mascara PII, bloqueia prompt injection
 *   → cumprimento ou "o que você faz?"? apresentação fixa
 *   → busca híbrida: vetorial top-k + palavra-chave em título/seção
 *   → [escopo] nada relevante? responde "não sei" sem chamar o LLM
 *   → prompt (system + trechos delimitados + pergunta)
 *   → LLM com saída estruturada
 *   → [saída] recusa, schema, vazamento, citações, números, PII
 *   → resposta com citações
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly retriever: RetrieverService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    private readonly guardrails: GuardrailsService,
  ) {}

  async ask(rawQuestion: string): Promise<ChatResult> {
    const started = Date.now();
    const events: GuardrailEvent[] = [];
    let retrieved: ChatResult['meta']['retrieved'] = [];
    const finish = (
      partial: Omit<ChatResult, 'guardrails' | 'meta'>,
      meta: Partial<ChatResult['meta']> = {},
    ): ChatResult => ({
      ...partial,
      guardrails: events,
      meta: { latencyMs: Date.now() - started, retrieved, ...meta },
    });

    // 1. Guardrails de entrada
    const input = this.guardrails.checkInput(rawQuestion);
    events.push(...input.events);
    if (input.blocked) {
      return finish({
        status: 'blocked',
        answer: MESSAGES.blockedInjection,
        citations: [],
      });
    }
    const question = input.sanitized;

    if (isHelpRequest(question)) {
      return finish({
        status: 'help',
        answer: MESSAGES.welcome,
        citations: [],
      });
    }

    // 2. Busca híbrida (vetorial + palavra-chave)
    const retrieval = await this.retriever.retrieve(question);
    // o que foi ao prompt; sem nada relevante, os candidatos mais próximos
    const shown = retrieval.relevant.length
      ? retrieval.relevant
      : retrieval.candidates;
    retrieved = shown.map((c) => ({
      id: c.chunk.id,
      similarity: round(c.similarity),
    }));

    // 3. Limiar de similaridade: nada parecido na base (nem por palavra-chave),
    // não vale chamar o LLM. Economiza custo e elimina a chance de ele
    // responder de memória.
    if (retrieval.relevant.length === 0) {
      events.push({
        guardrail: 'scope',
        stage: 'retrieval',
        action: 'refused',
        detail: `similaridade máxima ${round(retrieval.bestSimilarity)} < ${this.retriever.minSimilarity}${retrieval.keywordMatches.length ? '' : ', nenhuma palavra-chave'}`,
      });
      return finish({
        status: 'no_answer',
        answer: MESSAGES.noContext,
        citations: [],
      });
    }

    // 4. Geração
    const context = retrieval.relevant.map((r) => r.chunk);
    const response = await this.llm.generate({
      system: SYSTEM_PROMPT,
      messages: [
        { role: 'user', content: buildUserMessage(question, context) },
      ],
      jsonSchema: ANSWER_JSON_SCHEMA,
      maxTokens: 2048,
    });
    const meta = { model: response.model, usage: response.usage };

    // 5. Guardrails de saída
    if (response.stopReason === 'refusal') {
      // O classificador de segurança do modelo recusou (mesmo após o
      // fallback): não repassamos texto parcial.
      events.push({
        guardrail: 'output_validation',
        stage: 'output',
        action: 'refused',
        detail: 'recusa do modelo (stop_reason=refusal)',
      });
      return finish(
        { status: 'blocked', answer: MESSAGES.refused, citations: [] },
        meta,
      );
    }

    const validation = this.guardrails.output.validate(response.text, context);
    events.push(...validation.events);
    if (!validation.ok) {
      this.logger.warn(
        `Resposta rejeitada (${validation.reason}, stop=${response.stopReason})`,
      );
      return finish(
        { status: 'no_answer', answer: MESSAGES.invalidOutput, citations: [] },
        meta,
      );
    }
    const answer = validation.answer;

    if (answer.out_of_scope) {
      events.push({
        guardrail: 'scope',
        stage: 'output',
        action: 'refused',
        detail: 'modelo classificou a pergunta como fora do escopo',
      });
      return finish(
        { status: 'out_of_scope', answer: MESSAGES.outOfScope, citations: [] },
        meta,
      );
    }

    return finish(
      {
        status: answer.answered ? 'answered' : 'no_answer',
        answer: answer.answer,
        citations: toCitations(answer.citations, retrieval.relevant),
      },
      meta,
    );
  }
}

function toCitations(ids: string[], results: SearchResult[]): Citation[] {
  const byId = new Map(results.map((r) => [r.chunk.id, r.chunk]));
  return ids.flatMap((id) => {
    const chunk = byId.get(id);
    if (!chunk) return [];
    return [
      {
        id,
        source: chunk.source,
        title: chunk.title,
        section: chunk.section,
        excerpt:
          chunk.content.length > 220
            ? `${chunk.content.slice(0, 220)}…`
            : chunk.content,
      },
    ];
  });
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
