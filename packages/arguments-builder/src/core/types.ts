import { z } from 'zod';

/**
 * @link https://github.com/chavyleung/scripts/blob/master/box/chavy.boxjs.html#L1019
 */
export const boxJsTypeSchema = z.enum([
  'text',
  'slider',
  'boolean',
  'textarea',
  'radios',
  'checkboxes',
  'colorpicker',
  'number',
  'selects',
  'modalSelects',
]);

export type BoxJsType = z.infer<typeof boxJsTypeSchema>;

/**
 * @link https://nsloon.app/docs/Plugin/#argumentbuild-733
 */
export const loonTypeSchema = z.enum(['input', 'select', 'switch']);
export type LoonType = z.infer<typeof loonTypeSchema>;

export const argumentTypeSchema = z.enum(['string', 'number', 'boolean', 'array']);
export type ArgumentType = z.infer<typeof argumentTypeSchema>;

export const argumentItemSchema = z
  .object({
    key: z.string().min(1).describe('参数 key'),
    type: argumentTypeSchema.describe('参数类型'),
    boxJsType: boxJsTypeSchema.optional().describe('自动的映射关系无法满足时，可以使用 boxJsType 来自定义'),
    preferenceUrl: z
      .string()
      .regex(/^(?!(?:javascript|data|vbscript):)[a-z][a-z0-9+.\-]*:/i)
      .optional(),
    name: z.string().optional().describe('参数描述'),
    description: z.string().optional().describe('参数简介'),
    defaultValue: z.any().optional().describe('默认值'),
    options: z
      .array(
        z.object({
          key: z.string(),
          label: z.string().optional(),
        }),
      )
      .optional()
      .describe('选项'),
    placeholder: z.string().optional().describe('输入框占位符'),
    exclude: z
      .array(
        z.union([
          z.enum(['surge', 'loon', 'boxjs', 'preferences', 'dts']),
          z.custom<`preferences:${string}`>((target) => typeof target === 'string' && /^preferences:.+$/.test(target)),
        ]),
      )
      .optional()
      .describe('当前参数在哪些平台上不生效'),
  })
  .strict();

export type ArgumentItem = z.infer<typeof argumentItemSchema>;

export const argumentsBuilderOptionsSchema = z.object({
  args: z.array(argumentItemSchema),
});

export type ArgumentsBuilderOptions = z.infer<typeof argumentsBuilderOptionsSchema>;

const storagePath = /^@[^@.]+\.[\w-]+\.Settings$/;
const metadata = z
  .object({
    id: z.string().min(1),
    name: z.string().optional(),
    keys: z.array(z.string()).optional(),
    author: z.string().optional(),
    repo: z.string().optional(),
    script: z.string().optional(),
    icon: z.string().optional(),
    icons: z.array(z.string()).optional(),
    description: z.string().optional(),
    desc: z.string().optional(),
    descs: z.array(z.string()).optional(),
    descs_html: z.array(z.string()).optional(),
    cachePath: z.string().optional(),
    resetPaths: z.array(z.string()).min(1).optional(),
  })
  .strict();

/** An app-shaped panel or a bare settings array when app is omitted. */
export const preferencePaneSchema = z
  .object({
    path: z.string().min(1),
    scope: z.string().regex(storagePath),
    app: metadata.optional(),
  })
  .strict();
export type PreferencePane = z.infer<typeof preferencePaneSchema>;
