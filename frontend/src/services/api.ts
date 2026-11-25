import axios from 'axios'
import type { ChatResult } from '../types'

const api = axios.create({ baseURL: '/api', timeout: 90_000 })

export async function askQuestion(question: string): Promise<ChatResult> {
  const { data } = await api.post<ChatResult>('/chat', { question })
  return data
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
