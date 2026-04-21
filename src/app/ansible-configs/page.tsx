/**
 * Ansible 配置管理页面
 * 支持配置集 CRUD、默认配置设置、INI 格式编辑
 */
'use client';

import React, { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, Tag, Space,
  message, Popconfirm, Drawer, Switch,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, StarOutlined, SettingOutlined } from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get, post, put, del } from '@/lib/api';

interface AnsibleConfig {
  id: number;
  name: string;
  config: string;
  is_default: number;
  created_at: string;
}

export default function AnsibleConfigsPage() {
  const [configs, setConfigs] = useState<AnsibleConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<AnsibleConfig | null>(null);
  const [configContent, setConfigContent] = useState('');
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const res = await get<AnsibleConfig[]>('/ansible-configs');
      setConfigs(res.data || []);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }

  function handleOpenModal(cfg?: AnsibleConfig) {
    if (cfg) {
      setEditingConfig(cfg);
      form.setFieldsValue({ name: cfg.name, is_default: cfg.is_default === 1 });
    } else {
      setEditingConfig(null);
      form.resetFields();
      form.setFieldsValue({
        is_default: false,
        config: '[defaults]\nhost_key_checking = False\nretry_files_enabled = False\ntimeout = 30\n\n[privilege_escalation]\nbecome = True\nbecome_method = sudo',
      });
    }
    setModalOpen(true);
  }

  async function handleSubmit() {
    try {
      const values = await form.validateFields();
      if (editingConfig) {
        await put(`/ansible-configs/${editingConfig.id}`, {
          ...values,
          config: configContent || editingConfig.config,
          is_default: values.is_default ? 1 : 0,
        });
        message.success('配置更新成功');
      } else {
        await post('/ansible-configs', {
          ...values,
          is_default: values.is_default ? 1 : 0,
        });
        message.success('配置创建成功');
      }
      setModalOpen(false);
      form.resetFields();
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
    }
  }

  // 编辑配置内容
  function handleEditConfig(cfg: AnsibleConfig) {
    setEditingConfig(cfg);
    setConfigContent(cfg.config);
    setDrawerOpen(true);
  }

  // 保存配置内容
  async function handleSaveConfig() {
    if (!editingConfig) return;
    try {
      await put(`/ansible-configs/${editingConfig.id}`, { config: configContent });
      message.success('配置保存成功');
      setDrawerOpen(false);
      loadData();
    } catch { message.error('保存失败'); }
  }

  // 设为默认
  async function handleSetDefault(cfg: AnsibleConfig) {
    try {
      // 先取消其他默认
      await put(`/ansible-configs/${cfg.id}`, { is_default: 1 });
      message.success('已设为默认配置');
      loadData();
    } catch { message.error('操作失败'); }
  }

  async function handleDelete(id: number) {
    try {
      await del(`/ansible-configs/${id}`);
      message.success('已删除');
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
    }
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name' },
    {
      title: '默认', dataIndex: 'is_default', key: 'is_default',
      render: (isDefault: number, record: AnsibleConfig) =>
        isDefault ? <Tag color="gold" icon={<StarOutlined />}>默认</Tag> :
          <Button type="link" size="small" onClick={() => handleSetDefault(record)}>设为默认</Button>,
    },
    {
      title: '配置预览', dataIndex: 'config', key: 'config',
      render: (config: string) => (
        <pre style={{ margin: 0, fontSize: 11, maxHeight: 60, overflow: 'hidden' }}>{config}</pre>
      ),
    },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at' },
    {
      title: '操作', key: 'action',
      render: (_: unknown, record: AnsibleConfig) => (
        <Space>
          <Button type="link" icon={<SettingOutlined />} onClick={() => handleEditConfig(record)}>编辑</Button>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleOpenModal(record)}>属性</Button>
          {!record.is_default && (
            <Popconfirm title="确定删除此配置？" onConfirm={() => handleDelete(record.id)}>
              <Button type="link" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
          创建配置集
        </Button>
      </div>

      <Table columns={columns} dataSource={configs} rowKey="id" loading={loading} pagination={{ pageSize: 15 }} />

      {/* 创建/编辑属性弹窗 */}
      <Modal
        title={editingConfig ? '编辑配置属性' : '创建配置集'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="如: 生产环境配置" />
          </Form.Item>
          <Form.Item name="is_default" label="设为默认" valuePropName="checked">
            <Switch />
          </Form.Item>
          {!editingConfig && (
            <Form.Item name="config" label="配置内容 (INI 格式)">
              <Input.TextArea rows={10} style={{ fontFamily: 'monospace' }} />
            </Form.Item>
          )}
        </Form>
      </Modal>

      {/* 配置内容编辑抽屉 */}
      <Drawer
        title={`编辑配置 - ${editingConfig?.name}`}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={700}
        extra={<Button type="primary" onClick={handleSaveConfig}>保存</Button>}
      >
        <Input.TextArea
          value={configContent}
          onChange={e => setConfigContent(e.target.value)}
          rows={25}
          style={{ fontFamily: 'monospace', fontSize: 13 }}
        />
        <p style={{ color: '#999', fontSize: 12, marginTop: 8 }}>
          提示：执行任务时，插件路径会自动注入到 [defaults] 段。不要手动添加 library/filter_plugins 等插件路径。
        </p>
      </Drawer>
    </AppLayout>
  );
}
