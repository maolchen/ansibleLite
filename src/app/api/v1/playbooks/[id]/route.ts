/**
 * Playbook 详情/更新/删除 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 获取 Playbook 详情（含完整内容）
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const playbook = db.prepare('SELECT * FROM playbooks WHERE id = ?').get(id);
    if (!playbook) {
      return NextResponse.json({ success: false, error: 'Playbook 不存在' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: playbook });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 更新 Playbook
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();
    const { name, content, description } = body;

    db.prepare(`
      UPDATE playbooks SET
        name = COALESCE(?, name),
        content = COALESCE(?, content),
        description = COALESCE(?, description),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(name ?? null, content ?? null, description ?? null, id);

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 删除 Playbook
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    db.prepare('DELETE FROM playbooks WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
