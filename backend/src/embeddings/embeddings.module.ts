import { Module } from '@nestjs/common';
import { EMBEDDING_PROVIDER } from './embedding-provider.interface';
import { LocalE5EmbeddingProvider } from './local-e5.provider';

@Module({
  providers: [
    { provide: EMBEDDING_PROVIDER, useClass: LocalE5EmbeddingProvider },
  ],
  exports: [EMBEDDING_PROVIDER],
})
export class EmbeddingsModule {}
