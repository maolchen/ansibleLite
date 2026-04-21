/**
 * 主机组管理 API
 * GET    /api/v1/groups          - 获取主机组列表（树形）
 * POST   /api/v1/groups          - 创建主机组
 * PUT    /api/v1/groups/[id]     - 更新主机组
 * DELETE /api/v1/groups/[id]     - 删除主机组
 * GET    /api/v1/groups/[id]/vars - 获取组变量
 * PUT    /api/v1/groups/[id]/vars - 更新组变量
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// 获取主机组列表（树形结构）
export async function GET() {
  try {
    const db = getDb();
    const groups = db.prepare(`
      SELECT g.*, p.name as parent_name,
        (SELECT COUNT(*) FROM host_group_members WHERE group_id = g.id) as host_count
      FROM host_groups g
      LEFT JOIN host_groups p ON g.parent_id = p.id
      ORDER BY g.name
    `).all();

    return NextResponse.json({ success: true, data: groups });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 创建主机组
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { name, parent_id = null, group_vars = {}, description = '' } = body;

    if (!name) {
      return NextResponse.json({ success: false, error: '组名不能为空' }, { status: 400 });
    }

    const result = db.prepare(`
      INSERT INTO host_groups (name, parent_id, group_vars, description)
      VALUES (?, ?, ?, ?)
    `).run(name, parent_id, JSON.stringify(group_vars), description);

    return NextResponse.json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
