import { useState } from 'react';
import { MessageSquare, Phone, Monitor, Calendar, ChevronRight, User, Bot } from 'lucide-react';
import type { Conversation } from '@/types';

// Mock data for demonstration
const MOCK_CONVERSATIONS: Conversation[] = [
  {
    id: '1',
    userId: 'user-1',
    title: 'File search for project docs',
    summary: 'Searched for and sent project documentation files',
    messages: [
      { id: 'm1', conversationId: '1', role: 'user', content: 'Find my project presentation from last week', timestamp: '2026-01-23T10:30:00Z' },
      { id: 'm2', conversationId: '1', role: 'assistant', content: 'I found 3 presentations from last week. The most recent one is "Q4_Project_Update.pptx" modified on January 20th. Would you like me to send it to you?', timestamp: '2026-01-23T10:30:15Z' },
      { id: 'm3', conversationId: '1', role: 'user', content: 'Yes, send it to my email', timestamp: '2026-01-23T10:30:45Z' },
      { id: 'm4', conversationId: '1', role: 'assistant', content: 'Done! I\'ve sent Q4_Project_Update.pptx to your email. The file is 2.4 MB.', timestamp: '2026-01-23T10:31:00Z' },
    ],
    startedAt: '2026-01-23T10:30:00Z',
    endedAt: '2026-01-23T10:31:30Z',
    source: 'phone',
  },
  {
    id: '2',
    userId: 'user-1',
    title: 'System status check',
    summary: 'Checked computer status and battery level',
    messages: [
      { id: 'm5', conversationId: '2', role: 'user', content: 'How\'s my computer doing?', timestamp: '2026-01-22T15:00:00Z' },
      { id: 'm6', conversationId: '2', role: 'assistant', content: 'Your computer is running well! CPU usage is at 23%, memory at 45% (7.2 GB of 16 GB used). Battery is at 78% and charging. All systems are operational.', timestamp: '2026-01-22T15:00:10Z' },
    ],
    startedAt: '2026-01-22T15:00:00Z',
    endedAt: '2026-01-22T15:01:00Z',
    source: 'web',
  },
  {
    id: '3',
    userId: 'user-1',
    title: 'Photo organization',
    summary: 'Helped organize vacation photos',
    messages: [
      { id: 'm7', conversationId: '3', role: 'user', content: 'Find all my photos from December', timestamp: '2026-01-21T09:00:00Z' },
      { id: 'm8', conversationId: '3', role: 'assistant', content: 'I found 247 photos from December in your Pictures folder. They span from December 1st to December 31st. Would you like me to organize them by date or location?', timestamp: '2026-01-21T09:00:20Z' },
    ],
    startedAt: '2026-01-21T09:00:00Z',
    source: 'phone',
  },
];

export function ConversationHistory() {
  const [conversations] = useState<Conversation[]>(MOCK_CONVERSATIONS);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString();
  };

  const getSourceIcon = (source: Conversation['source']) => {
    switch (source) {
      case 'phone':
        return <Phone className="w-4 h-4" />;
      case 'web':
        return <Monitor className="w-4 h-4" />;
      case 'desktop':
        return <Monitor className="w-4 h-4" />;
      default:
        return <MessageSquare className="w-4 h-4" />;
    }
  };

  const getDuration = (conv: Conversation): string => {
    if (!conv.endedAt) return 'Ongoing';
    const start = new Date(conv.startedAt).getTime();
    const end = new Date(conv.endedAt).getTime();
    const mins = Math.round((end - start) / (1000 * 60));
    if (mins < 1) return '<1 min';
    return `${mins} min`;
  };

  return (
    <div className="flex h-full">
      {/* Conversation list */}
      <div className={`${selectedConversation ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 lg:w-96 border-r border-border`}>
        <div className="p-4 border-b border-border">
          <h2 className="text-lg font-semibold">Conversations</h2>
          <p className="text-sm text-muted-foreground">{conversations.length} total</p>
        </div>

        <div className="flex-1 overflow-auto">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => setSelectedConversation(conv)}
              className={`w-full p-4 text-left border-b border-border hover:bg-accent/50 transition-colors ${
                selectedConversation?.id === conv.id ? 'bg-accent' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="p-2 bg-secondary rounded-lg">
                  {getSourceIcon(conv.source)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium truncate">{conv.title}</p>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDate(conv.startedAt)}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground truncate mt-1">
                    {conv.summary || conv.messages[conv.messages.length - 1]?.content}
                  </p>
                  <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                    <span>{conv.messages.length} messages</span>
                    <span>•</span>
                    <span>{getDuration(conv)}</span>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-muted-foreground" />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Conversation detail */}
      {selectedConversation ? (
        <div className="flex-1 flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-border bg-card">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedConversation(null)}
                className="md:hidden p-2 hover:bg-secondary rounded-lg"
              >
                <ChevronRight className="w-5 h-5 rotate-180" />
              </button>
              <div className="p-2 bg-secondary rounded-lg">
                {getSourceIcon(selectedConversation.source)}
              </div>
              <div>
                <h3 className="font-semibold">{selectedConversation.title}</h3>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="w-4 h-4" />
                  <span>{new Date(selectedConversation.startedAt).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-auto p-4 space-y-4">
            {selectedConversation.messages.map((message) => (
              <div
                key={message.id}
                className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
              >
                <div className={`p-2 rounded-full ${
                  message.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-secondary'
                }`}>
                  {message.role === 'user' ? (
                    <User className="w-4 h-4" />
                  ) : (
                    <Bot className="w-4 h-4" />
                  )}
                </div>
                <div className={`max-w-[80%] ${message.role === 'user' ? 'text-right' : ''}`}>
                  <div className={`p-3 rounded-lg ${
                    message.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-card border border-border'
                  }`}>
                    <p>{message.content}</p>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {new Date(message.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 items-center justify-center text-muted-foreground">
          <div className="text-center">
            <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>Select a conversation to view details</p>
          </div>
        </div>
      )}
    </div>
  );
}
