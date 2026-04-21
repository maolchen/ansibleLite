/**
 * 凭据管理页面
 * 支持 SSH Key / 密码 / Token 凭据的 CRUD
 */
'use client';

import React, { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, Select, Tag, Space,
  message, Popconfirm, Tabs,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, KeyOutlined } from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get, post, put, del } from '@/lib/api';

interface Credential {
  id: number;
  name: string;
  type: string;
  username: string;
  password: string | null;
  private_key: string | null;
  passphrase: string | null;
  token: string | null;
  created_at: string;
}

const credTypeOptions = [
  { value: 'ssh_key', label: 'SSH 密钥' },
  { value: 'password', label: '密码认证' },
  { value: 'token', label: 'API Token' },
];

const credTypeColor: Record<string, string> = {
  ssh_key: 'blue',
  password: 'green',
  token: 'orange',
};

export default function CredentialsPage() {
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCred, setEditingCred] = useState<Credential | null>(null);
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const res = await get<Credential[]>('/credentials');
      setCredentials(res.data || []);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }

  function handleOpenModal(cred?: Credential) {
    if (cred) {
      setEditingCred(cred);
      form.setFieldsValue({ ...cred, password: '******', private_key: '******', passphrase: '******', token: '******' });
    } else {
      setEditingCred(null);
      form.resetFields();
      form.setFieldsValue({ type: 'ssh_key' });
    }
    setModalOpen(true);
  }

  async function handleSubmit() {
    try {
      const values = await form.validateFields();
      // 清除掩码字段，后端会保留原值
      const body = { ...values };
      if (body.password === '******') delete body.password;
      if (body.private_key === '******') delete body.private_key;
      if (body.passphrase === '******') delete body.passphrase;
      if (body.token === '******') delete body.token;

      if (editingCred) {
        await put(`/credentials/${editingCred.id}`, body);
        message.success('凭据更新成功');
      } else {
        await post('/credentials', body);
        message.success('凭据创建成功');
      }
      setModalOpen(false);
      form.resetFields();
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
    }
  }

  async function handleDelete(id: number) {
    try {
      await del(`/credentials/${id}`);
      message.success('凭据已删除');
      loadData();
    } catch { message.error('删除失败'); }
  }

  const watchType = Form.useWatch('type', form);

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name' },
    {
      title: '类型', dataIndex: 'type', key: 'type',
      render: (type: string) => <Tag color={credTypeColor[type]}>{credTypeOptions.find(o => o.value === type)?.label || type}</Tag>,
    },
    { title: '用户名', dataIndex: 'username', key: 'username' },
    {
      title: '密码', dataIndex: 'password', key: 'password',
      render: (v: string | null) => v ? '******' : <span style={{ color: '#999' }}>未设置</span>,
    },
    {
      title: 'SSH Key', dataIndex: 'private_key', key: 'private_key',
      render: (v: string | null) => v ? '已配置' : <span style={{ color: '#999' }}>未设置</span>,
    },
    {
      title: 'Token', dataIndex: 'token', key: 'token',
      render: (v: string | null) => v ? '******' : <span style={{ color: '#999' }}>未设置</span>,
    },
    {
      title: '操作', key: 'action',
      render: (_: unknown, record: Credential) => (
        <Space>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleOpenModal(record)}>编辑</Button>
          <Popconfirm title="确定删除此凭据？" onConfirm={() => handleDelete(record.id)}>
            <Button type="link" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>添加凭据</Button>
      </div>

      <Table columns={columns} dataSource={credentials} rowKey="id" loading={loading} pagination={{ pageSize: 15 }} />

      <Modal
        title={editingCred ? '编辑凭据' : '添加凭据'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        width={600}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入凭据名称' }]}>
            <Input placeholder="如: prod-ssh-key" />
          </Form.Item>
          <Form.Item name="type" label="类型" rules={[{ required: true }]}>
            <Select options={credTypeOptions} />
          </Form.Item>
          <Form.Item name="username" label="用户名">
            <Input placeholder="如: root" />
          </Form.Item>
          {(watchType === 'ssh_key' || watchType === 'password') && (
            <Form.Item name="password" label="密码">
              <Input.Password placeholder="SSH 或系统密码" />
            </Form.Item>
          )}
          {watchType === 'ssh_key' && (
            <>
              <Form.Item name="private_key" label="SSH 私钥">
                <Input.TextArea rows={6} placeholder="粘贴 SSH 私钥内容" style={{ fontFamily: 'monospace' }} />
              </Form.Item>
              <Form.Item name="passphrase" label="私钥密码">
                <Input.Password placeholder="私钥密码（如有）" />
              </Form.Item>
            </>
          )}
          {watchType === 'token' && (
            <Form.Item name="token" label="API Token">
              <Input.TextArea rows={3} placeholder="API Token" style={{ fontFamily: 'monospace' }} />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </AppLayout>
  );
}
