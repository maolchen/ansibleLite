/**
 * 任务详情 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 获取任务详情
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const task = db.prepare('SELECT * FROM task_records WHERE id = ?').get(id);

    if (!task) {
      return NextResponse.json({ success: false, error: '任务不存在' }, { status: 404 });
    }

    // 获取最近的输出（限制 100 条）
    const outputs = db.prepare(`
      SELECT stream, content, line_no, timestamp
      FROM task_outputs
      WHERE task_id = ?
      ORDER BY line_no DESC LIMIT 100
    `).all(id);

    return NextResponse.json({ success: true, data: { ...task, outputs: outputs.reverse() } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
