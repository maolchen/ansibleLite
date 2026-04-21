/**
 * Roles 管理页面
 * 支持 Role 上传（tar.gz）、启禁用、删除
 */
'use client';

import React, { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, Select, Tag, Space,
  message, Popconfirm, Upload, Switch,
} from 'antd';
import { PlusOutlined, DeleteOutlined, UploadOutlined, AppstoreOutlined } from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get, put, del, upload } from '@/lib/api';

interface Role {
  id: number;
  name: string;
  version: string;
  source: string;
  description: string;
  path: string;
  enabled: number;
  created_at: string;
}

const sourceColor: Record<string, string> = {
  upload: 'blue',
  galaxy: 'green',
  git: 'orange',
};

export default function RolesPage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadForm] = Form.useForm();
  const [fileList, setFileList] = useState<File[]>([]);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const res = await get<Role[]>('/roles');
      setRoles(res.data || []);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }

  // 上传 Role
  async function handleUpload() {
    try {
      const values = await uploadForm.validateFields();
      if (fileList.length === 0) {
        message.error('请选择要上传的文件');
        return;
      }

      const formData = new FormData();
      formData.append('file', fileList[0]);
      formData.append('name', values.name);
      formData.append('version', values.version || '');
      formData.append('description', values.description || '');

      await upload('/roles', formData);
      message.success('Role 上传成功');
      setUploadModalOpen(false);
      uploadForm.resetFields();
      setFileList([]);
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
    }
  }

  // 切换启用状态
  async function handleToggleEnabled(role: Role) {
    try {
      await put(`/roles/${role.id}`, { enabled: role.enabled ? 0 : 1 });
      message.success(role.enabled ? '已禁用' : '已启用');
      loadData();
    } catch { message.error('操作失败'); }
  }

  // 删除
  async function handleDelete(id: number) {
    try {
      await del(`/roles/${id}`);
      message.success('已删除');
      loadData();
    } catch { message.error('删除失败'); }
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name', render: (name: string) => <Tag icon={<AppstoreOutlined />} color="blue">{name}</Tag> },
    { title: '版本', dataIndex: 'version', key: 'version' },
    {
      title: '来源', dataIndex: 'source', key: 'source',
      render: (source: string) => <Tag color={sourceColor[source]}>{source}</Tag>,
    },
    { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: '状态', dataIndex: 'enabled', key: 'enabled',
      render: (enabled: number, record: Role) => (
        <Switch checked={enabled === 1} onChange={() => handleToggleEnabled(record)} checkedChildren="启用" unCheckedChildren="禁用" />
      ),
    },
    {
      title: '操作', key: 'action',
      render: (_: unknown, record: Role) => (
        <Popconfirm title="确定删除此 Role？" onConfirm={() => handleDelete(record.id)}>
          <Button type="link" danger icon={<DeleteOutlined />}>删除</Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadModalOpen(true)}>
          上传 Role
        </Button>
      </div>

      <Table columns={columns} dataSource={roles} rowKey="id" loading={loading} pagination={{ pageSize: 15 }} />

      {/* 上传弹窗 */}
      <Modal
        title="上传 Role"
        open={uploadModalOpen}
        onOk={handleUpload}
        onCancel={() => { setUploadModalOpen(false); uploadForm.resetFields(); setFileList([]); }}
        destroyOnHidden
      >
        <Form form={uploadForm} layout="vertical">
          <Form.Item name="name" label="Role 名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="如: nginx, mysql, java" />
          </Form.Item>
          <Form.Item name="version" label="版本">
            <Input placeholder="如: 1.0.0" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item label="上传文件（tar.gz）" required>
            <Upload
              beforeUpload={(file) => {
                setFileList([file]);
                return false; // 阻止自动上传
              }}
              onRemove={() => setFileList([])}
              maxCount={1}
              accept=".tar.gz,.tgz"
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
