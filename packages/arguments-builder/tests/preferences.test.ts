import { type ArgumentItem, ArgumentsBuilder, argumentItemSchema } from '../src';

const types: ArgumentItem = {
  key: 'Types',
  name: '歌词',
  type: 'array',
  defaultValue: ['Translate'],
  options: [{ key: 'Translate', label: '翻译' }],
};
const panel = {
  path: 'youtube.json',
  scope: '@DualSubs.YouTube.Settings',
  app: { id: 'DualSubs.YouTube', name: 'YouTube' },
};

it('filters entire records per target, preserving independent labels, defaults and types', () => {
  const args: ArgumentItem[] = [
    { ...types, exclude: ['preferences', 'dts'] },
    {
      ...types,
      name: '歌词来源',
      description: '请选择来源',
      options: [
        { key: 'Translate', label: '翻译歌词' },
        { key: 'External', label: '外部歌词' },
      ],
      defaultValue: ['Translate', 'External'],
      exclude: ['surge', 'loon', 'boxjs'],
    },
    { key: 'Storage', type: 'string', defaultValue: 'PersistentStore', exclude: ['boxjs', 'preferences'] },
  ];
  const builder = new ArgumentsBuilder({ args });
  const before = JSON.stringify(args);
  expect(builder.buildPreferencePane(panel)).toEqual({
    ...panel.app,
    settings: [
      {
        id: '@DualSubs.YouTube.Settings.Types',
        name: '歌词来源',
        desc: '请选择来源',
        type: 'checkboxes',
        val: ['Translate', 'External'],
        items: [
          { key: 'Translate', label: '翻译歌词' },
          { key: 'External', label: '外部歌词' },
        ],
      },
    ],
  });
  expect(builder.buildBoxJsSettings()).toHaveLength(1);
  expect(builder.buildBoxJsSettings()[0].val).toEqual(['Translate']);
  expect(builder.buildSurgeArguments().argumentsText).toBe('Types:"Translate",Storage:"PersistentStore"');
  expect(builder.buildLoonArguments().argumentsText).not.toContain('External');
  expect(builder.buildDtsArguments()).toContain("Types?: ('Translate' | 'External')[]");
  expect(JSON.stringify(args)).toBe(before);
});

it('keeps navigation separate from stored arrays and preserves position', () => {
  const tab = {
    ...types,
    key: 'Home.Tab',
    name: '标签页',
    options: [{ key: '2037', label: '推荐' }],
    defaultValue: ['2037'],
  };
  const builder = new ArgumentsBuilder({
    args: [
      { ...tab, exclude: ['preferences'] },
      { ...tab, preferenceUrl: 'bilibili://main/regionv2', exclude: ['surge', 'loon', 'boxjs', 'dts'] },
      { ...tab, key: 'Home.Tab_default', type: 'string', defaultValue: '2037' },
    ],
  });
  const entries = builder.buildPreferencePane({ path: 'array.json', scope: '@Biliverse.Enhanced.Settings' });
  expect(entries).toEqual([
    { id: '@Biliverse.Enhanced.Settings.Home.Tab', name: '标签页', type: 'url', val: 'bilibili://main/regionv2' },
    expect.objectContaining({ id: '@Biliverse.Enhanced.Settings.Home.Tab_default', type: 'selects', val: '2037' }),
  ]);
  expect(builder.buildBoxJsSettings()[0].val).toEqual(['2037']);
  expect(builder.buildDtsArguments()).toContain("Tab?: ('2037')[]");
  expect(builder.buildDtsArguments()).not.toContain('bilibili:');
  expect(argumentItemSchema.safeParse({ ...tab, preferenceUrl: 'javascript:alert(1)' }).success).toBe(false);
});

it('rejects conflicting definitions only after filtering, including dts', () => {
  const builder = new ArgumentsBuilder({ args: [types, types] });
  expect(() => builder.buildDtsArguments()).toThrow(/dts.*Types/);
  expect(() => builder.buildPreferencePane(panel)).toThrow(/YouTube.*Types/);
  expect(() => new ArgumentsBuilder({ args: [{ ...types, defaultValue: ['External'] }] }).buildBoxJsSettings()).toThrow(
    /Types/,
  );
});

it('rejects parent-child collisions in both orders without losing indexed siblings', () => {
  const child = { ...types, key: 'Types.Mode' };
  for (const args of [
    [types, child],
    [child, types],
  ]) {
    expect(() => new ArgumentsBuilder({ args }).buildDtsArguments()).toThrow(/overlap/);
  }
});

it('validates scalar defaults and distinguishes blank numeric overrides from zero', () => {
  const number = { key: 'Timeout', type: 'number' as const, name: '超时', defaultValue: '' };
  const builder = new ArgumentsBuilder({ args: [number] });
  expect(builder.buildDtsArguments()).toContain("Timeout?: number | ''");
  expect(builder.buildBoxJsSettings()[0].val).toBe('');
  expect(new ArgumentsBuilder({ args: [{ ...number, defaultValue: 0 }] }).buildBoxJsSettings()[0].val).toBe(0);
  expect(() => new ArgumentsBuilder({ args: [{ ...number, defaultValue: 'invalid' }] }).buildBoxJsSettings()).toThrow(
    /Timeout/,
  );
  expect(() =>
    new ArgumentsBuilder({ args: [{ ...types, options: undefined, boxJsType: 'checkboxes' }] }).buildPreferencePane(
      panel,
    ),
  ).toThrow(/options/);
});
