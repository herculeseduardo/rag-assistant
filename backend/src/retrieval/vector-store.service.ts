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
    const rows = await this.dataSource.query<
      (Omit<DocumentChunkEntity, 'embedding'> & {
        chunk_index: number;
        similarity: string;
      })[]
    >(
      `SELECT source, title, section, chunk_index, content,
              1 - (embedding <=> $1::vector) AS similarity
         FROM document_chunks
        WHERE flagged_injection = false
        ORDER BY embedding <=> $1::vector
        LIMIT $2`,
      [`[${queryEmbedding.join(',')}]`, k],
    );

    return rows.map((r) => ({
      chunk: {
        id: `${r.source}#${r.chunk_index}`,
        source: r.source,
        title: r.title,
        section: r.section,
        index: r.chunk_index,
        content: r.content,
      },
      similarity: Number(r.similarity),
    }));
  }

  async countChunks(): Promise<number> {
    return this.repo.count();
  }
}
