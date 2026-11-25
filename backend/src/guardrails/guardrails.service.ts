import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GuardrailEvent } from '../chat/chat.types';
import { OutputValidator } from './output-validator';
import { PiiMasker } from './pii-masker';
import { PromptInjectionDetector } from './prompt-injection-detector';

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
}
