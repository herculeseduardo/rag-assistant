import type { Citation } from '../types'

export function Citations({ citations }: { citations: Citation[] }) {
  if (!citations.length) return null
  return (
    <details className="mt-3 rounded-lg border border-slate-200 bg-white/60 text-sm">
      <summary className="cursor-pointer select-none px-3 py-2 font-medium text-slate-700">
        Fontes ({citations.length})
      </summary>
      <ol className="space-y-2 px-3 pb-3">
        {citations.map((c) => (
          <li key={c.id} className="rounded-md bg-slate-50 p-2">
            <p className="font-medium text-slate-800">
              {c.title} › {c.section}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500">{c.id}</p>
            <p className="mt-1 whitespace-pre-line text-slate-600">{c.excerpt}</p>
          </li>
        ))}
      </ol>
    </details>
  )
}
