/**
 * 任务输出 SSE API
 * GET /api/v1/tasks/[id]/output - 实时输出（Server-Sent Events）
 */

import { NextRequest } from 'next/server';
import { subscribeTask, getTaskHistory, cancelTask } from '@/lib/task-engine';
import { getDb } from '@/lib/db';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// SSE 实时输出
export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const db = getDb();

  // 检查任务是否存在
  const task = db.prepare('SELECT status FROM task_records WHERE id = ?').get(id) as { status: string } | undefined;
  if (!task) {
    return new Response('任务不存在', { status: 404 });
  }

  // 创建 SSE 流
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      // 发送历史输出
      const history = getTaskHistory(id);
      for (const line of history) {
        controller.enqueue(encoder.encode(
          `event: task_output\ndata: ${JSON.stringify({
            task_id: id,
            stream: line.stream,
            line: line.content,
            line_no: line.line_no,
          })}\n\n`
        ));
      }

      // 如果任务已结束，直接发送完成事件
      if (task.status === 'success' || task.status === 'failed' || task.status === 'cancelled' || task.status === 'timeout') {
        const record = db.prepare('SELECT exit_code, result_summary FROM task_records WHERE id = ?').get(id) as { exit_code: number; result_summary: string };
        controller.enqueue(encoder.encode(
          `event: task_complete\ndata: ${JSON.stringify({
            task_id: id,
            exit_code: record.exit_code,
            summary: JSON.parse(record.result_summary || '{}'),
            status: task.status,
          })}\n\n`
        ));
        controller.close();
        return;
      }

      // 订阅实时事件
      const unsubscribe = subscribeTask(id, (event, data) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

          // 任务完成时关闭流
          if (event === 'task_complete' || event === 'task_error' || event === 'task_timeout' || event === 'task_cancelled') {
            controller.close();
            unsubscribe();
          }
        } catch { /* 流已关闭 */ }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Transfer-Encoding': 'chunked',
    },
  });
}

// 取消任务
export async function POST(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const cancelled = cancelTask(id);
  return new Response(JSON.stringify({ success: cancelled }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
