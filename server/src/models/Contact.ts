import mongoose, { Schema, Document } from 'mongoose';

export interface IFaceDescriptor {
  descriptor: number[]; // 128-dimensional face descriptor array
  capturedAt: Date;
  confidence: number;
  imageUrl?: string; // Optional URL to the face crop image
}

export interface IContact extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId; // Owner of this contact
  name: string;
  relationship?: string; // e.g., "friend", "family", "colleague", "acquaintance"
  notes?: string;
  faceDescriptors: IFaceDescriptor[]; // Multiple face samples for better recognition
  lastSeenAt?: Date;
  seenCount: number;
  metadata?: {
    email?: string;
    phone?: string;
    organization?: string;
    tags?: string[];
  };
  createdAt: Date;
  updatedAt: Date;
}

const FaceDescriptorSchema = new Schema<IFaceDescriptor>(
  {
    descriptor: {
      type: [Number],
      required: true,
      validate: {
        validator: function (v: number[]) {
          return v.length === 128; // face-api.js uses 128-dimensional descriptors
        },
        message: 'Face descriptor must be 128-dimensional',
      },
    },
    capturedAt: {
      type: Date,
      default: Date.now,
    },
    confidence: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    imageUrl: {
      type: String,
      trim: true,
    },
  },
  { _id: false }
);

const ContactSchema = new Schema<IContact>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    relationship: {
      type: String,
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
    },
    faceDescriptors: {
      type: [FaceDescriptorSchema],
      default: [],
    },
    lastSeenAt: {
      type: Date,
    },
    seenCount: {
      type: Number,
      default: 0,
    },
    metadata: {
      email: {
        type: String,
        trim: true,
        lowercase: true,
      },
      phone: {
        type: String,
        trim: true,
      },
      organization: {
        type: String,
        trim: true,
      },
      tags: {
        type: [String],
        default: [],
      },
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for faster queries
ContactSchema.index({ userId: 1, name: 1 });

// Index for searching by relationship
ContactSchema.index({ userId: 1, relationship: 1 });

export const Contact = mongoose.model<IContact>('Contact', ContactSchema);
export default Contact;
