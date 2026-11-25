import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

/** Protege rotas administrativas com um token compartilhado (header x-admin-token). */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('ADMIN_TOKEN');
    const received = context
      .switchToHttp()
      .getRequest<Request>()
      .header('x-admin-token');

    // Sem token configurado, a rota fica fechada (falha segura).
    if (!expected || !received || !safeEqual(received, expected)) {
      throw new UnauthorizedException('Token de administrador inválido');
    }
    return true;
  }
}

/** Comparação em tempo constante: não vaza o token por diferença de tempo. */
function safeEqual(a: string, b: string): boolean {
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}
