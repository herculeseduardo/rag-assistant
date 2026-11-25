import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const EMBEDDING_DIMENSIONS = 384;

@Entity('document_chunks')
@Index(['source', 'chunkIndex'], { unique: true })
export class DocumentChunkEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  source: string;

  @Column()
  title: string;

  @Column()
  section: string;

  @Column({ name: 'chunk_index', type: 'int' })
  chunkIndex: number;

  @Column('text')
  content: string;

  /** SHA-256 do conteúdo do documento inteiro: permite pular reingestões sem mudança. */
  @Column({ name: 'document_hash', length: 64 })
  documentHash: string;

  @Column({ type: 'vector', length: EMBEDDING_DIMENSIONS })
  embedding: number[];

  /** Vetores de modelos diferentes não são comparáveis; guardamos a origem. */
  @Column({ name: 'embedding_model' })
  embeddingModel: string;

  @Column({ name: 'flagged_injection', default: false })
  flaggedInjection: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
