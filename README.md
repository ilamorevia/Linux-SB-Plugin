# Linux SB Plugin（油猴辅助脚本）

面向 `https://linux.sb` 的模块化油猴脚本工程（TypeScript + Preact + Shadow DOM + Vite + `vite-plugin-monkey`），首个内置模块为 **称号系统助手**（`/gacha*`）。

## 功能一览（称号系统模块）

在 `https://linux.sb/gacha*` 页面自动挂载可折叠、可拖拽、跟随站点明暗主题的 Shadow DOM 悬浮控制面板，复用当前浏览器登录态：

1. **抽取（百连抽）**
   - 仅执行百连抽（`POST /gacha_pull_100`，800 积分/次）；
   - 支持指定百连次数 + 可选积分保底余额（余额不足或触达保底自动停止）；
   - 实时统计本次任务与跨刷新持久化的历史累计统计（各稀有度数量/占比、单称号出货明细、总消耗），支持导出 JSON / CSV 与清空历史；
   - 解析直出结果，并具备 `/gacha_profile` 前后库存差值兜底，确保出货计数精确。
2. **熔炼（`/gacha_forge_center` → `POST /gacha_forge`）**
   - 支持多选 `N×3→R`、`R×3→SR`、`SR×8→SSR`；
   - 支持**逐级链式熔炼**（每档完成后自动刷新库存，将新产出继续熔下一档）；
   - 持久化多选「排除不熔称号名单」+ 可选全局保底保留数；自动尊重站内「已锁定 / 已佩戴留 1」规则；单档超 1000 次自动分批提交，执行前提供精确扣除明细预览。
3. **回收（`/gacha_recycle_center` → `POST /gacha_recycle`）**
   - 仅限 SSR；持久化勾选常用回收 SSR 名单，支持保留数与执行前手动微调数量；
   - 实时拉取「今日回收价」，支持可选「最低回收价阈值」拦截；
   - 支持一键比对市场税后（按 3% 估算）地板价，市场卖更划算时高亮提醒；执行前强制二次预览确认。
4. **交易（`/gacha_market` & `/gacha_market_mine`）**
   - **市场行情**：一键扫描当前持有可上架称号（或按稀有度/精确名称查询），自动排除自身挂单，展示地板价、前 3~5 档挂单价量深度、在售总量、扣除 3% 税后预计到手价（SSR 附带与今日回收价对比）；
   - **我的挂单监控**：列出我的在售挂单，一键检测是否被他人压价并支持确认后一键撤回（`POST /gacha_market_cancel`）；
   - **批量上架与风控**：支持「地板价 - Δ / 平齐地板价 / 第二低价 - Δ / 手动填价」与默认时长记忆；支持自定义保底价、SSR 低于回收盈亏平衡价警告、低于地板价 70% 防手误警告；**UR 编号称号默认排除出批量上架**。
5. **安全与工程底座**
   - **默认开启全局 Dry-Run（干跑模拟模式）**：所有写操作仅在日志输出待发表单参数，绝不发真实 `POST`；核对无误后可在「设置」页切换为实盘模式；
   - 读写分离随机间隔限速（默认读 400–800ms、写 900–1600ms，可调），遇 HTTP 429 或业务拒绝立即停止；
   - 任务运行中支持随时**暂停 / 继续 / 急停**；
   - 配置与抽卡统计通过 `GM_getValue`/`GM_setValue` 持久化，支持一键 JSON 导入/导出备份。

## 开发与构建

```bash
# 安装依赖
npm install

# 类型检查
npm run typecheck

# 运行单元测试（解析器、熔炼/回收/行情算法、Dry-Run 安全保证）
npm test

# 构建单文件油猴脚本 -> dist/linux-sb-plugin.user.js
npm run build
```

## 安装与自动更新（脚本猫 / Tampermonkey / Violentmonkey）

### 方式一：从 GitHub Releases 一键安装（推荐，支持自动更新）
1. 打开仓库的 **GitHub Releases** 页面，直接点击最新 Release 中的 `linux-sb-plugin.user.js`（或正文中的一键安装链接）。
2. **脚本猫（ScriptCat）/ Tampermonkey / Violentmonkey** 会自动识别 `.user.js` 并弹出安装/更新界面。
3. 脚本已内置 `@downloadURL` 与 `@updateURL`（指向 `releases/latest/download/linux-sb-plugin.meta.js`），后续发布新版本 Tag 后脚本管理器会自动检测并更新。

### 方式二：本地构建安装
1. 运行 `npm run build` 生成 `dist/linux-sb-plugin.user.js`。
2. 在脚本管理器中导入或新建脚本粘贴内容保存。
3. 打开 `https://linux.sb/gacha`（任意 `/gacha*` 页面），右下角即出现悬浮控制面板。
4. **首次使用建议**：保持默认的 **模拟模式（Dry-Run）** 核对参数与预览确认，无误后再到「设置」页切换为实盘模式。

## 发布新版本（GitHub Actions 自动构建 Release）
1. 更新 `package.json` 中的 `version` 并按 Conventional Commits 规范提交；
2. 打语义化标签并推送：`git tag -s v0.1.0 -m "release: v0.1.0" && git push origin main --tags`（或在 GitHub Actions 手动运行 `Release` 工作流）；
3. GitHub Actions 会自动执行类型检查、单测、构建 `.user.js` / `.meta.js` 并生成对应 Release。

## 后续扩展其他 `linux.sb` 模块

项目采用插件注册制：
- 在 `src/modules/<新模块名>/` 下实现 `PluginModule` 接口（定义 `match(url)`、`getTabs()`、`exportData()`、`importData()`）；
- 在 `src/main.ts` 中调用 `pluginRegistry.register(<newModule>)` 即可复用统一的请求器、限速、Dry-Run、主题同步、悬浮面板与备份能力。
