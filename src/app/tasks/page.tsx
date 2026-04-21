/**
 * 任务执行页面
 * 支持提交 Playbook 执行、SSE 实时输出、任务历史查看
 */
'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Card, Table, Button, Modal, Form, Select, Tag, Space,
  message, Input, Badge, Drawer, Descriptions, Tabs,
} from 'antd';
import {
  PlayCircleOutlined, EyeOutlined, StopOutlined,
  CheckCircleOutlined, CloseCircleOutlined, ClockCircleOutlined,
  LoadingOutlined,
} from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get, post } from '@/lib/api';

// 任务记录类型
interface TaskRecord {
  id: string;
  playbook_id: number;
  playbook_name: string;
  status: string;
  exit_code: number | null;
  trigger: string;
  extra_vars: string;
  result_summary: string;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

interface Playbook {
  id: number;
  name: string;
}

interface HostGroup {
  id: number;
  name: string;
}

interface AnsibleConfig {
  id: number;
  name: string;
  is_default: number;
}

// 任务状态配置
const statusConfig: Record<string, { color: string; icon: React.ReactNode; text: string }> = {
  pending: { color: 'default', icon: <ClockCircleOutlined />, text: '等待中' },
  running: { color: 'processing', icon: <LoadingOutlined />, text: '执行中' },
  success: { color: 'success', icon: <CheckCircleOutlined />, text: '成功' },
  failed: { color: 'error', icon: <CloseCircleOutlined />, text: '失败' },
  timeout: { color: 'warning', icon: <ClockCircleOutlined />, text: '超时' },
  cancelled: { color: 'default', icon: <StopOutlined />, text: '已取消' },
};

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [groups, setGroups] = useState<HostGroup[]>([]);
  const [ansibleConfigs, setAnsibleConfigs] = useState<AnsibleConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [executeModalOpen, setExecuteModalOpen] = useState(false);
  const [outputDrawerOpen, setOutputDrawerOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskRecord | null>(null);
  const [outputLines, setOutputLines] = useState<Array<{ stream: string; content: string; line_no: number }>>([]);
  const [form] = Form.useForm();
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    loadData();
    return () => { cleanupEventSource(); };
  }, []);

  // 清理 SSE 连接
  const cleanupEventSource = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [tasksRes, playbooksRes, groupsRes, configsRes] = await Promise.all([
        get<TaskRecord[]>('/tasks?limit=50'),
        get<Playbook[]>('/playbooks'),
        get<HostGroup[]>('/groups'),
        get<AnsibleConfig[]>('/ansible-configs'),
      ]);
      setTasks(tasksRes.data || []);
      setPlaybooks(playbooksRes.data || []);
      setGroups(groupsRes.data || []);
      setAnsibleConfigs(configsRes.data || []);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }

  // 提交执行
  async function handleExecute() {
    try {
      const values = await form.validateFields();
      const body = {
        playbook_id: values.playbook_id,
        group_ids: values.group_ids || [],
        ansible_config_id: values.ansible_config_id,
        extra_vars: values.extra_vars ? JSON.parse(values.extra_vars) : {},
        timeout: values.timeout || 1800,
      };

      const res = await post<{ task_id: string }>('/tasks', body);
      message.success(`任务已提交，ID: ${res.data?.task_id?.substring(0, 8)}`);
      setExecuteModalOpen(false);
      form.resetFields();
      loadData();
    } catch (error) {
      if (error instanceof Error) message.error(error.message);
      else message.error('参数错误');
    }
  }

  // 查看任务输出（SSE 实时）
  function handleViewOutput(task: TaskRecord) {
    setSelectedTask(task);
    setOutputLines([]);
    setOutputDrawerOpen(true);

    // 清理旧的连接
    cleanupEventSource();

    // 先加载历史输出
    getOutputHistory(task.id);

    // 如果任务还在运行，建立 SSE 连接
    if (task.status === 'running' || task.status === 'pending') {
      const es = new EventSource(`/api/v1/tasks/${task.id}/output`);
      eventSourceRef.current = es;

      es.addEventListener('task_output', (e) => {
        try {
          const data = JSON.parse(e.data);
          setOutputLines(prev => [...prev, { stream: data.stream, content: data.line, line_no: data.line_no }]);
        } catch { /* 忽略解析错误 */ }
      });

      es.addEventListener('task_complete', (e) => {
        try {
          const data = JSON.parse(e.data);
          message.info(`任务完成，退出码: ${data.exit_code}`);
        } catch { /* 忽略 */ }
        es.close();
        eventSourceRef.current = null;
        loadData(); // 刷新列表
      });

      es.addEventListener('task_error', () => {
        es.close();
        eventSourceRef.current = null;
        loadData();
      });

      es.onerror = () => {
        es.close();
        eventSourceRef.current = null;
      };
    }
  }

  // 加载历史输出
  async function getOutputHistory(taskId: string) {
    try {
      const res = await get<TaskRecord & { outputs: Array<{ stream: string; content: string; line_no: number }> }>(`/tasks/${taskId}`);
      if (res.data?.outputs) {
        setOutputLines(res.data.outputs);
      }
    } catch { /* 忽略 */ }
  }

  // 取消任务
  async function handleCancel(taskId: string) {
    try {
      await fetch(`/api/v1/tasks/${taskId}/output`, { method: 'POST' });
      message.success('已发送取消请求');
      loadData();
    } catch { message.error('取消失败'); }
  }

  const columns = [
    {
      title: '任务 ID', dataIndex: 'id', key: 'id',
      render: (id: string) => id.substring(0, 8) + '...',
    },
    { title: 'Playbook', dataIndex: 'playbook_name', key: 'playbook_name' },
    {
      title: '状态', dataIndex: 'status', key: 'status',
      render: (status: string) => {
        const cfg = statusConfig[status] || { color: 'default', text: status, icon: null };
        return <Badge status={cfg.color as 'default'} text={<Space>{cfg.icon}{cfg.text}</Space>} />;
      },
    },
    {
      title: '退出码', dataIndex: 'exit_code', key: 'exit_code',
      render: (code: number | null) => code !== null ? <Tag color={code === 0 ? 'green' : 'red'}>{code}</Tag> : '-',
    },
    { title: '触发方式', dataIndex: 'trigger', key: 'trigger' },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at' },
    {
      title: '操作', key: 'action',
      render: (_: unknown, record: TaskRecord) => (
        <Space>
          <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewOutput(record)}>输出</Button>
          {(record.status === 'running' || record.status === 'pending') && (
            <Button type="link" danger icon={<StopOutlined />} onClick={() => handleCancel(record.id)}>取消</Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <AppLayout>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 16, fontWeight: 500 }}>任务列表</span>
        <Button type="primary" icon={<PlayCircleOutlined />} onClick={() => setExecuteModalOpen(true)}>
          执行 Playbook
        </Button>
      </div>

      <Table columns={columns} dataSource={tasks} rowKey="id" loading={loading} pagination={{ pageSize: 20 }} />

      {/* 执行弹窗 */}
      <Modal
        title="执行 Playbook"
        open={executeModalOpen}
        onOk={handleExecute}
        onCancel={() => { setExecuteModalOpen(false); form.resetFields(); }}
        width={600}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="playbook_id" label="选择 Playbook" rules={[{ required: true, message: '请选择 Playbook' }]}>
            <Select
              placeholder="选择要执行的 Playbook"
              options={playbooks.map(p => ({ value: p.id, label: p.name }))}
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item name="group_ids" label="目标主机组" extra="不选择则执行 Playbook 中定义的主机">
            <Select
              mode="multiple"
              placeholder="选择主机组"
              options={groups.map(g => ({ value: g.id, label: g.name }))}
            />
          </Form.Item>
          <Form.Item name="ansible_config_id" label="Ansible 配置集">
            <Select
              allowClear
              placeholder="使用默认配置"
              options={ansibleConfigs.map(c => ({
                value: c.id,
                label: `${c.name}${c.is_default ? ' (默认)' : ''}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="extra_vars" label="额外变量 (JSON)" extra='如: {"env":"prod","version":"1.0"}'>
            <Input.TextArea rows={3} placeholder='{"key": "value"}' style={{ fontFamily: 'monospace' }} />
          </Form.Item>
          <Form.Item name="timeout" label="超时时间（秒）">
            <Select options={[
              { value: 600, label: '10 分钟' },
              { value: 1800, label: '30 分钟' },
              { value: 3600, label: '1 小时' },
              { value: 7200, label: '2 小时' },
            ]} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 输出抽屉 */}
      <Drawer
        title={`任务输出 - ${selectedTask?.playbook_name || ''}`}
        open={outputDrawerOpen}
        onClose={() => { setOutputDrawerOpen(false); cleanupEventSource(); }}
        width={800}
      >
        {selectedTask && (
          <>
            <Descriptions size="small" bordered column={2} style={{ marginBottom: 16 }}>
              <Descriptions.Item label="任务 ID">{selectedTask.id.substring(0, 12)}...</Descriptions.Item>
              <Descriptions.Item label="状态">
                <Tag color={statusConfig[selectedTask.status]?.color}>{statusConfig[selectedTask.status]?.text || selectedTask.status}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="退出码">{selectedTask.exit_code ?? '-'}</Descriptions.Item>
              <Descriptions.Item label="创建时间">{selectedTask.created_at}</Descriptions.Item>
            </Descriptions>

            <Card title="执行输出" size="small" bodyStyle={{ padding: 0 }}>
              <div style={{
                background: '#1e1e1e',
                color: '#d4d4d4',
                fontFamily: 'monospace',
                fontSize: 13,
                padding: 12,
                maxHeight: 500,
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
              }}>
                {outputLines.length === 0 ? (
                  <span style={{ color: '#666' }}>等待输出...</span>
                ) : (
                  outputLines.map((line, idx) => (
                    <div key={idx} style={{
                      color: line.stream === 'stderr' ? '#f48771' : '#d4d4d4',
                      padding: '2px 0',
                    }}>
                      {line.content}
                    </div>
                  ))
                )}
              </div>
            </Card>
          </>
        )}
      </Drawer>
    </AppLayout>
  );
}
