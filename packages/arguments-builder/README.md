# @nsnanocat/arguments-builder

一份渠道配置可以同时生成 Surge、Loon、Egern、自定义订阅、BoxJs、PreferencePanes 和 TypeScript 声明。每个产品只维护一个有序的 `args` 数组。构建器先按目标排除字段，再检查剩余字段的键、选项和默认值。

```bash
npm install --save-dev --save-exact @nsnanocat/arguments-builder@2.0.1
```

## 单面板与同键字段

将以下示例保存为 `arguments-builder.dev.config.ts`。两个 `Types` 分别给模块与网页使用。网页允许保存 `External`，所以选项更全的定义也负责类型生成。

```ts
import { defineConfig, type ArgumentItem } from '@nsnanocat/arguments-builder';

const types: ArgumentItem = {
  key: 'Types', type: 'array', name: '字幕类型',
  defaultValue: ['Translate'],
  options: [{ key: 'Translate', label: '翻译' }],
};

export default defineConfig({
  args: [
    { ...types, exclude: ['preferences', 'dts'] },
    {
      ...types, name: '可选字幕来源', description: '可多选',
      options: [{ key: 'Translate', label: '翻译字幕' }, { key: 'External', label: '外挂字幕' }],
      exclude: ['surge', 'loon', 'boxjs'],
    },
    { key: 'Storage', type: 'string', defaultValue: 'PersistentStore', exclude: ['boxjs', 'preferences'] },
  ],
  output: {
    boxjs: { path: 'dist/settings.json', scope: '@DualSubs.YouTube.Settings' },
    dts: { path: 'src/types.d.ts', isExported: true },
    preferencePanes: [{
      path: 'dist/DualSubs.YouTube.dev.PreferencePanes.json',
      scope: '@DualSubs.YouTube.Settings',
      app: { id: 'DualSubs.YouTube', name: 'YouTube', keys: ['@DualSubs.YouTube.Settings'] },
    }],
  },
});
```

```bash
npx arguments-builder build -c arguments-builder.dev.config.ts
npx arguments-builder preferences -c arguments-builder.dev.config.ts
```

`build` 只生成配置中声明的文件。`preferences` 只生成面板，无需预先构建模块，也不会启动浏览器。`boxjs`、`dts`、`surge` 和 `loon` 可单独执行。所有命令都要指定 `-c` 或 `--config`。输出路径相对工作目录，模板相对配置文件。

## 多面板与共享存储

同一产品可声明多个面板。用 `preferences:<app.id>` 排除具体面板，用 `preferences` 排除全部面板。共享 `scope` 时，每个面板都要列出只覆盖自身设置的 `resetPaths`。不同面板的重置路径不能相交。

```ts
import { defineConfig } from '@nsnanocat/arguments-builder';

const scope = '@DualSubs.API.Settings';
export default defineConfig({
  args: [
    { key: 'DeepL.Auth', name: '翻译密钥', type: 'string', defaultValue: '', exclude: ['preferences:External'] },
    { key: 'URL', name: '字幕地址', type: 'string', defaultValue: '', exclude: ['preferences:Translate'] },
  ],
  output: {
    preferencePanes: [
      { path: 'dist/Translate.json', scope, app: { id: 'Translate', resetPaths: [scope + '.DeepL'] } },
      { path: 'dist/External.json', scope, app: { id: 'External', resetPaths: [scope + '.URL'] } },
    ],
  },
});
```

`scope` 与字段键拼成存储 ID，`Languages[0]` 等数组索引保持原样。`app` 提供标识、名称、图标、说明、`keys`、`repo` 及可选的 `cachePath` 和 `resetPaths`。省略 `app` 会直接输出字段数组。`path` 和 `scope` 仅在构建时使用。

## 输出与字段

| 配置 | 用法 |
| --- | --- |
| `output.surge` | 指定 `path` 和可选的 `template`。增加 `transformEgern: { path: 'dist/module.yaml' }` 后同时生成 Egern，需要 Chrome 和转换服务 |
| `output.loon` | 指定 `path` 和可选的 `template`。Surge 与 Loon 的默认模板分别为 `template/surge.handlebars` 和 `template/loon.handlebars` |
| `output.customItems` | 每项提供 `path` 和 `template`，随 `build` 渲染 Handlebars 模板 |
| `output.boxjs` | 指定 `path` 和可选的 `scope`，输出设置数组 |
| `output.preferencePanes` | 每项提供 `path`、`scope` 和可选的 `app` |
| `output.dts` | 指定 `path`。写入 `.d.ts` 时显式设置 `isExported: true` 可导出 `Settings` |

`ArgumentItem` 必填 `key` 和 `type`，类型可为 `string`、`number`、`boolean` 或 `array`。面板还需要 `name`。`description` 和 `placeholder` 提供提示。`options` 的每一项需要唯一的字符串 `key`，可选 `label`。`defaultValue` 应符合字段类型和候选值。数字输入允许数字文本，空串可表示未设置。`boxJsType` 可指定控件。

网页只跳转时，在同一数组紧邻放置两个同键字段。给存储数组加 `exclude: ['preferences']`。给网页字段指定 `preferenceUrl: 'bilibili://main/regionv2'` 并排除 `surge`、`loon`、`boxjs` 和 `dts`。网页 URL 控件只输出 `id`、`name`、`type`、`val` 与可选的 `desc`。业务类型仍为页面 ID 数组。

## 从 1.x 迁移

1. 将包名改为 `@nsnanocat/arguments-builder`，用包管理器重新生成锁文件。删除旧版参数转换和独立的面板后处理脚本。
2. 明确区分 `release` 和 `dev`。每份配置导出 `defineConfig({ args, output })`。多个产品一起构建时，传入产品数组，各产品的输出路径必须唯一。
3. 将 `output.boxjsSettings` 改为 `output.boxjs`。为每个目标声明文件路径。删除 `transformEgern.enable`，无需转换时省略整个 `transformEgern`。
4. 在 `full` 中为 BoxJs 和类型提供完整字段，`rewrite` 只声明重写订阅。为同键定义明确设置 `exclude`。所有可保存值都要由唯一有效的类型定义覆盖。
5. CI 的脚本任务运行 `preferences` 后再打包响应脚本。模块任务运行同一渠道的 `build`。配置无效、写入失败或转换失败都会返回非零退出码。

## Node API

```ts
import { ArgumentsBuilder } from '@nsnanocat/arguments-builder';
import config from './arguments-builder.dev.config.ts';

const builder = new ArgumentsBuilder({ args: config.args });
const pane = builder.buildPreferencePane(config.output.preferencePanes[0]);
const settings = builder.buildBoxJsSettings(config.output.boxjs.scope);
const types = builder.buildDtsArguments({ isExported: true });
```

`buildSurgeArguments()` 和 `buildLoonArguments()` 返回模板所需的参数与脚本占位符。版本记录见 [CHANGELOG](./CHANGELOG.md)。
