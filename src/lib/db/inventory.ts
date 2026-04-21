/**
 * Inventory 生成器
 * 根据数据库中的主机和主机组信息，动态生成 Ansible inventory 文件
 * 支持不同连接类型（ssh/http/local），正确处理 ansible_ssh_* 与 ansible_http_* 变量
 */

import { getDb } from './index';
import path from 'path';
import fs from 'fs';
import yaml from 'js-yaml';

// Inventory 生成结果
export interface InventoryResult {
  inventoryPath: string;   // inventory 文件路径
  varsDir: string;         // group_vars/host_vars 目录
  workDir: string;         // 工作目录
}

/**
 * 为一次任务执行生成完整的 Ansible 工作目录
 * 包括 inventory、group_vars、host_vars、ansible.cfg、roles、playbook
 */
export function generateWorkDir(params: {
  taskId: string;
  playbookContent: string;
  hostIds?: number[];
  groupIds?: number[];
  ansibleConfig?: string;
  roleIds?: number[];
  artifactPaths?: Record<string, string>;
  extraVars?: Record<string, string>;
}): InventoryResult {
  const db = getDb();
  const workDir = path.join(process.cwd(), 'data', 'tmp', `task-${params.taskId}`);

  // 清理并创建工作目录
  if (fs.existsSync(workDir)) {
    fs.rmSync(workDir, { recursive: true });
  }
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(path.join(workDir, 'group_vars'), { recursive: true });
  fs.mkdirSync(path.join(workDir, 'host_vars'), { recursive: true });
  fs.mkdirSync(path.join(workDir, 'roles'), { recursive: true });

  // 1. 生成 ansible.cfg
  generateAnsibleCfg(workDir, params.ansibleConfig);

  // 2. 生成 inventory
  generateInventory(workDir, params.hostIds, params.groupIds);

  // 3. 生成 group_vars
  generateGroupVars(workDir, params.groupIds);

  // 4. 生成 host_vars
  generateHostVars(workDir, params.hostIds);

  // 5. 链接 roles
  if (params.roleIds && params.roleIds.length > 0) {
    linkRoles(workDir, params.roleIds);
  }

  // 6. 写入 playbook
  fs.writeFileSync(path.join(workDir, 'playbook.yml'), params.playbookContent, 'utf-8');

  // 7. 注入 extra_vars（制品路径等）
  if (params.extraVars && Object.keys(params.extraVars).length > 0) {
    const extraVarsPath = path.join(workDir, 'group_vars', 'all.yml');
    let allVars: Record<string, unknown> = {};
    if (fs.existsSync(extraVarsPath)) {
      const content = fs.readFileSync(extraVarsPath, 'utf-8');
      allVars = (yaml.load(content) as Record<string, unknown>) || {};
    }
    Object.assign(allVars, params.extraVars);
    fs.writeFileSync(extraVarsPath, yaml.dump(allVars), 'utf-8');
  }

  return {
    inventoryPath: path.join(workDir, 'inventory'),
    varsDir: workDir,
    workDir,
  };
}

/**
 * 生成 ansible.cfg
 * 根据启用的插件自动注入插件路径
 */
function generateAnsibleCfg(workDir: string, customConfig?: string): void {
  const db = getDb();

  // 获取启用的插件
  const enabledPlugins = db.prepare(
    'SELECT DISTINCT type FROM plugins WHERE enabled = 1'
  ).all() as { type: string }[];

  // 插件类型到 ansible.cfg 配置项的映射
  const pluginTypeMap: Record<string, string> = {
    module: 'library',
    filter: 'filter_plugins',
    callback: 'callback_plugins',
    connection: 'connection_plugins',
    lookup: 'lookup_plugins',
    strategy: 'strategy_plugins',
  };

  let config = customConfig || '';

  // 如果没有自定义配置，使用默认配置
  if (!config) {
    const defaultCfg = db.prepare(
      "SELECT config FROM ansible_configs WHERE is_default = 1 LIMIT 1"
    ).get() as { config: string } | undefined;
    config = defaultCfg?.config || '[defaults]\nhost_key_checking = False\n';
  }

  // 注入插件路径到 [defaults] 段
  if (enabledPlugins.length > 0) {
    const dataDir = path.join(process.cwd(), 'data');
    let pluginLines = '';
    for (const plugin of enabledPlugins) {
      const cfgKey = pluginTypeMap[plugin.type];
      if (cfgKey) {
        const pluginPath = path.join(dataDir, 'plugins', plugin.type === 'module' ? 'modules' : plugin.type);
        pluginLines += `${cfgKey} = ${pluginPath}\n`;
      }
    }

    // 在 [defaults] 段后插入插件路径
    if (config.includes('[defaults]')) {
      config = config.replace('[defaults]', `[defaults]\n${pluginLines}`);
    } else {
      config = `[defaults]\n${pluginLines}\n${config}`;
    }
  }

  // 设置标准输出回调为 json 以便解析结果
  if (!config.includes('stdout_callback')) {
    if (config.includes('[defaults]')) {
      config = config.replace('[defaults]', '[defaults]\nstdout_callback = json\ncallback_enabled = json\n');
    }
  }

  // 添加 inventory 路径
  if (!config.includes('inventory')) {
    if (config.includes('[defaults]')) {
      config = config.replace('[defaults]', '[defaults]\ninventory = ./inventory\n');
    }
  }

  fs.writeFileSync(path.join(workDir, 'ansible.cfg'), config, 'utf-8');
}

/**
 * 生成 inventory 文件（INI 格式）
 * 核心逻辑：根据主机的 connection_type 正确设置连接变量
 * - ssh: ansible_connection=ssh, ansible_ssh_host, ansible_ssh_port 等
 * - http: ansible_connection=http, ansible_http_api_endpoint, ansible_http_token 等
 * - local: ansible_connection=local
 */
function generateInventory(workDir: string, hostIds?: number[], groupIds?: number[]): void {
  const db = getDb();
  const lines: string[] = [];

  // 获取目标主机
  let hosts: Array<{
    id: number;
    name: string;
    ip: string;
    ssh_port: number;
    connection_type: string;
    http_endpoint: string | null;
    http_token: string | null;
    credential_id: number | null;
  }>;

  if (hostIds && hostIds.length > 0) {
    hosts = db.prepare(
      `SELECT id, name, ip, ssh_port, connection_type, http_endpoint, http_token, credential_id
       FROM hosts WHERE id IN (${hostIds.map(() => '?').join(',')}) AND status = 'active'`
    ).all(...hostIds) as typeof hosts;
  } else if (groupIds && groupIds.length > 0) {
    hosts = db.prepare(
      `SELECT DISTINCT h.id, h.name, h.ip, h.ssh_port, h.connection_type, h.http_endpoint, h.http_token, h.credential_id
       FROM hosts h
       JOIN host_group_members hgm ON h.id = hgm.host_id
       WHERE hgm.group_id IN (${groupIds.map(() => '?').join(',')}) AND h.status = 'active'`
    ).all(...groupIds) as typeof hosts;
  } else {
    hosts = db.prepare(
      `SELECT id, name, ip, ssh_port, connection_type, http_endpoint, http_token, credential_id
       FROM hosts WHERE status = 'active'`
    ).all() as typeof hosts;
  }

  // 获取凭据缓存
  const credentialCache = new Map<number, { username: string; private_key: string | null; password: string | null; token: string | null }>();
  const creds = db.prepare('SELECT id, username, private_key, password, token FROM credentials').all() as Array<{
    id: number; username: string; private_key: string | null; password: string | null; token: string | null;
  }>;
  for (const c of creds) {
    credentialCache.set(c.id, c);
  }

  // 写入 ungrouped 主机
  const groupedHostIds = new Set(
    (db.prepare('SELECT DISTINCT host_id FROM host_group_members').all() as Array<{ host_id: number }>).map(r => r.host_id)
  );
  const ungroupedHosts = hosts.filter(h => !groupedHostIds.has(h.id));

  if (ungroupedHosts.length > 0) {
    lines.push('[ungrouped]');
    for (const host of ungroupedHosts) {
      const hostVars = buildHostVars(host, credentialCache);
      lines.push(`${host.name} ${hostVars}`);
    }
    lines.push('');
  }

  // 写入各主机组
  const groups = db.prepare('SELECT id, name FROM host_groups ORDER BY name').all() as Array<{ id: number; name: string }>;
  for (const group of groups) {
    const groupHosts = db.prepare(
      `SELECT h.id, h.name, h.ip, h.ssh_port, h.connection_type, h.http_endpoint, h.http_token, h.credential_id
       FROM hosts h
       JOIN host_group_members hgm ON h.id = hgm.host_id
       WHERE hgm.group_id = ? AND h.status = 'active'`
    ).all(group.id) as typeof hosts;

    // 只包含在目标主机列表中的主机
    const targetHostIds = new Set(hosts.map(h => h.id));
    const filteredHosts = groupHosts.filter(h => targetHostIds.has(h.id));

    if (filteredHosts.length > 0) {
      lines.push(`[${group.name}]`);
      for (const host of filteredHosts) {
        const hostVars = buildHostVars(host, credentialCache);
        lines.push(`${host.name} ${hostVars}`);
      }
      lines.push('');
    }
  }

  // 处理嵌套组
  for (const group of groups) {
    const children = db.prepare(
      'SELECT name FROM host_groups WHERE parent_id = ?'
    ).all(group.id) as Array<{ name: string }>;

    if (children.length > 0) {
      lines.push(`[${group.name}:children]`);
      for (const child of children) {
        lines.push(child.name);
      }
      lines.push('');
    }
  }

  fs.writeFileSync(path.join(workDir, 'inventory'), lines.join('\n'), 'utf-8');
}

/**
 * 根据主机的连接类型构建 Ansible 主机变量字符串
 * 关键设计：不同连接类型使用不同的变量前缀，互不冲突
 */
function buildHostVars(
  host: {
    name: string;
    ip: string;
    ssh_port: number;
    connection_type: string;
    http_endpoint: string | null;
    http_token: string | null;
    credential_id: number | null;
  },
  credentialCache: Map<number, { username: string; private_key: string | null; password: string | null; token: string | null }>
): string {
  const vars: string[] = [];

  // 所有连接类型通用的变量
  vars.push(`ansible_host=${host.ip}`);

  switch (host.connection_type) {
    case 'ssh':
      vars.push('ansible_connection=ssh');
      vars.push(`ansible_ssh_host=${host.ip}`);
      vars.push(`ansible_ssh_port=${host.ssh_port}`);
      // 添加 SSH 凭据相关变量
      if (host.credential_id) {
        const cred = credentialCache.get(host.credential_id);
        if (cred) {
          vars.push(`ansible_ssh_user=${cred.username}`);
          if (cred.private_key) {
            // SSH 私钥路径将在执行时写入临时文件
            vars.push(`ansible_ssh_private_key_file=/tmp/ansiblelite-key-${host.credential_id}`);
          } else if (cred.password) {
            vars.push(`ansible_ssh_pass=${cred.password}`);
          }
        }
      }
      break;

    case 'http':
      // HTTP 连接插件：不使用 ansible_ssh_* 变量
      vars.push('ansible_connection=http');
      if (host.http_endpoint) {
        vars.push(`ansible_http_api_endpoint=${host.http_endpoint}`);
      }
      if (host.http_token) {
        vars.push(`ansible_http_token=${host.http_token}`);
      }
      // HTTP 认证凭据
      if (host.credential_id) {
        const cred = credentialCache.get(host.credential_id);
        if (cred) {
          if (cred.username) {
            vars.push(`ansible_http_user=${cred.username}`);
          }
          if (cred.password) {
            vars.push(`ansible_http_password=${cred.password}`);
          }
          if (cred.token) {
            vars.push(`ansible_http_token=${cred.token}`);
          }
        }
      }break;

    case 'local':
      vars.push('ansible_connection=local');
      break;

    default:
      vars.push(`ansible_connection=${host.connection_type}`);
  }

  return vars.join(' ');
}

/**
 * 生成 group_vars YAML 文件
 */
function generateGroupVars(workDir: string, groupIds?: number[]): void {
  const db = getDb();

  // 先处理 all 组（所有主机的公共变量）
  const allVars: Record<string, unknown> = {};
  const allGroup = db.prepare("SELECT group_vars FROM host_groups WHERE name = 'all'").get() as { group_vars: string } | undefined;
  if (allGroup?.group_vars) {
    try {
      Object.assign(allVars, JSON.parse(allGroup.group_vars));
    } catch { /* 忽略解析错误 */ }
  }

  if (Object.keys(allVars).length > 0) {
    fs.writeFileSync(
      path.join(workDir, 'group_vars', 'all.yml'),
      yaml.dump(allVars),
      'utf-8'
    );
  }

  // 处理指定组或所有组
  let groups: Array<{ id: number; name: string; group_vars: string }>;
  if (groupIds && groupIds.length > 0) {
    groups = db.prepare(
      `SELECT id, name, group_vars FROM host_groups WHERE id IN (${groupIds.map(() => '?').join(',')})`
    ).all(...groupIds) as typeof groups;
  } else {
    groups = db.prepare('SELECT id, name, group_vars FROM host_groups').all() as typeof groups;
  }

  for (const group of groups) {
    if (group.name === 'all' || !group.group_vars) continue;
    try {
      const vars = JSON.parse(group.group_vars);
      if (Object.keys(vars).length > 0) {
        fs.writeFileSync(
          path.join(workDir, 'group_vars', `${group.name}.yml`),
          yaml.dump(vars),
          'utf-8'
        );
      }
    } catch { /* 忽略解析错误 */ }
  }
}

/**
 * 生成 host_vars YAML 文件
 */
function generateHostVars(workDir: string, hostIds?: number[]): void {
  const db = getDb();
  let hosts: Array<{ id: number; name: string; host_vars: string }>;

  if (hostIds && hostIds.length > 0) {
    hosts = db.prepare(
      `SELECT id, name, host_vars FROM hosts WHERE id IN (${hostIds.map(() => '?').join(',')})`
    ).all(...hostIds) as typeof hosts;
  } else {
    hosts = db.prepare('SELECT id, name, host_vars FROM hosts').all() as typeof hosts;
  }

  for (const host of hosts) {
    if (!host.host_vars || host.host_vars === '{}') continue;
    try {
      const vars = JSON.parse(host.host_vars);
      if (Object.keys(vars).length > 0) {
        fs.writeFileSync(
          path.join(workDir, 'host_vars', `${host.name}.yml`),
          yaml.dump(vars),
          'utf-8'
        );
      }
    } catch { /* 忽略解析错误 */ }
  }
}

/**
 * 链接 Roles 到工作目录
 */
function linkRoles(workDir: string, roleIds: number[]): void {
  const db = getDb();
  const roles = db.prepare(
    `SELECT id, name, path FROM roles WHERE id IN (${roleIds.map(() => '?').join(',')}) AND enabled = 1`
  ).all(...roleIds) as Array<{ id: number; name: string; path: string }>;

  for (const role of roles) {
    const srcPath = path.isAbsolute(role.path) ? role.path : path.join(process.cwd(), 'data', role.path);
    const destPath = path.join(workDir, 'roles', role.name);
    if (fs.existsSync(srcPath)) {
      // 使用符号链接避免拷贝大文件
      fs.symlinkSync(srcPath, destPath);
    }
  }
}

/**
 * 清理任务工作目录
 */
export function cleanupWorkDir(taskId: string): void {
  const workDir = path.join(process.cwd(), 'data', 'tmp', `task-${taskId}`);
  if (fs.existsSync(workDir)) {
    fs.rmSync(workDir, { recursive: true });
  }
  // 清理临时 SSH Key 文件
  const keyFiles = fs.readdirSync('/tmp').filter(f => f.startsWith('ansiblelite-key-'));
  for (const f of keyFiles) {
    try { fs.unlinkSync(path.join('/tmp', f)); } catch { /* 忽略 */ }
  }
}
