# Changelog

本文件记录 `@nsnanocat/arguments-builder` 的重要变化。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本遵循[语义化版本](https://semver.org/lang/zh-CN/)。旧作用域的版本保留在[历史记录](./CHANGELOG-iringo.md)。

## [Unreleased]

## [2.0.1] - 2026-12-31

### Fixed

- 拒绝同一输出中的父子字段覆盖、类型错误的默认值和缺少候选项的选择控件，错误信息包含字段或路径。
- 为数字输入保留空串与数字文本类型，避免把未填写的 Messages 参数当作零。生成类型时转义选项值里的引号与反斜杠。
- 更正随包发布的配置示例，补充单面板、多面板、URL 跳转与 1.x 迁移说明。发布流程按精确版本提取正文。

## [2.0.0] - 2026-12-31

### Added

- 新增 `output.preferencePanes`、`buildPreferencePane` 和独立的 `preferences` 命令。支持独立文件、共享存储、按路径重置和只供网页使用的跳转控件。
- 同一渠道可声明多个产品。每个产品的 `args` 以 `exclude` 区分同键字段的文案、选项、默认值与输出目标。

### Changed

- **破坏性变更**。所有命令必须用 `-c` 指定配置。`build` 仅生成已声明的目标，各目标必须声明路径。BoxJs 配置改为 `output.boxjs`。
- 按目标筛选后检查重复字段、默认值、重置范围和路径冲突。Egern 转换失败会报告具体文件并终止构建。

### Removed

- 移除 `output.boxjsSettings`、`transformEgern.enable` 和隐式配置查找。旧配置需按 [README](./README.md) 直接迁移。

## [1.8.7] - 2026-10-10

### Changed

- 改用 GitHub Actions 的 OIDC 身份向 npm 发布。更新 `@nsnanocat/utils` 至 1.0.4，`@nsnanocat/surge2egern` 至 1.2.2。

## [1.8.6] - 2026-10-10

### Changed

- 公共包迁移至 `@nsnanocat` 作用域。更新 `@nsnanocat/utils` 至 1.0.3，`@nsnanocat/surge2egern` 至 1.2.1。

### Fixed

- 修正数字索引与嵌套数组的类型声明。配置或转换失败时 CLI 返回非零退出码，浏览器初始化或转换失败后释放 Chrome。

[Unreleased]: https://github.com/NSNanoCat/engineering-solutions/compare/@nsnanocat/arguments-builder@2.0.1...dev
[2.0.1]: https://github.com/NSNanoCat/engineering-solutions/compare/@nsnanocat/arguments-builder@2.0.0...@nsnanocat/arguments-builder@2.0.1
[2.0.0]: https://github.com/NSNanoCat/engineering-solutions/compare/@nsnanocat/arguments-builder@1.8.7...@nsnanocat/arguments-builder@2.0.0
[1.8.7]: https://github.com/NSNanoCat/engineering-solutions/compare/@nsnanocat/arguments-builder@1.8.6...@nsnanocat/arguments-builder@1.8.7
[1.8.6]: https://github.com/NSNanoCat/engineering-solutions/releases/tag/@nsnanocat/arguments-builder@1.8.6
