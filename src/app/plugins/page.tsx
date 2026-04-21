/**
 * 插件管理页面
 * 支持自定义 Ansible 插件上传、启禁用、配置
 */
'use client';

import React, { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, Select, Tag, Space,
  message, Popconfirm, Upload, Switch,
} from 'antd';
import { UploadOutlined, DeleteOutlined, AppstoreOutlined as ExtensionOutlined } from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get, put, del, upload } from '@/lib/api';

interface Plugin {
  id: number;
  name: string;
  type: string;
  version: string;
  source: string;
  path: string;
  config: string;
  enabled: number;
  description: string;
  created_at: string;
}

const pluginTypes = [
  { value: 'module', label: '模块插件 (module)' },
  { value: 'filter', label: '过滤器插件 (filter)' },
  { value: 'callback', label: '回调插件 (callback)' },
  { value: 'connection', label: '连接插件 (connection)' },
  { value: 'lookup', label: '查找插件 (lookup)' },
  { value: 'strategy', label: '策略插件 (strategy)' },
];

const pluginTypeColor: Record<string, string> = {
  module: 'blue',
  filter: 'green',
  callback: 'orange',
  connection: 'purple',
  lookup: 'cyan',
  strategy: 'magenta',
};

export default function PluginsPage() {
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadForm] = Form.useForm();
  const [fileList, setFileList] = useState<File[]>([]);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const res = await get<Plugin[]>('/plugins');
      setPlugins(res.data || []);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }

  async function handleUpload() {
    try {
      const values = await uploadForm.validateFields();
      if (fileList.length === 0) { message.error('请选择文件'); return; }

      const formData = new FormData();
      formData.append('file', fileList[0]);
      formData.append('name', values.name);
      formData.append('type', values.type);
      formData.append('version', values.version || '');
      formData.append('description', values.description || '');

      await upload('/plugins', formData);
      message.success('插件上传成功');
      setUploadModalOpen(false);
      uploadForm.resetFields();
      setFileList([]);
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
    }
  }

  async function handleToggleEnabled(plugin: Plugin) {
    try {
      await put(`/plugins/${plugin.id}`, { enabled: plugin.enabled ? 0 : 1 });
      message.success(plugin.enabled ? '已禁用' : '已启用');
      loadData();
    } catch { message.error('操作失败'); }
  }

  async function handleDelete(id: number) {
    try {
      await del(`/plugins/${id}`);
      message.success('已删除');
      loadData();
    } catch { message.error('删除失败'); }
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name', render: (name: string) => <Tag icon={<ExtensionOutlined />} color="blue">{name}</Tag> },
    {
      title: '类型', dataIndex: 'type', key: 'type',
      render: (type: string) => <Tag color={pluginTypeColor[type]}>{pluginTypes.find(t => t.value === type)?.label || type}</Tag>,
    },
    { title: '版本', dataIndex: 'version', key: 'version' },
    { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: '状态', dataIndex: 'enabled', key: 'enabled',
      render: (enabled: number, record: Plugin) => (
        <Switch checked={enabled === 1} onChange={() => handleToggleEnabled(record)} checkedChildren="启用" unCheckedChildren="禁用" />
      ),
    },
    {
      title: '操作', key: 'action',
      render: (_: unknown, record: Plugin) => (
        <Popconfirm title="确定删除此插件？" onConfirm={() => handleDelete(record.id)}>
          <Button type="link" danger icon={<DeleteOutlined />}>删除</Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ color: '#999', fontSize: 13 }}>
          提示：启用插件后，执行 Playbook 时将自动在 ansible.cfg 中注入对应插件路径。
          对于 connection 类型插件（如 ansible-http-connection），请在主机清单中将连接类型设为对应值。
        </span>
        <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadModalOpen(true)}>
          上传插件
        </Button>
      </div>

      <Table columns={columns} dataSource={plugins} rowKey="id" loading={loading} pagination={{ pageSize: 15 }} />

      <Modal
        title="上传插件"
        open={uploadModalOpen}
        onOk={handleUpload}
        onCancel={() => { setUploadModalOpen(false); uploadForm.resetFields(); setFileList([]); }}
        destroyOnHidden
      >
        <Form form={uploadForm} layout="vertical">
          <Form.Item name="name" label="插件名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="如: http" />
          </Form.Item>
          <Form.Item name="type" label="插件类型" rules={[{ required: true, message: '请选择类型' }]}>
            <Select options={pluginTypes} />
          </Form.Item>
          <Form.Item name="version" label="版本">
            <Input placeholder="如: 1.0.0" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item label="上传文件（.py）" required>
            <Upload
              beforeUpload={(file) => { setFileList([file]); return false; }}
              onRemove={() => setFileList([])}
              maxCount={1}
              accept=".py,.tar.gz"
              fileList={fileList.map(f => ({ uid: f.name, name: f.name, size: f.size }))}
            >
              <Button icon={<UploadOutlined />}>选择文件</Button>
            </Upload>
          </Form.Item>
        </Form>
      </Modal>
    </AppLayout>
  );
}
