import type { ArgumentsBuilderConfig } from './bin/config';

export * from './core';
export * from './core/types';
export type { ArgumentsBuilderConfig };

/** Declare a product or several products built together for the same channel. */
export function defineConfig<T extends ArgumentsBuilderConfig | ArgumentsBuilderConfig[]>(config: T): T {
  return config;
}
