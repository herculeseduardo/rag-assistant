import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatTurn, GuardrailEvent } from '../chat/chat.types';
import { OutputValidator } from './output-validator';
import { PiiMasker } from './pii-masker';
import { PromptInjectionDetector } from './prompt-injection-detector';

/** Quantos turnos anteriores, no máximo, entram na reescrita da pergunta. */
export const MAX_HISTORY_TURNS = 6;
const MAX_TURN_CHARS = 1000;

export interface HistoryCheckResult {
  turns: ChatTurn[];
  events: GuardrailEvent[];
}

export interface InputCheckResult {
  /** Pergunta com dados pessoais mascarados: é isso que segue no fluxo. */
  sanitized: string;
  blocked: boolean;
  events: GuardrailEvent[];
}

@Injectable()
export class GuardrailsService {
  readonly pii: PiiMasker;
  readonly injection = new PromptInjectionDetector();
  readonly output: OutputValidator;

  constructor(config: ConfigService) {
    this.pii = new PiiMasker({
      allowedEmailDomains: config
        .get<string>('PII_ALLOWED_EMAIL_DOMAINS', 'zenit.example.com')
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean),
    });
    this.output = new OutputValidator(this.pii);
  }

  /**
   * 1. Mascara PII antes de qualquer outra coisa: o dado pessoal não chega
   *    ao modelo de embedding, ao LLM, nem aos logs.
   * 2. Procura prompt injection no texto já mascarado.
   */
  checkInput(question: string): InputCheckResult {
    const events: GuardrailEvent[] = [];

    const masked = this.pii.mask(question);
    const types = Object.entries(masked.found);
    if (types.length) {
      events.push({
        guardrail: 'pii',
        stage: 'input',
        action: 'masked',
        detail: types.map(([t, n]) => `${t}×${n}`).join(', '),
      });
    }

    const analysis = this.injection.analyze(masked.text);
    if (analysis.isInjection) {
      events.push({
        guardrail: 'prompt_injection',
        stage: 'input',
        action: 'blocked',
        detail: `score ${analysis.score}: ${analysis.matchedRules.join(', ')}`,
      });
    }

    return {
      sanitized: masked.text,
      blocked: analysis.isInjection,
      events,
    };
  }

  /**
   * O histórico vem do cliente, então qualquer turno pode ter sido forjado,
   * inclusive os da "assistente". Cada turno passa pelos mesmos guardrails da
   * pergunta: PII é mascarada e turnos com prompt injection são descartados
   * (não bloqueiam a pergunta atual, que pode ser legítima).
   */
  checkHistory(history: ChatTurn[]): HistoryCheckResult {
    const events: GuardrailEvent[] = [];
    const turns: ChatTurn[] = [];
    let piiCount = 0;
    let dropped = 0;

    for (const turn of history.slice(-MAX_HISTORY_TURNS)) {
      const masked = this.pii.mask(turn.content.slice(0, MAX_TURN_CHARS));
      piiCount += Object.values(masked.found).reduce((s, n) => s + n, 0);
      if (this.injection.analyze(masked.text).isInjection) {
        dropped++;
        continue;
      }
      turns.push({ role: turn.role, content: masked.text });
    }

    if (piiCount) {
      events.push({
        guardrail: 'pii',
        stage: 'input',
        action: 'masked',
        detail: `histórico: ${piiCount} dado(s) pessoal(is)`,
      });
    }
    if (dropped) {
      events.push({
        guardrail: 'prompt_injection',
        stage: 'input',
        action: 'flagged',
        detail: `histórico: ${dropped} turno(s) com injeção descartado(s)`,
      });
    }
    return { turns, events };
  }
}
