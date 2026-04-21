/**
 * 制品管理页面
 * 支持制品包上传、版本管理、删除
 */
'use client';

import React, { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, Select, Tag, Space,
  message, Popconfirm, Upload,
} from 'antd';
import { UploadOutlined, DeleteOutlined, CloudUploadOutlined } from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get, del, upload } from '@/lib/api';

interface Artifact {
  id: number;
  name: string;
  version: string;
  filename: string;
  file_path: string;
  file_size: number;
  checksum: string;
  description: string;
  tags: string;
  created_at: string;
}

// 格式化文件大小
function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

export default function ArtifactsPage() {
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadForm] = Form.useForm();
  const [fileList, setFileList] = useState<File[]>([]);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const res = await get<Artifact[]>('/artifacts');
      setArtifacts(res.data || []);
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
      formData.append('version', values.version || '1.0.0');
      formData.append('description', values.description || '');
      formData.append('tags', JSON.stringify(values.tags || []));

      await upload('/artifacts', formData);
      message.success('制品上传成功');
      setUploadModalOpen(false);
      uploadForm.resetFields();
      setFileList([]);
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
    }
  }

  async function handleDelete(id: number) {
    try {
      await del(`/artifacts/${id}`);
      message.success('已删除');
      loadData();
    } catch { message.error('删除失败'); }
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name', render: (name: string) => <Tag color="blue">{name}</Tag> },
    { title: '版本', dataIndex: 'version', key: 'version' },
    { title: '文件名', dataIndex: 'filename', key: 'filename' },
    { title: '大小', dataIndex: 'file_size', key: 'file_size', render: (size: number) => formatSize(size) },
    { title: '校验和', dataIndex: 'checksum', key: 'checksum', render: (hash: string) => hash ? hash.substring(0, 12) + '...' : '-' },
    { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: '操作', key: 'action',
      render: (_: unknown, record: Artifact) => (
        <Popconfirm title="确定删除此制品？" onConfirm={() => handleDelete(record.id)}>
          <Button type="link" danger icon={<DeleteOutlined />}>删除</Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<CloudUploadOutlined />} onClick={() => setUploadModalOpen(true)}>
          上传制品
        </Button>
      </div>

      <Table columns={columns} dataSource={artifacts} rowKey="id" loading={loading} pagination={{ pageSize: 15 }} />

      <Modal
        title="上传制品包"
        open={uploadModalOpen}
        onOk={handleUpload}
        onCancel={() => { setUploadModalOpen(false); uploadForm.resetFields(); setFileList([]); }}
        destroyOnHidden
      >
        <Form form={uploadForm} layout="vertical">
          <Form.Item name="name" label="制品名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="如: myapp" />
          </Form.Item>
          <Form.Item name="version" label="版本号">
            <Input placeholder="如: 1.0.0" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Select mode="tags" placeholder="输入标签后回车" />
          </Form.Item>
          <Form.Item label="选择文件" required>
            <Upload
              beforeUpload={(file) => { setFileList([file]); return false; }}
              onRemove={() => setFileList([])}
              maxCount={1}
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
