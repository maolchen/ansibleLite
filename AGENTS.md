# AnsibleLite - 轻量级 Ansible 自动化平台

## 项目概览

AnsibleLite 是一个面向单项目场景的轻量级 Ansible 自动化运维平台，基于 Next.js 全栈开发，使用 SQLite 存储数据，无需外部依赖。

## 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: Ant Design 6 + shadcn/ui
- **Styling**: Tailwind CSS 4
- **数据库**: SQLite (better-sqlite3, WAL 模式)
- **代码编辑器**: CodeMirror 6
- **图标**: @ant-design/icons 6

## 目录结构

```
├── public/                     # 静态资源
├── src/
│   ├── app/                    # 页面路由与布局
│   │   ├── page.tsx            # 仪表盘首页
│   │   ├── hosts/              # 主机清单管理
│   │   ├── groups/             # 主机组管理
│   │   ├── credentials/        # 凭据管理
│   │   ├── playbooks/          # Playbook 管理
│   │   ├── roles/              # Roles 管理
│   │   ├── tasks/              # 任务执行
│   │   ├── artifacts/          # 制品管理
│   │   ├── plugins/            # 插件管理
│   │   ├── ansible-configs/    # Ansible 配置管理
│   │   └── api/v1/             # REST API 路由
│   │       ├── hosts/          # 主机 CRUD + [id] 子路由
│   │       ├── groups/         # 主机组 CRUD + vars/members 子路由
│   │       ├── credentials/    # 凭据 CRUD
│   │       ├── playbooks/      # Playbook CRUD
│   │       ├── roles/          # Role CRUD
│   │       ├── tasks/          # 任务 CRUD + SSE 输出
│   │       ├── artifacts/      # 制品 CRUD + 文件上传
│   │       ├── plugins/        # 插件 CRUD + 文件上传
│   │       └── ansible-configs/# 配置 CRUD
│   ├── components/
│   │   ├── layout/
│   │   │   └── AppLayout.tsx   # 全局侧边栏布局
│   │   ├── CodeMirrorEditor.tsx# YAML/代码编辑器
│   │   └── ui/                 # shadcn/ui 组件
│   ├── hooks/                  # 自定义 Hooks
│   └── lib/
│       ├── db/
│       │   ├── index.ts        # 数据库初始化与表结构
│       │   └── inventory.ts    # Inventory 动态生成器
│       ├── task-engine.ts      # 任务执行引擎 (内存队列+Worker Pool)
│       ├── api.ts              # 前端 API 请求工具
│       └── utils.ts            # 通用工具函数
├── next.config.ts              # Next.js 配置
├── package.json                # 项目依赖管理
└── tsconfig.json               # TypeScript 配置
```

## 核心架构

### 数据库 (SQLite WAL 模式)

- **hosts**: 主机清单，支持 SSH/HTTP/Local 连接类型
- **groups**: 主机组，支持 parent_id 层级关系
- **group_hosts**: 组-主机多对多关系
- **credentials**: 凭据管理（SSH密钥/密码/Token），敏感字段掩码显示
- **playbooks**: Playbook 定义与内容
- **roles**: Ansible Role 包
- **artifacts**: 制品包（文件上传存储）
- **plugins**: 插件管理（文件上传存储）
- **ansible_configs**: Ansible 配置文件（ini 格式）
- **task_records**: 任务执行记录

### Inventory 生成器

根据数据库中的 hosts、groups、group_vars、host_vars 动态生成 Ansible inventory：
- SSH 连接：注入 `ansible_ssh_*` 变量
- HTTP 连接：注入 `ansible_http_*` 变量
- Local 连接：仅设置 `ansible_connection=local`

### 任务执行引擎

- 内存队列 + Worker Pool 架构
- 支持 SSE (Server-Sent Events) 实时输出
- 任务状态：pending → running → success/failed/timeout/cancelled

## 包管理规范

**仅允许使用 pnpm** 作为包管理器，**严禁使用 npm 或 yarn**。

- 安装依赖：`pnpm add <package>`
- 安装开发依赖：`pnpm add -D <package>`
- 安装所有依赖：`pnpm install`
- 移除依赖：`pnpm remove <package>`

## 开发规范

### 编码规范

- 默认按 TypeScript `strict` 心智写代码
- 禁止隐式 `any` 和 `as any`
- 代码中添加中文注释

### next.config 配置规范

- 路径不要写死绝对路径，使用 `path.resolve(__dirname, ...)` 动态拼接
- `better-sqlite3` 必须配置在 `serverExternalPackages` 中

### Hydration 问题防范

1. 严禁在 JSX 渲染逻辑中直接使用 `typeof window`、`Date.now()`、`Math.random()`
2. 必须使用 `'use client'` 并配合 `useEffect` + `useState`
3. 禁止使用 `<head>` 标签，优先使用 `metadata`

### Ant Design 6 注意事项

- `@ant-design/icons` v6 中 `ExtensionOutlined` 已移除，使用 `BlockOutlined` 替代
- `Statistic` 组件的 `valueStyle` 已废弃，使用 `styles={{ content: {...} }}`
- `List` 组件已废弃，使用 `Flex` 布局替代
- `Modal/Drawer` 的 `destroyOnClose` 已废弃，使用 `destroyOnHidden`

## UI 设计与组件规范

- 主要 UI 框架：Ant Design 6
- 辅助组件库：shadcn/ui（位于 `src/components/ui/`）
- 全局布局：`AppLayout` 组件（侧边栏 + 内容区）
- 代码编辑器：CodeMirror 6（用于 YAML/配置编辑）

## 常见问题修复

### ExtensionOutlined 错误

`@ant-design/icons` v6 中不存在 `ExtensionOutlined`，使用 `BlockOutlined as PluginOutlined` 替代。

### better-sqlite3 打包错误

在 `next.config.ts` 中配置 `serverExternalPackages: ['better-sqlite3']`。

### Turbopack 缓存问题

修改图标等组件后如页面未更新，删除 `.next` 目录并重启开发服务。
