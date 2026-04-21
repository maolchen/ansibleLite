# AnsibleLite - 轻量级 Ansible 自动化平台设计文档

> 版本: v1.0-draft | 日期: 2025-07-10

---

## 目录

1. [项目概述](#1-项目概述)
2. [现有开源方案分析](#2-现有开源方案分析)
3. [需求规格](#3-需求规格)
4. [系统架构](#4-系统架构)
5. [核心模块设计](#5-核心模块设计)
6. [数据模型](#6-数据模型)
7. [API 设计](#7-api-设计)
8. [关键技术与约束](#8-关键技术与约束)
9. [部署方案](#9-部署方案)
10. [开发路线图](#10-开发路线图)
11. [附录](#11-附录)

---

## 1. 项目概述

### 1.1 定位

AnsibleLite 是一个面向单项目场景的轻量级 Ansible 自动化运维平台。每个项目部署一个实例，即可完成该项目的全部服务部署、服务器运维和资源信息管理。

**核心原则**: 一项目一实例、轻量自包含、Go 单二进制、SQLite 存储、内存队列、低资源占用。

### 1.2 核心价值

| 价值 | 说明 |
|------|------|
| 项目隔离 | 每个项目独立部署，避免跨项目干扰 |
| 零外部依赖 | 无需 PostgreSQL / Redis / Docker / K8s，仅依赖系统 Ansible |
| 全链路管理 | 从主机清单到制品部署到执行通知的完整闭环 |
| 灵活编排 | Roles / Plays / Playbook 自由组合，适应复杂部署场景 |
| 可扩展 | 支持自定义插件、自定义 Ansible 配置、通知渠道扩展 |

### 1.3 目标用户

- 运维工程师（手动管理多台服务器，需要标准化）
- 小团队 DevOps（无专职 SRE，需要轻量工具）
- 项目交付团队（每个项目独立部署，需要项目级管理）

---

## 2. 现有开源方案分析

### 2.1 方案对比

| 特性 | Ansible AWX | Ansible Semaphore | Rundeck | **AnsibleLite (目标)** |
|------|-------------|-------------------|---------|----------------------|
| 语言 | Python/Go | Go | Java/Groovy | **Go** |
| 数据库 | PostgreSQL | MySQL/PostgreSQL/BoltDB | H2/MySQL/PostgreSQL | **SQLite** |
| 消息队列 | Redis | 无 | 内置 | **内存队列** |
| 部署复杂度 | 高(K8s/Docker) | 中(Docker/二进制) | 中(Java+DB) | **极低(单二进制)** |
| 资源占用 | 高(2GB+) | 中(200-500MB) | 高(1GB+) | **低(<100MB)** |
| 主机清单管理 | 有 | 有(基础) | 有 | **有(含拓扑)** |
| 服务拓扑管理 | 无 | 无 | 无 | **有** |
| group_vars 可视化 | 无 | 无 | 无 | **有** |
| 自定义插件管理 | 有限 | 无 | 有(插件市场) | **有(上传+配置)** |
| 制品包管理 | 无 | 无 | 有(基础) | **有(上传+本地存储)** |
| Roles/Plays 管理 | 有(项目仓库) | 有(仓库) | 无 | **有(上传+组合)** |
| Web Playbook 编辑器 | 无 | 无 | 有(脚本编辑) | **有(语法高亮)** |
| 任务结果返回 | 有 | 有 | 有 | **有(实时流式)** |
| 通知 | 有( webhook) | 有(邮件/Slack) | 有(邮件/webhook) | **有(多渠道)** |
| 大文件上传 | 依赖 S3 | 有限 | 有限 | **支持(分片上传)** |
| 每项目独立部署 | 不适合 | 可以 | 不适合 | **设计目标** |

### 2.2 结论

**当前没有完全满足需求的开源平台。** 最接近的是 Ansible Semaphore，但缺少以下关键能力：

1. **服务拓扑管理** - 无法可视化展示服务部署关系
2. **group_vars 可视化** - 无结构化的变量管理界面
3. **自定义插件管理** - 无法上传和管理 Ansible 插件
4. **制品包管理** - 无上传/版本管理/本地存储
5. **Roles/Plays 灵活组合** - 无组件化编排能力
6. **Web Playbook 编辑器** - 无在线编写能力
7. **轻量部署** - Semaphore 虽较轻但数据库选项不含 SQLite(稳定版)

因此，需要按需求设计并实现 AnsibleLite。

---

## 3. 需求规格

### 3.1 功能需求分级

#### P0 - 核心功能（部署服务）

| 编号 | 功能 | 描述 |
|------|------|------|
| F01 | 主机清单管理 | CRUD 主机/主机组，支持动态 Inventory 脚本 |
| F02 | 制品包管理 | 上传部署包，本地存储，版本管理 |
| F03 | Roles/Plays 管理 | 上传/在线编辑 Roles 和 Plays，自由组合 |
| F04 | Playbook 编排 | 可视化编排 Playbook，或 Web 编辑器直接编写 |
| F05 | Playbook 执行 | 执行 Playbook，实时返回任务结果 |
| F06 | Ansible 配置 | 自定义 ansible.cfg 各项配置 |
| F07 | group_vars 管理 | 可视化编辑主机组变量，支持 YAML/表单双模式 |

#### P1 - 重要功能（服务器运维）

| 编号 | 功能 | 描述 |
|------|------|------|
| F08 | 服务拓扑管理 | 可视化展示服务→主机的部署拓扑 |
| F09 | 自定义插件管理 | 上传/配置 Ansible 插件(模块/过滤器/回调等) |
| F10 | 服务配置管理 | 各服务组件的配置文件模板化管理 |
| F11 | 任务通知 | 执行完成后通知(邮件/Webhook/钉钉/企微) |
| F12 | 执行历史 | Playbook 执行记录与结果详情 |

#### P2 - 辅助功能（项目信息管理）

| 编号 | 功能 | 描述 |
|------|------|------|
| F13 | 项目信息管理 | 项目服务器、应用、网络等元信息管理 |
| F14 | 凭据管理 | SSH Key / 密码 / Token 等凭据安全存储 |
| F15 | 操作审计 | 用户操作日志记录 |
| F16 | 定时任务 | Cron 定时执行 Playbook |

### 3.2 非功能需求

| 编号 | 需求 | 指标 |
|------|------|------|
| N01 | 内存占用 | 空闲 < 50MB，运行任务 < 200MB |
| N02 | 二进制大小 | < 30MB（含前端静态资源） |
| N03 | 大文件上传 | 支持单文件 ≤ 5GB |
| N04 | 并发任务 | 支持 ≥ 5 个并发 Playbook 执行 |
| N05 | 兼容性 | 支持 CentOS 7+、Ubuntu 18.04+、Debian 10+ 等 |
| N06 | 响应时间 | API 响应 < 200ms（不含任务执行） |

---

## 4. 系统架构

### 4.1 整体架构

```
┌─────────────────────────────────────────────────────────────────┐
│                         用户浏览器                               │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐   │
│  │ 主机清单  │ │ 服务拓扑  │ │ Playbook │ │ 制品/插件管理    │   │
│  └──────────┘ └──────────┘ └──────────┘ └──────────────────┘   │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTP / WebSocket(SSE)
┌──────────────────────────▼──────────────────────────────────────┐
│                    AnsibleLite Server (Go)                       │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    HTTP Router (Chi/Gin)                 │    │
│  ├──────────┬──────────┬───────────┬──────────┬────────────┤    │
│  │ 主机管理  │ 制品管理  │ Playbook  │ 插件管理  │ 拓扑管理   │    │
│  │ Handler  │ Handler  │ Handler   │ Handler  │ Handler    │    │
│  ├──────────┴──────────┴───────────┴──────────┴────────────┤    │
│  │                    Service Layer                         │    │
│  ├─────────────────────────────────────────────────────────┤    │
│  │  ┌──────────┐  ┌───────────┐  ┌────────────────────┐  │    │
│  │  │ 内存队列  │  │ 任务引擎   │  │ 通知调度器         │  │    │
│  │  │ (Channel)│  │ (Runner)  │  │ (Notifier)         │  │    │
│  │  └──────────┘  └───────────┘  └────────────────────┘  │    │
│  ├─────────────────────────────────────────────────────────┤    │
│  │  ┌──────────┐  ┌───────────┐  ┌────────────────────┐  │    │
│  │  │  SQLite   │  │ 文件存储   │  │ Ansible Runtime    │  │    │
│  │  │  (ORM)   │  │ (本地磁盘) │  │ (系统 ansible)     │  │    │
│  │  └──────────┘  └───────────┘  └────────────────────┘  │    │
│  └─────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 技术选型

| 层次 | 技术 | 理由 |
|------|------|------|
| 后端语言 | Go 1.22+ | 单二进制、高性能、低资源、交叉编译 |
| HTTP 框架 | Gin | 性能优异、中间件丰富、社区活跃 |
| ORM | GORM | Go 生态最成熟的 ORM，SQLite 支持完善 |
| 数据库 | SQLite (CGO) | 零运维、单文件、WAL 模式支持并发读 |
| 前端 | React + Ant Design | 组件丰富、表格/表单能力强 |
| Playbook 编辑器 | CodeMirror 6 | 语法高亮、YAML 智能提示 |
| 拓扑可视化 | React Flow | 交互式节点图，支持自定义渲染 |
| 大文件上传 | tus 协议 | 可续传、分片、断点恢复 |
| 实时通信 | SSE (Server-Sent Events) | 单向推送足够，比 WebSocket 轻量 |
| 通知 | SMTP + HTTP Webhook | 覆盖邮件、钉钉、企微、Slack 等 |
| 队列 | Go channel + worker pool | 内存队列，零依赖，满足轻量需求 |
| 嵌入静态资源 | embed | Go 1.16+ 原生支持，前端编译后嵌入二进制 |

### 4.3 核心数据流

```
用户操作 → API Handler → Service → [Queue → Worker → Ansible Runner]
                                      ↓
                              SQLite (持久化)
                              FileStore (制品/插件)
                              SSE (实时推送)
                              Notifier (通知)
```

**Playbook 执行流程**:

```
1. 用户提交执行请求 (选择 Playbook + 目标主机/组)
2. API 创建 TaskRecord (状态: pending)
3. Task 入队 (内存 Channel)
4. Worker 消费 → 生成临时工作目录
   ├── 拷贝 ansible.cfg
   ├── 拷贝 Inventory (从主机清单动态生成)
   ├── 拷贝 group_vars / host_vars
   ├── 拷贝 Roles
   ├── 拷贝 Plays
   ├── 组装 Playbook YAML
   ├── 拷贝自定义插件到 ansible.cfg 指定路径
   └── 拷贝制品包(如有引用)
5. 调用系统 ansible-playbook 命令
6. 实时捕获 stdout/stderr → SSE 推送到前端
7. 执行完成 → 更新 TaskRecord → 触发通知
8. 清理临时目录
```

---

## 5. 核心模块设计

### 5.1 主机清单管理 (Inventory)

**职责**: 管理 Ansible Inventory 的主机、主机组及变量。

```
┌─────────────────────────────────────────────┐
│                Inventory Manager             │
├──────────────┬──────────────┬───────────────┤
│  Host CRUD   │  Group CRUD  │  Var Editor   │
│  - IP/域名    │  - 分组管理   │  - group_vars │
│  - SSH端口    │  - 嵌套分组   │  - host_vars  │
│  - 凭据关联   │  - 组成员管理  │  - YAML/表单  │
│  - 标签      │              │    双模式      │
└──────────────┴──────────────┴───────────────┘
         │
         ▼
  动态生成 inventory 文件 (INI/YAML)
```

**关键设计**:
- 主机和组为数据库实体，执行时动态生成 inventory 文件
- 组支持嵌套（parent_id），生成时展开为 `[group:children]`
- group_vars / host_vars 以 JSON 存储在数据库，可视化时解析为表单
- 支持 Inventory 脚本（上传动态 Inventory 脚本，定时或手动执行）

### 5.2 服务拓扑管理 (Topology)

**职责**: 可视化展示服务组件与主机的部署关系。

```
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│  Service A   │ ───▶ │  Service B   │ ───▶ │  Service C   │
│  (Nginx)     │      │  (App Server)│      │  (MySQL)     │
└──────┬───────┘      └──────┬───────┘      └──────┬───────┘
       │                     │                     │
       ▼                     ▼                     ▼
  ┌─────────┐         ┌─────────┐          ┌─────────┐
  │ host-01 │         │ host-02 │          │ host-03 │
  │ host-02 │         │ host-03 │          │ host-04 │
  └─────────┘         └─────────┘          └─────────┘
```

**数据模型**:
- **Service**: 服务组件定义（名称、类型、描述、关联 Playbook、关联配置模板）
- **ServiceRelation**: 服务间依赖关系（源服务 → 目标服务，关系类型）
- **ServiceHostBinding**: 服务与主机的绑定关系（一个服务可部署到多台主机）

**关键设计**:
- 拓扑图使用 React Flow 渲染，节点为服务，边为依赖关系
- 点击服务节点可查看关联主机、配置、快速部署
- 支持从拓扑图一键执行部署（按依赖顺序编排多 Playbook）
- 拓扑数据存数据库，前端根据数据渲染

### 5.3 group_vars 可视化

**职责**: 以结构化表单方式编辑 Ansible 变量，降低 YAML 编写门槛。

```
┌─────────────────────────────────────────────────────┐
│  group_vars / host_vars 编辑器                       │
├─────────────────────────────────────────────────────┤
│  模式切换: [YAML 模式]  [表单模式]                     │
├─────────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────────┐    │
│  │  YAML 模式:                                 │    │
│  │  ---                                        │    │
│  │  nginx_worker_processes: 4                  │    │
│  │  nginx_listen_port: 80                      │    │
│  │  db_host: 10.0.0.1                          │    │
│  │  db_port: 3306                              │    │
│  └─────────────────────────────────────────────┘    │
│  ┌─────────────────────────────────────────────┐    │
│  │  表单模式:                                   │    │
│  │  nginx_worker_processes  [4        ]  int   │    │
│  │  nginx_listen_port       [80       ]  int   │    │
│  │  db_host                 [10.0.0.1 ]  str   │    │
│  │  db_port                 [3306     ]  int   │    │
│  │  + 添加变量                                 │    │
│  └─────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────┘
```

**关键设计**:
- 变量以扁平 key-value 对存储，保留类型信息（string/int/bool/list/dict）
- 表单模式自动根据类型渲染对应输入控件（文本框/数字框/开关/数组编辑器/JSON 编辑器）
- 两种模式实时同步，切换不丢数据
- 支持变量加密存储（如密码类变量，使用 AES-GCM 加密，显示时掩码）
- 支持变量引用提示（引用其他组的变量时高亮提示来源）

### 5.4 制品包管理 (Artifact)

**职责**: 管理部署制品包的上传、存储、版本和分发。

```
┌────────────────────────────────────────────┐
│            Artifact Manager                 │
├──────────────┬─────────────┬───────────────┤
│  上传(分片)   │  版本管理    │  引用关联      │
│  - tus 协议  │  - 版本号    │  - Playbook   │
│  - 断点续传   │  - 校验和    │    引用制品    │
│  - 进度推送   │  - 大小/时间  │  - 自动解压    │
│              │  - 描述/标签  │    到目标主机   │
└──────────────┴─────────────┴───────────────┘
```

**关键设计**:
- 存储路径: `{DATA_DIR}/artifacts/{artifact_id}/{version}/{filename}`
- 大文件上传采用 tus 协议，前端分片上传，支持断点续传
- 上传完成后计算 SHA256 校验和
- Playbook 中通过变量引用制品路径: `{{ artifact_path['myapp'] }}`
- 执行时将制品路径注入为 Ansible extra_vars
- 支持制品自动清理策略（保留最近 N 个版本）

### 5.5 Roles / Plays 管理

**职责**: 管理可复用的 Ansible Roles 和 Plays，支持自由组合编排。

```
┌───────────────────────────────────────────────────┐
│              Roles / Plays Manager                 │
├────────────────────┬──────────────────────────────┤
│    Roles 管理       │     Plays 管理               │
│  ┌──────────────┐  │  ┌──────────────────────┐   │
│  │ 上传 Role    │  │  │ 上传 Play (YAML)      │   │
│  │ (tar.gz)     │  │  │ 在线编辑 Play         │   │
│  ├──────────────┤  │  ├──────────────────────┤   │
│  │ 在线编辑     │  │  │ 分类/标签             │   │
│  │ Role 文件    │  │  │ 关联 Roles            │   │
│  ├──────────────┤  │  └──────────────────────┘   │
│  │ 从 Git 拉取  │  │                              │
│  │ (Galaxy)     │  │                              │
│  ├──────────────┤  │                              │
│  │ 版本管理     │  │                              │
│  └──────────────┘  │                              │
└────────────────────┴──────────────────────────────┘
```

**关键设计**:
- Role 存储路径: `{DATA_DIR}/roles/{role_name}/`
- Play 存储路径: `{DATA_DIR}/plays/{play_id}.yml`
- 上传 Role: tar.gz 包，自动解压到 roles 目录，验证目录结构合规
- 上传 Play: 单个 YAML 文件或包含多个 task 的 YAML
- 在线编辑: 使用 CodeMirror 6，YAML 语法高亮 + 自动补全
- Role 版本: 支持 Git tag 管理版本，或直接覆盖更新
- 从 Ansible Galaxy 拉取: 调用 `ansible-galaxy install` 命令

### 5.6 Playbook 编排与编辑

**职责**: 可视化编排或直接编写 Playbook。

**方式一: 可视化编排器**

```
┌─────────────────────────────────────────────────────┐
│  Playbook: deploy-full-stack                         │
│                                                      │
│  ┌──────────┐   ┌──────────┐   ┌──────────┐        │
│  │ Play 1   │──▶│ Play 2   │──▶│ Play 3   │        │
│  │ 基础环境  │   │ 数据库    │   │ 应用服务  │        │
│  │ hosts:   │   │ hosts:   │   │ hosts:   │        │
│  │  all     │   │  db      │   │  app     │        │
│  │ roles:   │   │ roles:   │   │ roles:   │        │
│  │  - base  │   │  - mysql │   │  - java  │        │
│  │  - user  │   │          │   │  - app   │        │
│  └──────────┘   └──────────┘   └──────────┘        │
│                                                      │
│  [+ 添加 Play]  [预览 YAML]  [保存]  [执行]          │
└─────────────────────────────────────────────────────┘
```

**方式二: Web 编辑器**

```yaml
---
- name: Deploy Full Stack
  hosts: all
  become: true
  roles:
    - base
    - user_create

- name: Deploy Database
  hosts: db
  become: true
  roles:
    - mysql
  vars:
    mysql_port: 3306
```

**关键设计**:
- 可视化编排: 每个 Play 为一个卡片，拖拽排序，点击编辑详情
- 编辑器: CodeMirror 6，支持 YAML 语法高亮、自动缩进、Ansible 模块名补全
- Playbook 存储路径: `{DATA_DIR}/playbooks/{playbook_id}.yml`
- 执行时动态组装: 选择的 Roles + Plays + Inventory + group_vars → 完整工作目录

### 5.7 自定义插件管理

**职责**: 上传和管理 Ansible 自定义插件。

```
┌────────────────────────────────────────────────────┐
│              Plugin Manager                         │
├─────────┬──────────┬──────────┬──────────┬─────────┤
│ 模块插件 │ 过滤器   │ 回调插件  │ 连接插件  │ 查找插件 │
│ modules │ filters  │ callback │ connect  │ lookup  │
├─────────┴──────────┴──────────┴──────────┴─────────┤
│  上传: Python 文件 / tar.gz 包                       │
│  配置: 自动注入 ansible.cfg 对应路径                  │
│  验证: 语法检查 + 接口规范检查                        │
└────────────────────────────────────────────────────┘
```

**关键设计**:
- 插件存储路径: `{DATA_DIR}/plugins/{type}/{plugin_name}/`
- 上传后自动验证: Python 语法检查 + 基础接口规范检查
- 自动更新 ansible.cfg:
  ```ini
  [defaults]
  library = {DATA_DIR}/plugins/modules
  filter_plugins = {DATA_DIR}/plugins/filters
  callback_plugins = {DATA_DIR}/plugins/callback
  ```
- 插件启用/禁用: 数据库记录启用状态，生成 ansible.cfg 时仅包含启用的插件路径
- 插件配置: 部分插件需要额外配置（如回调插件的配置项），提供配置表单

### 5.8 任务执行引擎

**职责**: 调度和管理 Ansible Playbook 执行。

```
┌──────────────────────────────────────────────────┐
│                Task Engine                        │
│                                                   │
│  ┌─────────┐    ┌──────────────────┐             │
│  │ 提交任务  │──▶│  内存队列 (Buffer) │             │
│  └─────────┘    └────────┬─────────┘             │
│                          │                        │
│              ┌───────────▼───────────┐            │
│              │   Worker Pool (N)     │            │
│              │  ┌─────┐ ┌─────┐     │            │
│              │  │ W1  │ │ W2  │ ... │            │
│              │  └─────┘ └─────┘     │            │
│              └───────────┬───────────┘            │
│                          │                        │
│              ┌───────────▼───────────┐            │
│              │   Ansible Runner      │            │
│              │  1. 准备工作目录       │            │
│              │  2. 生成 inventory     │            │
│              │  3. 组装 Playbook      │            │
│              │  4. 执行命令           │            │
│              │  5. 实时输出(SSE)      │            │
│              │  6. 结果解析           │            │
│              └───────────────────────┘            │
└──────────────────────────────────────────────────┘
```

**关键设计**:
- 内存队列: Go `chan *Task` + `sync.WaitGroup`，缓冲大小可配置
- Worker Pool: 默认 5 个 Worker，可配置
- 每次执行创建独立工作目录: `/tmp/ansiblelite-task-{task_id}/`
- 工作目录结构:
  ```
  /tmp/ansiblelite-task-{task_id}/
  ├── ansible.cfg
  ├── inventory
  ├── group_vars/
  │   ├── all.yml
  │   └── db.yml
  ├── host_vars/
  │   └── host-01.yml
  ├── roles/
  │   ├── base/
  │   ├── mysql/
  │   └── app/
  ├── playbook.yml
  └── artifacts/
      └── myapp-v1.2.3.tar.gz
  ```
- 实时输出: 通过 SSE 推送，格式:
  ```
  event: task_output
  data: {"task_id":"xxx","stream":"stdout","line":"TASK [Install MySQL] ***"}
  
  event: task_output
  data: {"task_id":"xxx","stream":"stderr","line":"..."}
  
  event: task_complete
  data: {"task_id":"xxx","exit_code":0,"duration":"120s"}
  ```
- 结果解析: 解析 Ansible 输出的 JSON 回调，提取每个 task 的 ok/changed/failed/unreachable 统计
- 超时控制: 可配置执行超时，默认 30 分钟

### 5.9 通知系统

**职责**: 任务执行完成后发送通知。

```
┌──────────────────────────────────────────────────┐
│               Notification System                 │
│                                                   │
│  通知渠道:                                        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐         │
│  │  邮件     │ │ Webhook  │ │  钉钉     │         │
│  │  (SMTP)  │ │ (HTTP)   │ │  Bot     │         │
│  └──────────┘ └──────────┘ └──────────┘         │
│  ┌──────────┐ ┌──────────┐                      │
│  │  企微     │ │  Slack   │                      │
│  │  Bot     │ │  Webhook │                      │
│  └──────────┘ └──────────┘                      │
│                                                   │
│  触发规则:                                        │
│  - 任务成功时通知                                  │
│  - 任务失败时通知                                  │
│  - 任务超时时通知                                  │
│  - 自定义条件通知                                  │
└──────────────────────────────────────────────────┘
```

**通知内容模板**:
```json
{
  "title": "AnsibleLite 任务通知",
  "status": "failed",
  "playbook": "deploy-full-stack",
  "hosts": "app",
  "duration": "120s",
  "summary": "ok=5 changed=3 failed=1",
  "failed_task": "Start Application",
  "timestamp": "2025-07-10T14:30:00Z"
}
```

---

## 6. 数据模型

### 6.1 ER 图 (简化)

```
┌─────────┐     ┌──────────────┐     ┌──────────────┐
│  Host   │────▶│ HostGroup    │────▶│ GroupVar     │
└─────────┘     │(主机组)       │     │(组变量)       │
                └──────────────┘     └──────────────┘
                     │
                     ▼
                ┌──────────────┐
                │ HostGroupMember│
                │(主机-组关联)   │
                └──────────────┘

┌─────────┐     ┌──────────────┐     ┌──────────────┐
│ Service │────▶│ ServiceHost  │     │ ServiceRelation│
│(服务)    │     │(服务-主机绑定)│     │(服务依赖关系)  │
└─────────┘     └──────────────┘     └──────────────┘
     │
     ▼
┌──────────────┐
│ ServiceConfig│
│(服务配置模板) │
└──────────────┘

┌─────────┐     ┌──────────────┐
│  Role   │     │  Play        │
│(角色)    │     │(剧本片段)     │
└─────────┘     └──────────────┘
     │               │
     └───────┬───────┘
             ▼
      ┌──────────────┐
      │  Playbook    │────▶ PlaybookPlay (Playbook包含的Play)
      │(剧本)         │────▶ PlaybookRole (Playbook引用的Role)
      └──────────────┘

┌──────────────┐     ┌──────────────┐
│  Artifact    │     │  Plugin      │
│(制品包)      │     │(插件)        │
└──────────────┘     └──────────────┘

┌──────────────┐     ┌──────────────┐
│  TaskRecord  │────▶│  TaskOutput  │
│(执行记录)     │     │(执行输出)     │
└──────────────┘     └──────────────┘

┌──────────────┐     ┌──────────────┐
│  Credential  │     │  Notification│
│(凭据)        │     │(通知渠道)     │
└──────────────┘     └──────────────┘

┌──────────────┐     ┌──────────────┐
│  AnsibleCfg  │     │  Schedule    │
│(Ansible配置) │     │(定时任务)     │
└──────────────┘     └──────────────┘
```

### 6.2 核心表结构

```sql
-- 主机
CREATE TABLE hosts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,              -- 主机名 (Ansible hostname)
    ip          TEXT NOT NULL,              -- IP 或域名
    ssh_port    INTEGER DEFAULT 22,         -- SSH 端口
    credential_id INTEGER REFERENCES credentials(id), -- 关联凭据
    tags        TEXT,                       -- 标签 (JSON 数组)
    host_vars   TEXT,                       -- 主机变量 (JSON)
    status      TEXT DEFAULT 'active',      -- active / inactive
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 主机组
CREATE TABLE host_groups (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,       -- 组名
    parent_id   INTEGER REFERENCES host_groups(id), -- 父组 (嵌套)
    group_vars  TEXT,                       -- 组变量 (JSON)
    description TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 主机-组关联
CREATE TABLE host_group_members (
    host_id     INTEGER NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
    group_id    INTEGER NOT NULL REFERENCES host_groups(id) ON DELETE CASCADE,
    PRIMARY KEY (host_id, group_id)
);

-- 服务
CREATE TABLE services (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,              -- 服务名
    type        TEXT,                       -- 服务类型 (web/db/cache/mq/...)
    description TEXT,
    playbook_id INTEGER REFERENCES playbooks(id), -- 关联部署 Playbook
    config      TEXT,                       -- 服务配置 (JSON)
    icon        TEXT,                       -- 图标标识
    color       TEXT,                       -- 拓扑图节点颜色
    position_x  REAL DEFAULT 0,            -- 拓扑图位置 X
    position_y  REAL DEFAULT 0,            -- 拓扑图位置 Y
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 服务-主机绑定
CREATE TABLE service_hosts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    service_id  INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    host_id     INTEGER NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
    role        TEXT,                       -- 主机在此服务中的角色 (primary/standby)
    UNIQUE(service_id, host_id)
);

-- 服务依赖关系
CREATE TABLE service_relations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id       INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    target_id       INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    relation_type   TEXT DEFAULT 'depends_on', -- depends_on / connects_to
    label           TEXT,                   -- 边标签
    UNIQUE(source_id, target_id)
);

-- 服务配置模板
CREATE TABLE service_configs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    service_id  INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,              -- 配置文件名
    path        TEXT,                       -- 目标路径
    content     TEXT NOT NULL,              -- 配置内容 (模板)
    description TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 凭据
CREATE TABLE credentials (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    type        TEXT NOT NULL,              -- ssh_key / password / token
    username    TEXT,
    password    TEXT,                       -- AES 加密存储
    private_key TEXT,                       -- AES 加密存储
    passphrase  TEXT,                       -- AES 加密存储
    token       TEXT,                       -- AES 加密存储
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Role
CREATE TABLE roles (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,       -- Role 名称
    version     TEXT,                       -- 版本
    source      TEXT DEFAULT 'upload',      -- upload / galaxy / git
    description TEXT,
    path        TEXT NOT NULL,              -- 本地存储路径 (相对)
    enabled     INTEGER DEFAULT 1,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Play
CREATE TABLE plays (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,              -- Play 名称
    content     TEXT NOT NULL,              -- Play YAML 内容
    category    TEXT,                       -- 分类
    tags        TEXT,                       -- 标签 (JSON 数组)
    description TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Playbook
CREATE TABLE playbooks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    content     TEXT,                       -- Playbook YAML 内容 (编辑器模式)
    description TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Playbook-Play 关联 (编排模式)
CREATE TABLE playbook_plays (
    playbook_id INTEGER NOT NULL REFERENCES playbooks(id) ON DELETE CASCADE,
    play_id     INTEGER NOT NULL REFERENCES plays(id) ON DELETE CASCADE,
    sort_order  INTEGER DEFAULT 0,          -- 顺序
    PRIMARY KEY (playbook_id, play_id, sort_order)
);

-- Playbook-Role 关联 (编排模式)
CREATE TABLE playbook_roles (
    playbook_id INTEGER NOT NULL REFERENCES playbooks(id) ON DELETE CASCADE,
    role_id     INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    sort_order  INTEGER DEFAULT 0,
    PRIMARY KEY (playbook_id, role_id, sort_order)
);

-- 制品包
CREATE TABLE artifacts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,              -- 制品名
    version     TEXT NOT NULL,              -- 版本号
    filename    TEXT NOT NULL,              -- 文件名
    file_path   TEXT NOT NULL,              -- 存储路径 (相对)
    file_size   INTEGER NOT NULL,           -- 文件大小 (bytes)
    checksum    TEXT,                       -- SHA256
    description TEXT,
    tags        TEXT,                       -- 标签 (JSON 数组)
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 插件
CREATE TABLE plugins (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    type        TEXT NOT NULL,              -- module/filter/callback/connection/lookup/strategy
    version     TEXT,
    source      TEXT DEFAULT 'upload',
    path        TEXT NOT NULL,              -- 存储路径 (相对)
    config      TEXT,                       -- 插件配置 (JSON)
    enabled     INTEGER DEFAULT 1,
    description TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Ansible 配置
CREATE TABLE ansible_configs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,       -- 配置集名称
    config      TEXT NOT NULL,              -- ansible.cfg 内容
    is_default  INTEGER DEFAULT 0,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 任务执行记录
CREATE TABLE task_records (
    id          TEXT PRIMARY KEY,           -- UUID
    playbook_id INTEGER REFERENCES playbooks(id),
    playbook_name TEXT,
    inventory   TEXT,                       -- 使用的 inventory 摘要
    status      TEXT DEFAULT 'pending',     -- pending/running/success/failed/timeout/cancelled
    exit_code   INTEGER,
    user        TEXT,                       -- 执行人
    trigger     TEXT DEFAULT 'manual',      -- manual/schedule/api
    extra_vars  TEXT,                       -- 额外变量 (JSON)
    result_summary TEXT,                    -- 执行结果摘要 (JSON)
    started_at  DATETIME,
    finished_at DATETIME,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 任务输出
CREATE TABLE task_outputs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id     TEXT NOT NULL REFERENCES task_records(id) ON DELETE CASCADE,
    stream      TEXT NOT NULL,              -- stdout / stderr
    content     TEXT NOT NULL,
    line_no     INTEGER,
    timestamp   DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 通知渠道
CREATE TABLE notification_channels (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    type        TEXT NOT NULL,              -- email/webhook/dingtalk/wecom/slack
    config      TEXT NOT NULL,              -- 渠道配置 (JSON, 敏感字段加密)
    enabled     INTEGER DEFAULT 1,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 通知规则
CREATE TABLE notification_rules (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    channel_id  INTEGER NOT NULL REFERENCES notification_channels(id),
    trigger_event TEXT NOT NULL,            -- task_success/task_failure/task_timeout
    playbook_pattern TEXT,                  -- 匹配的 Playbook 名称模式
    host_pattern TEXT,                      -- 匹配的主机模式
    enabled     INTEGER DEFAULT 1,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 定时任务
CREATE TABLE schedules (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    playbook_id INTEGER NOT NULL REFERENCES playbooks(id),
    cron_expr   TEXT NOT NULL,              -- Cron 表达式
    extra_vars  TEXT,                       -- 额外变量 (JSON)
    enabled     INTEGER DEFAULT 1,
    last_run_at DATETIME,
    next_run_at DATETIME,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 操作审计日志
CREATE TABLE audit_logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user        TEXT,
    action      TEXT NOT NULL,              -- create/update/delete/execute
    resource    TEXT NOT NULL,              -- 资源类型
    resource_id TEXT,                       -- 资源 ID
    detail      TEXT,                       -- 详情 (JSON)
    ip          TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 7. API 设计

### 7.1 API 概览

基础路径: `/api/v1`

| 模块 | 方法 | 路径 | 说明 |
|------|------|------|------|
| **主机管理** | GET | /hosts | 主机列表 |
| | POST | /hosts | 创建主机 |
| | GET | /hosts/:id | 主机详情 |
| | PUT | /hosts/:id | 更新主机 |
| | DELETE | /hosts/:id | 删除主机 |
| | GET | /hosts/:id/vars | 主机变量 |
| | PUT | /hosts/:id/vars | 更新主机变量 |
| **主机组管理** | GET | /groups | 主机组列表(树形) |
| | POST | /groups | 创建主机组 |
| | PUT | /groups/:id | 更新主机组 |
| | DELETE | /groups/:id | 删除主机组 |
| | GET | /groups/:id/vars | 组变量(group_vars) |
| | PUT | /groups/:id/vars | 更新组变量 |
| | POST | /groups/:id/hosts | 添加组内主机 |
| | DELETE | /groups/:id/hosts/:hostId | 移除组内主机 |
| **服务拓扑** | GET | /services | 服务列表 |
| | POST | /services | 创建服务 |
| | PUT | /services/:id | 更新服务 |
| | DELETE | /services/:id | 删除服务 |
| | POST | /services/:id/hosts | 绑定主机 |
| | DELETE | /services/:id/hosts/:hostId | 解绑主机 |
| | GET | /services/topology | 获取拓扑数据 |
| | PUT | /services/topology | 更新拓扑布局 |
| | POST | /services/:id/relations | 创建服务关系 |
| | DELETE | /services/relations/:id | 删除服务关系 |
| **服务配置** | GET | /services/:id/configs | 配置列表 |
| | POST | /services/:id/configs | 创建配置 |
| | PUT | /services/:serviceId/configs/:configId | 更新配置 |
| | DELETE | /services/:serviceId/configs/:configId | 删除配置 |
| **凭据管理** | GET | /credentials | 凭据列表(掩码) |
| | POST | /credentials | 创建凭据 |
| | PUT | /credentials/:id | 更新凭据 |
| | DELETE | /credentials/:id | 删除凭据 |
| | POST | /credentials/:id/test | 测试连接 |
| **Roles** | GET | /roles | Role 列表 |
| | POST | /roles/upload | 上传 Role (multipart) |
| | POST | /roles/galaxy | 从 Galaxy 安装 |
| | PUT | /roles/:id | 更新 Role 信息 |
| | DELETE | /roles/:id | 删除 Role |
| | GET | /roles/:id/files | Role 文件树 |
| | GET | /roles/:id/files/*filepath | 读取 Role 文件内容 |
| | PUT | /roles/:id/files/*filepath | 更新 Role 文件内容 |
| **Plays** | GET | /plays | Play 列表 |
| | POST | /plays | 创建 Play |
| | POST | /plays/upload | 上传 Play |
| | PUT | /plays/:id | 更新 Play |
| | DELETE | /plays/:id | 删除 Play |
| **Playbooks** | GET | /playbooks | Playbook 列表 |
| | POST | /playbooks | 创建 Playbook |
| | GET | /playbooks/:id | Playbook 详情 |
| | PUT | /playbooks/:id | 更新 Playbook |
| | DELETE | /playbooks/:id | 删除 Playbook |
| | POST | /playbooks/:id/arrange | 编排 Plays/Roles |
| **制品管理** | GET | /artifacts | 制品列表 |
| | POST | /artifacts/upload | 上传制品 (tus) |
| | GET | /artifacts/:id | 制品详情 |
| | DELETE | /artifacts/:id | 删除制品 |
| | GET | /artifacts/:id/download | 下载制品 |
| **插件管理** | GET | /plugins | 插件列表 |
| | POST | /plugins/upload | 上传插件 |
| | PUT | /plugins/:id | 更新插件(配置/启禁用) |
| | DELETE | /plugins/:id | 删除插件 |
| **Ansible 配置** | GET | /ansible-configs | 配置集列表 |
| | POST | /ansible-configs | 创建配置集 |
| | PUT | /ansible-configs/:id | 更新配置集 |
| | DELETE | /ansible-configs/:id | 删除配置集 |
| **任务执行** | POST | /tasks/execute | 提交执行 |
| | GET | /tasks | 任务列表 |
| | GET | /tasks/:id | 任务详情 |
| | GET | /tasks/:id/output | 任务输出(SSE) |
| | POST | /tasks/:id/cancel | 取消任务 |
| **通知渠道** | GET | /notifications/channels | 渠道列表 |
| | POST | /notifications/channels | 创建渠道 |
| | PUT | /notifications/channels/:id | 更新渠道 |
| | DELETE | /notifications/channels/:id | 删除渠道 |
| | POST | /notifications/channels/:id/test | 测试通知 |
| **通知规则** | GET | /notifications/rules | 规则列表 |
| | POST | /notifications/rules | 创建规则 |
| | PUT | /notifications/rules/:id | 更新规则 |
| | DELETE | /notifications/rules/:id | 删除规则 |
| **定时任务** | GET | /schedules | 定时任务列表 |
| | POST | /schedules | 创建定时任务 |
| | PUT | /schedules/:id | 更新定时任务 |
| | DELETE | /schedules/:id | 删除定时任务 |
| **审计日志** | GET | /audit-logs | 审计日志列表 |

### 7.2 关键 API 详解

#### 提交任务执行

```
POST /api/v1/tasks/execute

Request:
{
    "playbook_id": 1,
    "inventory_type": "database",     // database / script
    "host_ids": [1, 2, 3],           // 指定主机 (可选, 不填则用 Playbook 中定义的)
    "group_ids": [1, 2],             // 指定主机组 (可选)
    "ansible_config_id": 1,          // Ansible 配置集 (可选)
    "extra_vars": {                  // 额外变量
        "env": "production",
        "artifact_version": "1.2.3"
    },
    "notification_rule_ids": [1],    // 通知规则 (可选)
    "timeout": 1800                  // 超时(秒)
}

Response:
{
    "task_id": "550e8400-e29b-41d4-a716-446655440000",
    "status": "pending"
}
```

#### 任务输出 (SSE)

```
GET /api/v1/tasks/:id/output

Response: (SSE stream)
event: task_output
data: {"stream":"stdout","line":"PLAY [Deploy Database] *************","timestamp":"2025-07-10T14:30:01Z"}

event: task_output
data: {"stream":"stdout","line":"TASK [Install MySQL] ******************","timestamp":"2025-07-10T14:30:02Z"}

event: task_output
data: {"stream":"stdout","line":"changed: [db-01]","timestamp":"2025-07-10T14:30:05Z"}

event: task_complete
data: {"exit_code":0,"duration":"45s","summary":{"ok":8,"changed":3,"failed":0,"unreachable":0}}
```

#### 获取服务拓扑

```
GET /api/v1/services/topology

Response:
{
    "nodes": [
        {
            "id": 1,
            "name": "Nginx",
            "type": "web",
            "color": "#52c41a",
            "position": {"x": 100, "y": 100},
            "hosts": [{"id": 1, "name": "web-01", "ip": "10.0.0.1"}]
        },
        {
            "id": 2,
            "name": "App Server",
            "type": "app",
            "color": "#1890ff",
            "position": {"x": 300, "y": 100},
            "hosts": [{"id": 2, "name": "app-01", "ip": "10.0.0.2"}]
        },
        {
            "id": 3,
            "name": "MySQL",
            "type": "db",
            "color": "#faad14",
            "position": {"x": 500, "y": 100},
            "hosts": [{"id": 3, "name": "db-01", "ip": "10.0.0.3"}]
        }
    ],
    "edges": [
        {"source": 1, "target": 2, "type": "connects_to", "label": "proxy"},
        {"source": 2, "target": 3, "type": "depends_on", "label": "jdbc"}
    ]
}
```

#### group_vars 可视化

```
GET /api/v1/groups/1/vars

Response:
{
    "group_id": 1,
    "group_name": "db",
    "vars": {
        "mysql_port": {"value": 3306, "type": "int", "encrypted": false},
        "mysql_root_password": {"value": "******", "type": "string", "encrypted": true},
        "mysql_databases": {"value": ["app_db", "log_db"], "type": "list", "encrypted": false},
        "mysql_config": {
            "value": {"innodb_buffer_pool_size": "1G", "max_connections": 500},
            "type": "dict",
            "encrypted": false
        }
    },
    "raw_yaml": "mysql_port: 3306\nmysql_root_password: '******'\n..."
}

PUT /api/v1/groups/1/vars

Request:
{
    "vars": {
        "mysql_port": {"value": 3307, "type": "int"},
        "mysql_root_password": {"value": "new_secret", "type": "string", "encrypted": true}
    }
}
```

---

## 8. 关键技术与约束

### 8.1 大文件上传

采用 **tus 协议** (开源可续传文件上传协议):

```
前端                              后端
  │                                │
  │  POST /api/v1/artifacts/upload │
  │  Upload-Length: 2147483648     │
  │  Upload-Metadata: name ...    │
  │──────────────────────────────▶│
  │                                │ 创建上传记录
  │  201 Created                   │ 返回 Upload-Offset
  │  Location: /upload/{id}        │
  │◀──────────────────────────────│
  │                                │
  │  PATCH /upload/{id}            │
  │  Upload-Offset: 0             │
  │  Content-Type: application/offset+octet-stream
  │  [chunk data...]              │
  │──────────────────────────────▶│
  │                                │ 追加写入文件
  │  204 No Content               │
  │  Upload-Offset: 5242880       │
  │◀──────────────────────────────│
  │         ... repeat ...         │
  │                                │
  │  PATCH /upload/{id}            │
  │  Upload-Offset: 2147478400    │
  │  [last chunk]                 │
  │──────────────────────────────▶│
  │                                │ 验证完整性
  │  204 No Content               │ 生成 artifact 记录
  │  Upload-Offset: 2147483648    │
  │◀──────────────────────────────│
```

**实现要点**:
- 使用 `tusd` Go 库或自行实现 tus 核心协议
- 分片大小: 默认 5MB，可配置
- 存储直接写入目标路径，避免临时文件二次拷贝
- 并发分片上传支持（tus 协议扩展）
- 上传进度通过 SSE 推送到前端

### 8.2 内存队列设计

```go
// 队列核心结构
type TaskQueue struct {
    ch       chan *Task        // 任务通道
    workers  int               // Worker 数量
    wg       sync.WaitGroup    // 等待组
    handlers map[string]TaskHandler // 任务处理器
}

// 提交任务
func (q *TaskQueue) Submit(task *Task) error {
    select {
    case q.ch <- task:
        return nil
    default:
        return ErrQueueFull
    }
}

// 启动 Worker Pool
func (q *TaskQueue) Start() {
    for i := 0; i < q.workers; i++ {
        q.wg.Add(1)
        go q.worker()
    }
}

// Worker 循环
func (q *TaskQueue) worker() {
    defer q.wg.Done()
    for task := range q.ch {
        handler := q.handlers[task.Type]
        handler.Handle(task)
    }
}
```

**关键配置**:
- 队列缓冲大小: 100 (可配置)
- Worker 数量: 5 (可配置)
- 任务超时: 30 分钟 (可配置)
- 任务优先级: 不实现优先级，FIFO 顺序

### 8.3 SQLite 并发策略

```go
// SQLite 连接配置
db, err := gorm.Open(sqlite.Open("file:data/ansiblelite.db?_journal_mode=WAL&_busy_timeout=5000"), &gorm.Config{})
```

**关键配置**:
- WAL 模式: 允许并发读，写不阻塞读
- busy_timeout: 写冲突时等待 5 秒
- 连接池: MaxOpenConns=1 (SQLite 写串行)，MaxIdleConns=2
- 长查询: 任务输出等大表使用分页查询
- 定期 VACUUM: 可配置自动清理

### 8.4 凭据安全

- 敆感字段（密码、私钥、Token）使用 AES-256-GCM 加密存储
- 加密密钥从环境变量 `ANSIBLELITE_SECRET_KEY` 读取
- API 返回凭据列表时，敏感字段掩码显示 (`******`)
- 日志中禁止输出敏感信息

### 8.5 Ansible Runtime 隔离

每次执行任务时:
1. 创建独立临时目录 `/tmp/ansiblelite-task-{uuid}/`
2. 根据任务配置动态生成:
   - `ansible.cfg` (从配置集生成)
   - `inventory` (从主机清单生成)
   - `group_vars/` (从数据库生成 YAML 文件)
   - `host_vars/` (从数据库生成 YAML 文件)
   - `roles/` (符号链接或拷贝)
   - `playbook.yml` (组装生成)
   - `plugins/` (符号链接到启用的插件)
3. 写入 SSH Key 到临时文件 (权限 600)
4. 执行 `ansible-playbook` 命令
5. 实时捕获输出
6. 执行完成后清理临时目录和 SSH Key 文件

```go
func (r *Runner) buildWorkDir(task *Task) error {
    dir := filepath.Join(os.TempDir(), "ansiblelite-task-"+task.ID)
    
    // 1. 生成 ansible.cfg
    r.generateAnsibleCfg(dir, task.AnsibleConfigID)
    
    // 2. 生成 inventory
    r.generateInventory(dir, task.HostIDs, task.GroupIDs)
    
    // 3. 生成 group_vars / host_vars
    r.generateVars(dir, task.GroupIDs, task.HostIDs)
    
    // 4. 链接 roles
    r.linkRoles(dir, task.RoleIDs)
    
    // 5. 生成 playbook.yml
    r.generatePlaybook(dir, task.PlaybookID)
    
    // 6. 链接插件
    r.linkPlugins(dir)
    
    // 7. 链接制品
    r.linkArtifacts(dir, task.ArtifactIDs)
    
    return nil
}
```

---

## 9. 部署方案

### 9.1 单二进制部署

```bash
# 1. 下载二进制
curl -L https://github.com/ansiblelite/ansiblelite/releases/latest/download/ansiblelite-linux-amd64 -o /usr/local/bin/ansiblelite
chmod +x /usr/local/bin/ansiblelite

# 2. 初始化
ansiblelite init --data-dir /opt/ansiblelite/data

# 3. 启动
ansiblelite serve --port 8080 --data-dir /opt/ansiblelite/data

# 4. (可选) 创建 systemd 服务
cat > /etc/systemd/system/ansiblelite.service << 'EOF'
[Unit]
Description=AnsibleLite Server
After=network.target

[Service]
Type=simple
User=ansiblelite
Group=ansiblelite
ExecStart=/usr/local/bin/ansiblelite serve --port 8080 --data-dir /opt/ansiblelite/data
Restart=always
RestartSec=5
Environment=ANSIBLELITE_SECRET_KEY=your-secret-key

[Install]
WantedBy=multi-user.target
EOF

systemctl enable ansiblelite
systemctl start ansiblelite
```

### 9.2 数据目录结构

```
/opt/ansiblelite/
├── data/
│   ├── ansiblelite.db          # SQLite 数据库
│   ├── artifacts/              # 制品包存储
│   │   └── {artifact_id}/
│   │       └── {version}/
│   │           └── {filename}
│   ├── roles/                  # Roles 存储
│   │   └── {role_name}/
│   │       ├── tasks/
│   │       ├── handlers/
│   │       ├── templates/
│   │       ├── files/
│   │       ├── vars/
│   │       └── defaults/
│   ├── plays/                  # Plays 存储
│   │   └── {play_id}.yml
│   ├── playbooks/              # Playbooks 存储
│   │   └── {playbook_id}.yml
│   ├── plugins/                # 插件存储
│   │   ├── modules/
│   │   ├── filters/
│   │   ├── callback/
│   │   ├── connection/
│   │   └── lookup/
│   ├── uploads/                # 临时上传目录
│   └── logs/                   # 应用日志
└── config.yaml                 # 应用配置文件 (可选)
```

### 9.3 配置文件

```yaml
# config.yaml
server:
  port: 8080
  host: "0.0.0.0"
  base_url: ""                     # 外部访问 URL (可选)

data_dir: "./data"                  # 数据目录

database:
  path: "./data/ansiblelite.db"
  journal_mode: "WAL"
  busy_timeout: 5000

queue:
  buffer_size: 100
  workers: 5
  task_timeout: 1800                # 任务超时(秒)

upload:
  max_file_size: 5368709120         # 5GB
  chunk_size: 5242880               # 5MB

auth:
  enabled: true
  secret_key: ""                    # 从环境变量 ANSIBLELITE_SECRET_KEY 读取
  session_max_age: 86400

log:
  level: "info"                     # debug/info/warn/error
  file: "./data/logs/ansiblelite.log"
  max_size: 100                     # MB
  max_backups: 5
  max_age: 30                       # days

ansible:
  path: "/usr/bin/ansible-playbook"  # ansible-playbook 路径
  private_key_dir: "./data/keys"     # 临时 SSH Key 存储目录
```

### 9.4 系统依赖

| 依赖 | 版本 | 说明 |
|------|------|------|
| ansible | ≥ 2.12 | 核心依赖 |
| ansible-core | ≥ 2.12 | 含 ansible-playbook 命令 |
| python3 | ≥ 3.8 | Ansible 运行时 |
| sshpass | latest | 密码认证时需要(可选) |
| git | latest | 从 Git 拉取 Role 时需要(可选) |

### 9.5 Docker 部署 (可选)

```dockerfile
FROM python:3.11-slim

RUN pip install --no-cache-dir ansible-core>=2.12 sshpass

COPY ansiblelite /usr/local/bin/ansiblelite
RUN chmod +x /usr/local/bin/ansiblelite

VOLUME /data
EXPOSE 8080

ENTRYPOINT ["ansiblelite"]
CMD ["serve", "--data-dir", "/data"]
```

```bash
docker run -d \
    --name ansiblelite \
    -p 8080:8080 \
    -v /opt/ansiblelite/data:/data \
    -e ANSIBLELITE_SECRET_KEY=your-secret-key \
    ansiblelite:latest
```

---

## 10. 开发路线图

### Phase 1: MVP (核心部署能力)

**目标**: 能通过平台执行 Ansible Playbook 完成服务部署。

- [ ] 项目脚手架 (Go + Gin + GORM + SQLite)
- [ ] 前端脚手架 (React + Ant Design + Vite)
- [ ] 主机清单管理 (CRUD + Inventory 生成)
- [ ] 凭据管理 (SSH Key / 密码)
- [ ] Playbook 管理 (创建/编辑/删除)
- [ ] Roles 管理 (上传/列表)
- [ ] 任务执行引擎 (提交/执行/实时输出)
- [ ] group_vars / host_vars 基础管理
- [ ] Ansible 配置管理
- [ ] 单二进制构建与嵌入前端资源

### Phase 2: 增强能力

**目标**: 补全可视化与编排能力。

- [ ] 服务拓扑管理 (可视化 + 服务-主机绑定)
- [ ] group_vars 可视化 (YAML/表单双模式)
- [ ] Plays 管理 (上传/在线编辑)
- [ ] Playbook 可视化编排 (拖拽组合 Plays/Roles)
- [ ] Web Playbook 编辑器 (CodeMirror 6)
- [ ] 制品包管理 (tus 大文件上传)
- [ ] 自定义插件管理
- [ ] 通知系统 (邮件/Webhook)

### Phase 3: 运维增强

**目标**: 完善运维和信息管理能力。

- [ ] 服务配置管理 (模板化)
- [ ] 定时任务 (Cron)
- [ ] 操作审计日志
- [ ] 通知规则细化 (按条件/按 Playbook)
- [ ] Dashboard (执行统计/主机状态/服务状态)
- [ ] Inventory 脚本支持 (动态 Inventory)
- [ ] 从 Ansible Galaxy 拉取 Role
- [ ] 批量操作 (批量执行/批量部署)

### Phase 4: 生态与体验

**目标**: 提升易用性和扩展性。

- [ ] API Token 认证 (CI/CD 集成)
- [ ] OpenAPI 文档
- [ ] 命令行工具 (ansiblelite-cli)
- [ ] 导入/导出 (项目配置备份迁移)
- [ ] 主题切换 (明/暗)
- [ ] 国际化 (i18n)
- [ ] 插件市场 (社区共享)

---

## 11. 附录

### 11.1 与 Ansible Semaphore 的对比补充

Ansible Semaphore (v2.x) 是当前最接近的开源方案，但有以下差距:

| 维度 | Semaphore | AnsibleLite |
|------|-----------|-------------|
| 设计理念 | 通用 Ansible UI | 项目级部署平台 |
| 数据库 | MySQL/PostgreSQL/BoltDB | SQLite (WAL) |
| 拓扑管理 | 无 | 内置 |
| 变量管理 | 环境/密钥(扁平) | group_vars/表单(结构化) |
| 制品管理 | 无 | 有(大文件) |
| 插件管理 | 无 | 有 |
| Playbook 编辑 | 无 | Web 编辑器 |
| 编排能力 | 单 Playbook 执行 | 多 Play 组合编排 |
| 部署方式 | Docker/二进制 | 单二进制(含前端) |
| 通知 | 邮件/Slack | 邮件/Webhook/钉钉/企微 |

### 11.2 技术风险与应对

| 风险 | 影响 | 应对 |
|------|------|------|
| SQLite 写并发瓶颈 | 高并发写入时性能下降 | WAL 模式 + 写串行化 + 批量写入 |
| 内存队列数据丢失 | 进程崩溃时未执行任务丢失 | 任务提交即持久化到 SQLite，重启后恢复 pending 状态任务 |
| 大文件上传中断 | 网络不稳定导致上传失败 | tus 协议支持断点续传 |
| Ansible 版本兼容 | 不同 Ansible 版本行为差异 | 记录 ansible 版本，核心功能仅依赖稳定 API |
| 临时文件残留 | 磁盘空间占用 | 执行完成后清理，启动时扫描残留 |
| 凭据泄露 | 安全风险 | AES-GCM 加密存储，密钥从环境变量读取 |

### 11.3 项目目录结构 (Go 后端)

```
ansiblelite/
├── cmd/
│   └── server/
│       └── main.go              # 入口
├── internal/
│   ├── config/                  # 配置管理
│   ├── handler/                 # HTTP Handler
│   │   ├── host.go
│   │   ├── group.go
│   │   ├── service.go
│   │   ├── playbook.go
│   │   ├── role.go
│   │   ├── artifact.go
│   │   ├── plugin.go
│   │   ├── task.go
│   │   └── notification.go
│   ├── service/                 # 业务逻辑
│   │   ├── inventory.go         # Inventory 生成
│   │   ├── topology.go          # 拓扑管理
│   │   ├── vars.go              # 变量管理
│   │   ├── runner.go            # 任务执行
│   │   ├── artifact.go          # 制品管理
│   │   └── notifier.go          # 通知
│   ├── model/                   # 数据模型
│   │   ├── host.go
│   │   ├── group.go
│   │   ├── service.go
│   │   ├── playbook.go
│   │   └── ...
│   ├── queue/                   # 内存队列
│   │   └── queue.go
│   ├── store/                   # 数据访问层
│   │   └── sqlite.go
│   ├── crypto/                  # 加密工具
│   │   └── aes.go
│   └── middleware/              # HTTP 中间件
│       ├── auth.go
│       ├── audit.go
│       └── upload.go
├── web/                         # 前端源码
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Hosts/
│   │   │   ├── Topology/
│   │   │   ├── Playbooks/
│   │   │   ├── Artifacts/
│   │   │   └── ...
│   │   ├── components/
│   │   │   ├── VarEditor/       # group_vars 编辑器
│   │   │   ├── PlaybookEditor/  # Playbook 编辑器
│   │   │   ├── TopologyGraph/   # 拓扑图
│   │   │   └── TaskOutput/      # 任务输出终端
│   │   └── ...
│   └── dist/                    # 构建产物 (embed 到二进制)
├── embed.go                     # 嵌入前端静态资源
├── go.mod
├── go.sum
├── Makefile
└── README.md
```

### 11.4 关键开源依赖

| 库 | 用途 |
|---|------|
| gin-gonic/gin | HTTP 框架 |
| gorm.io/gorm + gorm.io/driver/sqlite | ORM + SQLite 驱动 |
| github.com/google/uuid | UUID 生成 |
| github.com/golang-jwt/jwt | JWT 认证 |
| gopkg.in/yaml.v3 | YAML 解析 |
| github.com/eventials/go-tus | tus 上传协议 |
| github.com/creack/pty | PTY 支持(Ansible 彩色输出) |
| github.com/robfig/cron | Cron 定时任务 |
| github.com/mattn/go-sqlite3 | SQLite CGO 驱动 |

---

> 本文档为 AnsibleLite 平台的设计初稿，后续根据实际开发反馈持续迭代。
