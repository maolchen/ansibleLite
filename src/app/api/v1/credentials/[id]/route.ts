/**
 * 凭据详情/更新/删除 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 获取凭据详情（掩码）
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const cred = db.prepare('SELECT * FROM credentials WHERE id = ?').get(id);
    if (!cred) {
      return NextResponse.json({ success: false, error: '凭据不存在' }, { status: 404 });
    }
    const masked = {
      ...(cred as Record<string, unknown>),
      private_key: (cred as Record<string, unknown>).private_key ? '******' : null,
      password: (cred as Record<string, unknown>).password ? '******' : null,
      passphrase: (cred as Record<string, unknown>).passphrase ? '******' : null,
      token: (cred as Record<string, unknown>).token ? '******' : null,
    };
    return NextResponse.json({ success: true, data: masked });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 更新凭据
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const body = await request.json();
    const { name, type, username, password, private_key, passphrase, token } = body;

    // 如果密码/密钥字段为掩码值，则不更新（保留原值）
    const existing = db.prepare('SELECT * FROM credentials WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json({ success: false, error: '凭据不存在' }, { status: 404 });
    }

    const finalPassword = (password && password !== '******') ? password : existing.password;
    const finalKey = (private_key && private_key !== '******') ? private_key : existing.private_key;
    const finalPassphrase = (passphrase && passphrase !== '******') ? passphrase : existing.passphrase;
    const finalToken = (token && token !== '******') ? token : existing.token;

    db.prepare(`
      UPDATE credentials SET
        name = COALESCE(?, name),
        type = COALESCE(?, type),
        username = COALESCE(?, username),
        password = ?,
        private_key = ?,
        passphrase = ?,
        token = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      name ?? null, type ?? null, username ?? null,
      finalPassword as string, finalKey as string, finalPassphrase as string, finalToken as string,
      id
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 删除凭据
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    db.prepare('DELETE FROM credentials WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
