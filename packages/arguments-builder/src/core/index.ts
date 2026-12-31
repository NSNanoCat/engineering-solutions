import { Project, SyntaxKind } from 'ts-morph';

import type { InterfaceDeclaration, TypeLiteralNode } from 'ts-morph';
import type { ArgumentItem, ArgumentType, ArgumentsBuilderOptions, BoxJsType, LoonType, PreferencePane } from './types';

export class ArgumentsBuilder {
  constructor(private readonly options: ArgumentsBuilderOptions) {}

  public buildBoxJsSettings(scope = '') {
    return this.getArgumentByScope('boxjs').map((arg) => this.setting(arg, scope));
  }

  private setting(arg: ArgumentItem, scope: string) {
    const type: BoxJsType =
      arg.boxJsType ??
      (arg.options ? (arg.type === 'array' ? 'checkboxes' : 'selects') : arg.type === 'boolean' ? 'boolean' : 'text');
    return {
      id: scope ? `${scope}.${arg.key}` : arg.key,
      name: arg.name,
      type,
      val: arg.defaultValue,
      items: arg.options,
      desc: arg.description,
      placeholder: arg.placeholder,
    };
  }

  /** Render one panel without writing files or changing the shared argument records. */
  public buildPreferencePane({ app, scope, path }: PreferencePane) {
    const settings = this.getArgumentByScope('preferences', app?.id).map((arg) => {
      const field = this.setting(arg, scope);
      if (!arg.name) {
        throw new Error(`${path}: missing name for ${field.id}`);
      }
      if (arg.preferenceUrl) {
        return { id: field.id, name: arg.name, type: 'url' as const, val: arg.preferenceUrl, desc: arg.description };
      }
      if (!['text', 'textarea', 'boolean', 'number', 'selects', 'checkboxes'].includes(field.type)) {
        throw new Error(`${path}: unsupported control ${field.type} for ${field.id}`);
      }
      if (['selects', 'checkboxes'].includes(field.type) && !field.items?.length) {
        throw new Error(`${path}: missing options for ${field.id}`);
      }
      if (field.type === 'selects' && field.val === undefined) {
        throw new Error(`${path}: missing default for ${field.id}`);
      }
      return { ...field, items: field.items?.map(({ key, label }) => ({ key, label: label ?? key })) };
    });
    if (!settings.length) {
      throw new Error(`${path}: empty preference pane`);
    }
    if (
      app?.cachePath &&
      (!app.cachePath.startsWith(`${scope.split('.')[0]}.`) || !/^@[^.]+\.[\w-]+\.Caches$/.test(app.cachePath))
    ) {
      throw new Error(`${path}: invalid cachePath ${app.cachePath}`);
    }
    if (app?.resetPaths) {
      const covers = (root: string, id: string) => id === root || id.startsWith(`${root}.`);
      for (const root of app.resetPaths) {
        if (!root.startsWith(`${scope}.`) || !settings.some(({ id }) => covers(root, id))) {
          throw new Error(`${path}: unrelated reset path ${root}`);
        }
      }
      for (const { id } of settings) {
        if (!app.resetPaths.some((root) => covers(root, id))) {
          throw new Error(`${path}: resetPaths do not cover ${id}`);
        }
      }
    }
    return app ? { ...app, settings } : settings;
  }

  public buildSurgeArguments() {
    const args = this.getArgumentByScope('surge');
    const argumentsText = args.map((arg) => `${arg.key}:${this.getDefaultValue(arg.defaultValue)}`).join(',');

    const argumentsDescription = args
      .map((arg) => {
        let result = arg.key;
        if (arg.name) {
          result += `: ${arg.name}`;
        }
        if (arg.options?.length) {
          result += '\n';
          result += arg.options
            .map((option, index, array) => {
              const prefix = index === array.length - 1 ? '└' : '├';
              return `    ${prefix} ${option.key}: ${option.label ?? option.key}`;
            })
            .join('\n');
        }
        if (arg.description) {
          result += `\n${arg.description}`;
        }
        result += '\n';
        return result;
      })
      .join('\n');

    const scriptParams = args.map((item) => `${item.key}="{{{${item.key}}}}"`).join('&');

    return {
      argumentsText,
      argumentsDescription,
      scriptParams,
    };
  }

  public buildLoonArguments() {
    const args = this.getArgumentByScope('loon');
    const argumentsText = args
      .map((arg) => {
        let result = arg.key;
        let type: LoonType = 'input';
        if (arg.type === 'boolean') {
          type = 'switch';
        } else if (arg.options && arg.type !== 'array') {
          // 只有在有选项且不是数组类型时才使用 select
          type = 'select';
        }
        result += ` = ${type}`;
        result += `,${this.getDefaultValue(arg.defaultValue)}`;
        if (arg.options && type === 'select') {
          result += ',';
          result += arg.options
            .filter((item) => item.key !== arg.defaultValue)
            .map((option) => `${this.getDefaultValue(option.key)}`)
            .join(',');
        }
        if (arg.name) {
          result += `,tag=${arg.name}`;
        }
        if (arg.description) {
          result += `,desc=${arg.description}`;
        }
        return result;
      })
      .join('\n');

    const scriptParams = `[${args.map((item) => `{${item.key}}`).join(',')}]`;
    return {
      argumentsText,
      scriptParams,
    };
  }

  public buildDtsArguments({ isExported = true } = {}) {
    const project = new Project({
      useInMemoryFileSystem: true,
    });
    const sourceFile = project.createSourceFile('settings.ts', '');
    const settingsInterface = sourceFile.addInterface({
      name: 'Settings',
      isExported,
    });
    const args = this.getArgumentByScope('dts');

    function getTypeFromArgumentType(type: ArgumentType, options?: ArgumentItem['options']): string {
      if (options && options.length > 0) {
        const optionType = options
          .map((opt) => `'${opt.key.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`)
          .join(' | ');
        return type === 'array' ? `(${optionType})[]` : optionType;
      }
      switch (type) {
        case 'string':
          return 'string';
        case 'number':
          return 'number';
        case 'boolean':
          return 'boolean';
        case 'array':
          return 'any[]';
        default:
          return 'any';
      }
    }

    function addNestedProperty(
      parentNode: InterfaceDeclaration | TypeLiteralNode,
      keys: string[],
      arg: ArgumentItem,
      depth = 0,
      inArray = false,
    ): void {
      const key = keys[depth];
      let arrayDepth = 0;
      while (/^\d+$/.test(keys[depth + arrayDepth + 1] ?? '')) {
        arrayDepth++;
      }
      const nextDepth = depth + arrayDepth + 1;
      const existing = parentNode.getProperty(key);

      if (nextDepth === keys.length) {
        // 最后一个 key，直接添加属性
        let type = getTypeFromArgumentType(arg.type, arg.options);
        if (arg.type === 'number' && !arg.options && typeof arg.defaultValue === 'string') {
          type += arg.defaultValue === '' ? " | ''" : ' | `${number}`';
        }
        if ((arrayDepth || inArray) && existing) {
          let element = existing.getTypeNodeOrThrow();
          for (let index = 0; index < arrayDepth; index++) {
            element = element.asKindOrThrow(SyntaxKind.ArrayType).getElementTypeNode();
            if (element.getKind() === SyntaxKind.ParenthesizedType) {
              element = element.asKindOrThrow(SyntaxKind.ParenthesizedType).getTypeNode();
            }
          }
          type = `${element.getText()} | ${type}`;
        }
        for (let index = 0; index < arrayDepth; index++) {
          type = `(${type})[]`;
        }
        const property =
          existing ??
          parentNode.addProperty({
            name: key,
            type,
            hasQuestionToken: true,
          });
        property.setType(type);

        // 构建 TSDoc 注释
        let comment = '';
        if (arg.name) {
          comment += `${arg.name}\n`;
        }
        if (arg.description) {
          comment += `\n${arg.description}\n`;
        }
        if (arg.options && arg.options.length > 0) {
          comment += '\n@remarks\n\nPossible values:\n';
          arg.options.forEach((opt) => {
            comment += `- \`'${opt.key}'\`${opt.label ? ` - ${opt.label}` : ''}\n`;
          });
        }
        if (arg.defaultValue !== undefined) {
          comment += `\n@defaultValue ${JSON.stringify(arg.defaultValue)}`;
        }
        if (comment) {
          property.addJsDoc(comment.trim());
        }

        return;
      }

      const childNode =
        existing ??
        parentNode.addProperty({
          name: key,
          type: `{}${'[]'.repeat(arrayDepth)}`,
          hasQuestionToken: true,
        });
      let typeNode = childNode.getTypeNodeOrThrow();
      for (let index = 0; index < arrayDepth; index++) {
        typeNode = typeNode.asKindOrThrow(SyntaxKind.ArrayType).getElementTypeNode();
      }
      if (typeNode.getKind() !== SyntaxKind.TypeLiteral) {
        childNode.setType(`{}${'[]'.repeat(arrayDepth)}`);
        typeNode = childNode.getTypeNodeOrThrow();
        for (let index = 0; index < arrayDepth; index++) {
          typeNode = typeNode.asKindOrThrow(SyntaxKind.ArrayType).getElementTypeNode();
        }
      }
      addNestedProperty(
        typeNode.asKindOrThrow(SyntaxKind.TypeLiteral),
        keys,
        arg,
        nextDepth,
        inArray || arrayDepth > 0,
      );
    }

    args.forEach((arg) => {
      const keys = arg.key.replace(/\[(\d+)\]/g, '.$1').split('.');
      addNestedProperty(settingsInterface, keys, arg);
    });

    return sourceFile.getFullText();
  }

  private getDefaultValue(defaultValue: unknown) {
    switch (typeof defaultValue) {
      case 'string':
        return `"${defaultValue}"`;
      case 'number':
      case 'boolean':
        return defaultValue;
      case 'object':
        if (Array.isArray(defaultValue) && defaultValue.length > 0) {
          return `"${defaultValue.join(',')}"`;
        }
        return '""';
      default:
        return '""';
    }
  }

  private getArgumentByScope(scope: NonNullable<ArgumentItem['exclude']>[number], paneId?: string) {
    const target = paneId ? (`preferences:${paneId}` as const) : scope;
    const seen = new Set<string>();
    const parents = new Set<string>();
    return this.options.args.filter((arg) => {
      if (arg.exclude?.includes(scope) || arg.exclude?.includes(target)) {
        return false;
      }
      const key = arg.key.replace(/\[(\d+)\]/g, '.$1');
      if (seen.has(key)) {
        throw new Error(`${target}: duplicate field ${arg.key}`);
      }
      const segments = key.split('.');
      for (let i = 1; i < segments.length; i++) {
        const parent = segments.slice(0, i).join('.');
        if (seen.has(parent)) {
          throw new Error(`${target}: ${arg.key} overlaps ${parent}`);
        }
        parents.add(parent);
      }
      if (parents.has(key)) {
        throw new Error(`${target}: overlapping field ${arg.key}`);
      }
      seen.add(key);
      if (arg.preferenceUrl) {
        if (scope !== 'preferences') {
          throw new Error(`${target}: URL field ${arg.key} must be excluded`);
        }
        return true;
      }
      const value = arg.defaultValue;
      if (value !== undefined) {
        const actual = Array.isArray(value) ? 'array' : typeof value;
        const numericText =
          arg.type === 'number' &&
          typeof value === 'string' &&
          (value === '' || (value.trim() !== '' && Number.isFinite(Number(value))));
        if (actual !== arg.type && !numericText) {
          throw new Error(`${target}: invalid default for ${arg.key}`);
        }
      }
      if (arg.options) {
        const choices = new Set(arg.options.map((option) => option.key));
        if (!choices.size || choices.size !== arg.options.length) {
          throw new Error(`${target}: invalid options for ${arg.key}`);
        }
        if (arg.defaultValue !== undefined) {
          const values = Array.isArray(arg.defaultValue) ? arg.defaultValue : [arg.defaultValue];
          if (new Set(values).size !== values.length || values.some((value) => !choices.has(value))) {
            throw new Error(`${target}: invalid default for ${arg.key}`);
          }
        }
      }
      return true;
    });
  }
}
