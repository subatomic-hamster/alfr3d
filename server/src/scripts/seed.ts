/**
 * Database seed script
 * Creates dummy users and test data for development/testing
 *
 * Run with: npm run seed
 */

import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { User } from '../models/User.js';
import { Conversation } from '../models/Conversation.js';
import { DesktopAgent } from '../models/DesktopAgent.js';
import config from '../config/index.js';

// Dummy user data
const DUMMY_USERS = [
  {
    auth0Id: 'auth0|dev-user-1',
    email: 'demo@friday.dev',
    email: 'demo@alfr3d.dev',
    name: 'Demo User',
    picture: 'https://api.dicebear.com/7.x/avataaars/svg?seed=demo',
    phoneNumber: '+15551234567',
    preferences: {
      theme: 'dark' as const,
      notifications: true,
      voiceId: 'EXAVITQu4vr4xnSDxMaL',
    },
  },
  {
    auth0Id: 'auth0|dev-user-2',
    email: 'test@friday.dev',
    email: 'test@alfr3d.dev',
    name: 'Test User',
    picture: 'https://api.dicebear.com/7.x/avataaars/svg?seed=test',
    phoneNumber: '+15559876543',
    preferences: {
      theme: 'dark' as const,
      notifications: true,
    },
  },
];

// Sample conversation data
function createSampleConversations(userId: mongoose.Types.ObjectId) {
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  return [
    {
      userId,
      title: 'Project Planning Discussion',
      summary: 'Discussed project timelines and milestones',
      messages: [
        {
          id: uuidv4(),
          role: 'user' as const,
          content: 'I need help planning my software project. What are the key milestones I should set?',
          timestamp: oneHourAgo,
        },
        {
          id: uuidv4(),
          role: 'assistant' as const,
          content:
            "For a software project, I recommend these key milestones: 1) Requirements gathering and documentation (Week 1-2), 2) Architecture design (Week 3), 3) Core feature development (Weeks 4-8), 4) Testing and QA (Weeks 9-10), 5) Beta release (Week 11), 6) Final release (Week 12). Would you like me to elaborate on any of these?",
          timestamp: new Date(oneHourAgo.getTime() + 60000),
        },
        {
          id: uuidv4(),
          role: 'user' as const,
          content: "That's helpful! Can you tell me more about the testing phase?",
          timestamp: new Date(oneHourAgo.getTime() + 120000),
        },
        {
          id: uuidv4(),
          role: 'assistant' as const,
          content:
            'The testing phase should include: Unit testing (automated tests for individual components), Integration testing (testing how components work together), System testing (end-to-end testing of the complete system), User acceptance testing (UAT with real users), and Performance testing (load and stress tests). I recommend dedicating at least 20% of your total project time to testing.',
          timestamp: new Date(oneHourAgo.getTime() + 180000),
        },
      ],
      startedAt: oneHourAgo,
      source: 'web' as const,
    },
    {
      userId,
      title: 'File Organization Help',
      summary: 'Asked for help organizing project files',
      messages: [
        {
          id: uuidv4(),
          role: 'user' as const,
          content: 'Can you search for all PDF files on my computer from last week?',
          timestamp: oneDayAgo,
        },
        {
          id: uuidv4(),
          role: 'assistant' as const,
          content:
            "I'll search for PDF files from last week. Let me route this request to your desktop agent... Found 23 PDF files modified in the last week. The most recent ones are: quarterly-report.pdf, meeting-notes.pdf, and project-proposal.pdf. Would you like me to show more details?",
          timestamp: new Date(oneDayAgo.getTime() + 30000),
        },
      ],
      startedAt: oneDayAgo,
      source: 'web' as const,
    },
    {
      userId,
      title: 'Phone Call Check-in',
      summary: 'Daily check-in call',
      messages: [
        {
          id: uuidv4(),
          role: 'user' as const,
          content: "Hey Alfred, what's on my schedule today?",
          timestamp: oneWeekAgo,
        },
        {
          id: uuidv4(),
          role: 'assistant' as const,
          content:
            "Good morning! You have 3 items on your schedule today: 1) Team standup at 9:30 AM, 2) Lunch meeting with Sarah at 12:00 PM, and 3) Project review at 3:00 PM. You also have 5 unread emails marked as important. Would you like me to read the summary of those emails?",
          timestamp: new Date(oneWeekAgo.getTime() + 5000),
        },
        {
          id: uuidv4(),
          role: 'user' as const,
          content: 'Yes, please summarize the important emails.',
          timestamp: new Date(oneWeekAgo.getTime() + 15000),
        },
        {
          id: uuidv4(),
          role: 'assistant' as const,
          content:
            "Here are your important emails: 1) From your manager - Q4 planning meeting rescheduled to Thursday, 2) From HR - Benefits enrollment deadline reminder, 3) From the client - Feedback on the latest prototype is positive, 4) From IT - System maintenance scheduled for this weekend, 5) From Marketing - New product launch materials ready for review.",
          timestamp: new Date(oneWeekAgo.getTime() + 25000),
        },
      ],
      startedAt: oneWeekAgo,
      endedAt: new Date(oneWeekAgo.getTime() + 300000),
      source: 'phone' as const,
    },
  ];
}

// Sample desktop agent data
function createSampleDesktopAgent(userId: mongoose.Types.ObjectId) {
  return {
    agentId: `agent-${uuidv4().slice(0, 8)}`,
    userId,
    computerName: 'DEMO-WORKSTATION',
    status: 'online' as const,
    lastSeen: new Date(),
    capabilities: ['file_search', 'screenshot', 'clipboard', 'system_info'],
    systemInfo: {
      hostname: 'DEMO-WORKSTATION',
      platform: 'Windows',
      platformVersion: '10.0.19045',
      cpuUsagePercent: 25,
      cpuCount: 8,
      memoryTotalGb: 32,
      memoryUsedGb: 12.5,
      memoryPercent: 39,
      diskInfo: [
        {
          mountpoint: 'C:\\',
          device: 'C:',
          fstype: 'NTFS',
          totalGb: 500,
          usedGb: 250,
          freeGb: 250,
          percent: 50,
        },
      ],
      uptime: '5 days, 3 hours',
      timestamp: new Date().toISOString(),
    },
  };
}

async function seed() {
  console.log('Starting database seed...\n');

  try {
    // Connect to MongoDB
    console.log('Connecting to MongoDB...');
    await mongoose.connect(config.mongodbUri);
    console.log('Connected to MongoDB\n');

    // Clear existing data (optional - comment out to preserve data)
    console.log('Clearing existing data...');
    await User.deleteMany({});
    await Conversation.deleteMany({});
    await DesktopAgent.deleteMany({});
    console.log('Cleared existing data\n');

    // Create users
    console.log('Creating users...');
    const createdUsers: mongoose.Document[] = [];

    for (const userData of DUMMY_USERS) {
      const user = new User(userData);
      await user.save();
      createdUsers.push(user);
      console.log(`  Created user: ${userData.name} (${userData.email})`);
    }
    console.log('');

    // Create conversations for each user
    console.log('Creating conversations...');
    for (const user of createdUsers) {
      const conversations = createSampleConversations(user._id as mongoose.Types.ObjectId);
      for (const convData of conversations) {
        const conversation = new Conversation(convData);
        await conversation.save();
        console.log(`  Created conversation: "${convData.title}" for ${(user as any).name}`);
      }
    }
    console.log('');

    // Create desktop agent for first user
    console.log('Creating desktop agent...');
    const agentData = createSampleDesktopAgent(createdUsers[0]._id as mongoose.Types.ObjectId);
    const agent = new DesktopAgent(agentData);
    await agent.save();
    console.log(`  Created desktop agent: ${agentData.computerName}`);
    console.log('');

    // Summary
    console.log('='.repeat(50));
    console.log('Seed completed successfully!\n');
    console.log('Created:');
    console.log(`  - ${createdUsers.length} users`);
    console.log(`  - ${createdUsers.length * 3} conversations`);
    console.log('  - 1 desktop agent\n');

    console.log('Test Credentials:');
    console.log('  Demo User:');
    console.log(`    Email: ${DUMMY_USERS[0].email}`);
    console.log(`    Auth0 ID: ${DUMMY_USERS[0].auth0Id}`);
    console.log('');
    console.log('  Test User:');
    console.log(`    Email: ${DUMMY_USERS[1].email}`);
    console.log(`    Auth0 ID: ${DUMMY_USERS[1].auth0Id}`);
    console.log('='.repeat(50));
  } catch (error) {
    console.error('Seed failed:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
  }
}

// Run seed
seed();
