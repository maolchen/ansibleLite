/**
 * Playbook 管理 API
 * GET    /api/v1/playbooks       - 获取 Playbook 列表
 * POST   /api/v1/playbooks       - 创建 Playbook
 * GET    /api/v1/playbooks/[id]  - 获取 Playbook 详情
 * PUT    /api/v1/playbooks/[id]  - 更新 Playbook
 * DELETE /api/v1/playbooks/[id]  - 删除 Playbook
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// 获取 Playbook 列表
export async function GET() {
  try {
    const db = getDb();
    const playbooks = db.prepare('SELECT id, name, description, created_at, updated_at FROM playbooks ORDER BY id DESC').all();
    return NextResponse.json({ success: true, data: playbooks });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 创建 Playbook
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { name, content = '---\n', description = '' } = body;

    if (!name) {
      return NextResponse.json({ success: false, error: 'Playbook 名称不能为空' }, { status: 400 });
    }

    const result = db.prepare(`
      INSERT INTO playbooks (name, content, description)
      VALUES (?, ?, ?)
    `).run(name, content, description);

    return NextResponse.json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    if (msg.includes('UNIQUE')) {
      return NextResponse.json({ success: false, error: 'Playbook 名称已存在' }, { status: 400 });
    }
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
