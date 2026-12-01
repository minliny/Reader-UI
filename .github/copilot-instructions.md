# Reader-UI Copilot PR 审查规范

## 输出要求
- 全部审查意见和摘要使用**简洁中文**输出。
- 仅报告真实缺陷、资产一致性漂移、契约/跨端兼容破坏、授权或安全隐患；忽略纯格式化与命名偏好。
- 每条问题必须给出：**精确文件路径 + 行号范围 + 影响面 + 最小安全修复建议**。

## Reader-UI 核心红线
1. **仓库定位与跨仓边界**：
   - 本仓只持有跨端设计 Token、度量、图标、共享电子书运行时与协议契约，不是可运行 App；设计资产改动不代表 HarmonyOS/iOS/Android 实际渲染通过。
   - 禁止在 `theme/design-metrics.json`、`theme/icon-registry.json` 或 `reader_ebook_runtime/manifest.json` 重新引入 `harmonyCommit` / `m1HarmonyCommit` 之类的反向强耦合锁键。
2. **单一同步与生成物一致性**：
   - 修改 `theme/registry.json`、`theme/design-metrics.json`、`theme/icon-registry.json`、`design/source-switch/source-switch.visual.json`、`theme/icons/*.svg` 或 `reader_ebook_runtime/*` 后，必须通过 `node scripts/sync-ui-assets.mjs --write` 同步，确保 `theme/generated/{android,ios}/*` 与 `reader_ebook_runtime/manifest.json` 均通过 `node scripts/sync-ui-assets.mjs --check`。
   - 校验主题角色、日夜双色对照、`AppRoles` / 纸底完整性、字体完整性与开源许可证归属。
3. **原型与交互审查**：
   - 涉及前端原型或运行时 DOM 脚本改动时，核查 loading、empty、error、cancellation、无障碍（a11y）及响应式断点状态。
4. **安全与门禁**：
   - 审查过程中不得弱化检查或绕过门禁，不得引入凭据或本机绝对路径。
