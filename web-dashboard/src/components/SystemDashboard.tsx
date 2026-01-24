import { useState, useEffect } from 'react';
import { 
  Cpu, 
  HardDrive, 
  MemoryStick, 
  Wifi, 
  WifiOff,
  RefreshCw,
  Monitor,
  Clock,
  AlertCircle
} from 'lucide-react';
import { useSocketEvent } from '@/hooks/useSocket';
import { socketClient } from '@/lib/socket';
import type { SystemInfo, DesktopAgent } from '@/types';

// Default empty state
const DEFAULT_SYSTEM_INFO: SystemInfo = {
  hostname: 'Unknown',
  platform: 'Unknown',
  platformVersion: '',
  cpuUsagePercent: 0,
  cpuCount: 0,
  memoryTotalGb: 0,
  memoryUsedGb: 0,
  memoryPercent: 0,
  diskInfo: [],
  uptime: 'Unknown',
  timestamp: new Date().toISOString(),
};

const DEFAULT_AGENT: DesktopAgent = {
  id: '',
  userId: '',
  computerName: 'No agent connected',
  status: 'offline',
  lastSeen: new Date().toISOString(),
  capabilities: [],
  systemInfo: undefined,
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
  const [agent, setAgent] = useState<DesktopAgent>(DEFAULT_AGENT);
  const [systemInfo, setSystemInfo] = useState<SystemInfo>(DEFAULT_SYSTEM_INFO);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasReceivedData, setHasReceivedData] = useState(false);

  // Listen for agent status updates
  useSocketEvent('agent_status', (data) => {
    console.log('Received agent_status:', data);
    setAgent(data);
    setHasReceivedData(true);
    if (data.systemInfo) {
      setSystemInfo(data.systemInfo);
    }
  });

  // Request initial agent status when socket is connected
  useEffect(() => {
    // The agent_status event is automatically sent when the agent registers
    // or sends a heartbeat. We just need to wait for it.
    const checkConnection = setInterval(() => {
      if (socketClient.connected) {
        // Socket is connected, agent_status will come automatically
        clearInterval(checkConnection);
      }
    }, 1000);

    return () => clearInterval(checkConnection);
  }, []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    // The agent sends heartbeats with system info periodically
    // For a manual refresh, we'd need to implement a request mechanism
    // For now, we just show the refresh animation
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

  // Show waiting state if no agent data received yet
  if (!hasReceivedData && agent.status === 'offline') {
    return (
      <div className="p-6 flex items-center justify-center h-full">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-lg font-semibold mb-2">No Desktop Agent Connected</h2>
          <p className="text-muted-foreground max-w-md">
            Start the alfr3d desktop agent on your computer to see system information here.
            The agent will automatically connect and send status updates.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <div className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse" />
            <span>Waiting for agent...</span>
          </div>
        </div>
      </div>
    );
  }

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
              {systemInfo.platform !== 'Unknown' && (
                <>
                  <span>-</span>
                  <span>{systemInfo.platform} {systemInfo.platformVersion}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          className="p-2 hover:bg-secondary rounded-lg transition-colors"
          disabled={isRefreshing}
          title="Refresh"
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
      {systemInfo.diskInfo.length > 0 && (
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
      )}

      {/* Capabilities */}
      {agent.capabilities.length > 0 && (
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
      )}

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
