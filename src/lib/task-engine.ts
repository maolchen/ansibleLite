/**
 * 任务执行引擎
 * 内存队列 + Worker Pool + SSE 实时输出
 */

import { v4 as uuidv4 } from 'uuid';
import { getDb } from './db/index';
import { generateWorkDir, cleanupWorkDir } from './db/inventory';
import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';

// 任务定义
interface Task {
  id: string;
  playbookId: number;
  playbookName: string;
  hostIds?: number[];
  groupIds?: number[];
  ansibleConfigId?: number;
  extraVars?: Record<string, string>;
  timeout?: number;
}

// SSE 订阅者
type SSESubscriber = (event: string, data: unknown) => void;

// 全局状态
const taskSubscribers = new Map<string, Set<SSESubscriber>>();
const runningProcesses = new Map<string, ChildProcess>();
const isWorkerStarted = false;

// 内存队列
const taskQueue: Task[] = [];
const MAX_CONCURRENT = 5;
let activeWorkers = 0;

/**
 * 提交任务到队列
 */
export function submitTask(params: {
  playbookId: number;
  hostIds?: number[];
  groupIds?: number[];
  ansibleConfigId?: number;
  extraVars?: Record<string, string>;
  timeout?: number;
}): string {
  const db = getDb();
  const taskId = uuidv4();

  // 获取 Playbook 信息
  const playbook = db.prepare('SELECT id, name, content FROM playbooks WHERE id = ?').get(params.playbookId) as {
    id: number; name: string; content: string;
  } | undefined;

  if (!playbook) {
    throw new Error('Playbook 不存在');
  }

  // 创建任务记录
  db.prepare(`
    INSERT INTO task_records (id, playbook_id, playbook_name, status, trigger, extra_vars)
    VALUES (?, ?, ?, 'pending', 'manual', ?)
  `).run(taskId, params.playbookId, playbook.name, JSON.stringify(params.extraVars || {}));

  // 入队
  const task: Task = {
    id: taskId,
    playbookId: params.playbookId,
    playbookName: playbook.name,
    hostIds: params.hostIds,
    groupIds: params.groupIds,
    ansibleConfigId: params.ansibleConfigId,
    extraVars: params.extraVars,
    timeout: params.timeout,
  };
  taskQueue.push(task);

  // 尝试启动 Worker
  processQueue();

  return taskId;
}

/**
 * 处理队列
 */
function processQueue(): void {
  while (taskQueue.length > 0 && activeWorkers < MAX_CONCURRENT) {
    const task = taskQueue.shift();
    if (task) {
      activeWorkers++;
      executeTask(task).finally(() => {
        activeWorkers--;
        processQueue();
      });
    }
  }
}

/**
 * 执行单个任务
 */
async function executeTask(task: Task): Promise<void> {
  const db = getDb();
  const startTime = new Date().toISOString();

  // 更新状态为 running
  db.prepare(`
    UPDATE task_records SET status = 'running', started_at = ? WHERE id = ?
  `).run(startTime, task.id);

  // 通知订阅者
  notifySubscribers(task.id, 'task_start', { task_id: task.id, started_at: startTime });

  try {
    // 获取 Playbook 内容
    const playbook = db.prepare('SELECT content FROM playbooks WHERE id = ?').get(task.playbookId) as { content: string } | undefined;
    if (!playbook) throw new Error('Playbook 不存在');

    // 获取 Ansible 配置
    let ansibleConfig = '';
    if (task.ansibleConfigId) {
      const cfg = db.prepare('SELECT config FROM ansible_configs WHERE id = ?').get(task.ansibleConfigId) as { config: string } | undefined;
      ansibleConfig = cfg?.config || '';
    }

    // 获取 Playbook 关联的 Roles
    const roles = db.prepare(`
      SELECT r.id, r.path FROM roles r
      WHERE r.enabled = 1
    `).all() as Array<{ id: number; path: string }>;

    // 生成工作目录
    const workResult = generateWorkDir({
      taskId: task.id,
      playbookContent: playbook.content,
      hostIds: task.hostIds,
      groupIds: task.groupIds,
      ansibleConfig: ansibleConfig || undefined,
      roleIds: roles.map(r => r.id),
      extraVars: task.extraVars,
    });

    // 写入临时 SSH Key 文件
    writeSshKeys(task.hostIds, task.groupIds);

    // 执行 ansible-playbook
    const result = await runAnsiblePlaybook(task.id, workResult.workDir, task.timeout);

    // 更新任务记录
    const finishTime = new Date().toISOString();
    db.prepare(`
      UPDATE task_records
      SET status = ?, exit_code = ?, result_summary = ?, finished_at = ?
      WHERE id = ?
    `).run(
      result.exitCode === 0 ? 'success' : 'failed',
      result.exitCode,
      JSON.stringify(result.summary),
      finishTime,
      task.id
    );

    // 通知完成
    notifySubscribers(task.id, 'task_complete', {
      task_id: task.id,
      exit_code: result.exitCode,
      duration: result.duration,
      summary: result.summary,
      finished_at: finishTime,
    });
  } catch (error) {
    const finishTime = new Date().toISOString();
    const errMsg = error instanceof Error ? error.message : String(error);

    db.prepare(`
      UPDATE task_records SET status = 'failed', exit_code = 1, result_summary = ?, finished_at = ? WHERE id = ?
    `).run(JSON.stringify({ error: errMsg }), finishTime, task.id);

    notifySubscribers(task.id, 'task_error', {
      task_id: task.id,
      error: errMsg,
      finished_at: finishTime,
    });
  } finally {
    // 清理工作目录
    cleanupWorkDir(task.id);
  }
}

/**
 * 运行 ansible-playbook 命令
 */
function runAnsiblePlaybook(
  taskId: string,
  workDir: string,
  timeout?: number
): Promise<{ exitCode: number; summary: Record<string, unknown>; duration: string }> {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const timeoutMs = (timeout || 1800) * 1000;

    const proc = spawn('ansible-playbook', ['playbook.yml', '-v'], {
      cwd: workDir,
      env: {
        ...process.env,
        ANSIBLE_CONFIG: path.join(workDir, 'ansible.cfg'),
        ANSIBLE_FORCE_COLOR: '0',
        // 禁用 Ansible 的 JSON 回调输出到控制台，我们自行解析
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    runningProcesses.set(taskId, proc);
    let lineNo = 0;

    // 处理 stdout
    proc.stdout?.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n');
      for (const line of lines) {
        if (!line.trim()) continue;
        lineNo++;

        // 存储到数据库
        try {
          const db = getDb();
          db.prepare(`
            INSERT INTO task_outputs (task_id, stream, content, line_no) VALUES (?, ?, ?, ?)
          `).run(taskId, 'stdout', line, lineNo);
        } catch { /* 忽略 */ }

        // 通知 SSE 订阅者
        notifySubscribers(taskId, 'task_output', {
          task_id: taskId,
          stream: 'stdout',
          line,
          line_no: lineNo,
        });
      }
    });

    // 处理 stderr
    proc.stderr?.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n');
      for (const line of lines) {
        if (!line.trim()) continue;
        lineNo++;

        try {
          const db = getDb();
          db.prepare(`
            INSERT INTO task_outputs (task_id, stream, content, line_no) VALUES (?, ?, ?, ?)
          `).run(taskId, 'stderr', line, lineNo);
        } catch { /* 忽略 */ }

        notifySubscribers(taskId, 'task_output', {
          task_id: taskId,
          stream: 'stderr',
          line,
          line_no: lineNo,
        });
      }
    });

    // 超时处理
    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      const db = getDb();
      db.prepare("UPDATE task_records SET status = 'timeout' WHERE id = ?").run(taskId);
      notifySubscribers(taskId, 'task_timeout', { task_id: taskId });
    }, timeoutMs);

    // 进程结束
    proc.on('close', (code) => {
      clearTimeout(timer);
      runningProcesses.delete(taskId);

      const duration = Math.round((Date.now() - startTime) / 1000);
      const exitCode = code ?? 1;

      // 尝试解析结果摘要
      let summary: Record<string, unknown> = {};
      try {
        const db = getDb();
        const lastLines = db.prepare(`
          SELECT content FROM task_outputs
          WHERE task_id = ? AND stream = 'stdout'
          ORDER BY line_no DESC LIMIT 5
        `).all(taskId) as Array<{ content: string }>;

        for (const row of lastLines) {
          try {
            const parsed = JSON.parse(row.content);
            if (parsed.stats || parsed.plays) {
              summary = parsed.stats || parsed;
              break;
            }
          } catch { /* 不是 JSON，忽略 */ }
        }
      } catch { /* 忽略 */ }

      resolve({ exitCode, summary, duration: `${duration}s` });
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      runningProcesses.delete(taskId);
      reject(err);
    });
  });
}

/**
 * 写入临时 SSH Key 文件
 */
function writeSshKeys(hostIds?: number[], groupIds?: number[]): void {
  const db = getDb();

  // 获取所有相关凭据
  const credentialIds: Set<number> = new Set();

  if (hostIds && hostIds.length > 0) {
    const hosts = db.prepare(
      `SELECT credential_id FROM hosts WHERE id IN (${hostIds.map(() => '?').join(',')}) AND credential_id IS NOT NULL`
    ).all(...hostIds) as Array<{ credential_id: number }>;
    hosts.forEach(h => credentialIds.add(h.credential_id));
  }

  if (groupIds && groupIds.length > 0) {
    const hosts = db.prepare(`
      SELECT h.credential_id FROM hosts h
      JOIN host_group_members hgm ON h.id = hgm.host_id
      WHERE hgm.group_id IN (${groupIds.map(() => '?').join(',')}) AND h.credential_id IS NOT NULL
    `).all(...groupIds) as Array<{ credential_id: number }>;
    hosts.forEach(h => credentialIds.add(h.credential_id));
  }

  // 写入临时 Key 文件
  for (const credId of credentialIds) {
    const cred = db.prepare('SELECT private_key FROM credentials WHERE id = ?').get(credId) as { private_key: string | null } | undefined;
    if (cred?.private_key) {
      const keyPath = `/tmp/ansiblelite-key-${credId}`;
      fs.writeFileSync(keyPath, cred.private_key, { mode: 0o600 });
    }
  }
}

/**
 * 取消任务
 */
export function cancelTask(taskId: string): boolean {
  const proc = runningProcesses.get(taskId);
  if (proc) {
    proc.kill('SIGTERM');
    runningProcesses.delete(taskId);
    const db = getDb();
    db.prepare("UPDATE task_records SET status = 'cancelled' WHERE id = ?").run(taskId);
    notifySubscribers(taskId, 'task_cancelled', { task_id: taskId });
    return true;
  }
  return false;
}

/**
 * 订阅任务 SSE 事件
 */
export function subscribeTask(taskId: string, callback: SSESubscriber): () => void {
  if (!taskSubscribers.has(taskId)) {
    taskSubscribers.set(taskId, new Set());
  }
  taskSubscribers.get(taskId)!.add(callback);

  // 返回取消订阅函数
  return () => {
    taskSubscribers.get(taskId)?.delete(callback);
    if (taskSubscribers.get(taskId)?.size === 0) {
      taskSubscribers.delete(taskId);
    }
  };
}

/**
 * 通知所有订阅者
 */
function notifySubscribers(taskId: string, event: string, data: unknown): void {
  const subscribers = taskSubscribers.get(taskId);
  if (subscribers) {
    for (const cb of subscribers) {
      try {
        cb(event, data);
      } catch { /* 忽略回调错误 */ }
    }
  }
}

/**
 * 获取任务历史输出（用于断线重连时加载历史）
 */
export function getTaskHistory(taskId: string): Array<{ stream: string; content: string; line_no: number }> {
  const db = getDb();
  return db.prepare(
    'SELECT stream, content, line_no FROM task_outputs WHERE task_id = ? ORDER BY line_no ASC'
  ).all(taskId) as Array<{ stream: string; content: string; line_no: number }>;
}
