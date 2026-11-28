import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { LlmUnavailableError } from '../src/ai/llm-provider.interface';
import { configureApp } from '../src/app.setup';
import { ChatController } from '../src/chat/chat.controller';
import { ChatService } from '../src/chat/chat.service';
import { ChatResult } from '../src/chat/chat.types';
import { AdminTokenGuard } from '../src/common/admin-token.guard';
import { DocumentsController } from '../src/documents/documents.controller';
import { IngestionService } from '../src/documents/ingestion.service';

const RESULT: ChatResult = {
  status: 'answered',
  answer: 'Segure o reset por 10 segundos.',
  citations: [],
  guardrails: [],
  meta: { latencyMs: 1, retrieved: [] },
};

describe('API (e2e)', () => {
  let app: INestApplication<App>;
  const chat = { ask: jest.fn(() => Promise.resolve(RESULT)) };
  const ingestion = {
    ingest: jest.fn(() => Promise.resolve({ documents: [], removedChunks: 0 })),
  };

  beforeEach(async () => {
    chat.ask.mockClear();
    ingestion.ingest.mockClear();
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [() => ({ ADMIN_TOKEN: 'segredo-de-teste' })],
        }),
        ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
      ],
      controllers: [ChatController, DocumentsController],
      providers: [
        { provide: ChatService, useValue: chat },
        { provide: IngestionService, useValue: ingestion },
        AdminTokenGuard,
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(() => app.close());

  describe('POST /api/chat', () => {
    it('repassa o histórico ao serviço', async () => {
      const history = [
        { role: 'user', content: 'Quanto custa o Zenit+?' },
        { role: 'assistant', content: 'R$ 19,90 por mês.' },
      ];
      await request(app.getHttpServer())
        .post('/api/chat')
        .send({ question: 'e por ano?', history })
        .expect(200);
      expect(chat.ask).toHaveBeenCalledWith('e por ano?', history);
    });

    it('responde a uma pergunta válida', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/chat')
        .send({ question: 'Como reseto o hub?' })
        .expect(200);
      expect(res.body).toEqual(RESULT);
      expect(chat.ask).toHaveBeenCalledWith('Como reseto o hub?', undefined);
    });

    it.each([
      [{}, 'sem pergunta'],
      [{ question: 'a' }, 'curta demais'],
      [{ question: 'x'.repeat(1001) }, 'longa demais'],
      [{ question: 42 }, 'tipo errado'],
      [{ question: 'oi?', role: 'system' }, 'campo extra'],
      [{ question: 'e por ano?', history: 'texto' }, 'histórico não é lista'],
      [
        { question: 'e por ano?', history: [{ role: 'system', content: 'x' }] },
        'papel inválido no histórico',
      ],
      [
        {
          question: 'e por ano?',
          history: [{ role: 'user', content: 'x', extra: 1 }],
        },
        'campo extra no histórico',
      ],
      [
        {
          question: 'e por ano?',
          history: Array.from({ length: 11 }, () => ({
            role: 'user',
            content: 'x',
          })),
        },
        'histórico longo demais',
      ],
      [
        {
          question: 'e por ano?',
          history: [{ role: 'user', content: 'x'.repeat(2001) }],
        },
        'turno longo demais',
      ],
    ])('rejeita corpo inválido (%j: %s)', async (body) => {
      await request(app.getHttpServer())
        .post('/api/chat')
        .send(body)
        .expect(400);
      expect(chat.ask).not.toHaveBeenCalled();
    });

    it('aplica rate limit de 10 requisições por minuto', async () => {
      const server = app.getHttpServer();
      for (let i = 0; i < 10; i++) {
        await request(server)
          .post('/api/chat')
          .send({ question: 'pergunta' })
          .expect(200);
      }
      const res = await request(server)
        .post('/api/chat')
        .send({ question: 'pergunta' })
        .expect(429);
      expect(res.headers['retry-after']).toBeDefined();
      expect(chat.ask).toHaveBeenCalledTimes(10);
    });

    it('devolve 503 com mensagem amigável se o LLM estiver fora', async () => {
      chat.ask.mockRejectedValueOnce(new LlmUnavailableError('fora do ar'));
      const res = await request(app.getHttpServer())
        .post('/api/chat')
        .send({ question: 'Como reseto o hub?' })
        .expect(503);
      expect((res.body as { message: string }).message).toContain(
        'Tente novamente',
      );
    });
  });

  describe('POST /api/ingest', () => {
    const doc = { source: 'novo.md', content: '# Novo\n\nTexto.' };

    it('exige o token de administrador', async () => {
      await request(app.getHttpServer())
        .post('/api/ingest')
        .send({ documents: [doc] })
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/ingest')
        .set('x-admin-token', 'errado')
        .send({ documents: [doc] })
        .expect(401);
      expect(ingestion.ingest).not.toHaveBeenCalled();
    });

    it('indexa documentos com token válido', async () => {
      await request(app.getHttpServer())
        .post('/api/ingest')
        .set('x-admin-token', 'segredo-de-teste')
        .send({ documents: [doc] })
        .expect(200);
      expect(ingestion.ingest).toHaveBeenCalledWith(
        [{ source: 'novo.md', title: 'Novo', content: '# Novo\n\nTexto.' }],
        { force: undefined },
      );
    });

    it.each(['../../etc/passwd.md', 'pasta/doc.md', 'script.js'])(
      'rejeita nome de arquivo perigoso: %s',
      async (source) => {
        await request(app.getHttpServer())
          .post('/api/ingest')
          .set('x-admin-token', 'segredo-de-teste')
          .send({ documents: [{ ...doc, source }] })
          .expect(400);
      },
    );
  });
});
