/**
 * 组变量管理 API
 * GET /api/v1/groups/[id]/vars  - 获取组变量
 * PUT /api/v1/groups/[id]/vars  - 更新组变量
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 获取组变量
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const group = db.prepare('SELECT id, name, group_vars FROM host_groups WHERE id = ?').get(id);

    if (!group) {
      return NextResponse.json({ success: false, error: '主机组不存在' }, { status: 404 });
    }

    let vars: Record<string, unknown> = {};
    try {
      vars = JSON.parse((group as { group_vars: string }).group_vars || '{}');
    } catch { /* 忽略 */ }

    return NextResponse.json({
      success: true,
      data: {
        group_id: (group as { id: number }).id,
        group_name: (group as { name: string }).name,
        vars,
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 更新组变量
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();
    const { vars } = body;

    db.prepare(`
      UPDATE host_groups SET group_vars = ?, updated_at = datetime('now', 'localtime') WHERE id = ?
    `).run(JSON.stringify(vars || {}), id);

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
