import { Logger, Module } from '@nestjs/common';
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
