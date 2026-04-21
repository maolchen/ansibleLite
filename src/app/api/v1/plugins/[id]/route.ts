/**
 * 插件详情/更新/删除 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import fs from 'fs';
import path from 'path';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 更新插件（启禁用/配置）
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();
    const { name, type, version, config, enabled, description } = body;

    db.prepare(`
      UPDATE plugins SET
        name = COALESCE(?, name),
        type = COALESCE(?, type),
        version = COALESCE(?, version),
        config = COALESCE(?, config),
        enabled = COALESCE(?, enabled),
        description = COALESCE(?, description),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      name ?? null, type ?? null, version ?? null,
      config !== undefined ? (typeof config === 'string' ? config : JSON.stringify(config)) : null,
      enabled ?? null, description ?? null, id
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 删除插件
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const plugin = db.prepare('SELECT path FROM plugins WHERE id = ?').get(id) as { path: string } | undefined;

    if (plugin) {
      const fullPath = path.join(process.cwd(), 'data', plugin.path);
      if (fs.existsSync(fullPath)) {
        fs.rmSync(fullPath, { recursive: true });
      }
      db.prepare('DELETE FROM plugins WHERE id = ?').run(id);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
