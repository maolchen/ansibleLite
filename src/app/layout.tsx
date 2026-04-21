import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AnsibleLite - 轻量级 Ansible 自动化平台',
  description: '轻量级 Ansible 自动化运维平台，支持主机清单管理、服务拓扑、Playbook 编排、任务执行与通知',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className={`antialiased`}>
        {children}
      </body>
    </html>
  );
}
