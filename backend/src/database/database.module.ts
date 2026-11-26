import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentChunkEntity } from '../documents/entities/document-chunk.entity';
import { CreateDocumentChunks1764090000000 } from './migrations/1764090000000-CreateDocumentChunks';
import { AddUnaccent1764200000000 } from './migrations/1764200000000-AddUnaccent';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('DATABASE_HOST', 'localhost'),
        port: Number(config.get('DATABASE_PORT', 5445)),
        username: config.get('DATABASE_USER', 'rag'),
        password: config.get('DATABASE_PASSWORD', 'rag'),
        database: config.get('DATABASE_NAME', 'rag_assistant'),
        entities: [DocumentChunkEntity],
        migrations: [
          CreateDocumentChunks1764090000000,
          AddUnaccent1764200000000,
        ],
        // O schema vem só das migrations; aplicadas ao subir a aplicação.
        synchronize: false,
        migrationsRun: true,
      }),
    }),
  ],
})
export class DatabaseModule {}
