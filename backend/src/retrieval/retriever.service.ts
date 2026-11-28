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

/** Constante usual do Reciprocal Rank Fusion: suaviza o peso do 1º lugar. */
const RRF_K = 60;

/**
 * Busca híbrida:
 *  1. Duas listas: vetorial (por cosseno) e por palavra-chave no título e na
 *     seção (por termos casados).
 *  2. Filtro de relevância: entra quem tem similaridade >= RAG_MIN_SIMILARITY
 *     (0,85) ou casou palavra-chave e tem >= RAG_KEYWORD_MIN_SIMILARITY (0,80).
 *     A palavra-chave resgata perguntas curtas ("fale sobre instalação",
 *     0,847) sem abrir o limiar para perguntas fora do escopo.
 *  3. Ordem: Reciprocal Rank Fusion, soma de 1/(60 + posição) nas duas listas.
 *     Assim um trecho 1º por palavra-chave sobe mesmo que esteja em 6º no
 *     vetor ("O que a garantia do Zenit Hub não cobre?": o nome do produto
 *     puxa o vetor para trechos genéricos, e a seção "O que a garantia não
 *     cobre" casa dois termos).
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
    // listas maiores que o top-k, para a fusão ter de onde escolher
    const poolSize = Math.max(topK * 2, 8);

    const vector = await this.embeddings.embedQuery(question);
    const [vectorList, keywordList] = await Promise.all([
      this.store.search(vector, poolSize),
      this.store.keywordSearch(question, vector, poolSize),
    ]);

    // 1. RRF: cada lista contribui 1/(60 + posição) para o trecho
    const fused = new Map<string, { result: SearchResult; score: number }>();
    for (const list of [vectorList, keywordList]) {
      list.forEach((r, i) => {
        const entry = fused.get(r.chunk.id) ?? { result: r, score: 0 };
        entry.score += 1 / (RRF_K + i + 1);
        fused.set(r.chunk.id, entry);
      });
    }

    // 2. Filtro de relevância (limiar vetorial ou palavra-chave + piso)
    const keywordIds = new Set(keywordList.map((r) => r.chunk.id));
    const isRelevant = (r: SearchResult) =>
      r.similarity >= minSimilarity ||
      (keywordIds.has(r.chunk.id) && r.similarity >= this.keywordMinSimilarity);

    // 3. Ordem pela fusão; empate, maior similaridade
    const relevant = [...fused.values()]
      .filter((e) => isRelevant(e.result))
      .sort(
        (a, b) =>
          b.score - a.score || b.result.similarity - a.result.similarity,
      )
      .slice(0, topK)
      .map((e) => e.result);

    return {
      candidates: vectorList.slice(0, topK),
      keywordMatches: keywordList,
      relevant,
      bestSimilarity: vectorList[0]?.similarity ?? 0,
    };
  }
}
