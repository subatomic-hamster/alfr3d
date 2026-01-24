import mongoose, { Schema, Document } from 'mongoose';
import type { SystemInfo } from '../types/index.js';

export interface IDesktopAgent extends Document {
  _id: mongoose.Types.ObjectId;
  agentId: string;
  userId: mongoose.Types.ObjectId;
  computerName: string;
  status: 'online' | 'offline' | 'busy';
  lastSeen: Date;
  capabilities: string[];
  systemInfo?: SystemInfo;
  socketId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DiskInfoSchema = new Schema(
  {
    mountpoint: String,
    device: String,
    fstype: String,
    totalGb: Number,
    usedGb: Number,
    freeGb: Number,
    percent: Number,
  },
  { _id: false }
);

const SystemInfoSchema = new Schema(
  {
    hostname: String,
    platform: String,
    platformVersion: String,
    cpuUsagePercent: Number,
    cpuCount: Number,
    memoryTotalGb: Number,
    memoryUsedGb: Number,
    memoryPercent: Number,
    diskInfo: [DiskInfoSchema],
    uptime: String,
    timestamp: String,
  },
  { _id: false }
);

const DesktopAgentSchema = new Schema<IDesktopAgent>(
  {
    agentId: {
      type: String,
      required: true,
      unique: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    computerName: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['online', 'offline', 'busy'],
      default: 'offline',
    },
    lastSeen: {
      type: Date,
      default: Date.now,
    },
    capabilities: {
      type: [String],
      default: [],
    },
    systemInfo: SystemInfoSchema,
    socketId: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
DesktopAgentSchema.index({ userId: 1 });
DesktopAgentSchema.index({ status: 1 });

export const DesktopAgent = mongoose.model<IDesktopAgent>('DesktopAgent', DesktopAgentSchema);
export default DesktopAgent;
