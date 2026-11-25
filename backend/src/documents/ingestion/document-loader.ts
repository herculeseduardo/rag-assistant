import { readdir, readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { SourceDocument } from './document.types';

export const SUPPORTED_EXTENSIONS = ['.md', '.txt'];

export function extractTitle(content: string, fallback: string): string {
  const match = content.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : fallback;
}

export function toSourceDocument(
  source: string,
  content: string,
): SourceDocument {
  const normalized = content.replace(/\r\n/g, '\n');
  return {
    source,
    title: extractTitle(normalized, basename(source, extname(source))),
    content: normalized,
  };
}

/** Lê todos os arquivos .md/.txt de um diretório (não recursivo). */
export async function loadDocumentsFromDir(
  dir: string,
): Promise<SourceDocument[]> {
  const files = (await readdir(dir))
    .filter((f) => SUPPORTED_EXTENSIONS.includes(extname(f).toLowerCase()))
    .sort();

  return Promise.all(
    files.map(async (file) =>
      toSourceDocument(file, await readFile(join(dir, file), 'utf8')),
    ),
  );
}
