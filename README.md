# my-life-os · 全栈个人管理系统

<p align="center">
  <a href="https://github.com/Huaxiyao/my-life-os-app/actions/workflows/ci.yml">
    <img src="https://github.com/Huaxiyao/my-life-os-app/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A522.13_(node%3Asqlite)-339933?logo=nodedotjs&logoColor=white" alt="Node.js" />
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-orange" alt="License: MIT" />
  </a>
</p>

> 浏览器打开即可使用的本地优先（Local-First）全栈个人管理系统：由**任务管理、财务管理、成功记录、个人 SOP、今日总览与每周复盘**六个模块组成完整的每周闭环。  
> 后端仅依赖 Node.js 内置 `http` 与 `node:sqlite`，**零外部运行时依赖、无需编译原生扩展**。

---

## 系统架构

```mermaid
flowchart LR
    UI["React 19 + TypeScript + Vite 6 (PWA / Mobile QuickSpend)"] -->|"/api/* REST"| SRV["Node.js Built-in http Server (server/index.mjs)"]
    SRV --> DB["node:sqlite (data/mylifeos.db)"]
    SRV --> SNAP["Weekly JSON Auto-Snapshots (data/backups/)"]
    SRV -.->|"Production Static Hosting"| DIST["dist/"]
```

---

## 技术栈与快速启动

- **前端**：React 19 + TypeScript + Vite 6（支持 PWA 添加至手机主屏幕）
- **后端**：Node.js 内置 `http` + `node:sqlite`（零外部运行时依赖）
- **环境要求**：**Node.js >= 22.13.0**（自 22.13 起内置 `node:sqlite` 无需 `--experimental-sqlite` 标志）

```bash
npm install          # 首次安装开发与构建依赖
npm run dev          # 开发模式：API (3001) + Vite (5173)，访问 http://localhost:5173
npm run build        # TypeScript 类型检查 + 生产构建到 dist/
npm test             # Vitest 单元测试（前端工具函数 + 服务端接口）
npm start            # 生产模式：单端口 3001 同时提供 API 与 dist/ 静态托管
npm run icons        # 零依赖重新生成 PWA 主屏图标
```

> **提示**：建议日常固定使用同一入口启动。首次运行会自动初始化 `data/mylifeos.db` 数据库与表结构。

### 日常使用（Windows 一键启动）

双击项目根目录的 `启动.cmd`：
- 每次都会先构建最新前端（约几秒），再判断服务状态
- 服务未运行 → 启动生产服务并打开浏览器
- 服务已在运行 → 不重复拉起进程，直接打开浏览器（新构建的前端立即生效）
- 关闭终端窗口即停止服务；也可右键发送到桌面创建快捷方式

### 手机端局域网使用（PWA）

服务默认监听局域网网卡，手机与电脑连接**同一 Wi-Fi** 即可免安装使用：
1. 启动 `npm start`（或 `npm run dev`），查看终端输出的局域网地址（例如 `http://192.168.x.x:3001`）。
2. 在手机浏览器打开该地址，并选择「添加到主屏幕」（iOS Safari / Android Chrome），即可全屏独立窗口运行。
3. 手机端右下角常驻「记一笔」按钮，在任意页面均可快速记录生活费并根据描述自动归入对应口袋。
4. 若 Windows 首次弹出防火墙提示，请允许 Node.js 访问专用网络。

---

## 核心功能模块（以「周」为单位）

| 入口 | 核心能力 |
| :--- | :--- |
| **今日总览** | 聚合今日任务、本周成功 / 支出 / SOP 与复盘进度；支持快速新增任务与「顺手记一笔」；上周复盘写了「下周调整」时显示回流卡片，可一键排进今天 |
| **任务管理** | 收件箱 / 今天 / 全部视图筛选；新建、完成、删除、排期与改期；未填日期自动归入收件箱 |
| **财务管理** | 每周 500 生活费分六个口袋（吃饭 280 / 自由花 80 / 月卡 15 / 话费 25 / 储蓄 50 / 基金 50，配置位于 `src/constants.ts`）；按描述自动归类、月度支出「摊 4 周」分摊、前后翻周核对余额；底部「最近 8 周支出」柱状图，超预算周标红、点柱子切周 |
| **成功记录** | 记录每日具体成果、标星收藏与管理 |
| **个人 SOP** | 创建与迭代个人标准流程卡（编辑自动升版本号）、逐步勾选执行、完成归档 |
| **每周复盘** | 财务 / 成功 / SOP 三步闭环检查 + 最近 8 周走势柱状图；结论区先对照上周「下周调整」可一键沿用，再写本周发现与下周微调；支持翻看历史周复盘快照（未来周不可填） |

---

## 视觉与配色

- 六个模块各一套柔光配色（色卡均取自素材库「静奢白昼柔光十组」）：今日总览 Mint Porcelain `#EAF4F0` / `#96DDD0`、任务 Glacier Silence `#E8EFF6` / `#9CC6E4`、财务 Alabaster Sun `#F5F1E8` / `#EED4A2`、成功记录 Rosewater Veil `#F6EEF0` / `#F0B6C6`、个人 SOP Celadon Drift `#E8EEE8` / `#A6C6B2`、每周复盘 Periwinkle Air `#EAEFF8` / `#A8B8EA`；每套配一个过 WCAG AA 的深色强调色，切换模块时背景与强调色一起变。
- 样式变量集中在 `src/styles.css` 的 `:root` 与 `:root[data-module="…"]`，`App.tsx` 切换模块时更新 `<html data-module>` 与浏览器 `theme-color`；字体为思源宋体标题、思源黑体正文、IBM Plex Mono 数字（在线加载失败自动降级）；红色仅用于删除、逾期与超支提示；无阴影、无框套框。

---

## 推荐每周工作流

1. **平时随手记**：任务进收件箱、花钱随手记一笔（手机右下角快捷入口）、做成的事记入成功记录。
2. **每天早上**：打开「今日总览」，只安排当天能落地的任务，排不下的直接改期。
3. **每周固定 20 分钟**：进入「每周复盘」，对照 8 周走势与三步清单核对账目，决定上周的小调整要沿用还是更换，再写下本周的 1 个发现。
4. **定期备份**：点击「导出全部」将全量 JSON 保存到本机以外的安全位置。

---

## 数据存储与备份机制

后端通过 `records(module, id, payload)` 统一存储 `sops` / `wins` / `tasks` / `finance` / `reviews` 五个集合，前端所有读写均经由 `/api/*`：

- **REST 接口**：`GET /api/state`、`POST /api/<module>`、`PUT /api/<module>/<id>`、`DELETE /api/<module>/<id>`
- **全量导入导出**：`GET /api/export` 导出 `format: full, version: 3` 备份；`POST /api/import` 覆盖恢复前提供二次确认，并兼容旧版本分类自动映射、自动过滤旧「收入」流水
- **按周自动快照**：每次写入后服务端自动在 `data/backups/my-life-os-<周一日期>.json` 写入整库兜底快照（误删兜底，仍需异地导出备份）
- **代码与数据隔离**：`data/` 已在 `.gitignore` 中排除，Git 仅管理源码，数据备份请以「导出全部」为准

---

## 目录结构

```text
my-life-os-app/
├── src/                  # React 19 前端（六个视图组件、API 层、模块配色常量、工具函数与单元测试）
├── server/               # Node.js 后端（SQLite 建表、REST API、按周快照、静态托管与接口测试）
├── public/               # PWA manifest 与 4 种尺寸主屏图标
├── scripts/              # 图标生成脚本与 .tmp 定时清理脚本
├── .tmp/                 # 截图、验证脚本等临时文件（不进 git，自动清理）
├── docs/                 # 开发日志、历史设计稿与早期原生版存档（docs/legacy/）
├── 启动.cmd              # Windows 一键构建并启动脚本
├── data/                 # 运行时 SQLite 数据库与自动快照（.gitignore 忽略）
└── dist/                 # 生产构建产物（.gitignore 忽略）
```

---

## 设计边界与开发约定

- **刻意保持克制**：纯本地优先，无账号体系与云同步；任务为单层清单（无子任务 / 重复提醒）；财务专注生活费预算口径，不做收入与账单导入，跨周走势只看最近 8 周；复盘走势只看 8 周。
- **开发规范**：
  - 所有持久化业务数据统一走 `/api/*`，不在 `localStorage` 存业务数据。
  - 修改数据结构时需同步检查 `server/index.mjs` 标准化逻辑、`src/types.ts` 类型定义与导入兼容。
  - 样式颜色集中在 `src/styles.css` 的 `:root`（单一青瓷薄荷主题）。
  - 截图、验证脚本等临时文件统一放在项目 `.tmp/`（不要写到 `F:\tmp` 或系统 Temp），`.tmp` 已加入 `.gitignore`。
  - 清理是自动的：后端启动时清一次，之后每 24 小时清一次 `scripts/clean-tmp.mjs`，删掉 `.tmp` 里超过 7 天的文件并写 `cleanup.log`（正在占用而删不掉的文件会跳过）；也可手动跑 `node scripts/clean-tmp.mjs`。
  - 提交代码前请确保 `npm run build && npm test` 通过（CI 亦执行这两项）。

## 开源许可

本项目采用 [MIT License](./LICENSE) 开源。
