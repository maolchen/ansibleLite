/**
 * 插件管理 API
 * GET    /api/v1/plugins       - 获取插件列表
 * POST   /api/v1/plugins       - 上传插件
 * PUT    /api/v1/plugins/[id]  - 更新插件（启禁用/配置）
 * DELETE /api/v1/plugins/[id]  - 删除插件
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import fs from 'fs';
import path from 'path';

// 获取插件列表
export async function GET() {
  try {
    const db = getDb();
    const plugins = db.prepare('SELECT * FROM plugins ORDER BY id DESC').all();
    return NextResponse.json({ success: true, data: plugins });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// 上传插件
export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const name = formData.get('name') as string | null;
    const type = (formData.get('type') as string) || 'module';
    const version = (formData.get('version') as string) || '';
    const description = (formData.get('description') as string) || '';
    const config = (formData.get('config') as string) || '{}';

    if (!file || !name) {
      return NextResponse.json({ success: false, error: '文件和插件名称不能为空' }, { status: 400 });
    }

    // 根据插件类型确定存储目录
    const typeDirMap: Record<string, string> = {
      module: 'modules',
      filter: 'filters',
      callback: 'callback',
      connection: 'connection',
      lookup: 'lookup',
      strategy: 'strategy',
    };
    const subDir = typeDirMap[type] || 'modules';

    // 保存插件文件
    const pluginDir = path.join(process.cwd(), 'data', 'plugins', subDir, name);
    fs.mkdirSync(pluginDir, { recursive: true });

    const filePath = path.join(pluginDir, file.name);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    // 基础 Python 语法检查
    if (file.name.endsWith('.py')) {
      try {
        const { execSync } = await import('child_process');
        execSync(`python3 -m py_compile ${filePath}`, { stdio: 'pipe' });
      } catch {
        // 语法检查失败，仍保存但给出警告
        console.warn(`插件 ${name} 语法检查未通过`);
      }
    }

    const relativePath = `plugins/${subDir}/${name}`;
    const result = db.prepare(`
      INSERT OR REPLACE INTO plugins (name, type, version, source, path, config, enabled, description)
      VALUES (?, ?, ?, 'upload', ?, ?, 1, ?)
    `).run(name, type, version, relativePath, config, description);

    return NextResponse.json({ success: true, data: { id: result.lastInsertRowid } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
