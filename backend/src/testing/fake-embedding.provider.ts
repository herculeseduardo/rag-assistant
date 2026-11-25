import { EmbeddingProvider } from '../embeddings/embedding-provider.interface';

/** Embedding determinístico e barato para testes (não tem significado semântico). */
export class FakeEmbeddingProvider implements EmbeddingProvider {
  readonly modelId = 'fake-embedding';
  readonly dimensions = 4;
  calls: string[][] = [];

  embedQuery(text: string): Promise<number[]> {
    return Promise.resolve(this.vector(text));
  }

  embedDocuments(texts: string[]): Promise<number[][]> {
    this.calls.push(texts);
    return Promise.resolve(texts.map((t) => this.vector(t)));
  }

  private vector(text: string): number[] {
    return [text.length % 7, text.length % 5, text.length % 3, 1];
  }
}
