import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EMBEDDING_PROVIDER } from '../embeddings/embedding-provider.interface';
import type { EmbeddingProvider } from '../embeddings/embedding-provider.interface';
import { SearchResult, VectorStoreService } from './vector-store.service';

export interface RetrievalResult {
  /** Os top-k da busca vetorial, relevantes ou não (para log e avaliação). */
  candidates: SearchResult[];
  /** Trechos cujo título ou seção contém um termo da pergunta. */
  keywordMatches: SearchResult[];
  /** Os que passaram no filtro de relevância e vão para o prompt. */
  relevant: SearchResult[];
  bestSimilarity: number;
}

/**
 * Busca híbrida:
 *  - vetorial: entra quem tem similaridade >= RAG_MIN_SIMILARITY (0,85);
 *  - palavra-chave: um trecho cujo título/seção contém um termo da pergunta
 *    entra com um piso menor, RAG_KEYWORD_MIN_SIMILARITY (0,80).
 * A palavra-chave resgata perguntas curtas ("fale sobre instalação", 0,847)
 * sem abrir o limiar para perguntas fora do escopo, que não batem com
 * nenhum título ou seção.
 */
@Injectable()
export class RetrieverService {
  readonly topK: number;
  readonly minSimilarity: number;
  readonly keywordMinSimilarity: number;

  constructor(
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
    private readonly store: VectorStoreService,
    config: ConfigService,
  ) {
    this.topK = Number(config.get('RAG_TOP_K', 4));
    this.minSimilarity = Number(config.get('RAG_MIN_SIMILARITY', 0.85));
    this.keywordMinSimilarity = Number(
      config.get('RAG_KEYWORD_MIN_SIMILARITY', 0.8),
    );
  }

  async retrieve(
    question: string,
    overrides: { topK?: number; minSimilarity?: number } = {},
  ): Promise<RetrievalResult> {
    const topK = overrides.topK ?? this.topK;
    const minSimilarity = overrides.minSimilarity ?? this.minSimilarity;

    const vector = await this.embeddings.embedQuery(question);
    const [candidates, keywordMatches] = await Promise.all([
      this.store.search(vector, topK),
      this.store.keywordSearch(question, vector, topK),
    ]);

    const byId = new Map<string, SearchResult>();
    for (const r of candidates) {
      if (r.similarity >= minSimilarity) byId.set(r.chunk.id, r);
    }
    for (const r of keywordMatches) {
      if (r.similarity >= this.keywordMinSimilarity) byId.set(r.chunk.id, r);
    }
    const relevant = [...byId.values()]
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK);

    return {
      candidates,
      keywordMatches,
      relevant,
      bestSimilarity: candidates[0]?.similarity ?? 0,
    };
  }
}
