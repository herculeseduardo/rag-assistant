import { ConfigService } from '@nestjs/config';
import { chunk } from '../testing/fixtures';
import { RetrieverService } from './retriever.service';
import { SearchResult, VectorStoreService } from './vector-store.service';

const r = (id: string, similarity: number): SearchResult => ({
  chunk: chunk(id, `conteúdo ${id}`),
  similarity,
});

function setup(vectorList: SearchResult[], keywordList: SearchResult[]) {
  const store = {
    search: jest.fn(() => Promise.resolve(vectorList)),
    keywordSearch: jest.fn(() => Promise.resolve(keywordList)),
  } as unknown as VectorStoreService;
  const embeddings = {
    modelId: 'fake',
    dimensions: 3,
    embedQuery: () => Promise.resolve([1, 0, 0]),
    embedDocuments: () => Promise.resolve([]),
  };
  return new RetrieverService(embeddings, store, new ConfigService());
}

describe('RetrieverService (busca híbrida)', () => {
  it('só com o vetor, filtra pelo limiar de 0,85', async () => {
    const retriever = setup([r('a.md#0', 0.9), r('b.md#0', 0.84)], []);
    const { relevant } = await retriever.retrieve('pergunta');
    expect(relevant.map((x) => x.chunk.id)).toEqual(['a.md#0']);
  });

  it('palavra-chave resgata trecho entre 0,80 e 0,85', async () => {
    const retriever = setup(
      [r('planos.md#1', 0.843), r('instalacao.md#2', 0.847)],
      [r('instalacao.md#2', 0.847), r('instalacao.md#0', 0.83)],
    );
    const { relevant } = await retriever.retrieve('fale sobre instalação');
    expect(relevant.map((x) => x.chunk.id)).toEqual([
      'instalacao.md#2',
      'instalacao.md#0',
    ]);
  });

  it('palavra-chave não resgata trecho abaixo do piso de 0,80', async () => {
    const retriever = setup([], [r('a.md#0', 0.79)]);
    const { relevant } = await retriever.retrieve('pergunta');
    expect(relevant).toEqual([]);
  });

  it('RRF sobe o 1º da palavra-chave acima de trechos só vetoriais', async () => {
    // caso real: "O que a garantia do Zenit Hub não cobre?"
    const retriever = setup(
      [
        r('garantia.md#0', 0.916),
        r('planos.md#0', 0.901),
        r('garantia.md#3', 0.9),
        r('planos.md#2', 0.893),
        r('instalacao.md#0', 0.892),
        r('garantia.md#1', 0.89),
      ],
      [
        r('garantia.md#1', 0.89),
        r('garantia.md#0', 0.916),
        r('garantia.md#3', 0.9),
      ],
    );
    const { relevant } = await retriever.retrieve('pergunta');
    const ids = relevant.map((x) => x.chunk.id);
    expect(ids).toHaveLength(4);
    expect(ids).toContain('garantia.md#1');
    expect(ids.slice(0, 3)).toEqual(
      expect.arrayContaining([
        'garantia.md#0',
        'garantia.md#1',
        'garantia.md#3',
      ]),
    );
  });

  it('candidates traz só o top-k vetorial, para log e avaliação', async () => {
    const list = Array.from({ length: 8 }, (_, i) =>
      r(`a.md#${i}`, 0.9 - i / 100),
    );
    const retriever = setup(list, []);
    const { candidates, bestSimilarity } = await retriever.retrieve('p');
    expect(candidates).toHaveLength(4);
    expect(bestSimilarity).toBe(0.9);
  });
});
