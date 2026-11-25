/**
 * Pergunta ao assistente pelo terminal (fluxo completo, sem a API HTTP).
 *   npm run ask -- "como resetar o hub?"
 */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { ChatService } from '../src/chat/chat.service';

async function main() {
  const question = process.argv.slice(2).join(' ');
  if (!question) throw new Error('Uso: npm run ask -- "sua pergunta"');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  try {
    const result = await app.get(ChatService).ask(question);
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
