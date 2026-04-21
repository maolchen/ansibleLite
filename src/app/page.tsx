/**
 * 仪表盘首页
 * 展示各模块的概览统计
 */
'use client';

import React, { useEffect, useState } from 'react';
import { Card, Col, Row, Statistic, Typography, Tag, Flex } from 'antd';
import {
  DesktopOutlined,
  TeamOutlined,
  FileTextOutlined,
  AppstoreOutlined,
  PlayCircleOutlined,
  CloudUploadOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import AppLayout from '@/components/layout/AppLayout';
import { get } from '@/lib/api';

const { Title } = Typography;

// 统计数据接口
interface DashboardStats {
  hostCount: number;
  groupCount: number;
  playbookCount: number;
  roleCount: number;
  taskTotal: number;
  taskSuccess: number;
  taskFailed: number;
  taskRunning: number;
  artifactCount: number;
  recentTasks: Array<{
    id: string;
    playbook_name: string;
    status: string;
    created_at: string;
  }>;
}

// 任务状态映射
const statusMap: Record<string, { color: string; icon: React.ReactNode; text: string }> = {
  pending: { color: 'default', icon: <ClockCircleOutlined />, text: '等待中' },
  running: { color: 'processing', icon: <PlayCircleOutlined />, text: '执行中' },
  success: { color: 'success', icon: <CheckCircleOutlined />, text: '成功' },
  failed: { color: 'error', icon: <CloseCircleOutlined />, text: '失败' },
  timeout: { color: 'warning', icon: <ClockCircleOutlined />, text: '超时' },
  cancelled: { color: 'default', icon: <CloseCircleOutlined />, text: '已取消' },
};

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    hostCount: 0, groupCount: 0, playbookCount: 0, roleCount: 0,
    taskTotal: 0, taskSuccess: 0, taskFailed: 0, taskRunning: 0,
    artifactCount: 0, recentTasks: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  async function loadStats() {
    try {
      const [hosts, groups, playbooks, roles, tasks, artifacts] = await Promise.all([
        get<Array<unknown>>('/hosts'),
        get<Array<unknown>>('/groups'),
        get<Array<unknown>>('/playbooks'),
        get<Array<unknown>>('/roles'),
        get<Array<{ status: string }>>('/tasks?limit=10'),
        get<Array<unknown>>('/artifacts'),
      ]);

      const taskList = tasks.data || [];
      setStats({
        hostCount: (hosts.data as Array<unknown>)?.length || 0,
        groupCount: (groups.data as Array<unknown>)?.length || 0,
        playbookCount: (playbooks.data as Array<unknown>)?.length || 0,
        roleCount: (roles.data as Array<unknown>)?.length || 0,
        taskTotal: taskList.length,
        taskSuccess: taskList.filter(t => t.status === 'success').length,
        taskFailed: taskList.filter(t => t.status === 'failed').length,
        taskRunning: taskList.filter(t => t.status === 'running').length,
        artifactCount: (artifacts.data as Array<unknown>)?.length || 0,
        recentTasks: (taskList as Array<{ id: string; playbook_name: string; status: string; created_at: string }>).slice(0, 5),
      });
    } catch (error) {
      console.error('加载统计数据失败:', error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppLayout>
      <Title level={4}>仪表盘</Title>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={8} md={6}>
          <Card hoverable loading={loading}>
            <Statistic title="主机数量" value={stats.hostCount} prefix={<DesktopOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={6}>
          <Card hoverable loading={loading}>
            <Statistic title="主机组" value={stats.groupCount} prefix={<TeamOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={6}>
          <Card hoverable loading={loading}>
            <Statistic title="Playbook" value={stats.playbookCount} prefix={<FileTextOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={6}>
          <Card hoverable loading={loading}>
            <Statistic title="Roles" value={stats.roleCount} prefix={<AppstoreOutlined />} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={8} md={6}>
          <Card hoverable loading={loading}>
            <Statistic title="任务总数" value={stats.taskTotal} prefix={<PlayCircleOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={6}>
          <Card hoverable loading={loading}>
            <Statistic
              title="执行成功"
              value={stats.taskSuccess}
              prefix={<CheckCircleOutlined />}
              styles={{ content: { color: '#52c41a' } }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={6}>
          <Card hoverable loading={loading}>
            <Statistic
              title="执行失败"
              value={stats.taskFailed}
              prefix={<CloseCircleOutlined />}
              styles={{ content: { color: '#ff4d4f' } }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} md={6}>
          <Card hoverable loading={loading}>
            <Statistic title="制品包" value={stats.artifactCount} prefix={<CloudUploadOutlined />} />
          </Card>
        </Col>
      </Row>

      {/* 最近任务 */}
      <Card title="最近任务" loading={loading}>
        <Flex vertical gap={12}>
          {stats.recentTasks.length === 0 && (
            <div style={{ color: '#999', textAlign: 'center', padding: '20px 0' }}>暂无任务记录</div>
          )}
          {stats.recentTasks.map((task) => {
            const statusInfo = statusMap[task.status] || { color: 'default', text: task.status, icon: null };
            return (
              <div key={task.id} style={{ padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
                <div>
                  <span style={{ fontWeight: 500 }}>{task.playbook_name}</span>
                  <Tag color={statusInfo.color} style={{ marginLeft: 8 }}>
                    {statusInfo.text}
                  </Tag>
                </div>
                <div style={{ color: '#999', fontSize: 12, marginTop: 4 }}>
                  任务 ID: {task.id.substring(0, 8)}... | {task.created_at}
                </div>
              </div>
            );
          })}
        </Flex>
      </Card>
    </AppLayout>
  );
}
