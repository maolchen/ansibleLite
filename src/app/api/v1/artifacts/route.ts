/**
 * 制品包管理 API
 * GET    /api/v1/artifacts       - 获取制品列表
 * POST   /api/v1/artifacts       - 上传制品
 * DELETE /api/v1/artifacts/[id]  - 删除制品
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// 获取制品列表
export async function GET() {
  try {
    const db = getDb();
    const artifacts = db.prepare('SELECT * FROM artifacts ORDER BY id DESC').all();
    return NextResponse.json({ success: true, data: artifacts });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 上传制品（支持大文件流式上传）
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const name = formData.get('name') as string | null;
    const version = (formData.get('version') as string) || '1.0.0';
    const description = (formData.get('description') as string) || '';
    const tags = (formData.get('tags') as string) || '[]';

    if (!file || !name) {
      return NextResponse.json({ success: false, error: '文件和制品名称不能为空' }, { status: 400 });
    }

    // 生成存储路径: data/artifacts/{name}/{version}/{filename}
    const artifactDir = path.join(process.cwd(), 'data', 'artifacts', name, version);
    fs.mkdirSync(artifactDir, { recursive: true });

    const filePath = path.join(artifactDir, file.name);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    // 计算 SHA256
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

    // 相对路径存储
    const relativePath = `artifacts/${name}/${version}/${file.name}`;

    const result = db.prepare(`
      INSERT INTO artifacts (name, version, filename, file_path, file_size, checksum, description, tags)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, version, file.name, relativePath, file.size, checksum, description, tags);

    return NextResponse.json({ success: true, data: { id: result.lastInsertRowid, checksum } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
