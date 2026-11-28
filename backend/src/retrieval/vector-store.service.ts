import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DocumentChunk } from '../documents/ingestion/document.types';
import { DocumentChunkEntity } from '../documents/entities/document-chunk.entity';

export interface StoredChunk extends DocumentChunk {
  embedding: number[];
  flaggedInjection: boolean;
}

export interface SearchResult {
  chunk: DocumentChunk;
  /** Similaridade de cosseno: 1 = mesma direção, 0 = sem relação. */
  similarity: number;
}

@Injectable()
export class VectorStoreService {
  constructor(
    @InjectRepository(DocumentChunkEntity)
    private readonly repo: Repository<DocumentChunkEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async getDocumentHash(source: string): Promise<string | null> {
    const row = await this.repo.findOne({
      where: { source },
      select: { documentHash: true },
    });
    return row?.documentHash ?? null;
  }

  /** Substitui todos os trechos de um documento numa única transação. */
  async replaceDocument(
    source: string,
    documentHash: string,
    embeddingModel: string,
    chunks: StoredChunk[],
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(DocumentChunkEntity, { source });
      await manager.insert(
        DocumentChunkEntity,
        chunks.map((c) => ({
          source,
          title: c.title,
          section: c.section,
          chunkIndex: c.index,
          content: c.content,
          documentHash,
          embedding: c.embedding,
          embeddingModel,
          flaggedInjection: c.flaggedInjection,
        })),
      );
    });
  }

  async deleteDocumentsNotIn(sources: string[]): Promise<number> {
    const qb = this.repo.createQueryBuilder().delete();
    if (sources.length) qb.where('source NOT IN (:...sources)', { sources });
    return (await qb.execute()).affected ?? 0;
  }

  /**
   * Busca os k trechos mais próximos da pergunta.
   * `<=>` é a distância de cosseno do pgvector (1 - similaridade); ordenar por
   * ela ascendente usa o índice HNSW. Trechos marcados como suspeitos de
   * prompt injection na ingestão nunca são recuperados.
   */
  async search(queryEmbedding: number[], k: number): Promise<SearchResult[]> {
    const rows = await this.dataSource.query<SearchRow[]>(
      `SELECT source, title, section, chunk_index, content,
              1 - (embedding <=> $1::vector) AS similarity
         FROM document_chunks
        WHERE flagged_injection = false
        ORDER BY embedding <=> $1::vector
        LIMIT $2`,
      [toPgVector(queryEmbedding), k],
    );
    return rows.map(toSearchResult);
  }

  /**
   * Busca por palavra-chave no título e na seção dos trechos (full-text do
   * Postgres, com radicais em português e sem acentos). Complementa a busca
   * vetorial em perguntas curtas e vagas ("fale sobre instalação"), cujo
   * embedding fica diluído e abaixo do limiar.
   *
   * Termos presentes em mais de `maxDocFrequency` dos trechos ("zenit", "hub")
   * são ignorados: não distinguem um assunto do outro (mesma ideia do IDF).
   * "Não" também: o dicionário do Postgres não o trata como stopword, mas num
   * título ele nega, não indica assunto ("As automações não estão disparando").
   * Ordem: mais termos da pergunta casados primeiro; empate, maior similaridade.
   */
  async keywordSearch(
    question: string,
    queryEmbedding: number[],
    k: number,
    maxDocFrequency = 0.25,
  ): Promise<SearchResult[]> {
    const rows = await this.dataSource.query<SearchRow[]>(
      `WITH chunks AS (
         SELECT *, to_tsvector('portuguese', unaccent(title || ' ' || section)) AS terms
           FROM document_chunks
          WHERE flagged_injection = false
       ),
       stats AS (
         SELECT word, ndoc FROM ts_stat($$
           SELECT to_tsvector('portuguese', unaccent(title || ' ' || section))
             FROM document_chunks WHERE flagged_injection = false $$)
       ),
       query_terms AS (
         SELECT q.lexeme
           FROM unnest(tsvector_to_array(to_tsvector('portuguese', unaccent($1)))) AS q(lexeme)
           JOIN stats s ON s.word = q.lexeme
          WHERE s.ndoc <= $3::float8 * (SELECT count(*) FROM chunks)
            AND q.lexeme <> ALL ($5::text[])
       )
       SELECT source, title, section, chunk_index, content,
              1 - (embedding <=> $2::vector) AS similarity
         FROM chunks
        WHERE tsvector_to_array(terms) && ARRAY(SELECT lexeme FROM query_terms)
        ORDER BY cardinality(ARRAY(
                   SELECT unnest(tsvector_to_array(terms))
                   INTERSECT SELECT lexeme FROM query_terms
                 )) DESC,
                 embedding <=> $2::vector
        LIMIT $4`,
      [
        question,
        toPgVector(queryEmbedding),
        maxDocFrequency,
        k,
        KEYWORD_STOP_LEXEMES,
      ],
    );
    return rows.map(toSearchResult);
  }

  async countChunks(): Promise<number> {
    return this.repo.count();
  }
}

/** Radicais (já sem acento) ignorados na busca por palavra-chave. */
const KEYWORD_STOP_LEXEMES = ['nao'];

type SearchRow = Pick<
  DocumentChunkEntity,
  'source' | 'title' | 'section' | 'content'
> & { chunk_index: number; similarity: string };

function toPgVector(v: number[]): string {
  return `[${v.join(',')}]`;
}

function toSearchResult(r: SearchRow): SearchResult {
  return {
    chunk: {
      id: `${r.source}#${r.chunk_index}`,
      source: r.source,
      title: r.title,
      section: r.section,
      index: r.chunk_index,
      content: r.content,
    },
    similarity: Number(r.similarity),
  };
}
