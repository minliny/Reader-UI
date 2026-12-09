# Reader-UI

本仓保存 JSON 契约快照、漫画共享 DTO/样本、字体与设计工具；没有可运行应用或独立构建产物。实际产品
UI 在 `Reader-for-HarmonyOS`，业务协议在 `Reader-Core`。
本仓的 `design/harmonyos-ui-redesign/` 存放“墨纸青松 2.0”UI 设计参考指导稿，仅作设计参考，非状态文档。

三份契约当前声明 Core command 78、Host request 58、UI event 300；数量由 `tools/validate.py` 校验。Core 的严格
drift 门禁会把直接 UI 命令、显式映射和 Core/Host 内部编排分别分类，任何新增且未分类的方法都会
阻断开发门禁。该快照仍不能单独证明产品实现或发布就绪。不要在本仓新增状态文档；统一结论见
[`../README.md`](../README.md) 与 [`../docs/audits/WORKSPACE_AUDIT.md`](../docs/audits/WORKSPACE_AUDIT.md)。

本地入口默认只列 `NOT_RUN`。执行前逐项说明具体风险及必要性，选择需要的检查：

```text
python scripts/check-assets.py --checks schemas --rationale '<所选 Schema 的具体必要性>'
python scripts/check-assets.py --checks fonts --rationale '<所选字体/许可的具体必要性>'
python tools/validate.py --checks contracts --rationale '<所选枚举及数量的具体必要性>'
python tools/validate.py --checks colors --rationale '<主题颜色范围的具体必要性>'
python tools/validate.py --checks plugin-entries --rationale '<插件清单入口的具体必要性>'
```

Schema 有效性与合同枚举检查分开，避免同轮重复；原 `validate_contract` 的 Schema 检查源码保留，可显式附加 `--schema-check`。仅所选 Schema 检查需 jsonschema，字体检查需 fontTools；完整资产组合 `--checks all` 还需用户明确要求、`--full-suite-requested` 和逐项依据。

GitHub `UI CI / ui-source-gate` 仅 `workflow_dispatch`，按具名 `checks` 选择单项并要求 `rationale`；push/PR 不自动运行。`full` 还需 `full_suite_requested=true`，未选检查为 `NOT_RUN`；已选缺工具或失败仍失败。工作流配置修改不等于已修改远端分支保护，也不代表 CI 已运行。

`figma-auto-layout` 插件保留 `code.ts` 源码。对应源/生成器变更时才显式安装锁定依赖、运行 `npm run build:plugins`，再按必要性调用 `npm run check:plugins`。主题、插件语法、workflow lint 和当前源码秘密扫描分别选择；上游 analyzer 仍固定 actionlint 1.7.7 / gitleaks 8.24.2。检查不代表 Figma 或 HarmonyOS 运行验收。

漫画的数据形状见 `contracts/manga.ts`。Core 清单中的 `pageId` 是逻辑图片身份，
`resourceRef` 是不含签名 URL/Cookie 的资源引用；临时请求只进入会话。
位置由清单版本、逻辑页和原图归一化坐标组成，显示切片数量不改变页序。
`ReaderShell.contentKind` 必须来自 Core 类型事实，不能从自由文本题材字段推断。
`contracts/manga.ts` 是共享 TypeScript 投影的唯一维护输入；在本仓执行 `node tools/sync-manga-contract.mjs --write` 单向生成 HarmonyOS 的 `MangaContracts.ts`，`--check` 只核生成结果。Core schema 继续拥有 wire 合同；`check-manga-contract.mjs` 另核持久图片/进度字段。组合结果类型不因生成副本就声称已由 schema 完整覆盖。产品阶段及未完成项仍只记根待办。

五个组合投影的来源已逐项核对；它们不是五份独立业务算法，也不能直接合并为同一种目录或进度状态：

| TypeScript 投影 | Core 权威与来源语义 |
|---|---|
| `MangaProgressState` | `reader-storage/src/manga.rs` 的同名序列化结构；token 与可空 location 分开，读取不等于新保存回执。 |
| `MangaResourceRequest` | `reader-contract/src/remote.rs` 的 `MangaResourceData`，内含 `reader-domain/src/lib.rs` 的 `MangaPage`；请求材料只由 Core 准入。 |
| `MangaChapterResult` | `reader-contract/src/remote.rs` 的 `MangaChapterData`；manifest、资源、缓存事实与两类映射保持原义。 |
| `MangaChapterWindow` | `reader-storage/src/sqlite_backend/manga_entry.rs` 的 `window`，由 `manga_pages_window` 等读取；`pageStart` 是原图 ordinal，`totalPages` 是完整清单数量，`resumeOnly` 不开放请求凭据。 |
| `MangaPreparedEntry` | 同文件的准备入口与 `manga_prepared_entry_with_admission`；progress 保留持久 token/location，精确映射才设置目标，身份未解析时要求恢复。 |

这些 Core 结果目前部分由序列化结构、部分由事务内 JSON 组合生成，不能宣称都已有同名 command schema。共享 TS 仅维护其 Host 消费形状，Harmony 只消费生成副本；改变 wire 或恢复语义必须先改对应 Core owner，再同步投影。

Android 与 iOS 重建从 `theme/design-metrics.json` 和 `theme/icon-registry.json` 生成当期度量与语义图标。共享电子书运行时、两个平台的接入合同及 M1 测试资源见 [reader_ebook_runtime](reader_ebook_runtime/README.md)。

通用图标由两端系统名称映射。自定义图标保留固定鸿蒙参照的形状，并从同一调色板用生成的 `tintRole` 解析日夜着色。按压从 `app.interaction.press` 取中性墨色，生成校验同时核对日夜 RGB 与度量中的 8% 和 10%。

## 视觉权威源与文档索引

| 维度 | 唯一权威源 / 现行规范 | 生成产物与校验入口 | 说明 |
| --- | --- | --- | --- |
| **应用色与 8 套阅读纸底** | [`theme/registry.json`](theme/registry.json) | `node scripts/generate-theme-tokens.mjs --check`、`node --test scripts/check-theme.test.mjs`、`node ../Reader-for-HarmonyOS/tools/generate-theme-registry.mjs --check` | 569 个底层角色 + 8 套纸底；旧 `figmaVariables` 已移除 |
| **跨端几何、字阶与动效基础度量** | [`theme/design-metrics.json`](theme/design-metrics.json)、[`design-size-contract.json`](design/harmonyos-ui-redesign/design-size-contract.json) | `node scripts/generate-m1-ui.mjs --check` | 生成 Android/iOS `ReaderDesignMetrics`；HarmonyOS 侧在 `tests/navigation-geometry/` 维护同字节副本与预算测试 |
| **语义图标与自定义 SVG** | [`theme/icon-registry.json`](theme/icon-registry.json)、[`theme/icons/`](theme/icons/) | `node scripts/generate-m1-ui.mjs --check` | 生成 Android/iOS `ReaderIconRegistry` |
| **核心语义 Token 与组件状态矩阵** | [`docs/DESIGN_TOKENS_AND_STATES.md`](docs/DESIGN_TOKENS_AND_STATES.md) | — | 569→27/29 核心色隔离清单、禁用旧色与组件/消息状态规范 |
| **跨端无障碍验收清单** | [`docs/ACCESSIBILITY_CHECKLIST.md`](docs/ACCESSIBILITY_CHECKLIST.md) | — | HarmonyOS / Android TalkBack / iOS VoiceOver 对比度、命中区、动态字号与减动效清单 |
| **视觉设计参考与实施指南** | [`design/harmonyos-ui-redesign/README.md`](design/harmonyos-ui-redesign/README.md)、[`harmonyos-ui-redesign-implementation-plan.md`](docs/history/harmonyos-ui-redesign-implementation-plan.md) | — | 墨纸青松 2.0 视觉参考稿与历史工程落位 |
| **已退役历史档案（非权威）** | [`docs/history/FIGMA_GAP_REGISTER_20260805.md`](docs/history/FIGMA_GAP_REGISTER_20260805.md)、`Reader-for-HarmonyOS/docs/history/cross-platform-reference/` | — | 仅作历史记录；实时 Figma 映射及 2026-10-20 旧 demo 快照均不再约束现行开发 |
