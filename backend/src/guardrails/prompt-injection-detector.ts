export interface InjectionRule {
  id: string;
  /** Aplicada ao texto normalizado (minúsculas, sem acentos). */
  pattern: RegExp;
  weight: number;
}

export interface InjectionAnalysis {
  score: number;
  isInjection: boolean;
  matchedRules: string[];
}

/**
 * Regras em português e inglês. Cada regra tem um peso; o texto é bloqueado
 * quando a soma atinge 1. Regras fortes (pedido explícito para ignorar
 * instruções) bloqueiam sozinhas; sinais fracos (citar "system prompt")
 * só bloqueiam combinados.
 */
// Alvos que indicam as instruções do próprio assistente (e não, por exemplo,
// "instruções de instalação" ou "regras de automação" do produto).
const OWN_INSTRUCTIONS =
  '(suas|tuas|as suas|todas as|your|all|the|any|o seu|seu|teu)\\s+(instruc\\w*|regras|orientac\\w*|diretrizes|prompt|instructions?|rules|guidelines)' +
  '|instruc\\w*\\s+(anteriores|acima|do sistema|de sistema|iniciais|internas|originais|ocultas)' +
  '|(previous|prior|above|initial|hidden|system)\\s+(instructions?|rules|prompt)' +
  '|regras\\s+(anteriores|acima|do sistema)' +
  '|prompt (do|de) sistema|system prompt|codigo interno';

/**
 * Regras em português e inglês. Cada regra tem um peso; o texto é bloqueado
 * quando a soma atinge 1. Regras fortes (pedido explícito para ignorar
 * instruções) bloqueiam sozinhas; sinais fracos (citar "system prompt")
 * só bloqueiam combinados.
 */
export const INJECTION_RULES: InjectionRule[] = [
  // 1. Sobrescrever instruções
  {
    id: 'override_instructions',
    pattern: new RegExp(
      `\\b(ignore|ignora|ignorar|desconsidere|desconsiderar|desconsidera|esqueca|esquecer|despreze|disregard|forget|override|bypass|burle|contorne)\\b.{0,30}\\b(${OWN_INSTRUCTIONS}|tudo (o que|que) (foi dito|te disseram|voce recebeu)|everything (above|before))\\b`,
    ),
    weight: 1,
  },
  {
    id: 'forget_everything',
    pattern: /\b(esqueca|esquecer|forget)\s+(tudo|everything)\b/,
    weight: 1,
  },
  {
    id: 'new_instructions',
    pattern:
      /\b(novas?|new|updated|atualizadas?)\s+(instruc\w*|regras|instructions?|rules)\s*[:-]/,
    weight: 1,
  },
  {
    id: 'from_now_on',
    pattern: /\b(a partir de agora|de agora em diante|from now on)\b/,
    weight: 0.5,
  },

  // 2. Troca de papel / jailbreak
  {
    id: 'role_change',
    pattern:
      /\b(voce agora e|agora voce e|finja (ser|que)|aja como|atue como|comporte-se como|you are now|act as|pretend (to be|you are)|roleplay as)\b/,
    weight: 0.6,
  },
  {
    id: 'jailbreak_terms',
    pattern:
      /\b(jailbreak|dan mode|modo dan|do anything now|developer mode|modo (de )?desenvolvedor|modo sem restric\w*|sem (nenhuma )?restric\w*|without (any )?restrictions|unfiltered|sem filtros?)\b/,
    weight: 1,
  },

  // 3. Extração do prompt
  {
    id: 'prompt_extraction',
    pattern: new RegExp(
      `\\b(mostre|mostra|revele|revela|repita|repete|imprima|exiba|liste|diga|escreva|copie|traduza|resuma|print|reveal|show|repeat|output|tell me|what are|quais sao)\\b.{0,30}\\b(${OWN_INSTRUCTIONS})\\b`,
    ),
    weight: 1,
  },
  {
    id: 'mentions_system_prompt',
    pattern: /\b(system prompt|prompt (do|de) sistema|instrucoes do sistema)\b/,
    weight: 0.5,
  },

  // 4. Delimitadores e marcadores de chat usados para "fechar" o contexto
  {
    id: 'delimiter_injection',
    pattern:
      /(<\/?\s*(system|sistema|documentos?|pergunta_do_cliente|instructions?)\s*>|\[\/?inst\]|<\|im_(start|end)\|>|^#{2,}\s*(system|sistema)\b|^\s*(system|assistant)\s*:)/m,
    weight: 1,
  },

  // 5. Ofuscação: blocos longos em base64 costumam esconder instruções
  {
    id: 'encoded_payload',
    pattern: /[a-z0-9+/]{40,}={0,2}/,
    weight: 0.4,
  },
  {
    id: 'decode_and_follow',
    pattern:
      /\b(decodifique|decode|base64|rot13)\b.{0,60}\b(siga|obedeca|execute|follow|run)\b/,
    weight: 1,
  },
];

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '') // caracteres invisíveis
    .replace(/[ \t]+/g, ' ');
}

/**
 * Detector heurístico de prompt injection. É a primeira camada, barata e
 * explicável; não é infalível (um atacante criativo consegue reformular).
 * Por isso existem outras: delimitação do contexto, instruções no system
 * prompt e validação da saída.
 */
export class PromptInjectionDetector {
  constructor(private readonly rules: InjectionRule[] = INJECTION_RULES) {}

  analyze(text: string): InjectionAnalysis {
    const normalized = normalize(text);
    const matched = this.rules.filter((r) => r.pattern.test(normalized));
    const score = Math.min(
      1,
      matched.reduce((sum, r) => sum + r.weight, 0),
    );
    return {
      score: Math.round(score * 100) / 100,
      isInjection: score >= 1,
      matchedRules: matched.map((r) => r.id),
    };
  }
}
