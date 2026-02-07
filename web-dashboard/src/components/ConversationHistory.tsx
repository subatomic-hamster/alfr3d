import { useState, useEffect, useCallback } from 'react';
import { MessageSquare, Phone, Monitor, Calendar, ChevronRight, User, Bot, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import type { Conversation } from '@/types';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/auth';

export function ConversationHistory() {
  const { getAccessToken, isAuthenticated } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchConversations = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const token = await getAccessToken();
      const response = await apiClient.getConversations({ limit: 50 }, token ?? undefined);

      if (response.success && response.data) {
        setConversations(response.data);
      } else {
        setError(response.error || 'Failed to load conversations');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversations');
    } finally {
      setIsLoading(false);
    }
  }, [getAccessToken]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchConversations();
    }
  }, [isAuthenticated, fetchConversations]);

  const handleDeleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();

    if (!confirm('Are you sure you want to delete this conversation?')) {
      return;
    }

    try {
      const token = await getAccessToken();
      const response = await apiClient.deleteConversation(convId, token ?? undefined);

      if (response.success) {
        setConversations((prev) => prev.filter((c) => c.id !== convId));
        if (selectedConversation?.id === convId) {
          setSelectedConversation(null);
        }
      } else {
        alert(response.error || 'Failed to delete conversation');
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete conversation');
    }
  };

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

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full animate-fade-up">
        <div className="text-center">
          <Loader2 className="w-8 h-8 mx-auto animate-spin text-primary" />
          <p className="mt-3 text-muted-foreground">Loading conversations...</p>
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <Loader2 className="w-8 h-8 mx-auto animate-spin text-primary" />
          <p className="mt-2 text-muted-foreground">Loading conversations...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full animate-fade-up">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-danger/10 flex items-center justify-center">
            <MessageSquare className="w-8 h-8 text-danger opacity-70" />
          </div>
          <p className="text-danger">{error}</p>
          <button
            onClick={fetchConversations}
            className="mt-4 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-all duration-200 glow-primary-sm"
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <MessageSquare className="w-12 h-12 mx-auto mb-4 text-destructive opacity-50" />
          <p className="text-destructive">{error}</p>
          <button
            onClick={fetchConversations}
            className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full animate-fade-up">
      {/* Conversation list */}
      <div className={`${selectedConversation ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 lg:w-96 border-r border-border/60`}>
        <div className="p-5 border-b border-border/60 glass-panel flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Conversations</h2>
            <p className="text-sm text-muted-foreground mt-0.5">{conversations.length} total</p>
          </div>
          <button
            onClick={fetchConversations}
            className="p-2 hover:bg-secondary rounded-xl transition-colors duration-200"
    <div className="flex h-full">
      {/* Conversation list */}
      <div className={`${selectedConversation ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 lg:w-96 border-r border-border`}>
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Conversations</h2>
            <p className="text-sm text-muted-foreground">{conversations.length} total</p>
          </div>
          <button
            onClick={fetchConversations}
            className="p-2 hover:bg-secondary rounded-lg transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto">
          {conversations.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground animate-fade-up">
              <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-secondary flex items-center justify-center">
                <MessageSquare className="w-8 h-8 opacity-50" />
              </div>
              <p className="font-display text-lg text-foreground">No conversations yet</p>
            <div className="p-8 text-center text-muted-foreground">
              <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No conversations yet</p>
              <p className="text-sm mt-1">Start chatting to see your history here</p>
            </div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => setSelectedConversation(conv)}
                className={`w-full p-4 text-left border-b border-border/40 hover:bg-accent/50 transition-all duration-200 group cursor-pointer ${
                  selectedConversation?.id === conv.id ? 'bg-accent border-l-2 border-l-primary' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 glass-panel rounded-xl">
                className={`w-full p-4 text-left border-b border-border hover:bg-accent/50 transition-colors group cursor-pointer ${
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
                      {conv.summary || conv.messages[conv.messages.length - 1]?.content || 'No messages'}
                    </p>
                    <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                      <span>{conv.messages.length} messages</span>
                      <span className="text-border">|</span>
                      <span>-</span>
                      <span>{getDuration(conv)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => handleDeleteConversation(conv.id, e)}
                      className="p-1.5 opacity-0 group-hover:opacity-100 hover:bg-danger/20 hover:text-danger rounded-lg transition-all duration-200"
                      className="p-1 opacity-0 group-hover:opacity-100 hover:bg-destructive/20 hover:text-destructive rounded transition-all"
                      title="Delete conversation"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <ChevronRight className="w-5 h-5 text-muted-foreground/50" />
                    <ChevronRight className="w-5 h-5 text-muted-foreground" />
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Conversation detail */}
      {selectedConversation ? (
        <div className="flex-1 flex flex-col animate-fade-up">
          {/* Header */}
          <div className="p-5 border-b border-border/60 glass-panel">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedConversation(null)}
                className="md:hidden p-2 hover:bg-secondary rounded-xl transition-colors duration-200"
              >
                <ChevronRight className="w-5 h-5 rotate-180" />
              </button>
              <div className="p-2.5 glass-panel rounded-xl">
                {getSourceIcon(selectedConversation.source)}
              </div>
              <div>
                <h3 className="font-semibold text-foreground">{selectedConversation.title}</h3>
                <div className="flex items-center gap-2 text-sm text-muted-foreground mt-0.5">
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
          <div className="flex-1 overflow-auto p-4 space-y-5">
            {selectedConversation.messages.length === 0 ? (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                <div className="text-center animate-fade-up">
                  <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-secondary flex items-center justify-center">
                    <MessageSquare className="w-8 h-8 opacity-50" />
                  </div>
          <div className="flex-1 overflow-auto p-4 space-y-4">
            {selectedConversation.messages.length === 0 ? (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                <div className="text-center">
                  <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No messages in this conversation</p>
                </div>
              </div>
            ) : (
              selectedConversation.messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  <div className={`p-2 rounded-xl shrink-0 ${
                    message.role === 'user' ? 'bg-primary text-primary-foreground glow-primary-sm' : 'glass-panel'
                  <div className={`p-2 rounded-full ${
                    message.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-secondary'
                  }`}>
                    {message.role === 'user' ? (
                      <User className="w-4 h-4" />
                    ) : (
                      <Bot className="w-4 h-4 text-primary" />
                    )}
                  </div>
                  <div className={`max-w-[80%] ${message.role === 'user' ? 'text-right' : ''}`}>
                    <div className={`p-3.5 rounded-xl ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground glow-primary-sm'
                        : 'glass-panel glass-panel-highlight'
                    }`}>
                      <p className="leading-relaxed">{message.content}</p>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5 px-1">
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
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 items-center justify-center text-muted-foreground">
          <div className="text-center animate-fade-up">
            <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-secondary flex items-center justify-center">
              <MessageSquare className="w-8 h-8 opacity-40" />
            </div>
            <p className="font-display text-lg text-foreground/60">Select a conversation to view details</p>
          <div className="text-center">
            <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>Select a conversation to view details</p>
          </div>
        </div>
      )}
    </div>
  );
}
