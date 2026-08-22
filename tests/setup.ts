import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Cada teste começa com os dois storages limpos e sem fetch pendurado. Sem isto,
// um token deixado por um teste autenticaria o próximo — e a suíte passaria a
// depender da ordem de execução.
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
