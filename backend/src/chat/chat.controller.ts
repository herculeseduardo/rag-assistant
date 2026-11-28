import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { LlmUnavailableError } from '../ai/llm-provider.interface';
import { ChatService } from './chat.service';
import { ChatResult } from './chat.types';
import { ChatRequestDto } from './dto/chat-request.dto';
import { MESSAGES } from './messages';

@ApiTags('chat')
@Controller('chat')
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(private readonly chat: ChatService) {}

  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Pergunta ao assistente de atendimento' })
  @ApiResponse({ status: 200, description: 'Resposta (ver campo status)' })
  @ApiResponse({ status: 429, description: 'Rate limit excedido' })
  async ask(@Body() body: ChatRequestDto): Promise<ChatResult> {
    try {
      const result = await this.chat.ask(body.question, body.history);
      // Log sem o texto da pergunta/resposta: só metadados.
      this.logger.log({
        status: result.status,
        guardrails: result.guardrails.map((g) => `${g.guardrail}:${g.action}`),
        retrieved: result.meta.retrieved.map((r) => r.id),
        historyTurns: body.history?.length ?? 0,
        rewritten: Boolean(result.meta.rewrittenQuestion),
        latencyMs: result.meta.latencyMs,
        usage: result.meta.usage,
      });
      return result;
    } catch (error) {
      if (error instanceof LlmUnavailableError) {
        this.logger.error(`LLM indisponível: ${error.message}`);
        throw new ServiceUnavailableException(MESSAGES.unavailable);
      }
      throw error;
    }
  }
}
