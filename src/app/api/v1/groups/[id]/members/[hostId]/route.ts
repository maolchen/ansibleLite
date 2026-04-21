/**
 * 移除组成员 API
 * DELETE /api/v1/groups/[id]/members/[hostId]
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string; hostId: string }>;
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id, hostId } = await context.params;
    const db = getDb();
    db.prepare('DELETE FROM host_group_members WHERE group_id = ? AND host_id = ?').run(Number(id), Number(hostId));
    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
