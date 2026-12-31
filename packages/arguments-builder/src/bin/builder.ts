import fs from 'node:fs';
import path from 'node:path';
import { logger } from '@nsnanocat/utils';
import { ArgumentsBuilder } from '../core';
import type { ArgumentsBuilderConfig } from './config';
import { handlebars } from './handlebars';
import { safeWriteFile } from './utils';

export const commands = {
  build: 'Generate all declared outputs',
  preferences: 'Generate only PreferencePanes JSON',
  boxjs: 'Generate BoxJs settings',
  dts: 'Generate TypeScript settings',
  surge: 'Generate Surge and configured Egern modules',
  loon: 'Generate Loon plugins',
};

/** Validate and render every selected file before launching Chrome or writing to disk. */
export async function build(products: ArgumentsBuilderConfig[], command: keyof typeof commands, dir: string) {
  const files = new Map<string, string>();
  const conversions = new Map<string, string>();
  const paths = new Set<string>();
  const allPanes = products.flatMap(({ output }) => output.preferencePanes ?? []);
  const resets = new Map<string, string>();
  const selected = (target: keyof typeof commands) => command === 'build' || command === target;
  const render = (template: string, data: object) =>
    handlebars.compile(fs.readFileSync(path.resolve(dir, template), 'utf8'))(data);

  for (const { args, output } of products) {
    const builder = new ArgumentsBuilder({ args });
    const { surge, loon, boxjs, dts, preferencePanes: panes = [], customItems = [] } = output;
    for (const item of [surge, surge?.transformEgern, loon, boxjs, dts, ...panes, ...customItems]) {
      if (!item) {
        continue;
      }
      const file = path.resolve(item.path);
      if (paths.has(file)) {
        throw new Error(`Conflicting output: ${file}`);
      }
      paths.add(file);
    }
    const targets = new Set<string>();
    for (const { app } of panes) {
      if (app) {
        const target = `preferences:${app.id}`;
        if (targets.has(target)) {
          throw new Error(`Duplicate preference pane: ${app.id}`);
        }
        targets.add(target);
      }
    }
    for (const arg of args) {
      for (const exclude of arg.exclude ?? []) {
        if (exclude.startsWith('preferences:') && !targets.has(exclude)) {
          throw new Error(`${arg.key}: unknown pane ${exclude}`);
        }
      }
    }
    if (selected('preferences')) {
      for (const pane of panes) {
        if (allPanes.some((other) => other !== pane && other.scope === pane.scope) && !pane.app?.resetPaths) {
          throw new Error(`${pane.path}: shared scope requires resetPaths`);
        }
        for (const root of pane.app?.resetPaths ?? []) {
          for (const [other, owner] of resets) {
            if (root === other || root.startsWith(`${other}.`) || other.startsWith(`${root}.`)) {
              throw new Error(`${pane.path}: reset path ${root} overlaps ${owner}`);
            }
          }
          resets.set(root, pane.path);
        }
        files.set(pane.path, JSON.stringify(builder.buildPreferencePane(pane)));
      }
    }
    if (selected('boxjs') && boxjs) {
      files.set(boxjs.path, JSON.stringify(builder.buildBoxJsSettings(boxjs.scope)));
    }
    if (selected('dts') && dts) {
      files.set(dts.path, builder.buildDtsArguments({ isExported: dts.isExported ?? !dts.path.endsWith('.d.ts') }));
    }
    if (selected('surge') && surge) {
      const { argumentsText, argumentsDescription, scriptParams } = builder.buildSurgeArguments();
      const result = render(surge.template ?? 'template/surge.handlebars', {
        arguments: argumentsText,
        argumentsDesc: argumentsDescription.replace(/\n/g, '\\n'),
        scriptParams,
      });
      files.set(surge.path, result);
      if (surge.transformEgern) {
        conversions.set(surge.transformEgern.path, result);
      }
    }
    if (selected('loon') && loon) {
      const { argumentsText, scriptParams } = builder.buildLoonArguments();
      files.set(
        loon.path,
        render(loon.template ?? 'template/loon.handlebars', { arguments: argumentsText, scriptParams }),
      );
    }
    if (command === 'build') {
      for (const item of customItems) {
        files.set(item.path, render(item.template, {}));
      }
    }
  }
  if (!files.size) {
    throw new Error(`No outputs declared for ${command}`);
  }
  if (conversions.size) {
    const { Surge2Egern } = await import('@nsnanocat/surge2egern');
    const converter = new Surge2Egern();
    try {
      for (const [file, source] of conversions) {
        const yaml = await converter.transformModule(source).catch((cause: Error) => {
          throw new Error(`Failed to generate Egern module ${file}: ${cause.message}`, { cause });
        });
        if (!yaml.trim()) {
          throw new Error(`Empty Egern module: ${file}`);
        }
        files.set(file, yaml);
      }
    } finally {
      await converter.destroy();
    }
  }
  for (const [file, content] of files) {
    await safeWriteFile(file, content);
    logger.success(`Generated ${file}`);
  }
}
