import { useState, useCallback, useRef, useEffect } from 'react';
import { Send, Bot, User, Loader2, Volume2, AlertCircle } from 'lucide-react';
import { socketClient } from '@/lib/socket';
import { useSocketEvent } from '@/hooks/useSocket';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/auth';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  audioUrl?: string;
  audioData?: string; // Base64 encoded audio
}

export function Chat() {
  const { getAccessToken } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Create a new conversation on mount if needed
  useEffect(() => {
    const initConversation = async () => {
      try {
        const token = await getAccessToken();
        const response = await apiClient.createConversation(
          { source: 'web', title: 'New Chat' },
          token ?? undefined
        );
        if (response.success && response.data) {
          setConversationId(response.data.id);
        }
      } catch (err) {
        console.error('Failed to create conversation:', err);
      }
    };

    initConversation();
  }, [getAccessToken]);

  // Listen for AI responses
  useSocketEvent('ai_response', (data) => {
    setIsLoading(false);
    const aiMessage: ChatMessage = {
      id: `ai-${Date.now()}`,
      role: 'assistant',
      content: data.text,
      timestamp: new Date(),
      audioUrl: data.audioUrl,
      audioData: data.audioData,
    };
    setMessages((prev) => [...prev, aiMessage]);
    
    // Auto-play audio if available
    if (data.audioData) {
      try {
        // Convert base64 to blob and play
        const binaryString = atob(data.audioData);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'audio/mpeg' });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        
        // Speed up playback slightly for more natural pacing
        audio.playbackRate = 1.15; // 15% faster - adjust between 1.0-1.5 as needed
        
        audio.play().catch(err => console.error('Failed to play audio:', err));
        // Clean up blob URL after playing
        audio.onended = () => URL.revokeObjectURL(url);
      } catch (err) {
        console.error('Failed to decode audio:', err);
      }
    }
  });

  // Listen for errors
  useSocketEvent('error', (data) => {
    setIsLoading(false);
    setError(data.message);
  });

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedInput = input.trim();
      if (!trimmedInput || isLoading) return;

      // Add user message to chat
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: trimmedInput,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, userMessage]);
      setInput('');
      setIsLoading(true);
      setError(null);

      // Send message to server
      if (conversationId) {
        socketClient.sendMessage(conversationId, trimmedInput);
      } else {
        // Fallback: create conversation ID on the fly
        socketClient.sendMessage('new', trimmedInput);
      }
    },
    [input, isLoading, conversationId]
  );

  const playAudio = useCallback((audioUrl: string) => {
    const audio = new Audio(audioUrl);
    audio.play().catch((err) => {
      console.error('Failed to play audio:', err);
    });
  }, []);

  return (
    <div className="flex flex-col h-full animate-fade-up">
      {/* Header */}
      <div className="p-5 border-b border-border/60 glass-panel">
        <h2 className="text-lg font-semibold text-foreground">Chat with Friday</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-border bg-card">
        <h2 className="text-lg font-semibold">Chat with Alfred</h2>
        <p className="text-sm text-muted-foreground">
          Ask questions, request files, or get help with your computer
        </p>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-auto p-4 space-y-5">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <div className="text-center max-w-md animate-fade-up">
              <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-primary/10 flex items-center justify-center glow-primary-sm">
                <Bot className="w-8 h-8 text-primary animate-float" />
              </div>
              <p className="font-display text-xl text-foreground">Start a conversation</p>
              <p className="text-sm mt-2">
                Try asking me to find files, check your system status, or help with tasks.
              </p>
              <div className="mt-5 flex flex-wrap gap-2 justify-center stagger-children">
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <div className="text-center max-w-md">
              <Bot className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p className="font-medium">Start a conversation</p>
              <p className="text-sm mt-2">
                Try asking me to find files, check your system status, or help with tasks.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 justify-center">
                {[
                  'Find my recent documents',
                  "How's my computer doing?",
                  'What can you help with?',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => setInput(suggestion)}
                    className="px-4 py-2 text-sm glass-panel rounded-full hover:bg-glass-highlight transition-all duration-200 hover:border-primary/30 hover:text-primary"
                    className="px-3 py-1.5 text-sm bg-secondary hover:bg-secondary/80 rounded-full transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`flex gap-3 animate-fade-up ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  message.role === 'user'
                    ? 'bg-primary text-primary-foreground glow-primary-sm'
                    : 'glass-panel'
              className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`p-2 rounded-full shrink-0 ${
                  message.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary'
                }`}
              >
                {message.role === 'user' ? (
                  <User className="w-4 h-4" />
                ) : (
                  <Bot className="w-4 h-4 text-primary" />
                  <Bot className="w-4 h-4" />
                )}
              </div>
              <div className={`max-w-[80%] ${message.role === 'user' ? 'text-right' : ''}`}>
                <div
                  className={`p-3.5 rounded-xl ${
                    message.role === 'user'
                      ? 'bg-primary text-primary-foreground glow-primary-sm'
                      : 'glass-panel glass-panel-highlight'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
                  {message.audioUrl && (
                    <button
                      onClick={() => playAudio(message.audioUrl!)}
                      className="mt-2 flex items-center gap-1.5 text-xs opacity-70 hover:opacity-100 transition-opacity duration-200"
                  className={`p-3 rounded-lg ${
                    message.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-card border border-border'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{message.content}</p>
                  {message.audioUrl && (
                    <button
                      onClick={() => playAudio(message.audioUrl!)}
                      className="mt-2 flex items-center gap-1 text-xs opacity-70 hover:opacity-100"
                    >
                      <Volume2 className="w-3 h-3" />
                      Play audio
                    </button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 px-1">
                <p className="text-xs text-muted-foreground mt-1">
                  {message.timestamp.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex gap-3 animate-fade-up">
            <div className="p-2 rounded-xl glass-panel shrink-0">
              <Bot className="w-4 h-4 text-primary" />
            </div>
            <div className="p-3.5 rounded-xl glass-panel glass-panel-highlight">
              <div className="flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-primary animate-breathe" style={{ animationDelay: '0ms' }} />
                <div className="w-1.5 h-1.5 rounded-full bg-primary animate-breathe" style={{ animationDelay: '300ms' }} />
                <div className="w-1.5 h-1.5 rounded-full bg-primary animate-breathe" style={{ animationDelay: '600ms' }} />
              </div>
          <div className="flex gap-3">
            <div className="p-2 rounded-full bg-secondary shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="p-3 rounded-lg bg-card border border-border">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Error banner */}
      {error && (
        <div className="mx-4 mb-2 px-4 py-2.5 bg-danger/10 border border-danger/20 rounded-xl flex items-center gap-2 text-danger animate-fade-up">
          <AlertCircle className="w-4 h-4 shrink-0" />
        <div className="px-4 py-2 bg-destructive/10 border-t border-destructive/20 flex items-center gap-2 text-destructive">
          <AlertCircle className="w-4 h-4" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {/* Input */}
      <div className="p-4 border-t border-border/60 glass-panel">
        <form onSubmit={handleSubmit} className="flex gap-3">
      <div className="p-4 border-t border-border bg-card">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a message..."
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 disabled:opacity-50 transition-all duration-200 placeholder:text-muted-foreground/60"
            className="flex-1 px-4 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="px-4 py-2.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed glow-primary-sm hover:glow-primary"
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
