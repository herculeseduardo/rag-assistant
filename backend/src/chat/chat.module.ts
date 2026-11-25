import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { GuardrailsModule } from '../guardrails/guardrails.module';
import { RetrievalModule } from '../retrieval/retrieval.module';
import { ChatService } from './chat.service';

@Module({
  imports: [AiModule, GuardrailsModule, RetrievalModule],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
