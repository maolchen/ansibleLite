/**
 * Playbook 管理页面
 * 支持 Playbook CRUD、Web 在线编辑器（CodeMirror YAML 高亮）
 */
'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Table, Button, Modal, Form, Input, Tag, Space,
  message, Popconfirm, Drawer,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, PlayCircleOutlined, CodeOutlined } from '@ant-design/icons';
import dynamic from 'next/dynamic';
import AppLayout from '@/components/layout/AppLayout';
import { get, post, put, del } from '@/lib/api';

// 动态加载 CodeMirror 编辑器（避免 SSR 问题）
const CodeMirrorEditor = dynamic(() => import('@/components/CodeMirrorEditor'), { ssr: false });

interface Playbook {
  id: number;
  name: string;
  content: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export default function PlaybooksPage() {
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPlaybook, setEditingPlaybook] = useState<Playbook | null>(null);
  const [editorContent, setEditorContent] = useState('---\n');
  const [form] = Form.useForm();

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const res = await get<Playbook[]>('/playbooks');
      setPlaybooks(res.data || []);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }

  // 创建新 Playbook
  async function handleCreate() {
    try {
      const values = await form.validateFields();
      await post('/playbooks', { ...values, content: '---\n- name: 部署任务\n  hosts: all\n  become: true\n  tasks:\n    - name: 示例任务\n      debug:\n        msg: "Hello from AnsibleLite"\n' });
      message.success('Playbook 创建成功');
      setModalOpen(false);
      form.resetFields();
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
    }
  }

  // 打开编辑器
  async function handleEdit(pb: Playbook) {
    try {
      const res = await get<Playbook>(`/playbooks/${pb.id}`);
      setEditingPlaybook(res.data || null);
      setEditorContent(res.data?.content || '---\n');
      setEditorOpen(true);
    } catch { message.error('加载失败'); }
  }

  // 保存编辑
  async function handleSaveEdit() {
    if (!editingPlaybook) return;
    try {
      await put(`/playbooks/${editingPlaybook.id}`, { content: editorContent });
      message.success('Playbook 保存成功');
      setEditorOpen(false);
      loadData();
    } catch { message.error('保存失败'); }
  }

  // 删除
  async function handleDelete(id: number) {
    try {
      await del(`/playbooks/${id}`);
      message.success('已删除');
      loadData();
    } catch { message.error('删除失败'); }
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name', render: (name: string, record: Playbook) => (
      <a onClick={() => handleEdit(record)}><CodeOutlined /> {name}</a>
    )},
    { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at' },
    { title: '更新时间', dataIndex: 'updated_at', key: 'updated_at' },
    {
      title: '操作', key: 'action',
      render: (_: unknown, record: Playbook) => (
        <Space>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>编辑</Button>
          <Popconfirm title="确定删除？" onConfirm={() => handleDelete(record.id)}>
            <Button type="link" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { setModalOpen(true); form.resetFields(); }}>
          创建 Playbook
        </Button>
      </div>

      <Table columns={columns} dataSource={playbooks} rowKey="id" loading={loading} pagination={{ pageSize: 15 }} />

      {/* 创建弹窗 */}
      <Modal
        title="创建 Playbook"
        open={modalOpen}
        onOk={handleCreate}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="如: deploy-web" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Playbook 编辑器 */}
      <Drawer
        title={`编辑 Playbook - ${editingPlaybook?.name}`}
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        width={800}
        extra={<Button type="primary" onClick={handleSaveEdit}>保存</Button>}
      >
        <div style={{ border: '1px solid #d9d9d9', borderRadius: 6 }}>
          <CodeMirrorEditor
            value={editorContent}
            onChange={setEditorContent}
          />
        </div>
      </Drawer>
    </AppLayout>
  );
}
