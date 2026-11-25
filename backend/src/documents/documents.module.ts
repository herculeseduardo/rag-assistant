import { Module } from '@nestjs/common';
import { EmbeddingsModule } from '../embeddings/embeddings.module';
import { RetrievalModule } from '../retrieval/retrieval.module';
import { IngestionService } from './ingestion.service';

@Module({
  imports: [EmbeddingsModule, RetrievalModule],
  providers: [IngestionService],
  exports: [IngestionService],
})
export class DocumentsModule {}
