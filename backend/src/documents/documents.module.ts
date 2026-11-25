import { Module } from '@nestjs/common';
import { EmbeddingsModule } from '../embeddings/embeddings.module';
import { RetrievalModule } from '../retrieval/retrieval.module';
import { DocumentsController } from './documents.controller';
import { IngestionService } from './ingestion.service';

@Module({
  imports: [EmbeddingsModule, RetrievalModule],
  controllers: [DocumentsController],
  providers: [IngestionService],
  exports: [IngestionService],
})
export class DocumentsModule {}
