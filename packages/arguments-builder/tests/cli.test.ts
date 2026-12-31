import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Surge2Egern } from '@nsnanocat/surge2egern';
import { build } from '../src/bin/builder';
import { ArgumentsBuilder } from '../src/core';

jest.mock('@nsnanocat/surge2egern');

const MockConverter = Surge2Egern as jest.MockedClass<typeof Surge2Egern>;
let directory: string;

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'arguments-builder-'));
  jest.clearAllMocks();
});

afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

it('propagates type generation and file write failures', async () => {
  jest.spyOn(ArgumentsBuilder.prototype, 'buildDtsArguments').mockImplementationOnce(() => {
    throw new Error('type generation');
  });
  await expect(
    build([{ args: [], output: { dts: { path: path.join(directory, 'settings.d.ts') } } }], 'dts', directory),
  ).rejects.toThrow('type generation');
  const file = path.join(directory, 'file');
  fs.writeFileSync(file, 'not a directory');
  await expect(
    build([{ args: [], output: { dts: { path: path.join(file, 'settings.d.ts') } } }], 'dts', directory),
  ).rejects.toThrow();
});

it.each(['success', 'conversion failure', 'write failure'])('releases the converter after %s', async (outcome) => {
  const template = path.join(directory, 'surge.handlebars');
  fs.writeFileSync(template, '#!name=Test');
  const converter = {
    transformModule:
      outcome === 'conversion failure'
        ? jest.fn().mockRejectedValue(new Error('conversion failed'))
        : jest.fn().mockResolvedValue('name: Test'),
    destroy: jest.fn().mockResolvedValue(undefined),
  };
  MockConverter.mockImplementationOnce(() => converter as unknown as Surge2Egern);
  const outputPath = path.join(directory, 'egern.yaml');
  if (outcome === 'write failure') {
    fs.mkdirSync(outputPath);
  }
  const task = build(
    [
      {
        args: [],
        output: {
          surge: {
            template,
            path: path.join(directory, 'surge.sgmodule'),
            transformEgern: { path: outputPath },
          },
        },
      },
    ],
    'surge',
    directory,
  );
  switch (outcome) {
    case 'success':
      await task;
      expect(fs.readFileSync(outputPath, 'utf8')).toBe('name: Test');
      break;
    default:
      await expect(task).rejects.toThrow();
      break;
  }
  expect(converter.destroy).toHaveBeenCalledTimes(1);
});

it('returns nonzero from the built CLI for invalid types, write and Chrome failures', () => {
  const cli = path.resolve(__dirname, '../dist/lib/bin.js');
  const config = path.join(directory, 'config.cjs');
  const blocker = path.join(directory, 'blocker');
  fs.writeFileSync(blocker, 'not a directory');
  const cases = [
    {
      command: 'dts',
      config: { args: [{ key: 'Invalid', type: 'invalid' }], output: { dts: { path: 'types.d.ts' } } },
    },
    {
      command: 'dts',
      config: { args: [{ key: 'Invalid-Key', type: 'string' }], output: { dts: { path: 'types.d.ts' } } },
    },
    { command: 'dts', config: { args: [], output: { dts: { path: path.join(blocker, 'settings.d.ts') } } } },
    {
      command: 'surge',
      config: {
        args: [],
        output: {
          surge: {
            template: 'surge.handlebars',
            path: path.join(directory, 'surge.sgmodule'),
            transformEgern: { path: path.join(directory, 'egern.yaml') },
          },
        },
      },
    },
  ];
  fs.writeFileSync(path.join(directory, 'surge.handlebars'), '#!name=Test');
  for (const item of cases) {
    fs.writeFileSync(config, `module.exports = ${JSON.stringify(item.config)}`);
    const result = spawnSync(process.execPath, [cli, item.command, '-c', config], {
      cwd: directory,
      encoding: 'utf8',
      timeout: 15000,
      env: { ...process.env, PUPPETEER_EXECUTABLE_PATH: path.join(directory, 'missing-chrome') },
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
  }
  fs.writeFileSync(config, "module.exports = { args: [], output:{dts:{path:'src/settings.d.ts'}} }");
  const success = spawnSync(process.execPath, [cli, 'dts', '-c', config], { cwd: directory, encoding: 'utf8' });
  expect(success.status).toBe(0);
  expect(fs.existsSync(path.join(directory, 'src/settings.d.ts'))).toBe(true);
});

it('returns nonzero and releases the browser when CLI conversion fails', () => {
  const preload = path.join(directory, 'converter.cjs');
  const config = path.join(directory, 'config.cjs');
  const marker = path.join(directory, 'closed');
  fs.writeFileSync(
    preload,
    `
    const Module = require('node:module');
    const load = Module._load;
    Module._load = function(name, ...args) {
      if (name === '@nsnanocat/surge2egern') return { Surge2Egern: class {
        async transformModule() { throw new Error('conversion failed'); }
        async destroy() { require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'closed'); }
      } };
      return load.call(this, name, ...args);
    };
  `,
  );
  fs.writeFileSync(path.join(directory, 'surge.handlebars'), '#!name=Test');
  fs.writeFileSync(
    config,
    `module.exports = ${JSON.stringify({
      args: [],
      output: {
        surge: {
          template: 'surge.handlebars',
          path: path.join(directory, 'surge.sgmodule'),
          transformEgern: { path: 'egern.yaml' },
        },
      },
    })}`,
  );
  const result = spawnSync(
    process.execPath,
    ['--require', preload, path.resolve(__dirname, '../dist/lib/bin.js'), 'surge', '-c', config],
    {
      cwd: directory,
      encoding: 'utf8',
      timeout: 15000,
    },
  );
  expect(result.status).toBe(1);
  expect(fs.existsSync(marker)).toBe(true);
});

it('generates identical independent app files from a clean directory without loading the converter', () => {
  const cli = path.resolve(__dirname, '../dist/lib/bin.js');
  const scope = '@DualSubs.API.Settings';
  const panes = ['Translate', 'External'].map((name, i) => ({
    app: {
      id: `DualSubs.API.${name}`,
      keys: [scope],
      descs_html: ['API'],
      resetPaths: [scope + (i ? '.URL' : '.DeepLX')],
    },
    path: `${name}.json`,
    scope,
  }));
  const args = panes.map((_, i) => ({
    key: i ? 'URL' : 'DeepLX.Endpoint',
    type: 'string',
    name: 'URL',
    defaultValue: '',
    exclude: [`preferences:${panes[1 - i].app.id}`],
  }));
  const config = path.join(directory, 'config.cjs');
  const output = { preferencePanes: panes, boxjs: { path: 'boxjs.json', scope } };
  const save = () => fs.writeFileSync(config, `module.exports = ${JSON.stringify({ args, output })}`);
  const run = (cmd: string) =>
    spawnSync(process.execPath, [cli, cmd, '-c', config], {
      cwd: directory,
      encoding: 'utf8',
      env: { ...process.env, PUPPETEER_EXECUTABLE_PATH: 'missing' },
    });
  save();
  expect(run('preferences').status).toBe(0);
  expect(fs.readdirSync(directory).sort()).toEqual(['External.json', 'Translate.json', 'config.cjs']);
  const standalone = panes.map(({ path: file, app }, i) => {
    const dest = path.join(directory, file);
    const body = fs.readFileSync(dest, 'utf8');
    expect(JSON.parse(body)).toEqual({
      ...app,
      settings: [{ id: scope + (i ? '.URL' : '.DeepLX.Endpoint'), type: 'text', name: 'URL', val: '' }],
    });
    fs.unlinkSync(dest);
    return body;
  });
  expect(run('build').status).toBe(0);
  expect(panes.map((p) => fs.readFileSync(path.join(directory, p.path), 'utf8'))).toEqual(standalone);
  expect(JSON.parse(fs.readFileSync(path.join(directory, 'boxjs.json'), 'utf8'))).toHaveLength(2);
  output.boxjs.path = './Translate.json';
  save();
  expect(run('build').status).toBe(1);
  expect(fs.readFileSync(path.join(directory, 'Translate.json'), 'utf8')).toBe(standalone[0]);
});

it('preflights named exclusions, scopes, reset boundaries and paths across products', async () => {
  const scope = '@DualSubs.API.Settings';
  const pane = { path: 'one.json', scope, app: { id: 'Translate', resetPaths: [`${scope}.GoogleCloud`] } };
  const field = { key: 'GoogleCloud.Auth', name: 'Key', type: 'string' as const };
  const product = { args: [field], output: { preferencePanes: [pane] } };
  await expect(build([product, product], 'build', directory)).rejects.toThrow(/one.json/);
  await expect(
    build([{ ...product, args: [{ ...field, exclude: ['preferences:bad'] }] }], 'build', directory),
  ).rejects.toThrow(/bad/);
  await expect(build([{ ...product, args: [{ ...field, key: 'URL' }] }], 'build', directory)).rejects.toThrow(/reset/);
  await expect(
    build(
      [
        {
          ...product,
          output: {
            preferencePanes: [
              pane,
              { ...pane, path: 'two.json', app: { id: 'External', resetPaths: [`${scope}.GoogleCloud.Auth`] } },
            ],
          },
        },
      ],
      'build',
      directory,
    ),
  ).rejects.toThrow(/overlaps/);
  expect(fs.readdirSync(directory)).toEqual([]);
});

it('requires a channel and rejects legacy keys before generating any files', () => {
  const cli = path.resolve(__dirname, '../dist/lib/bin.js');
  const config = path.join(directory, 'arguments-builder.config.cjs');
  fs.writeFileSync(config, "module.exports={args:[],output:{dts:{path:'wrong.d.ts'}}}");
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [cli, 'build', ...args], { cwd: directory, encoding: 'utf8' });
  expect(run().status).toBe(1);
  expect(run('-c', 'missing.ts').status).toBe(1);
  for (const output of [
    { boxjsSettings: { path: 'old.json' } },
    { surge: { path: 'old', transformEgern: { enable: true, path: 'old.yaml' } } },
  ]) {
    fs.writeFileSync(config, `module.exports=${JSON.stringify({ args: [], output })}`);
    expect(run('-c', config).status).toBe(1);
  }
  expect(fs.readdirSync(directory)).toEqual([path.basename(config)]);
});
