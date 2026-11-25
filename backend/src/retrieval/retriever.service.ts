import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EMBEDDING_PROVIDER } from '../embeddings/embedding-provider.interface';
import type { EmbeddingProvider } from '../embeddings/embedding-provider.interface';
import { SearchResult, VectorStoreService } from './vector-store.service';

export interface RetrievalResult {
  /** Os top-k mais próximos, relevantes ou não (para log e avaliação). */
  candidates: SearchResult[];
  /** Os que passaram do limiar e vão para o prompt. */
  relevant: SearchResult[];
  bestSimilarity: number;
}

@Injectable()
export class RetrieverService {
  readonly topK: number;
  readonly minSimilarity: number;

  constructor(
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
    private readonly store: VectorStoreService,
    config: ConfigService,
  ) {
    this.topK = Number(config.get('RAG_TOP_K', 4));
    this.minSimilarity = Number(config.get('RAG_MIN_SIMILARITY', 0.85));
  }

  async retrieve(
    question: string,
    overrides: { topK?: number; minSimilarity?: number } = {},
  ): Promise<RetrievalResult> {
    const topK = overrides.topK ?? this.topK;
    const minSimilarity = overrides.minSimilarity ?? this.minSimilarity;

    const vector = await this.embeddings.embedQuery(question);
    const candidates = await this.store.search(vector, topK);
    return {
      candidates,
      relevant: candidates.filter((c) => c.similarity >= minSimilarity),
      bestSimilarity: candidates[0]?.similarity ?? 0,
    };
  }
}
