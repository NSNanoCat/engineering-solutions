#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { commander, logger } from '@nsnanocat/utils';
import { build, commands } from './builder';
import { loadConfig } from './config';

const { program } = commander;

const packageJsonPath = path.resolve(process.cwd(), 'package.json');
if (fs.existsSync(packageJsonPath)) {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
  if (!process.env.BUILD_VERSION) {
    process.env.BUILD_VERSION = packageJson.version;
  }
  process.env.PACKAGE_JSON_DATA = JSON.stringify(packageJson);
}

program.version(process.env.VERSION || '0.0.0');

for (const command of Object.keys(commands) as (keyof typeof commands)[]) {
  program
    .command(command)
    .description(commands[command])
    .requiredOption('-c, --config <file>', 'Path to the channel configuration')
    .action(async ({ config }) => {
      const products = await loadConfig(config);
      await build(products, command, path.dirname(path.resolve(config)));
    });
}

program.parseAsync(process.argv).catch((error) => {
  logger.error(error);
  process.exitCode = 1;
});
