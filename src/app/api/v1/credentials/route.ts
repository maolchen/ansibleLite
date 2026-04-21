/**
 * 凭据管理 API
 * GET    /api/v1/credentials      - 获取凭据列表（敏感字段掩码）
 * POST   /api/v1/credentials      - 创建凭据
 * PUT    /api/v1/credentials/[id] - 更新凭据
 * DELETE /api/v1/credentials/[id] - 删除凭据
 * POST   /api/v1/credentials/[id]/test - 测试连接
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// 掩码处理：隐藏敏感字段
function maskCredential(cred: Record<string, unknown>) {
  return {
    ...cred,
    private_key: cred.private_key ? '******' : null,
    password: cred.password ? '******' : null,
    passphrase: cred.passphrase ? '******' : null,
    token: cred.token ? '******' : null,
  };
}

// 获取凭据列表
export async function GET() {
  try {
    const db = getDb();
    const creds = db.prepare('SELECT * FROM credentials ORDER BY id DESC').all();
    const masked = creds.map(c => maskCredential(c as Record<string, unknown>));
    return NextResponse.json({ success: true, data: masked });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 创建凭据
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { name, type = 'ssh_key', username = '', password = '', private_key = '', passphrase = '', token = '' } = body;

    if (!name) {
      return NextResponse.json({ success: false, error: '凭据名不能为空' }, { status: 400 });
    }

    const result = db.prepare(`
      INSERT INTO credentials (name, type, username, password, private_key, passphrase, token)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(name, type, username, password, private_key, passphrase, token);

    return NextResponse.json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
