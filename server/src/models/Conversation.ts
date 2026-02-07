import mongoose, { Schema, Document } from 'mongoose';

export interface IMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  metadata?: {
    audioUrl?: string;
    duration?: number;
    sentiment?: string;
  };
}

export interface IConversation extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  title: string;
  summary?: string;
  messages: IMessage[];
  startedAt: Date;
  endedAt?: Date;
  source: 'phone' | 'web' | 'desktop';
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    id: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    metadata: {
      audioUrl: String,
      duration: Number,
      sentiment: String,
    },
  },
  { _id: false }
);

const ConversationSchema = new Schema<IConversation>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      default: 'New Conversation',
    },
    summary: {
      type: String,
    },
    messages: [MessageSchema],
    startedAt: {
      type: Date,
      default: Date.now,
    },
    endedAt: {
      type: Date,
    },
    source: {
      type: String,
      enum: ['phone', 'web', 'desktop'],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for faster queries
ConversationSchema.index({ userId: 1, startedAt: -1 });
ConversationSchema.index({ userId: 1, source: 1 });

export const Conversation = mongoose.model<IConversation>('Conversation', ConversationSchema);
export default Conversation;
