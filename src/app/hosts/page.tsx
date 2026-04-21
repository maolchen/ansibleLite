/**
 * 主机清单管理页面
 * 支持主机 CRUD、搜索、连接类型选择、组分配
 */
'use client';

import React, { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, InputNumber, Select, Tag, Space,
  message, Popconfirm, Transfer, Drawer, Tooltip, Badge,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined,
  DesktopOutlined, ApiOutlined, LaptopOutlined,
} from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get, post, put, del } from '@/lib/api';

// 主机数据类型
interface Host {
  id: number;
  name: string;
  ip: string;
  ssh_port: number;
  connection_type: string;
  credential_id: number | null;
  credential_name: string | null;
  tags: string;
  host_vars: string;
  status: string;
  http_endpoint: string | null;
  http_token: string | null;
  created_at: string;
  updated_at: string;
  groups?: Array<{ id: number; name: string }>;
}

// 凭据类型
interface Credential {
  id: number;
  name: string;
  type: string;
  username: string;
}

// 主机组类型
interface HostGroup {
  id: number;
  name: string;
}

// 连接类型选项
const connectionTypeOptions = [
  { value: 'ssh', label: 'SSH', icon: <DesktopOutlined /> },
  { value: 'http', label: 'HTTP API', icon: <ApiOutlined /> },
  { value: 'local', label: 'Local', icon: <LaptopOutlined /> },
];

// 连接类型颜色映射
const connectionTypeColor: Record<string, string> = {
  ssh: 'blue',
  http: 'green',
  local: 'orange',
};

export default function HostsPage() {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [groups, setGroups] = useState<HostGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHost, setEditingHost] = useState<Host | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedHost, setSelectedHost] = useState<Host | null>(null);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [form] = Form.useForm();

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [hostsRes, credsRes, groupsRes] = await Promise.all([
        get<Host[]>('/hosts', searchKeyword ? { keyword: searchKeyword } : undefined),
        get<Credential[]>('/credentials'),
        get<HostGroup[]>('/groups'),
      ]);
      setHosts(hostsRes.data || []);
      setCredentials(credsRes.data || []);
      setGroups(groupsRes.data || []);
    } catch (error) {
      message.error('加载数据失败');
    } finally {
      setLoading(false);
    }
  }

  // 打开创建/编辑弹窗
  function handleOpenModal(host?: Host) {
    if (host) {
      setEditingHost(host);
      // 解析 JSON 字段
      let tags: string[] = [];
      try { tags = JSON.parse(host.tags || '[]'); } catch { /* 忽略 */ }
      form.setFieldsValue({
        ...host,
        tags,
      });
    } else {
      setEditingHost(null);
      form.resetFields();
      form.setFieldsValue({ ssh_port: 22, connection_type: 'ssh', status: 'active' });
    }
    setModalOpen(true);
  }

  // 提交表单
  async function handleSubmit() {
    try {
      const values = await form.validateFields();
      const body = {
        ...values,
        tags: values.tags || [],
        host_vars: {},
      };

      if (editingHost) {
        await put(`/hosts/${editingHost.id}`, body);
        message.success('主机更新成功');
      } else {
        await post('/hosts', body);
        message.success('主机创建成功');
      }

      setModalOpen(false);
      form.resetFields();
      loadData();
    } catch (error) {
      if (error instanceof Error) {
        message.error(error.message);
      }
    }
  }

  // 删除主机
  async function handleDelete(id: number) {
    try {
      await del(`/hosts/${id}`);
      message.success('主机已删除');
      loadData();
    } catch (error) {
      message.error('删除失败');
    }
  }

  // 查看主机详情
  async function handleViewDetail(host: Host) {
    try {
      const res = await get<Host & { groups: Array<{ id: number; name: string }> }>(`/hosts/${host.id}`);
      setSelectedHost(res.data || null);
      setDrawerOpen(true);
    } catch (error) {
      message.error('加载详情失败');
    }
  }

  // 当前表单选择的连接类型
  const watchConnectionType = Form.useWatch('connection_type', form);

  // 表格列定义
  const columns = [
    {
      title: '主机名',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: Host) => (
        <a onClick={() => handleViewDetail(record)}>{text}</a>
      ),
    },
    {
      title: 'IP / 地址',
      dataIndex: 'ip',
      key: 'ip',
    },
    {
      title: '连接类型',
      dataIndex: 'connection_type',
      key: 'connection_type',
      render: (type: string) => (
        <Tag color={connectionTypeColor[type] || 'default'}>{type.toUpperCase()}</Tag>
      ),
    },
    {
      title: 'SSH 端口',
      dataIndex: 'ssh_port',
      key: 'ssh_port',
      render: (port: number, record: Host) =>
        record.connection_type === 'ssh' ? port : <span style={{ color: '#999' }}>-</span>,
    },
    {
      title: '凭据',
      dataIndex: 'credential_name',
      key: 'credential_name',
      render: (name: string | null) => name || <span style={{ color: '#999' }}>未配置</span>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Badge status={status === 'active' ? 'success' : 'default'} text={status === 'active' ? '活跃' : '停用'} />
      ),
    },
    {
      title: '标签',
      dataIndex: 'tags',
      key: 'tags',
      render: (tagsJson: string) => {
        let tags: string[] = [];
        try { tags = JSON.parse(tagsJson || '[]'); } catch { /* 忽略 */ }
        return tags.map(t => <Tag key={t}>{t}</Tag>);
      },
    },
    {
      title: '操作',
      key: 'action',
      render: (_: unknown, record: Host) => (
        <Space>
          <Tooltip title="编辑">
            <Button type="link" icon={<EditOutlined />} onClick={() => handleOpenModal(record)} />
          </Tooltip>
          <Popconfirm title="确定删除此主机？" onConfirm={() => handleDelete(record.id)}>
            <Tooltip title="删除">
              <Button type="link" danger icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <Space>
          <Input
            placeholder="搜索主机名或 IP"
            prefix={<SearchOutlined />}
            value={searchKeyword}
            onChange={e => setSearchKeyword(e.target.value)}
            onPressEnter={loadData}
            style={{ width: 250 }}
          />
          <Button onClick={loadData}>刷新</Button>
        </Space>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
          添加主机
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={hosts}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 15, showTotal: total => `共 ${total} 台主机` }}
      />

      {/* 创建/编辑弹窗 */}
      <Modal
        title={editingHost ? '编辑主机' : '添加主机'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        width={600}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="主机名" rules={[{ required: true, message: '请输入主机名' }]}>
            <Input placeholder="如: web-01" />
          </Form.Item>
          <Form.Item name="ip" label="IP / 域名" rules={[{ required: true, message: '请输入 IP 或域名' }]}>
            <Input placeholder="如: 192.168.1.10" />
          </Form.Item>
          <Form.Item name="connection_type" label="连接类型" rules={[{ required: true }]}>
            <Select options={connectionTypeOptions} />
          </Form.Item>

          {/* SSH 连接配置 */}
          {watchConnectionType === 'ssh' && (
            <Form.Item name="ssh_port" label="SSH 端口">
              <InputNumber min={1} max={65535} style={{ width: '100%' }} />
            </Form.Item>
          )}

          {/* HTTP 连接配置 */}
          {watchConnectionType === 'http' && (
            <>
              <Form.Item name="http_endpoint" label="HTTP API 端点">
                <Input placeholder="如: http://10.0.0.1:8080/api" />
              </Form.Item>
              <Form.Item name="http_token" label="HTTP Token">
                <Input.Password placeholder="API Token（可选）" />
              </Form.Item>
            </>
          )}

          <Form.Item name="credential_id" label="关联凭据">
            <Select
              allowClear
              placeholder="选择凭据"
              options={credentials.map(c => ({ value: c.id, label: `${c.name} (${c.type})` }))}
            />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select options={[
              { value: 'active', label: '活跃' },
              { value: 'inactive', label: '停用' },
            ]} />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Select mode="tags" placeholder="输入标签后回车" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 主机详情抽屉 */}
      <Drawer
        title={selectedHost?.name}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={500}
      >
        {selectedHost && (
          <div>
            <p><strong>IP:</strong> {selectedHost.ip}</p>
            <p><strong>连接类型:</strong> <Tag color={connectionTypeColor[selectedHost.connection_type]}>{selectedHost.connection_type.toUpperCase()}</Tag></p>
            {selectedHost.connection_type === 'ssh' && <p><strong>SSH 端口:</strong> {selectedHost.ssh_port}</p>}
            {selectedHost.connection_type === 'http' && (
              <>
                <p><strong>HTTP 端点:</strong> {selectedHost.http_endpoint || '未配置'}</p>
                <p><strong>HTTP Token:</strong> {selectedHost.http_token ? '已配置' : '未配置'}</p>
              </>
            )}
            <p><strong>凭据:</strong> {selectedHost.credential_name || '未配置'}</p>
            <p><strong>状态:</strong> {selectedHost.status === 'active' ? '活跃' : '停用'}</p>
            <p><strong>创建时间:</strong> {selectedHost.created_at}</p>
            <p><strong>所属主机组:</strong></p>
            <div>
              {selectedHost.groups?.map(g => (
                <Tag key={g.id} color="blue">{g.name}</Tag>
              )) || <span style={{ color: '#999' }}>未分组</span>}
            </div>
          </div>
        )}
      </Drawer>
    </AppLayout>
  );
}
