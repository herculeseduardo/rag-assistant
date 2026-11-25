import { PiiMasker, isValidCpf, passesLuhn } from './pii-masker';

const masker = new PiiMasker({ allowedEmailDomains: ['zenit.example.com'] });

describe('PiiMasker', () => {
  it.each([
    ['Meu CPF é 529.982.247-25', 'Meu CPF é [CPF]', 'CPF'],
    ['cpf 52998224725, pode ver?', 'cpf [CPF], pode ver?', 'CPF'],
    [
      'meu e-mail é joao.silva+zenit@gmail.com',
      'meu e-mail é [EMAIL]',
      'EMAIL',
    ],
    ['ligue (11) 98765-4321', 'ligue [TELEFONE]', 'TELEFONE'],
    ['whats +55 21 99876 5432', 'whats [TELEFONE]', 'TELEFONE'],
    ['tel 11987654321', 'tel [TELEFONE]', 'TELEFONE'],
    ['cartão 4111 1111 1111 1111', 'cartão [CARTAO]', 'CARTAO'],
  ])('mascara "%s"', (input, expected, type) => {
    const result = masker.mask(input);
    expect(result.text).toBe(expected);
    expect(result.found).toEqual({ [type]: 1 });
  });

  it('mascara vários dados na mesma frase', () => {
    const result = masker.mask(
      'Sou Ana, CPF 529.982.247-25, email ana@uol.com.br, cel (21) 91234-5678',
    );
    expect(result.text).toBe(
      'Sou Ana, CPF [CPF], email [EMAIL], cel [TELEFONE]',
    );
    expect(result.found).toEqual({ CPF: 1, EMAIL: 1, TELEFONE: 1 });
  });

  it('mantém contatos institucionais e números do produto', () => {
    const text =
      'Escreva para suporte@zenit.example.com ou ligue 0800 000 0000. O hub custa R$ 499,00, pesa 180 g e aceita 128 dispositivos. Firmware 2026-11-25.';
    expect(masker.mask(text)).toEqual({ text, found: {} });
  });

  it('não confunde 11 dígitos inválidos como CPF', () => {
    // 11 dígitos que não são CPF válido nem telefone (DDD 00 não existe)
    expect(masker.mask('pedido 00123456789').text).toBe('pedido 00123456789');
  });

  it('valida dígitos verificadores', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('529.982.247-24')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(passesLuhn('4111111111111111')).toBe(true);
    expect(passesLuhn('4111111111111112')).toBe(false);
  });
});
