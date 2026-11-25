import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RetrievalModule } from '../retrieval/retrieval.module';
import { ChatService } from './chat.service';

@Module({
  imports: [AiModule, RetrievalModule],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
