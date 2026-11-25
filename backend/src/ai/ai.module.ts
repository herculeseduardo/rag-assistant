import { Logger, Module } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { LLM_PROVIDER, LlmProvider } from './llm-provider.interface';
import { AnthropicProvider, Effort } from './providers/anthropic.provider';
import { FakeLlmProvider } from './providers/fake.provider';

@Module({
  providers: [
    {
      provide: LLM_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): LlmProvider => {
        const logger = new Logger('AiModule');
        const provider = config.get<string>('AI_PROVIDER', 'anthropic');

        if (provider === 'fake') {
          logger.warn('AI_PROVIDER=fake: respostas do LLM são simuladas');
          return new FakeLlmProvider(() =>
            JSON.stringify({
              answered: false,
              out_of_scope: false,
              answer: 'Modo de demonstração: LLM desativado.',
              citations: [],
            }),
          );
        }

        if (provider !== 'anthropic') {
          throw new Error(`AI_PROVIDER desconhecido: ${provider}`);
        }

        const model = config.get<string>('ANTHROPIC_MODEL', 'claude-opus-5-5');
        logger.log(`LLM: Anthropic (${model})`);
        if (!hasAnthropicCredential(config)) {
          logger.warn(
            'Nenhuma credencial da Anthropic encontrada: o chat vai responder 503. ' +
              'Defina ANTHROPIC_API_KEY no .env (ou use `ant auth login`), ' +
              'ou AI_PROVIDER=fake para respostas simuladas.',
          );
        }
        return new AnthropicProvider({
          model,
          effort: config.get<Effort>('ANTHROPIC_EFFORT', 'low'),
          apiKey: config.get<string>('ANTHROPIC_API_KEY') || undefined,
        });
      },
    },
  ],
  exports: [LLM_PROVIDER],
})
export class AiModule {}

/**
 * Verificação aproximada das fontes de credencial que o SDK consulta: chave,
 * token ou perfil salvo pelo `ant auth login`. Serve só para avisar cedo.
 */
function hasAnthropicCredential(config: ConfigService): boolean {
  return Boolean(
    config.get<string>('ANTHROPIC_API_KEY') ||
    config.get<string>('ANTHROPIC_AUTH_TOKEN') ||
    config.get<string>('ANTHROPIC_PROFILE') ||
    existsSync(join(homedir(), '.config', 'anthropic')),
  );
}
