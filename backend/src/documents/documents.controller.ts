import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { resolve } from 'node:path';
import { AdminTokenGuard } from '../common/admin-token.guard';
import { IngestRequestDto } from './dto/ingest-request.dto';
import { IngestionReport, IngestionService } from './ingestion.service';
import {
  loadDocumentsFromDir,
  toSourceDocument,
} from './ingestion/document-loader';

@ApiTags('ingest')
@ApiHeader({ name: 'x-admin-token', required: true })
@ApiResponse({ status: 401, description: 'Token de administrador inválido' })
@Controller('ingest')
@UseGuards(AdminTokenGuard)
@Throttle({ default: { limit: 5, ttl: 60_000 } })
export class DocumentsController {
  constructor(
    private readonly ingestion: IngestionService,
    private readonly config: ConfigService,
  ) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Indexa documentos enviados no corpo' })
  ingest(@Body() body: IngestRequestDto): Promise<IngestionReport> {
    return this.ingestion.ingest(
      body.documents.map((d) => toSourceDocument(d.source, d.content)),
      { force: body.force },
    );
  }

  @Post('sync')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Sincroniza o índice com a pasta docs/ do servidor',
  })
  async sync(): Promise<IngestionReport> {
    const dir = resolve(this.config.get<string>('DOCS_DIR', '../docs'));
    return this.ingestion.ingest(await loadDocumentsFromDir(dir), {
      prune: true,
    });
  }
}
