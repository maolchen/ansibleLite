/**
 * API 请求工具
 * 统一封装 fetch 请求，处理错误和响应
 */

const BASE_URL = '/api/v1';

interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  total?: number;
}

/**
 * 通用请求方法
 */
async function request<T = unknown>(
  path: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  const url = `${BASE_URL}${path}`;
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || `请求失败: ${response.status}`);
  }

  return data;
}

/** GET 请求 */
export async function get<T = unknown>(path: string, params?: Record<string, string>): Promise<ApiResponse<T>> {
  let url = path;
  if (params) {
    const searchParams = new URLSearchParams(params);
    url += `?${searchParams.toString()}`;
  }
  return request<T>(url);
}

/** POST 请求 */
export async function post<T = unknown>(path: string, body?: unknown): Promise<ApiResponse<T>> {
  return request<T>(path, {
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  });
}

/** PUT 请求 */
export async function put<T = unknown>(path: string, body?: unknown): Promise<ApiResponse<T>> {
  return request<T>(path, {
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  });
}

/** DELETE 请求 */
export async function del<T = unknown>(path: string): Promise<ApiResponse<T>> {
  return request<T>(path, { method: 'DELETE' });
}

/** 上传文件 */
export async function upload<T = unknown>(
  path: string,
  formData: FormData
): Promise<ApiResponse<T>> {
  const url = `${BASE_URL}${path}`;
  const response = await fetch(url, {
    method: 'POST',
    body: formData,
    // 不设置 Content-Type，让浏览器自动设置 multipart boundary
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.error || `上传失败: ${response.status}`);
  }
  return data;
}
