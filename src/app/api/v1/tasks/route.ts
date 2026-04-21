/**
 * 任务执行 API
 * POST /api/v1/tasks/execute       - 提交执行任务
 * GET  /api/v1/tasks               - 获取任务列表
 * GET  /api/v1/tasks/[id]          - 获取任务详情
 * GET  /api/v1/tasks/[id]/output   - SSE 实时输出
 * POST /api/v1/tasks/[id]/cancel   - 取消任务
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { submitTask } from '@/lib/task-engine';

// 获取任务列表
export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 100);
    const offset = parseInt(searchParams.get('offset') || '0');
    const status = searchParams.get('status') || '';

    let sql = 'SELECT * FROM task_records WHERE 1=1';
    const params: unknown[] = [];

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }

    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const tasks = db.prepare(sql).all(...params);
    const total = db.prepare('SELECT COUNT(*) as count FROM task_records').get() as { count: number };

    return NextResponse.json({ success: true, data: tasks, total: total.count });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 提交执行任务
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { playbook_id, host_ids, group_ids, ansible_config_id, extra_vars, timeout } = body;

    if (!playbook_id) {
      return NextResponse.json({ success: false, error: 'Playbook ID 不能为空' }, { status: 400 });
    }

    const taskId = submitTask({
      playbookId: playbook_id,
      hostIds: host_ids,
      groupIds: group_ids,
      ansibleConfigId: ansible_config_id,
      extraVars: extra_vars,
      timeout: timeout,
    });

    return NextResponse.json({ success: true, data: { task_id: taskId } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
