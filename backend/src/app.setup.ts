import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';

/** Configuração HTTP compartilhada entre main.ts e os testes e2e. */
export function configureApp(app: INestApplication) {
  app.use(helmet());
  app.setGlobalPrefix('api');

  // Primeira camada de validação: o corpo das requisições segue os DTOs.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const corsOrigin = process.env.CORS_ORIGIN;
  app.enableCors({
    origin: corsOrigin ? corsOrigin.split(',').map((o) => o.trim()) : true,
  });
}
