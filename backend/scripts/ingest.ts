/**
 * Indexa a pasta docs/ no pgvector.
 *   npm run ingest            # só documentos novos ou alterados
 *   npm run ingest -- --force # reindexa tudo
 */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { resolve } from 'node:path';
import { AppModule } from '../src/app.module';
import { loadDocumentsFromDir } from '../src/documents/ingestion/document-loader';
import { IngestionService } from '../src/documents/ingestion.service';

async function main() {
  const dir = resolve(process.env.DOCS_DIR ?? '../docs');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'warn', 'error'],
  });
  try {
    const docs = await loadDocumentsFromDir(dir);
    const report = await app
      .get(IngestionService)
      .ingest(docs, { prune: true, force: process.argv.includes('--force') });
    console.table(report.documents);
    console.log(
      `Trechos removidos (documentos que saíram da pasta): ${report.removedChunks}`,
    );
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
