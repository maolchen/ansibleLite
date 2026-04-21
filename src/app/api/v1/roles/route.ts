/**
 * Roles 管理 API
 * GET    /api/v1/roles          - 获取 Role 列表
 * POST   /api/v1/roles/upload   - 上传 Role（tar.gz）
 * PUT    /api/v1/roles/[id]     - 更新 Role 信息
 * DELETE /api/v1/roles/[id]     - 删除 Role
 * GET    /api/v1/roles/[id]/files - 获取 Role 文件树
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// 获取 Role 列表
export async function GET() {
  try {
    const db = getDb();
    const roles = db.prepare('SELECT * FROM roles ORDER BY id DESC').all();
    return NextResponse.json({ success: true, data: roles });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 上传 Role（通过 FormData 接收 tar.gz 文件）
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const name = formData.get('name') as string | null;
    const version = (formData.get('version') as string) || '';
    const description = (formData.get('description') as string) || '';

    if (!file || !name) {
      return NextResponse.json({ success: false, error: '文件和 Role 名称不能为空' }, { status: 400 });
    }

    // 保存文件到 data/roles/{name}/
    const roleDir = `roles/${name}`;
    const fullPath = `data/${roleDir}`;

    // 如果目录已存在，先删除
    const fs = await import('fs');
    const path = await import('path');
    const rolePath = path.join(process.cwd(), fullPath);
    if (fs.existsSync(rolePath)) {
      fs.rmSync(rolePath, { recursive: true });
    }
    fs.mkdirSync(rolePath, { recursive: true });

    // 保存上传的 tar.gz 文件
    const tempTarPath = path.join(rolePath, 'upload.tar.gz');
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(tempTarPath, buffer);

    // 解压 tar.gz
    const { execSync } = await import('child_process');
    try {
      execSync(`tar -xzf upload.tar.gz -C . && rm -f upload.tar.gz`, { cwd: rolePath });
    } catch {
      // 如果解压后只有一个子目录（如 galaxy 格式），将内容上移
      const entries = fs.readdirSync(rolePath);
      if (entries.length === 1) {
        const subDir = path.join(rolePath, entries[0]);
        if (fs.statSync(subDir).isDirectory()) {
          // 将子目录内容移到上一级
          const subEntries = fs.readdirSync(subDir);
          for (const entry of subEntries) {
            fs.renameSync(path.join(subDir, entry), path.join(rolePath, entry));
          }
          fs.rmdirSync(subDir);
        }
      }
    }

    // 写入数据库
    db.prepare(`
      INSERT OR REPLACE INTO roles (name, version, source, description, path, enabled)
      VALUES (?, ?, 'upload', ?, ?, 1)
    `).run(name, version, description, roleDir);

    return NextResponse.json({ success: true, data: { name, path: roleDir } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
