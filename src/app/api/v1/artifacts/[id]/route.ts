/**
 * 制品详情/删除 API
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import fs from 'fs';
import path from 'path';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 删除制品
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const artifact = db.prepare('SELECT file_path FROM artifacts WHERE id = ?').get(id) as { file_path: string } | undefined;

    if (artifact) {
      const fullPath = path.join(process.cwd(), 'data', artifact.file_path);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
      db.prepare('DELETE FROM artifacts WHERE id = ?').run(id);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
