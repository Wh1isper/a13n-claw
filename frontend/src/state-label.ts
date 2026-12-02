import { useCopy } from "./copy";

const labels: Record<string, string> = {
  interrupted: "已中断",
  needs_attention: "需要处理",
  completed: "已完成",
  enabled: "已启用",
  accepted: "已接收",
  read: "已读",
  ready: "就绪",
  verified: "已验证",
  connected: "已连接",
  succeeded: "成功",
  active: "已启用",
  running: "运行中",
  waiting: "等待处理",
  unread: "未读",
  processing: "处理中",
  queued: "排队中",
  creating: "创建中",
  starting: "启动中",
  reserved: "已预留",
  "not observed": "尚未观测",
  late: "超时跳过",
  overlap: "重叠跳过",
  unknown: "未知",
  missing: "缺失",
  failed: "失败",
  full: "收件箱已满",
  cancelled: "已取消",
  disconnected: "已断开",
  unavailable: "不可用",
  lost: "已丢失",
  conflict: "冲突",
  expired: "已过期",
  deleted: "已删除",
  deleting: "删除中",
  duplicate: "重复",
  idle: "空闲",
  paused: "已暂停",
  disabled: "已停用",
  stopped: "已停止",
  "not started": "未启动",
  "not configured": "未配置",
  saved: "已保存",
  authorized: "已授权",
  off: "关闭",
  "reauthorize needed": "需要重新授权",
  archived: "已归档",
  outdated: "有可用更新",
  updating: "更新中",
  rejected: "已拒绝",
  revoked: "已撤销",
};

export function useStateLabel() {
  const { copy } = useCopy();
  return (state: string) => {
    const label = state.replaceAll("_", " ");
    return copy(
      label.charAt(0).toUpperCase() + label.slice(1),
      labels[state] ?? label,
    );
  };
}
