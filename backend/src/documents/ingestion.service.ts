import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { EMBEDDING_PROVIDER } from '../embeddings/embedding-provider.interface';
import type { EmbeddingProvider } from '../embeddings/embedding-provider.interface';
import { VectorStoreService } from '../retrieval/vector-store.service';
import { chunkDocument, chunkTextForEmbedding } from './ingestion/chunker';
import { SourceDocument } from './ingestion/document.types';

export interface IngestedDocumentReport {
  source: string;
  status: 'ingested' | 'unchanged';
  chunks: number;
  flaggedChunks: number;
}

export interface IngestionReport {
  documents: IngestedDocumentReport[];
  removedChunks: number;
}

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
    private readonly store: VectorStoreService,
  ) {}

  /**
   * load → chunk → embed → store. Idempotente: documentos cujo conteúdo não
   * mudou (mesmo hash) são pulados. Com `prune`, documentos que não estão na
   * lista são removidos do índice (útil para sincronizar com uma pasta).
   */
  async ingest(
    docs: SourceDocument[],
    options: { prune?: boolean; force?: boolean } = {},
  ): Promise<IngestionReport> {
    const documents: IngestedDocumentReport[] = [];

    for (const doc of docs) {
      const hash = this.hashDocument(doc);
      if (
        !options.force &&
        (await this.store.getDocumentHash(doc.source)) === hash
      ) {
        documents.push({
          source: doc.source,
          status: 'unchanged',
          chunks: 0,
          flaggedChunks: 0,
        });
        continue;
      }

      const chunks = chunkDocument(doc);
      const vectors = await this.embeddings.embedDocuments(
        chunks.map(chunkTextForEmbedding),
      );
      const stored = chunks.map((chunk, i) => ({
        ...chunk,
        embedding: vectors[i],
        flaggedInjection: false,
      }));

      await this.store.replaceDocument(
        doc.source,
        hash,
        this.embeddings.modelId,
        stored,
      );
      const flaggedChunks = stored.filter((c) => c.flaggedInjection).length;
      this.logger.log(`${doc.source}: ${chunks.length} trechos indexados`);
      documents.push({
        source: doc.source,
        status: 'ingested',
        chunks: chunks.length,
        flaggedChunks,
      });
    }

    const removedChunks = options.prune
      ? await this.store.deleteDocumentsNotIn(docs.map((d) => d.source))
      : 0;

    return { documents, removedChunks };
  }

  /** Inclui o modelo no hash: trocar de modelo obriga a reindexar tudo. */
  private hashDocument(doc: SourceDocument): string {
    return createHash('sha256')
      .update(this.embeddings.modelId)
      .update('\0')
      .update(doc.content)
      .digest('hex');
  }
}
