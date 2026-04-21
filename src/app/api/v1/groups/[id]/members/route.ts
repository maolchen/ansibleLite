/**
 * 组成员管理 API
 * POST   /api/v1/groups/[id]/members        - 添加组成员
 * DELETE /api/v1/groups/[id]/members/[hostId] - 移除组成员
 * GET    /api/v1/groups/[id]/members         - 获取组成员列表
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface MemberRouteContext {
  params: Promise<{ id: string; hostId: string }>;
}

// 获取组成员列表
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const hosts = db.prepare(`
      SELECT h.* FROM hosts h
      JOIN host_group_members hgm ON h.id = hgm.host_id
      WHERE hgm.group_id = ?
    `).all(id);

    return NextResponse.json({ success: true, data: hosts });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 添加组成员
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();
    const { host_ids } = body as { host_ids: number[] };

    if (!host_ids || !Array.isArray(host_ids)) {
      return NextResponse.json({ success: false, error: 'host_ids 必须是数组' }, { status: 400 });
    }

    const insert = db.prepare('INSERT OR IGNORE INTO host_group_members (host_id, group_id) VALUES (?, ?)');
    const transaction = db.transaction(() => {
      for (const hostId of host_ids) {
        insert.run(hostId, Number(id));
      }
    });
    transaction();

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 移除组成员（在 [hostId] 子路由中处理）
export { DELETE as deleteMember } from './[hostId]/route';
