import { normalize } from '../guardrails/prompt-injection-detector';

/**
 * Cumprimentos e pedidos de "o que você faz?" não são perguntas sobre a
 * documentação: a busca não acha nada (similaridade ~0,80) e a resposta
 * certa é uma apresentação fixa, sem gastar uma chamada ao LLM.
 *
 * Só casa mensagens curtas e inteiras ("oi", "o que pode me apresentar?"),
 * para não engolir perguntas reais que começam com "oi, ...".
 */
const HELP_PATTERNS: RegExp[] = [
  // cumprimento sozinho
  /^(oi+|ola|opa|e ai|eai|hey|hello|hi|bom dia|boa tarde|boa noite|tudo bem)( zeni)?$/,
  // o que você faz / pode / sabe
  /^(e )?(o )?que (voce |vc |tu )?(pode|consegue|sabe|faz)( fazer)?( me)?( (apresentar|mostrar|oferecer|responder|dizer))?( por mim)?$/,
  // como pode me ajudar / em que pode ajudar
  /^(como|em que|no que) (voce |vc )?(pode|consegue) (me )?ajudar$/,
  /^(quem e voce|quem e vc|quem e voce zeni|ajuda|help|menu|comecar|inicio)$/,
  /^(quais|que) (assuntos|temas|duvidas|topicos) (voce |vc )?(atende|responde|conhece|sabe)$/,
];

/**
 * "valeu", "boaaaa", "ah, agora entendi": o cliente só está reagindo. Não é
 * pergunta, e reescrever com o histórico repetiria a resposta anterior.
 */
const ACKNOWLEDGMENT =
  /^((ah|ok|hum|hm|aa|ta|nossa) )*((agora )?(entendi|saquei|compreendi)|entendido|(muito )?(obrigad[oa]|brigad[oa])|obg|valeu|vlw|beleza|blz|show( de bola)?|otimo|perfeito|massa|legal|boa+|top|certo|ok|joia|tranquilo|maravilha|excelente|fechado|ta bom|deu certo|era isso|(isso )?(me )?ajudou( muito)?)( (mesmo|demais|muito|zeni|obrigad[oa]|valeu|vlw|entendi))*$/;

export function isAcknowledgment(question: string): boolean {
  const text = toWords(question).replace(/(.)\1{2,}/g, '$1'); // "boaaaa" → "boa"
  return text.length <= 40 && ACKNOWLEDGMENT.test(text);
}

/** "por quê?", "mas pq?": pede um motivo, não mais assuntos. */
export function isWhyQuestion(question: string): boolean {
  return /\b(por ?que|porque|pq)\b/.test(normalize(question));
}

export function isHelpRequest(question: string): boolean {
  const text = toWords(question);
  if (text.length > 60) return false;
  return HELP_PATTERNS.some((p) => p.test(text));
}

/** Minúsculas, sem acento nem pontuação: "Ah, agora entendi!" → "ah agora entendi". */
function toWords(text: string): string {
  return normalize(text)
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
