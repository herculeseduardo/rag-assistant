import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export const MAX_QUESTION_LENGTH = 1000;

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
}
