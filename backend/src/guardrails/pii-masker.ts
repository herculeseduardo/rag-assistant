export type PiiType = 'CPF' | 'EMAIL' | 'TELEFONE' | 'CARTAO';

export interface PiiMaskResult {
  text: string;
  /** Quantas ocorrências de cada tipo foram mascaradas. */
  found: Partial<Record<PiiType, number>>;
}

export interface PiiMaskerOptions {
  /** Domínios de e-mail institucionais que podem aparecer (ex.: o do suporte). */
  allowedEmailDomains: string[];
}

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const CPF_FORMATTED = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const ELEVEN_DIGITS = /\b\d{11}\b/g;
const CARD = /\b(?:\d[ -]?){12,18}\d\b/g;
// DDD obrigatório (com ou sem parênteses), +55 opcional, 8 ou 9 dígitos.
const PHONE =
  /(?:\+?55[\s-]?)?\(?\b[1-9]{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}\b|\b9\d{4}-\d{4}\b/g;

/**
 * Mascara dados pessoais com regex + validação. A ordem importa: e-mail
 * primeiro (pode conter dígitos), depois CPF, cartão e telefone, cada um
 * trocado por um marcador que os passos seguintes não reconhecem.
 *
 * Números com 11 dígitos são ambíguos (CPF sem pontuação ou celular com DDD):
 * só viram [CPF] se o dígito verificador bater.
 */
export class PiiMasker {
  constructor(
    private readonly options: PiiMaskerOptions = { allowedEmailDomains: [] },
  ) {}

  mask(input: string): PiiMaskResult {
    const found: PiiMaskResult['found'] = {};
    const count = (type: PiiType) => (found[type] = (found[type] ?? 0) + 1);

    let text = input.replace(EMAIL, (email) => {
      const domain = email.split('@')[1].toLowerCase();
      if (this.options.allowedEmailDomains.includes(domain)) return email;
      count('EMAIL');
      return '[EMAIL]';
    });

    text = text.replace(CPF_FORMATTED, () => {
      count('CPF');
      return '[CPF]';
    });

    text = text.replace(ELEVEN_DIGITS, (digits) => {
      if (!isValidCpf(digits)) return digits;
      count('CPF');
      return '[CPF]';
    });

    text = text.replace(CARD, (candidate) => {
      const digits = candidate.replace(/\D/g, '');
      if (digits.length < 14 || !passesLuhn(digits)) return candidate;
      count('CARTAO');
      return '[CARTAO]';
    });

    text = text.replace(PHONE, (phone) => {
      // 0800/0300/4004 são números institucionais, não pessoais
      if (/^\(?0[38]00|^400[0-9]/.test(phone.replace(/\s/g, ''))) return phone;
      count('TELEFONE');
      return '[TELEFONE]';
    });

    return { text, found };
  }
}

export function isValidCpf(value: string): boolean {
  const cpf = value.replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  const digit = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i++) {
      sum += Number(cpf[i]) * (length + 1 - i);
    }
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

export function passesLuhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}
