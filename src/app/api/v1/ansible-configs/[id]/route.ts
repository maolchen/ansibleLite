/**
 * Ansible 配置详情/更新/删除 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 获取配置详情
export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const config = db.prepare('SELECT * FROM ansible_configs WHERE id = ?').get(id);
    if (!config) {
      return NextResponse.json({ success: false, error: '配置不存在' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: config });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 更新配置
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();
    const { name, config, is_default } = body;

    // 如果设为默认，先取消其他默认
    if (is_default) {
      db.prepare('UPDATE ansible_configs SET is_default = 0').run();
    }

    db.prepare(`
      UPDATE ansible_configs SET
        name = COALESCE(?, name),
        config = COALESCE(?, config),
        is_default = COALESCE(?, is_default),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      name ?? null, config ?? null,
      is_default !== undefined ? (is_default ? 1 : 0) : null,
      id
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 删除配置
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();

    // 不允许删除默认配置
    const cfg = db.prepare('SELECT is_default FROM ansible_configs WHERE id = ?').get(id) as { is_default: number } | undefined;
    if (cfg?.is_default) {
      return NextResponse.json({ success: false, error: '不能删除默认配置' }, { status: 400 });
    }

    db.prepare('DELETE FROM ansible_configs WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
