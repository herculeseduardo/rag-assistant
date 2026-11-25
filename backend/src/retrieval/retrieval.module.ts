import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentChunkEntity } from '../documents/entities/document-chunk.entity';
import { VectorStoreService } from './vector-store.service';

@Module({
  imports: [TypeOrmModule.forFeature([DocumentChunkEntity])],
  providers: [VectorStoreService],
  exports: [VectorStoreService],
})
export class RetrievalModule {}
