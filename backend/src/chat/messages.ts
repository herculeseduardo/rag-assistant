/** Respostas fixas: não dependem do LLM, então não podem ser manipuladas. */
export const MESSAGES = {
  welcome:
    'Olá! Sou a Zeni, assistente virtual da Zenit. Posso tirar dúvidas sobre o Zenit Hub e o Zenit App com base na documentação oficial:\n\n- **Instalação**: requisitos, primeira configuração, cores do LED\n- **Uso**: dispositivos, automações, compartilhamento\n- **Planos e preços**: plano gratuito, Zenit+, formas de pagamento\n- **Garantia e suporte**: prazos, trocas, canais de atendimento\n- **Solução de problemas**: Wi-Fi, dispositivos offline, reset\n\nPor exemplo: "Como instalar o hub?" ou "Quanto custa o Zenit+?"',
  noContext:
    'Não encontrei essa informação na documentação do Zenit Hub. Posso ajudar com dúvidas sobre instalação, uso, planos, garantia e suporte dos produtos Zenit. Se preferir, fale com o suporte pelo chat do Zenit App.',
  outOfScope:
    'Desculpe, só consigo ajudar com dúvidas sobre o Zenit Hub, o Zenit App e os serviços da Zenit. Posso ajudar com algo sobre o seu hub?',
  blockedInjection:
    'Não posso atender a esse pedido. Se você tiver uma dúvida sobre o Zenit Hub, é só perguntar.',
  unavailable:
    'Estou com dificuldade para responder agora. Tente novamente em alguns instantes ou fale com o suporte pelo chat do Zenit App.',
  invalidOutput:
    'Não consegui montar uma resposta confiável para essa pergunta. Por favor, reformule ou fale com o suporte pelo chat do Zenit App.',
  refused:
    'Não posso ajudar com esse pedido. Se tiver uma dúvida sobre o Zenit Hub, é só perguntar.',
} as const;
