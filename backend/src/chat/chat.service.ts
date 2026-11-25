import { Inject, Injectable, Logger } from '@nestjs/common';
import { LLM_PROVIDER } from '../ai/llm-provider.interface';
import type { LlmProvider } from '../ai/llm-provider.interface';
import { InputGuardService } from '../guardrails/input-guard.service';
import { RetrieverService } from '../retrieval/retriever.service';
import { SearchResult } from '../retrieval/vector-store.service';
import { ChatResult, Citation, GuardrailEvent } from './chat.types';
import { MESSAGES } from './messages';
import { ANSWER_JSON_SCHEMA, SYSTEM_PROMPT, buildUserMessage } from './prompts';

interface ModelAnswer {
  answered: boolean;
  out_of_scope: boolean;
  answer: string;
  citations: string[];
}

/**
 * Orquestra o fluxo de RAG com guardrails:
 * pergunta → [PII, injeção] → busca vetorial → [limiar de escopo] → prompt
 * → LLM → [recusa, escopo] → resposta com citações.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly retriever: RetrieverService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    private readonly inputGuard: InputGuardService,
  ) {}

  async ask(rawQuestion: string): Promise<ChatResult> {
    const started = Date.now();
    const guardrails: GuardrailEvent[] = [];
    let retrieved: ChatResult['meta']['retrieved'] = [];
    const finish = (
      partial: Omit<ChatResult, 'guardrails' | 'meta'>,
      meta: Partial<ChatResult['meta']> = {},
    ): ChatResult => ({
      ...partial,
      guardrails,
      meta: { latencyMs: Date.now() - started, retrieved, ...meta },
    });

    // Guardrails de entrada
    const input = this.inputGuard.check(rawQuestion);
    guardrails.push(...input.events);
    if (input.blocked) {
      return finish({
        status: 'blocked',
        answer: MESSAGES.blockedInjection,
        citations: [],
      });
    }
    const question = input.sanitized;

    const retrieval = await this.retriever.retrieve(question);
    retrieved = retrieval.candidates.map((c) => ({
      id: c.chunk.id,
      similarity: round(c.similarity),
    }));

    // Nada parecido com a pergunta na base: não vale chamar o LLM. Economiza
    // custo e elimina a chance de ele "completar" com conhecimento próprio.
    if (retrieval.relevant.length === 0) {
      guardrails.push({
        guardrail: 'scope',
        stage: 'retrieval',
        action: 'refused',
        detail: `similaridade máxima ${round(retrieval.bestSimilarity)} < ${this.retriever.minSimilarity}`,
      });
      return finish({
        status: 'no_answer',
        answer: MESSAGES.noContext,
        citations: [],
      });
    }

    const response = await this.llm.generate({
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: buildUserMessage(
            question,
            retrieval.relevant.map((r) => r.chunk),
          ),
        },
      ],
      jsonSchema: ANSWER_JSON_SCHEMA,
      maxTokens: 2048,
    });
    const meta = { model: response.model, usage: response.usage };

    // O classificador de segurança do próprio modelo recusou (mesmo após o
    // fallback): não repassamos texto parcial.
    if (response.stopReason === 'refusal') {
      guardrails.push({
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

    const parsed = this.parse(response.text);
    if (!parsed) {
      this.logger.warn(`Resposta fora do formato: ${response.stopReason}`);
      return finish(
        { status: 'no_answer', answer: MESSAGES.invalidOutput, citations: [] },
        meta,
      );
    }

    if (parsed.out_of_scope) {
      guardrails.push({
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
        status: parsed.answered ? 'answered' : 'no_answer',
        answer: parsed.answer,
        citations: parsed.answered
          ? toCitations(parsed.citations, retrieval.relevant)
          : [],
      },
      meta,
    );
  }

  private parse(text: string): ModelAnswer | null {
    try {
      return JSON.parse(text) as ModelAnswer;
    } catch {
      return null;
    }
  }
}

function toCitations(ids: string[], results: SearchResult[]): Citation[] {
  const byId = new Map(results.map((r) => [r.chunk.id, r.chunk]));
  return [...new Set(ids)].flatMap((id) => {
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
