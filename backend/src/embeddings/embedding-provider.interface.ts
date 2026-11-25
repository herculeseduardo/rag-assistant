export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');

/**
 * Transforma texto em vetor. Perguntas e documentos têm métodos separados
 * porque vários modelos (E5, Voyage, Cohere) usam prefixos ou modos
 * diferentes para cada lado da busca.
 */
export interface EmbeddingProvider {
  readonly modelId: string;
  readonly dimensions: number;
  embedQuery(text: string): Promise<number[]>;
  embedDocuments(texts: string[]): Promise<number[][]>;
}
