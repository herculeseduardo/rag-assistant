import axios from 'axios'
import type { ChatMessage, ChatResult, ChatTurn } from '../types'

const api = axios.create({ baseURL: '/api', timeout: 90_000 })

/** Quantos turnos anteriores vão junto (o backend usa no máximo 6). */
const HISTORY_TURNS = 6

export async function askQuestion(question: string, history: ChatTurn[] = []): Promise<ChatResult> {
  const { data } = await api.post<ChatResult>('/chat', history.length ? { question, history } : { question })
  return data
}

/**
 * Histórico para perguntas de continuação ("e por ano?"): pares pergunta e
 * resposta, sem erros nem mensagens bloqueadas. As respostas fixas de
 * atendimento entram: "por quê?" logo depois delas se refere a elas. O
 * backend trata esse histórico como não confiável e o passa pelos guardrails
 * de novo.
 */
export function toHistory(messages: ChatMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = []
  messages.forEach((m, i) => {
    const next = messages[i + 1]
    if (m.role !== 'user' || next?.role !== 'assistant') return
    if (next.result.status === 'blocked') return
    turns.push({ role: 'user', content: m.text }, { role: 'assistant', content: next.result.answer })
  })
  return turns.slice(-HISTORY_TURNS)
}

/** Converte falhas HTTP em mensagens para o usuário. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    if (status === 429) return 'Muitas perguntas em pouco tempo. Aguarde um minuto e tente de novo.'
    if (status === 400) return 'Pergunta inválida: use entre 2 e 1000 caracteres.'
    if (status === 503) {
      const message = (error.response?.data as { message?: string } | undefined)?.message
      return message ?? 'Assistente indisponível no momento.'
    }
    if (!error.response) return 'Não foi possível falar com o servidor. Ele está rodando?'
  }
  return 'Erro inesperado. Tente novamente.'
}
