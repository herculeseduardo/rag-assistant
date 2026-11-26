import { MigrationInterface, QueryRunner } from 'typeorm';

/** `unaccent` deixa a busca por palavra-chave igualar "instalacao" e "instalação". */
export class AddUnaccent1764200000000 implements MigrationInterface {
  name = 'AddUnaccent1764200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS unaccent');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP EXTENSION IF EXISTS unaccent');
  }
}
