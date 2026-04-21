/**
 * 主机组管理页面
 * 支持组 CRUD、嵌套组、group_vars 可视化编辑、组成员管理
 */
'use client';

import React, { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, Select, Tag, Space,
  message, Popconfirm, Drawer, Transfer, Tabs, Card,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, TeamOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get, post, put, del } from '@/lib/api';

interface HostGroup {
  id: number;
  name: string;
  parent_id: number | null;
  parent_name: string | null;
  group_vars: string;
  description: string;
  host_count: number;
  created_at: string;
}

interface Host {
  id: number;
  name: string;
  ip: string;
}

export default function GroupsPage() {
  const [groups, setGroups] = useState<HostGroup[]>([]);
  const [allHosts, setAllHosts] = useState<Host[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<HostGroup | null>(null);
  const [varsDrawerOpen, setVarsDrawerOpen] = useState(false);
  const [memberDrawerOpen, setMemberDrawerOpen] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<HostGroup | null>(null);
  const [groupHosts, setGroupHosts] = useState<number[]>([]);
  const [varsYaml, setVarsYaml] = useState('{}');
  const [form] = Form.useForm();

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [groupsRes, hostsRes] = await Promise.all([
        get<HostGroup[]>('/groups'),
        get<Host[]>('/hosts'),
      ]);
      setGroups(groupsRes.data || []);
      setAllHosts(hostsRes.data || []);
    } catch (error) {
      message.error('加载数据失败');
    } finally {
      setLoading(false);
    }
  }

  // 打开创建/编辑弹窗
  function handleOpenModal(group?: HostGroup) {
    if (group) {
      setEditingGroup(group);
      form.setFieldsValue({
        name: group.name,
        parent_id: group.parent_id,
        description: group.description,
      });
    } else {
      setEditingGroup(null);
      form.resetFields();
    }
    setModalOpen(true);
  }

  // 提交表单
  async function handleSubmit() {
    try {
      const values = await form.validateFields();
      if (editingGroup) {
        await put(`/groups/${editingGroup.id}`, values);
        message.success('主机组更新成功');
      } else {
        await post('/groups', { ...values, group_vars: {} });
        message.success('主机组创建成功');
      }
      setModalOpen(false);
      form.resetFields();
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
    }
  }

  // 删除主机组
  async function handleDelete(id: number) {
    try {
      await del(`/groups/${id}`);
      message.success('主机组已删除');
      loadData();
    } catch (error) {
      message.error('删除失败');
    }
  }

  // 打开 group_vars 编辑
  async function handleEditVars(group: HostGroup) {
    setSelectedGroup(group);
    try {
      const res = await get(`/groups/${group.id}/vars`);
      const vars = (res.data as { vars: Record<string, unknown> })?.vars || {};
      // 转为 YAML 格式显示
      setVarsYaml(JSON.stringify(vars, null, 2));
    } catch {
      setVarsYaml(group.group_vars || '{}');
    }
    setVarsDrawerOpen(true);
  }

  // 保存 group_vars
  async function handleSaveVars() {
    if (!selectedGroup) return;
    try {
      const vars = JSON.parse(varsYaml);
      await put(`/groups/${selectedGroup.id}/vars`, { vars });
      message.success('变量保存成功');
      setVarsDrawerOpen(false);
      loadData();
    } catch {
      message.error('JSON 格式错误，请检查');
    }
  }

  // 打开组成员管理
  async function handleManageMembers(group: HostGroup) {
    setSelectedGroup(group);
    try {
      const res = await get<Host[]>(`/groups/${group.id}/members`);
      const hostIds = (res.data || []).map(h => h.id);
      setGroupHosts(hostIds);
    } catch {
      setGroupHosts([]);
    }
    setMemberDrawerOpen(true);
  }

  // 保存组成员
  async function handleSaveMembers() {
    if (!selectedGroup) return;
    try {
      // 先获取当前成员
      const currentRes = await get<Host[]>(`/groups/${selectedGroup.id}/members`);
      const currentIds = (currentRes.data || []).map(h => h.id);

      // 添加新成员
      const toAdd = groupHosts.filter(id => !currentIds.includes(id));
      if (toAdd.length > 0) {
        await post(`/groups/${selectedGroup.id}/members`, { host_ids: toAdd });
      }

      // 移除旧成员
      const toRemove = currentIds.filter(id => !groupHosts.includes(id));
      for (const hostId of toRemove) {
        await del(`/groups/${selectedGroup.id}/members/${hostId}`);
      }

      message.success('组成员更新成功');
      setMemberDrawerOpen(false);
      loadData();
    } catch (error) {
      message.error('更新失败');
    }
  }

  const columns = [
    { title: '组名', dataIndex: 'name', key: 'name', render: (name: string) => <Tag color="blue">{name}</Tag> },
    { title: '父组', dataIndex: 'parent_name', key: 'parent_name', render: (name: string | null) => name || <span style={{ color: '#999' }}>无</span> },
    { title: '主机数', dataIndex: 'host_count', key: 'host_count' },
    { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: 'group_vars',
      dataIndex: 'group_vars',
      key: 'group_vars',
      render: (varsJson: string) => {
        try {
          const vars = JSON.parse(varsJson || '{}');
          const keys = Object.keys(vars);
          return keys.length > 0
            ? keys.slice(0, 3).map(k => <Tag key={k}>{k}</Tag>)
            : <span style={{ color: '#999' }}>无变量</span>;
        } catch {
          return <span style={{ color: '#999' }}>无变量</span>;
        }
      },
    },
    {
      title: '操作',
      key: 'action',
      render: (_: unknown, record: HostGroup) => (
        <Space>
          <Button type="link" icon={<SettingOutlined />} onClick={() => handleEditVars(record)}>变量</Button>
          <Button type="link" icon={<TeamOutlined />} onClick={() => handleManageMembers(record)}>成员</Button>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleOpenModal(record)}>编辑</Button>
          <Popconfirm title="确定删除此主机组？" onConfirm={() => handleDelete(record.id)}>
            <Button type="link" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
          创建主机组
        </Button>
      </div>

      <Table columns={columns} dataSource={groups} rowKey="id" loading={loading} pagination={{ pageSize: 15 }} />

      {/* 创建/编辑弹窗 */}
      <Modal
        title={editingGroup ? '编辑主机组' : '创建主机组'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="组名" rules={[{ required: true, message: '请输入组名' }]}>
            <Input placeholder="如: web, db, app" />
          </Form.Item>
          <Form.Item name="parent_id" label="父组（嵌套组）">
            <Select
              allowClear
              placeholder="选择父组"
              options={groups
                .filter(g => g.id !== editingGroup?.id)
                .map(g => ({ value: g.id, label: g.name }))}
            />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      {/* group_vars 编辑抽屉 */}
      <Drawer
        title={`编辑 group_vars - ${selectedGroup?.name}`}
        open={varsDrawerOpen}
        onClose={() => setVarsDrawerOpen(false)}
        width={600}
        extra={<Button type="primary" onClick={handleSaveVars}>保存</Button>}
      >
        <Card title="JSON 模式" size="small" style={{ marginBottom: 16 }}>
          <Input.TextArea
            value={varsYaml}
            onChange={e => setVarsYaml(e.target.value)}
            rows={15}
            style={{ fontFamily: 'monospace' }}
          />
        </Card>
        <p style={{ color: '#999', fontSize: 12 }}>
          提示：请输入合法的 JSON 格式。变量将在执行时生成为 YAML 文件供 Ansible 使用。
          当主机 connection_type 为 http 时，ansible_ssh_* 变量将被忽略。
        </p>
      </Drawer>

      {/* 组成员管理抽屉 */}
      <Drawer
        title={`管理成员 - ${selectedGroup?.name}`}
        open={memberDrawerOpen}
        onClose={() => setMemberDrawerOpen(false)}
        width={500}
        extra={<Button type="primary" onClick={handleSaveMembers}>保存</Button>}
      >
        <Transfer
          dataSource={allHosts.map(h => ({ key: h.id, title: `${h.name} (${h.ip})` }))}
          targetKeys={groupHosts}
          onChange={keys => setGroupHosts(keys as number[])}
          render={item => item.title || ''}
          titles={['可用主机', '组成员']}
          showSearch
          listStyle={{ width: 200, height: 400 }}
        />
      </Drawer>
    </AppLayout>
  );
}
