import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDocumentChunks1764090000000 implements MigrationInterface {
  name = 'CreateDocumentChunks1764090000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS vector`);
    await queryRunner.query(`
      CREATE TABLE document_chunks (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        source varchar NOT NULL,
        title varchar NOT NULL,
        section varchar NOT NULL,
        chunk_index int NOT NULL,
        content text NOT NULL,
        document_hash varchar(64) NOT NULL,
        embedding vector(384) NOT NULL,
        embedding_model varchar NOT NULL,
        flagged_injection boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_document_chunks_source_index UNIQUE (source, chunk_index)
      )
    `);
    // HNSW: índice aproximado (ANN) por grafo. Com vector_cosine_ops o
    // operador <=> (distância de cosseno) usa o índice no ORDER BY.
    await queryRunner.query(`
      CREATE INDEX idx_document_chunks_embedding
        ON document_chunks USING hnsw (embedding vector_cosine_ops)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE document_chunks`);
  }
}
