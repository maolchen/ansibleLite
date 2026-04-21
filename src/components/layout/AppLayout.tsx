/**
 * 全局布局组件
 * Ant Design Pro 风格的侧边栏布局
 */
'use client';

import React, { useState } from 'react';
import { Layout, Menu, Typography, theme } from 'antd';
import {
  DesktopOutlined,
  TeamOutlined,
  KeyOutlined,
  FileTextOutlined,
  AppstoreOutlined,
  PlayCircleOutlined,
  SettingOutlined,
  CloudUploadOutlined,
  BlockOutlined as PluginOutlined,
  DashboardOutlined,
} from '@ant-design/icons';
import { usePathname, useRouter } from 'next/navigation';

const { Header, Sider, Content } = Layout;
const { Title } = Typography;

// 导航菜单项
const menuItems = [
  { key: '/', icon: <DashboardOutlined />, label: '仪表盘' },
  { key: '/hosts', icon: <DesktopOutlined />, label: '主机清单' },
  { key: '/groups', icon: <TeamOutlined />, label: '主机组' },
  { key: '/credentials', icon: <KeyOutlined />, label: '凭据管理' },
  { key: '/playbooks', icon: <FileTextOutlined />, label: 'Playbook' },
  { key: '/roles', icon: <AppstoreOutlined />, label: 'Roles 管理' },
  { key: '/tasks', icon: <PlayCircleOutlined />, label: '任务执行' },
  { key: '/artifacts', icon: <CloudUploadOutlined />, label: '制品管理' },
  { key: '/plugins', icon: <PluginOutlined />, label: '插件管理' },
  { key: '/ansible-configs', icon: <SettingOutlined />, label: 'Ansible 配置' },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { token } = theme.useToken();

  // 计算当前选中的菜单项
  const selectedKey = menuItems.find(item => pathname === item.key || (item.key !== '/' && pathname.startsWith(item.key)))?.key || '/';

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        theme="dark"
        style={{
          overflow: 'auto',
          height: '100vh',
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
        }}
      >
        <div style={{
          height: 48,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
        }}>
          <Title level={5} style={{ color: '#fff', margin: 0, whiteSpace: 'nowrap' }}>
            {collapsed ? 'AL' : 'AnsibleLite'}
          </Title>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          items={menuItems}
          onClick={({ key }) => router.push(key)}
        />
      </Sider>
      <Layout style={{ marginLeft: collapsed ? 80 : 200, transition: 'all 0.2s' }}>
        <Header style={{
          padding: '0 24px',
          background: token.colorBgContainer,
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <Title level={4} style={{ margin: 0 }}>
            轻量级 Ansible 自动化平台
          </Title>
        </Header>
        <Content style={{
          margin: 16,
          padding: 24,
          background: token.colorBgContainer,
          borderRadius: token.borderRadiusLG,
          minHeight: 'calc(100vh - 112px)',
          overflow: 'auto',
        }}>
          {children}
        </Content>
      </Layout>
    </Layout>
  );
}
