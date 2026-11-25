import { Module, RequestMethod } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { ChatModule } from './chat/chat.module';
import { DatabaseModule } from './database/database.module';
import { DocumentsModule } from './documents/documents.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule.forRoot({
      // Sintaxe de curinga do path-to-regexp v8 (Express 5); '*' gera aviso.
      forRoutes: [{ path: '{*path}', method: RequestMethod.ALL }],
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        transport:
          process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { singleLine: true } }
            : undefined,
        autoLogging: { ignore: (req) => req.url === '/api/health' },
        // Logs da aplicação levam só o id da requisição, não a requisição inteira.
        quietReqLogger: true,
        // Só o essencial: nada de headers (token de admin, cookies) nem corpo
        // (a pergunta pode conter dados pessoais).
        serializers: {
          req: (req: { id: unknown; method: string; url: string }) => ({
            id: req.id,
            method: req.method,
            url: req.url,
          }),
          res: (res: { statusCode: number }) => ({
            statusCode: res.statusCode,
          }),
        },
        customLogLevel: (_req, res, err) =>
          err || res.statusCode >= 500
            ? 'error'
            : res.statusCode >= 400
              ? 'warn'
              : 'info',
        customSuccessMessage: (req, res, ms) =>
          `${req.method} ${req.url} ${res.statusCode} ${Math.round(ms)}ms`,
        customErrorMessage: (req, res) =>
          `${req.method} ${req.url} ${res.statusCode}`,
        // Um 503 tratado não é exceção: dispensa o stack trace que o
        // pino-http gera para qualquer status >= 500.
        customErrorObject: (_req, _res, err, val: Record<string, unknown>) =>
          err.message.startsWith('failed with status code')
            ? { res: val.res, responseTime: val.responseTime }
            : val,
      },
    }),
    // Rate limit global por IP; rotas sensíveis definem limites próprios.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          name: 'default',
          ttl: Number(config.get('THROTTLE_TTL_MS', 60_000)),
          limit: Number(config.get('THROTTLE_LIMIT', 60)),
        },
      ],
    }),
    DatabaseModule,
    DocumentsModule,
    ChatModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
