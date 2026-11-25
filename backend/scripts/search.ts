/**
 * Depuração da busca vetorial, sem LLM: mostra os top-k trechos e a similaridade.
 *   npm run search -- "como resetar o hub?"
 */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { EMBEDDING_PROVIDER } from '../src/embeddings/embedding-provider.interface';
import type { EmbeddingProvider } from '../src/embeddings/embedding-provider.interface';
import { VectorStoreService } from '../src/retrieval/vector-store.service';

async function main() {
  const question = process.argv.slice(2).join(' ');
  if (!question) throw new Error('Uso: npm run search -- "sua pergunta"');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  try {
    const embeddings = app.get<EmbeddingProvider>(EMBEDDING_PROVIDER);
    const results = await app
      .get(VectorStoreService)
      .search(await embeddings.embedQuery(question), 5);
    console.table(
      results.map((r) => ({
        id: r.chunk.id,
        section: r.chunk.section,
        similarity: r.similarity.toFixed(3),
      })),
    );
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
