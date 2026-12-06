/**
 * Utilitários compartilhados de formatação e validação inline (padrão Baymard onBlur)
 * para CPF, telefone brasileiro, CEP e peso do paciente.
 */

export function formatCpfInput(raw: string): string {
  let value = raw.replace(/\D/g, '');
  if (value.length > 11) value = value.slice(0, 11);

  if (value.length <= 3) return value;
  if (value.length <= 6) return `${value.slice(0, 3)}.${value.slice(3)}`;
  if (value.length <= 9) return `${value.slice(0, 3)}.${value.slice(3, 6)}.${value.slice(6)}`;
  return `${value.slice(0, 3)}.${value.slice(3, 6)}.${value.slice(6, 9)}-${value.slice(9)}`;
}

export function formatPhoneInput(raw: string, stripCountryPrefix = false): string {
  let value = raw.replace(/\D/g, '');
  if (
    stripCountryPrefix &&
    (value.length === 12 || value.length === 13) &&
    value.startsWith('55')
  ) {
    value = value.slice(2);
  }
  if (value.length > 11) value = value.slice(0, 11);

  if (value.length <= 2) return value;

  const ddd = value.slice(0, 2);
  const splitIndex = value.length <= 10 ? 6 : 7;
  const part1 = value.slice(2, splitIndex);
  const part2 = value.slice(splitIndex);

  if (part2) {
    return `(${ddd}) ${part1}-${part2}`;
  }
  return `(${ddd}) ${part1}`;
}

/**
 * Valida CPF opcional usando o algoritmo oficial Mod 11 da Receita Federal.
 * Campo vazio retorna undefined (válido para campos opcionais).
 */
export function validateCpfField(raw: string): string | undefined {
  if (!raw.trim()) return undefined;

  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 11) {
    return 'Informe um CPF completo com 11 dígitos.';
  }

  if (/^(\d)\1{10}$/.test(digits)) {
    return 'CPF inválido. Verifique os dígitos informados.';
  }

  let sum1 = 0;
  for (let i = 0; i < 9; i++) {
    sum1 += Number(digits[i]) * (10 - i);
  }
  const rem1 = (sum1 * 10) % 11;
  const dv1 = rem1 === 10 ? 0 : rem1;
  if (dv1 !== Number(digits[9])) {
    return 'CPF inválido. Verifique os dígitos informados.';
  }

  let sum2 = 0;
  for (let i = 0; i < 10; i++) {
    sum2 += Number(digits[i]) * (11 - i);
  }
  const rem2 = (sum2 * 10) % 11;
  const dv2 = rem2 === 10 ? 0 : rem2;
  if (dv2 !== Number(digits[10])) {
    return 'CPF inválido. Verifique os dígitos informados.';
  }

  return undefined;
}

/**
 * Valida telefone brasileiro opcional (10 ou 11 dígitos com DDD).
 */
export function validatePhoneField(raw: string): string | undefined {
  if (!raw.trim()) return undefined;

  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 11) {
    return 'Informe um telefone válido com DDD (10 ou 11 dígitos).';
  }

  return undefined;
}

/**
 * Valida CEP brasileiro opcional (8 dígitos).
 */
export function validateCepField(raw: string): string | undefined {
  if (!raw.trim()) return undefined;

  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 8) {
    return 'Informe um CEP válido com 8 dígitos.';
  }

  return undefined;
}

/**
 * Valida peso positivo opcional (número finito > 0 e <= 200 kg).
 */
export function validatePositiveWeightField(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const parsed = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(parsed)) {
    return 'Informe um peso numérico válido.';
  }
  if (parsed <= 0) {
    return 'O peso deve ser maior que zero.';
  }
  if (parsed > 200) {
    return 'Informe um peso de até 200 kg.';
  }

  return undefined;
}
