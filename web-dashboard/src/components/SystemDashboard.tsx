import { useState } from 'react';
import { 
  Cpu, 
  HardDrive, 
  MemoryStick, 
  Wifi, 
  WifiOff,
  RefreshCw,
  Monitor,
  Clock
} from 'lucide-react';
import { useSocketEvent } from '@/hooks/useSocket';
import type { SystemInfo, DesktopAgent } from '@/types';

// Mock data for demonstration
const MOCK_SYSTEM_INFO: SystemInfo = {
  hostname: 'DESKTOP-ALFR3D',
  platform: 'Windows',
  platformVersion: '11 Pro',
  cpuUsagePercent: 23,
  cpuCount: 8,
  memoryTotalGb: 16,
  memoryUsedGb: 7.2,
  memoryPercent: 45,
  diskInfo: [
    { mountpoint: 'C:', device: 'NVMe SSD', fstype: 'NTFS', totalGb: 512, usedGb: 234, freeGb: 278, percent: 46 },
    { mountpoint: 'D:', device: 'HDD', fstype: 'NTFS', totalGb: 1024, usedGb: 456, freeGb: 568, percent: 45 },
  ],
  uptime: '3 days, 7 hours',
  timestamp: new Date().toISOString(),
};

const MOCK_AGENT: DesktopAgent = {
  id: 'agent-1',
  userId: 'user-1',
  computerName: 'DESKTOP-ALFR3D',
  status: 'online',
  lastSeen: new Date().toISOString(),
  capabilities: ['file_search', 'file_transfer', 'system_info', 'screenshot', 'clipboard'],
  systemInfo: MOCK_SYSTEM_INFO,
};

interface ProgressRingProps {
  progress: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

function ProgressRing({ progress, size = 80, strokeWidth = 8, className = '' }: ProgressRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (progress / 100) * circumference;

  return (
    <svg width={size} height={size} className={className}>
      <circle
        className="text-muted stroke-current"
        strokeWidth={strokeWidth}
        fill="transparent"
        r={radius}
        cx={size / 2}
        cy={size / 2}
      />
      <circle
        className="text-primary stroke-current transition-all duration-300"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        fill="transparent"
        r={radius}
        cx={size / 2}
        cy={size / 2}
        style={{
          strokeDasharray: circumference,
          strokeDashoffset: offset,
          transform: 'rotate(-90deg)',
          transformOrigin: '50% 50%',
        }}
      />
    </svg>
  );
}

export function SystemDashboard() {
  const [agent, setAgent] = useState<DesktopAgent>(MOCK_AGENT);
  const [systemInfo, setSystemInfo] = useState<SystemInfo>(MOCK_SYSTEM_INFO);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Listen for agent status updates
  useSocketEvent('agent_status', (data) => {
    setAgent(data);
    if (data.systemInfo) {
      setSystemInfo(data.systemInfo);
    }
  });

  const handleRefresh = () => {
    setIsRefreshing(true);
    // TODO: Request fresh system info from server
    setTimeout(() => setIsRefreshing(false), 1000);
  };

  const getStatusColor = (status: DesktopAgent['status']) => {
    switch (status) {
      case 'online': return 'bg-green-500';
      case 'busy': return 'bg-yellow-500';
      case 'offline': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-primary/10 rounded-xl">
            <Monitor className="w-8 h-8 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{agent.computerName}</h1>
            <div className="flex items-center gap-2 text-muted-foreground">
              <div className={`w-2 h-2 rounded-full ${getStatusColor(agent.status)}`} />
              <span className="capitalize">{agent.status}</span>
              <span>•</span>
              <span>{systemInfo.platform} {systemInfo.platformVersion}</span>
            </div>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          className="p-2 hover:bg-secondary rounded-lg transition-colors"
          disabled={isRefreshing}
        >
          <RefreshCw className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* CPU */}
        <div className="p-6 bg-card border border-border rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Cpu className="w-5 h-5 text-muted-foreground" />
              <span className="font-medium">CPU</span>
            </div>
            <span className="text-2xl font-bold">{systemInfo.cpuUsagePercent}%</span>
          </div>
          <div className="flex items-center justify-center">
            <ProgressRing progress={systemInfo.cpuUsagePercent} />
          </div>
          <p className="text-center text-sm text-muted-foreground mt-3">
            {systemInfo.cpuCount} cores
          </p>
        </div>

        {/* Memory */}
        <div className="p-6 bg-card border border-border rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <MemoryStick className="w-5 h-5 text-muted-foreground" />
              <span className="font-medium">Memory</span>
            </div>
            <span className="text-2xl font-bold">{systemInfo.memoryPercent}%</span>
          </div>
          <div className="flex items-center justify-center">
            <ProgressRing progress={systemInfo.memoryPercent} />
          </div>
          <p className="text-center text-sm text-muted-foreground mt-3">
            {systemInfo.memoryUsedGb.toFixed(1)} / {systemInfo.memoryTotalGb} GB
          </p>
        </div>

        {/* Uptime */}
        <div className="p-6 bg-card border border-border rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-muted-foreground" />
              <span className="font-medium">Uptime</span>
            </div>
          </div>
          <div className="flex items-center justify-center h-20">
            <span className="text-2xl font-bold text-center">{systemInfo.uptime}</span>
          </div>
          <p className="text-center text-sm text-muted-foreground mt-3">
            Last updated: {new Date(systemInfo.timestamp).toLocaleTimeString()}
          </p>
        </div>
      </div>

      {/* Storage */}
      <div className="p-6 bg-card border border-border rounded-xl">
        <div className="flex items-center gap-3 mb-6">
          <HardDrive className="w-5 h-5 text-muted-foreground" />
          <span className="font-medium">Storage</span>
        </div>
        <div className="space-y-4">
          {systemInfo.diskInfo.map((disk) => (
            <div key={disk.mountpoint}>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-medium">{disk.mountpoint}</span>
                  <span className="text-sm text-muted-foreground ml-2">({disk.device})</span>
                </div>
                <span className="text-sm text-muted-foreground">
                  {disk.freeGb.toFixed(0)} GB free of {disk.totalGb} GB
                </span>
              </div>
              <div className="h-3 bg-secondary rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    disk.percent > 90 ? 'bg-red-500' : disk.percent > 70 ? 'bg-yellow-500' : 'bg-primary'
                  }`}
                  style={{ width: `${disk.percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Capabilities */}
      <div className="p-6 bg-card border border-border rounded-xl">
        <h3 className="font-medium mb-4">Enabled Capabilities</h3>
        <div className="flex flex-wrap gap-2">
          {agent.capabilities.map((cap) => (
            <span
              key={cap}
              className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm capitalize"
            >
              {cap.replace('_', ' ')}
            </span>
          ))}
        </div>
      </div>

      {/* Connection status */}
      <div className="p-4 bg-secondary/50 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          {agent.status === 'online' ? (
            <Wifi className="w-5 h-5 text-green-500" />
          ) : (
            <WifiOff className="w-5 h-5 text-red-500" />
          )}
          <span className="text-sm">
            {agent.status === 'online'
              ? 'Connected to desktop agent'
              : 'Desktop agent disconnected'}
          </span>
        </div>
        <span className="text-sm text-muted-foreground">
          Last seen: {new Date(agent.lastSeen).toLocaleString()}
        </span>
      </div>
    </div>
  );
}
