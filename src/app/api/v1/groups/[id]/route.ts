/**
 * 主机组详情/更新/删除 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 更新主机组
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();
    const { name, parent_id, group_vars, description } = body;

    db.prepare(`
      UPDATE host_groups SET
        name = COALESCE(?, name),
        parent_id = COALESCE(?, parent_id),
        group_vars = COALESCE(?, group_vars),
        description = COALESCE(?, description),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      name ?? null, parent_id ?? null,
      group_vars !== undefined ? JSON.stringify(group_vars) : null,
      description ?? null, id
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 删除主机组
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    db.prepare('DELETE FROM host_groups WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
