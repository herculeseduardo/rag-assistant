import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class IngestDocumentDto {
  @ApiProperty({ example: '07-novidades.md' })
  @IsString()
  // Só nomes simples de arquivo .md/.txt: nada de caminhos (../../etc).
  @Matches(/^[\w][\w.-]{0,100}\.(md|txt)$/i, {
    message: 'source deve ser um nome de arquivo .md ou .txt, sem diretórios',
  })
  source: string;

  @ApiProperty({ example: '# Novidades\n\n## Firmware 3.2\n\n...' })
  @IsString()
  @MinLength(1)
  @MaxLength(200_000)
  content: string;
}

export class IngestRequestDto {
  @ApiProperty({ type: [IngestDocumentDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => IngestDocumentDto)
  documents: IngestDocumentDto[];

  @ApiPropertyOptional({ description: 'Reprocessa mesmo sem mudança' })
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}
