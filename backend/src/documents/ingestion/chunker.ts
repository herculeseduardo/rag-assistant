import { DocumentChunk, SourceDocument } from './document.types';

export interface ChunkerOptions {
  /** Tamanho máximo do trecho, em caracteres. */
  maxChars: number;
  /** Quantos caracteres do fim de um trecho se repetem no início do próximo. */
  overlapChars: number;
}

export const DEFAULT_CHUNKER_OPTIONS: ChunkerOptions = {
  maxChars: 800,
  overlapChars: 120,
};

interface Section {
  path: string[];
  body: string;
}

/**
 * Estratégia em dois níveis:
 * 1. Estrutural: divide o markdown pelos headings. Cada seção fala de um
 *    assunto só, o que dá embeddings mais "puros" e citações precisas.
 * 2. Por tamanho: seções maiores que `maxChars` são quebradas em parágrafos
 *    (e, se preciso, frases), com sobreposição entre trechos vizinhos para
 *    não perder o contexto que fica na fronteira.
 */
export function chunkDocument(
  doc: SourceDocument,
  options: ChunkerOptions = DEFAULT_CHUNKER_OPTIONS,
): DocumentChunk[] {
  if (options.overlapChars >= options.maxChars) {
    throw new Error('overlapChars deve ser menor que maxChars');
  }

  const chunks: DocumentChunk[] = [];
  for (const section of splitBySections(doc.content)) {
    const sectionPath = section.path.slice(1); // o heading # já é o título
    for (const piece of splitBySize(section.body, options)) {
      const index = chunks.length;
      chunks.push({
        id: `${doc.source}#${index}`,
        source: doc.source,
        title: doc.title,
        section: sectionPath.join(' > ') || doc.title,
        index,
        content: piece,
      });
    }
  }
  return chunks;
}

/**
 * Texto que vai para o modelo de embedding: o trecho precedido do título e da
 * seção. Um parágrafo como "Cada casa aceita até 10 membros" fica muito mais
 * fácil de recuperar quando o vetor também carrega "FAQ > Compartilhar acesso".
 */
export function chunkTextForEmbedding(chunk: DocumentChunk): string {
  return `${chunk.title} — ${chunk.section}\n\n${chunk.content}`;
}

function splitBySections(markdown: string): Section[] {
  const sections: Section[] = [];
  const path: string[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const body = buffer.join('\n').trim();
    if (body) sections.push({ path: [...path], body });
    buffer = [];
  };

  for (const line of markdown.split('\n')) {
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flush();
      const level = heading[1].length;
      path.length = level - 1;
      path[level - 1] = heading[2].trim();
      // preenche níveis pulados (ex.: # seguido de ###) para não deixar buracos
      for (let i = 0; i < path.length; i++) path[i] ??= '';
    } else {
      buffer.push(line);
    }
  }
  flush();

  return sections.map((s) => ({ ...s, path: s.path.filter(Boolean) }));
}

function splitBySize(text: string, opts: ChunkerOptions): string[] {
  if (text.length <= opts.maxChars) return [text];

  const units = splitIntoUnits(text, opts.maxChars);
  const pieces: string[] = [];
  let current = '';

  for (const unit of units) {
    const candidate = current ? `${current}\n\n${unit}` : unit;
    if (candidate.length <= opts.maxChars) {
      current = candidate;
      continue;
    }
    pieces.push(current);
    const overlap = tail(current, opts.overlapChars);
    current = overlap ? `${overlap}\n\n${unit}` : unit;
    // o overlap pode fazer o trecho estourar; nesse caso, abre mão dele
    if (current.length > opts.maxChars) current = unit;
  }
  if (current) pieces.push(current);
  return pieces;
}

/** Parágrafos; parágrafos longos demais viram frases; frases longas demais, fatias. */
function splitIntoUnits(text: string, maxChars: number): string[] {
  const units: string[] = [];
  for (const paragraph of text.split(/\n{2,}/)) {
    const p = paragraph.trim();
    if (!p) continue;
    if (p.length <= maxChars) {
      units.push(p);
      continue;
    }
    for (const sentence of p.split(/(?<=[.!?])\s+/)) {
      if (sentence.length <= maxChars) {
        units.push(sentence);
      } else {
        for (let i = 0; i < sentence.length; i += maxChars) {
          units.push(sentence.slice(i, i + maxChars));
        }
      }
    }
  }
  return units;
}

/** Últimos `n` caracteres, começando numa fronteira de palavra. */
function tail(text: string, n: number): string {
  if (n <= 0 || text.length <= n) return n <= 0 ? '' : text;
  const slice = text.slice(-n);
  const firstSpace = slice.indexOf(' ');
  return firstSpace === -1 ? slice : slice.slice(firstSpace + 1);
}
