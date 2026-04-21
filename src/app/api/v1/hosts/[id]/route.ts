/**
 * 主机详情/更新/删除 API
 * GET    /api/v1/hosts/[id]  - 获取主机详情
 * PUT    /api/v1/hosts/[id]  - 更新主机
 * DELETE /api/v1/hosts/[id]  - 删除主机
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 获取主机详情
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const host = db.prepare(`
      SELECT h.*, c.name as credential_name
      FROM hosts h
      LEFT JOIN credentials c ON h.credential_id = c.id
      WHERE h.id = ?
    `).get(id);

    if (!host) {
      return NextResponse.json({ success: false, error: '主机不存在' }, { status: 404 });
    }

    // 获取主机所属的组
    const groups = db.prepare(`
      SELECT g.id, g.name FROM host_groups g
      JOIN host_group_members hgm ON g.id = hgm.group_id
      WHERE hgm.host_id = ?
    `).all(id);

    return NextResponse.json({ success: true, data: { ...host, groups } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 更新主机
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();

    const {
      name, ip, ssh_port, connection_type, credential_id,
      tags, host_vars, status, http_endpoint, http_token,
    } = body;

    db.prepare(`
      UPDATE hosts SET
        name = COALESCE(?, name),
        ip = COALESCE(?, ip),
        ssh_port = COALESCE(?, ssh_port),
        connection_type = COALESCE(?, connection_type),
        credential_id = COALESCE(?, credential_id),
        tags = COALESCE(?, tags),
        host_vars = COALESCE(?, host_vars),
        status = COALESCE(?, status),
        http_endpoint = COALESCE(?, http_endpoint),
        http_token = COALESCE(?, http_token),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      name ?? null, ip ?? null, ssh_port ?? null, connection_type ?? null,
      credential_id ?? null,
      tags !== undefined ? JSON.stringify(tags) : null,
      host_vars !== undefined ? JSON.stringify(host_vars) : null,
      status ?? null, http_endpoint ?? null, http_token ?? null,
      id
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 删除主机
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    db.prepare('DELETE FROM hosts WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
