import fs from 'node:fs';
import path from 'node:path';
import { loadConfigFile } from '@nsnanocat/utils';
import { z } from 'zod';
import { argumentsBuilderOptionsSchema, preferencePaneSchema } from '../core/types';

const file = z.string().min(1);
const template = z.object({ path: file, template: file.optional() }).strict();
const outputSchema = z
  .object({
    surge: template.extend({ transformEgern: z.object({ path: file }).strict().optional() }).optional(),
    loon: template.optional(),
    boxjs: z.object({ path: file, scope: z.string().optional() }).strict().optional(),
    preferencePanes: z.array(preferencePaneSchema).optional(),
    dts: z.object({ path: file, isExported: z.boolean().optional() }).strict().optional(),
    customItems: z.array(template.required()).optional(),
  })
  .strict();

const product = argumentsBuilderOptionsSchema.extend({ output: outputSchema }).strict();
export type ArgumentsBuilderConfig = z.infer<typeof product>;

export async function loadConfig(configPath: string) {
  const absolute = path.resolve(configPath);
  if (!fs.existsSync(absolute)) {
    throw new Error(`Missing configuration: ${absolute}`);
  }
  const loaded = await loadConfigFile({ configPath: absolute });
  if (!loaded) {
    throw new Error(`Failed to load ${absolute}`);
  }
  const { config } = loaded;
  return z
    .array(product)
    .min(1)
    .parse(Array.isArray(config) ? config : [config]);
}
