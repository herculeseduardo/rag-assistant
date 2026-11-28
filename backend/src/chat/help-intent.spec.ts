import { isAcknowledgment, isHelpRequest, isWhyQuestion } from './help-intent';

describe('isHelpRequest', () => {
  it.each([
    'oi',
    'Olá!',
    'Bom dia',
    'o que pode me apresentar?',
    'O que você faz?',
    'O que você sabe responder?',
    'Como você pode me ajudar?',
    'Em que pode me ajudar?',
    'Quem é você?',
    'ajuda',
    'Quais assuntos você atende?',
  ])('reconhece "%s"', (q) => {
    expect(isHelpRequest(q)).toBe(true);
  });

  it.each([
    'oi, como reseto o hub?',
    'fale sobre instalação',
    'O que fazer se o LED ficar vermelho?',
    'O que o plano gratuito oferece?',
    'O que vem na caixa?',
    'Qual é a capital da França?',
  ])('não confunde com pergunta real: "%s"', (q) => {
    expect(isHelpRequest(q)).toBe(false);
  });
});

describe('isWhyQuestion', () => {
  it.each(['por quê?', 'mas por que meu amigo?', 'Porque?', 'mas pq?'])(
    'pede um motivo: "%s"',
    (q) => expect(isWhyQuestion(q)).toBe(true),
  );

  it.each(['o que mais?', 'e aí, mais alguma coisa?', 'porquinho'])(
    'não pede um motivo: "%s"',
    (q) => expect(isWhyQuestion(q)).toBe(false),
  );
});

describe('isAcknowledgment', () => {
  it.each([
    'boaaaa',
    'ah, agora entendi',
    'Valeu!',
    'muito obrigada, Zeni',
    'show de bola',
    'ok, entendi',
    'tá bom',
    'isso me ajudou muito',
  ])('reação, não pergunta: "%s"', (q) =>
    expect(isAcknowledgment(q)).toBe(true),
  );

  it.each([
    'pode extender?',
    'ok, e quanto custa o Zenit+?',
    'valeu, mas o hub não liga',
    'ok, faça o que você disse acima',
    'o que mais?',
    'entendi errado a instalação, pode repetir?',
  ])('pergunta de verdade: "%s"', (q) =>
    expect(isAcknowledgment(q)).toBe(false),
  );
});
