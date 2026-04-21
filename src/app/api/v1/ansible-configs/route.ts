/**
 * Ansible 配置管理 API
 * GET    /api/v1/ansible-configs       - 获取配置列表
 * POST   /api/v1/ansible-configs       - 创建配置
 * PUT    /api/v1/ansible-configs/[id]  - 更新配置
 * DELETE /api/v1/ansible-configs/[id]  - 删除配置
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// 获取配置列表
export async function GET() {
  try {
    const db = getDb();
    const configs = db.prepare('SELECT * FROM ansible_configs ORDER BY id').all();
    return NextResponse.json({ success: true, data: configs });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 创建配置
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { name, config = '', is_default = 0 } = body;

    if (!name) {
      return NextResponse.json({ success: false, error: '配置名称不能为空' }, { status: 400 });
    }

    // 如果设为默认，先取消其他默认
    if (is_default) {
      db.prepare('UPDATE ansible_configs SET is_default = 0').run();
    }

    const result = db.prepare(`
      INSERT INTO ansible_configs (name, config, is_default)
      VALUES (?, ?, ?)
    `).run(name, config, is_default ? 1 : 0);

    return NextResponse.json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
