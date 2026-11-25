import { join } from 'node:path';
import { chunkDocument, chunkTextForEmbedding } from './chunker';
import { loadDocumentsFromDir, toSourceDocument } from './document-loader';

const DOCS_DIR = join(__dirname, '../../../../docs');

describe('chunkDocument', () => {
  it('divide o markdown por seção e guarda o caminho dos headings', () => {
    const doc = toSourceDocument(
      'faq.md',
      '# FAQ\n\nIntro.\n\n## Reset\n\nSegure 10s.\n\n### Detalhe\n\nLED azul.\n\n## Senha\n\nUse o link.',
    );
    const chunks = chunkDocument(doc);

    expect(chunks.map((c) => [c.section, c.content])).toEqual([
      ['FAQ', 'Intro.'],
      ['Reset', 'Segure 10s.'],
      ['Reset > Detalhe', 'LED azul.'],
      ['Senha', 'Use o link.'],
    ]);
    expect(chunks.map((c) => c.id)).toEqual([
      'faq.md#0',
      'faq.md#1',
      'faq.md#2',
      'faq.md#3',
    ]);
  });

  it('quebra seções longas respeitando o limite e com sobreposição', () => {
    const paragraphs = Array.from(
      { length: 6 },
      (_, i) => `Parágrafo ${i} ` + 'palavra '.repeat(30),
    );
    const doc = toSourceDocument(
      'longo.md',
      `# Longo\n\n## Seção\n\n${paragraphs.join('\n\n')}`,
    );
    const chunks = chunkDocument(doc, { maxChars: 600, overlapChars: 80 });

    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.content.length).toBeLessThanOrEqual(600);

    // o início de cada trecho repete o final do anterior
    for (let i = 1; i < chunks.length; i++) {
      const head = chunks[i].content.split('\n\n')[0];
      expect(chunks[i - 1].content.endsWith(head)).toBe(true);
    }
  });

  it('fatia frases sem pontuação maiores que o limite', () => {
    const doc = toSourceDocument('x.md', `# X\n\n${'a'.repeat(2000)}`);
    const chunks = chunkDocument(doc, { maxChars: 500, overlapChars: 50 });
    for (const c of chunks) expect(c.content.length).toBeLessThanOrEqual(500);
    expect(chunks.map((c) => c.content.replace(/\s/g, '')).join('')).toContain(
      'a'.repeat(1500),
    );
  });

  it('rejeita overlap maior ou igual ao tamanho do trecho', () => {
    const doc = toSourceDocument('x.md', '# X\n\ntexto');
    expect(() =>
      chunkDocument(doc, { maxChars: 100, overlapChars: 100 }),
    ).toThrow();
  });

  it('inclui título e seção no texto usado para o embedding', () => {
    const [chunk] = chunkDocument(
      toSourceDocument('g.md', '# Garantia\n\n## Prazo\n\n12 meses.'),
    );
    expect(chunkTextForEmbedding(chunk)).toBe('Garantia — Prazo\n\n12 meses.');
  });

  it('processa a base de conhecimento real sem trechos vazios', async () => {
    const docs = await loadDocumentsFromDir(DOCS_DIR);
    expect(docs.length).toBeGreaterThanOrEqual(6);

    const chunks = docs.flatMap((d) => chunkDocument(d));
    expect(chunks.length).toBeGreaterThan(20);
    for (const c of chunks) {
      expect(c.content.trim()).not.toHaveLength(0);
      expect(c.content.length).toBeLessThanOrEqual(800);
    }
    expect(docs.find((d) => d.source === '03-faq.md')?.title).toBe(
      'Perguntas frequentes (FAQ)',
    );
  });
});
