/** Documento bruto lido do disco ou recebido pela API. */
export interface SourceDocument {
  /** Identificador estável (nome do arquivo), usado nas citações. */
  source: string;
  /** Título: primeiro heading `#` do markdown, ou o nome do arquivo. */
  title: string;
  content: string;
}

/** Trecho de um documento, a unidade que vira embedding e é recuperada. */
export interface DocumentChunk {
  /** `<source>#<index>` — é o ID que o LLM cita na resposta. */
  id: string;
  source: string;
  title: string;
  /** Caminho de headings até o trecho, ex.: "Garantia > Prazo de garantia". */
  section: string;
  index: number;
  content: string;
}
