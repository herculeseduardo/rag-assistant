import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import type { FeatureExtractionPipeline } from '@huggingface/transformers';
import { EmbeddingProvider } from './embedding-provider.interface';

const MODEL_ID = 'Xenova/multilingual-e5-small';
const BATCH_SIZE = 16;

/**
 * Embeddings locais com o multilingual-e5-small (384 dimensões), rodando em
 * ONNX dentro do próprio Node: sem chave de API, sem custo por chamada e sem
 * enviar os documentos para terceiros.
 *
 * O E5 foi treinado com os prefixos "query: " e "passage: "; usá-los melhora
 * a recuperação. Os vetores saem normalizados (norma 1), então similaridade
 * de cosseno = produto escalar.
 */
@Injectable()
export class LocalE5EmbeddingProvider
  implements EmbeddingProvider, OnApplicationBootstrap
{
  readonly modelId = MODEL_ID;
  readonly dimensions = 384;
  private readonly logger = new Logger(LocalE5EmbeddingProvider.name);
  private extractor?: Promise<FeatureExtractionPipeline>;

  constructor(private readonly config: ConfigService) {}

  /** Carrega o modelo em segundo plano para a primeira pergunta não esperar. */
  onApplicationBootstrap() {
    this.getExtractor().catch((err: Error) =>
      this.logger.error(`Falha ao carregar ${MODEL_ID}: ${err.message}`),
    );
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.embed([`query: ${text}`]);
    return vector;
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE).map((t) => `passage: ${t}`);
      vectors.push(...(await this.embed(batch)));
    }
    return vectors;
  }

  private async embed(texts: string[]): Promise<number[][]> {
    const extractor = await this.getExtractor();
    const output = await extractor(texts, { pooling: 'mean', normalize: true });
    return output.tolist() as number[][];
  }

  private getExtractor(): Promise<FeatureExtractionPipeline> {
    this.extractor ??= this.loadExtractor();
    return this.extractor;
  }

  private async loadExtractor(): Promise<FeatureExtractionPipeline> {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.cacheDir = resolve(
      this.config.get<string>('EMBEDDING_CACHE_DIR') ?? '.cache/models',
    );
    const started = Date.now();
    const extractor = await pipeline('feature-extraction', MODEL_ID, {
      dtype: 'q8',
    });
    this.logger.log(`${MODEL_ID} carregado em ${Date.now() - started} ms`);
    return extractor;
  }
}
