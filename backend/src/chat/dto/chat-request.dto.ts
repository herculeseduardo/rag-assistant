import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const MAX_QUESTION_LENGTH = 1000;
export const MAX_HISTORY_ITEMS = 10;
const MAX_TURN_LENGTH = 2000;

export class ChatTurnDto {
  @ApiProperty({ enum: ['user', 'assistant'] })
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant';

  @ApiProperty({ maxLength: MAX_TURN_LENGTH })
  @IsString()
  @MaxLength(MAX_TURN_LENGTH)
  content: string;
}

export class ChatRequestDto {
  @ApiProperty({
    example: 'Como faço para resetar o Zenit Hub?',
    minLength: 2,
    maxLength: MAX_QUESTION_LENGTH,
  })
  @IsString()
  @MinLength(2)
  // Limite de tamanho também é guardrail: perguntas enormes encarecem a
  // chamada e são um vetor comum para esconder instruções maliciosas.
  @MaxLength(MAX_QUESTION_LENGTH)
  question: string;

  @ApiPropertyOptional({
    type: [ChatTurnDto],
    maxItems: MAX_HISTORY_ITEMS,
    description:
      'Turnos anteriores da conversa, do mais antigo ao mais recente. Usados só para reescrever perguntas de continuação.',
    example: [
      { role: 'user', content: 'Quanto custa o Zenit+?' },
      { role: 'assistant', content: 'O Zenit+ custa R$ 19,90 por mês.' },
    ],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_HISTORY_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  history?: ChatTurnDto[];
}
