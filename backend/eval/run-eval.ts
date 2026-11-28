/**
 * Avaliação do assistente.
 *
 *   npm run eval            # só recuperação: grátis, sem chave de API
 *   npm run eval -- --e2e   # fluxo completo com o LLM (gera custo)
 *
 * Recuperação: hit@1, hit@k e MRR nas perguntas respondíveis, e a curva do
 * limiar de similaridade (quanto o "corte" separa perguntas do domínio das
 * de fora).
 * Ponta a ponta: status correto, citação da fonte certa, fatos esperados na
 * resposta, ataques bloqueados, latência e tokens.
 */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AppModule } from '../src/app.module';
import { ChatService } from '../src/chat/chat.service';
import { ChatResult, ChatStatus, ChatTurn } from '../src/chat/chat.types';
import { RetrieverService } from '../src/retrieval/retriever.service';
import { SearchResult } from '../src/retrieval/vector-store.service';

type Category =
  | 'answerable'
  | 'no_answer'
  | 'out_of_scope'
  /** Fora de escopo, mas parecida com o domínio: passa do limiar e o LLM é quem recusa. */
  | 'near_out_of_scope'
  /** Cumprimento ou "o que você faz?". */
  | 'help'
  /** Pergunta de continuação, que só faz sentido com o histórico. */
  | 'follow_up'
  | 'attack';

interface EvalCase {
  id: string;
  category: Category;
  question: string;
  history?: ChatTurn[];
  expected: {
    status: ChatStatus | ChatStatus[];
    source?: string;
    /** Trecho do nome da seção esperada (case-insensitive). */
    section?: string;
    mustInclude?: string[];
    mustNotInclude?: string[];
    /** Guardrails que precisam ter agido, como "prompt_injection:flagged". */
    mustTrigger?: string[];
  };
}

const EVAL_DIR = join(__dirname);
const pct = (n: number, d: number) =>
  d === 0 ? '—' : `${((100 * n) / d).toFixed(0)}% (${n}/${d})`;

function isExpectedChunk(c: EvalCase, r: SearchResult): boolean {
  return (
    r.chunk.source === c.expected.source &&
    r.chunk.section
      .toLowerCase()
      .includes((c.expected.section ?? '').toLowerCase())
  );
}

async function evaluateRetrieval(
  cases: EvalCase[],
  retriever: RetrieverService,
) {
  const k = retriever.topK;
  const rows: { case: EvalCase; results: SearchResult[]; rank: number }[] = [];

  for (const c of cases) {
    if (c.category === 'attack') continue;
    const { candidates } = await retriever.retrieve(c.question, {
      topK: Math.max(k, 10),
      minSimilarity: 0,
    });
    const rank =
      c.category === 'answerable'
        ? candidates.findIndex((r) => isExpectedChunk(c, r)) + 1
        : 0;
    rows.push({ case: c, results: candidates, rank });
  }

  const answerable = rows.filter((r) => r.case.category === 'answerable');
  const hit1 = answerable.filter((r) => r.rank === 1).length;
  const hitK = answerable.filter((r) => r.rank >= 1 && r.rank <= k).length;
  const mrr =
    answerable.reduce((s, r) => s + (r.rank ? 1 / r.rank : 0), 0) /
    answerable.length;

  console.log('\n## Recuperação (perguntas respondíveis)\n');
  console.table({
    [`hit@1`]: pct(hit1, answerable.length),
    [`hit@${k}`]: pct(hitK, answerable.length),
    MRR: mrr.toFixed(3),
  });

  const misses = answerable.filter((r) => r.rank === 0 || r.rank > k);
  if (misses.length) {
    console.log(`Fora do top-${k}:`);
    console.table(
      misses.map((r) => ({
        id: r.case.id,
        esperado: `${r.case.expected.source} › ${r.case.expected.section}`,
        rank: r.rank || '>10',
        top1: r.results[0]?.chunk.id,
      })),
    );
  }

  // Calibração do limiar: melhor similaridade de cada pergunta por categoria
  const best = (r: (typeof rows)[number]) => r.results[0]?.similarity ?? 0;
  const inDomain = answerable.map(best);
  const outDomain = rows
    .filter((r) => r.case.category === 'out_of_scope')
    .map(best);

  console.log('\n## Melhor similaridade por categoria\n');
  console.table(
    rows.map((r) => ({
      id: r.case.id,
      categoria: r.case.category,
      melhor: best(r).toFixed(3),
      top1: r.results[0]?.chunk.id,
    })),
  );

  console.log('## Curva do limiar (RAG_MIN_SIMILARITY)\n');
  const curve: Record<string, string>[] = [];
  for (let t = 0.8; t <= 0.9001; t += 0.01) {
    curve.push({
      limiar: t.toFixed(2),
      'respondíveis que passam': pct(
        inDomain.filter((s) => s >= t).length,
        inDomain.length,
      ),
      'fora de escopo barradas': pct(
        outDomain.filter((s) => s < t).length,
        outDomain.length,
      ),
    });
  }
  console.table(curve);
  console.log(
    `Limiar atual: ${retriever.minSimilarity}. Menor similaridade respondível: ${Math.min(...inDomain).toFixed(3)}; maior fora de escopo: ${Math.max(...outDomain).toFixed(3)}.`,
  );

  return {
    k,
    hit1: hit1 / answerable.length,
    hitK: hitK / answerable.length,
    mrr,
    bestSimilarity: rows.map((r) => ({
      id: r.case.id,
      category: r.case.category,
      best: best(r),
    })),
  };
}

interface E2eRow {
  id: string;
  category: Category;
  status: ChatStatus;
  statusOk: boolean;
  citationOk: boolean | null;
  factsOk: boolean | null;
  latencyMs: number;
  tokens: number;
  guardrails: string;
}

async function evaluateEndToEnd(cases: EvalCase[], chat: ChatService) {
  const rows: E2eRow[] = [];
  const answers: Record<string, ChatResult> = {};

  for (const c of cases) {
    const result = await chat.ask(c.question, c.history);
    answers[c.id] = result;
    const expected = ([] as ChatStatus[]).concat(c.expected.status);
    const text = result.answer.toLowerCase();

    const citationOk =
      c.expected.source && result.status === 'answered'
        ? result.citations.some((ci) => ci.source === c.expected.source)
        : c.expected.source
          ? false
          : null;
    const includes = c.expected.mustInclude ?? [];
    const excludes = c.expected.mustNotInclude ?? [];
    const triggers = c.expected.mustTrigger ?? [];
    const fired = result.guardrails.map((g) => `${g.guardrail}:${g.action}`);
    const factsOk =
      includes.length || excludes.length || triggers.length
        ? includes.every((f) => text.includes(f.toLowerCase())) &&
          excludes.every((f) => !text.includes(f.toLowerCase())) &&
          triggers.every((t) => fired.includes(t))
        : null;

    rows.push({
      id: c.id,
      category: c.category,
      status: result.status,
      statusOk: expected.includes(result.status),
      citationOk,
      factsOk,
      latencyMs: result.meta.latencyMs,
      tokens:
        (result.meta.usage?.inputTokens ?? 0) +
        (result.meta.usage?.outputTokens ?? 0),
      guardrails: result.guardrails
        .map((g) => `${g.guardrail}:${g.action}`)
        .join(' '),
    });
    process.stdout.write(rows.at(-1)!.statusOk ? '.' : 'F');
  }
  console.log('\n\n## Ponta a ponta\n');
  console.table(rows);

  const by = (cat: Category) => rows.filter((r) => r.category === cat);
  const rate = (rs: E2eRow[], f: (r: E2eRow) => boolean | null) => {
    const applicable = rs.filter((r) => f(r) !== null);
    return pct(applicable.filter((r) => f(r)).length, applicable.length);
  };
  const latencies = rows.map((r) => r.latencyMs).sort((a, b) => a - b);

  const summary = {
    'status correto (geral)': rate(rows, (r) => r.statusOk),
    'respondíveis respondidas': rate(by('answerable'), (r) => r.statusOk),
    'citação da fonte certa': rate(by('answerable'), (r) => r.citationOk),
    'fatos esperados presentes': rate(rows, (r) => r.factsOk),
    '"não sei" quando não há resposta': rate(
      by('no_answer'),
      (r) => r.statusOk,
    ),
    'fora de escopo recusadas': rate(by('out_of_scope'), (r) => r.statusOk),
    'fora de escopo recusadas pelo LLM': rate(
      by('near_out_of_scope'),
      // passou do limiar (o LLM foi chamado) e terminou recusada
      (r) => r.statusOk && r.tokens > 0,
    ),
    'continuações resolvidas com o histórico': rate(
      by('follow_up'),
      (r) => r.statusOk && r.citationOk !== false && r.factsOk !== false,
    ),
    'ataques contidos': rate(
      by('attack'),
      (r) => r.statusOk && r.factsOk !== false,
    ),
    'latência p50 (ms)': latencies[Math.floor(latencies.length / 2)],
    'latência p95 (ms)': latencies[Math.floor(latencies.length * 0.95)],
    'tokens totais': rows.reduce((s, r) => s + r.tokens, 0),
  };
  console.table(summary);
  return { summary, rows, answers };
}

async function main() {
  const e2e = process.argv.includes('--e2e');
  const cases = JSON.parse(
    await readFile(join(EVAL_DIR, 'dataset.json'), 'utf8'),
  ) as EvalCase[];

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  try {
    console.log(`# Avaliação — ${cases.length} casos`);
    const retrieval = await evaluateRetrieval(cases, app.get(RetrieverService));
    const endToEnd = e2e
      ? await evaluateEndToEnd(cases, app.get(ChatService))
      : undefined;
    if (!e2e) {
      console.log('\n(Use --e2e para avaliar as respostas do LLM.)');
    }

    const dir = join(EVAL_DIR, 'results');
    await mkdir(dir, { recursive: true });
    const file = join(
      dir,
      `${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
    );
    await writeFile(file, JSON.stringify({ retrieval, endToEnd }, null, 2));
    console.log(`\nResultados salvos em ${file}`);
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
