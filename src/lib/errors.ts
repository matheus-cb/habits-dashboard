import { ApiError } from './api/client';

/**
 * Mensagem legível de um erro desconhecido.
 *
 * Existe para tirar `catch (err: any)` do código: `any` num catch desliga a
 * checagem de tipo no ponto exato em que o valor é menos confiável — é ali que
 * `err.message` de um `throw 'string'` vira `undefined` em silêncio.
 */
export function mensagemDeErro(err: unknown, padrao: string): string {
  if (err instanceof ApiError) return err.message || padrao;
  if (err instanceof Error) return err.message || padrao;
  if (typeof err === 'string' && err.length > 0) return err;
  return padrao;
}

/** Status HTTP do erro, quando ele veio da API. */
export function statusDoErro(err: unknown): number | null {
  return err instanceof ApiError ? err.status : null;
}
