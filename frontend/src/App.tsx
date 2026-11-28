import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ExamplePrompts } from './components/ExamplePrompts'
import { MessageBubble } from './components/MessageBubble'
import { askQuestion, errorMessage, toHistory } from './services/api'
import type { ChatMessage } from './types'

const MAX_LENGTH = 1000
let nextId = 0
const newId = () => String(++nextId)

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth' })
  }, [messages, loading])

  async function send(question: string) {
    const q = question.trim()
    if (q.length < 2 || loading) return
    setInput('')
    setLoading(true)
    const history = toHistory(messages)
    setMessages((m) => [...m, { id: newId(), role: 'user', text: q }])
    try {
      const result = await askQuestion(q, history)
      setMessages((m) => [...m, { id: newId(), role: 'assistant', result }])
    } catch (error) {
      setMessages((m) => [...m, { id: newId(), role: 'error', text: errorMessage(error) }])
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void send(input)
  }

  return (
    <div className="flex h-dvh flex-col bg-gradient-to-b from-slate-50 to-white text-slate-900">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <div className="grid size-9 place-items-center rounded-xl bg-indigo-600 font-bold text-white">Z</div>
          <div>
            <h1 className="font-semibold leading-tight">Zeni · Atendimento Zenit Hub</h1>
            <p className="text-xs text-slate-500">
              Assistente com RAG: responde só com base na documentação e cita as fontes
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              disabled={loading}
              className="ml-auto rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50"
            >
              Nova conversa
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-4 py-6">
        {messages.length === 0 ? (
          <div className="space-y-6">
            <p className="text-slate-600">
              Olá! Sou a Zeni. Pergunte sobre instalação, uso, planos, garantia ou suporte do Zenit Hub. Produto e
              empresa são fictícios: este é um projeto de demonstração.
            </p>
            <ExamplePrompts onPick={(q) => void send(q)} disabled={loading} />
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} />
            ))}
            {loading && (
              <p className="animate-pulse text-sm text-slate-500" role="status">
                Zeni está consultando a documentação…
              </p>
            )}
            <div ref={endRef} />
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <form onSubmit={onSubmit} className="mx-auto flex max-w-3xl gap-2 px-4 py-3">
          <label htmlFor="question" className="sr-only">
            Sua pergunta
          </label>
          <input
            id="question"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={MAX_LENGTH}
            placeholder="Digite sua dúvida sobre o Zenit Hub…"
            autoComplete="off"
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length < 2}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 font-medium text-white transition hover:bg-indigo-700 disabled:opacity-40"
          >
            Enviar
          </button>
        </form>
        <p className="pb-2 text-center text-xs text-slate-400">
          Não envie dados pessoais: CPF, e-mail e telefone são mascarados automaticamente.
        </p>
      </footer>
    </div>
  )
}
