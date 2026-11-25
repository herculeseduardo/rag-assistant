import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentChunkEntity } from '../documents/entities/document-chunk.entity';
import { EmbeddingsModule } from '../embeddings/embeddings.module';
import { RetrieverService } from './retriever.service';
import { VectorStoreService } from './vector-store.service';

@Module({
  imports: [TypeOrmModule.forFeature([DocumentChunkEntity]), EmbeddingsModule],
  providers: [VectorStoreService, RetrieverService],
  exports: [VectorStoreService, RetrieverService],
})
export class RetrievalModule {}
