/**
 * Role 详情/更新/删除 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import fs from 'fs';
import path from 'path';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 更新 Role 信息
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();
    const { name, version, description, enabled } = body;

    db.prepare(`
      UPDATE roles SET
        name = COALESCE(?, name),
        version = COALESCE(?, version),
        description = COALESCE(?, description),
        enabled = COALESCE(?, enabled),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(name ?? null, version ?? null, description ?? null, enabled ?? null, id);

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 删除 Role
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const role = db.prepare('SELECT path FROM roles WHERE id = ?').get(id) as { path: string } | undefined;

    if (role) {
      // 删除文件
      const rolePath = path.join(process.cwd(), 'data', role.path);
      if (fs.existsSync(rolePath)) {
        fs.rmSync(rolePath, { recursive: true });
      }
      // 删除数据库记录
      db.prepare('DELETE FROM roles WHERE id = ?').run(id);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
