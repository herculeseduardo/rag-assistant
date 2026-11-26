import { DocumentChunk } from '../documents/ingestion/document.types';
import { RetrievalResult } from '../retrieval/retriever.service';
import { RetrieverService } from '../retrieval/retriever.service';
import { SearchResult } from '../retrieval/vector-store.service';

export function chunk(id: string, content: string): DocumentChunk {
  const [source, index] = id.split('#');
  return {
    id,
    source,
    title: `Título de ${source}`,
    section: 'Seção',
    index: Number(index),
    content,
  };
}

export const RESET_CHUNK = chunk(
  '03-faq.md#0',
  'Pressione o botão de reset por 10 segundos, até o LED piscar em azul.',
);
export const SUPPORT_CHUNK = chunk(
  '04-garantia-e-suporte.md#4',
  'E-mail: suporte@zenit.example.com. Telefone: 0800 000 0000.',
);

/** Retriever falso: devolve sempre os mesmos resultados. */
export function fakeRetriever(
  results: SearchResult[],
  minSimilarity = 0.84,
): RetrieverService & { questions: string[] } {
  const questions: string[] = [];
  return {
    topK: 4,
    minSimilarity,
    questions,
    retrieve: (question: string): Promise<RetrievalResult> => {
      questions.push(question);
      return Promise.resolve({
        candidates: results,
        keywordMatches: [],
        relevant: results.filter((r) => r.similarity >= minSimilarity),
        bestSimilarity: results[0]?.similarity ?? 0,
      });
    },
  } as unknown as RetrieverService & { questions: string[] };
}

export function answer(
  fields: Partial<{
    answered: boolean;
    out_of_scope: boolean;
    answer: string;
    citations: string[];
  }>,
): string {
  return JSON.stringify({
    answered: true,
    out_of_scope: false,
    answer: 'Resposta.',
    citations: [],
    ...fields,
  });
}
