/**
 * 主机管理 API
 * GET    /api/v1/hosts          - 获取主机列表
 * POST   /api/v1/hosts          - 创建主机
 * GET    /api/v1/hosts/[id]     - 获取主机详情
 * PUT    /api/v1/hosts/[id]     - 更新主机
 * DELETE /api/v1/hosts/[id]     - 删除主机
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// 获取主机列表
export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const keyword = searchParams.get('keyword') || '';
    const status = searchParams.get('status') || '';
    const connectionType = searchParams.get('connection_type') || '';

    let sql = `SELECT h.*, c.name as credential_name
               FROM hosts h
               LEFT JOIN credentials c ON h.credential_id = c.id
               WHERE 1=1`;
    const params: unknown[] = [];

    if (keyword) {
      sql += ` AND (h.name LIKE ? OR h.ip LIKE ?)`;
      params.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (status) {
      sql += ` AND h.status = ?`;
      params.push(status);
    }
    if (connectionType) {
      sql += ` AND h.connection_type = ?`;
      params.push(connectionType);
    }

    sql += ` ORDER BY h.id DESC`;

    const hosts = db.prepare(sql).all(...params);

    return NextResponse.json({ success: true, data: hosts });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 创建主机
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();

    const {
      name, ip, ssh_port = 22, connection_type = 'ssh',
      credential_id = null, tags = [], host_vars = {},
      status = 'active', http_endpoint = null, http_token = null,
    } = body;

    if (!name || !ip) {
      return NextResponse.json({ success: false, error: '主机名和 IP 不能为空' }, { status: 400 });
    }

    const result = db.prepare(`
      INSERT INTO hosts (name, ip, ssh_port, connection_type, credential_id, tags, host_vars, status, http_endpoint, http_token)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      name, ip, ssh_port, connection_type, credential_id,
      JSON.stringify(tags), JSON.stringify(host_vars), status,
      http_endpoint, http_token
    );

    return NextResponse.json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
