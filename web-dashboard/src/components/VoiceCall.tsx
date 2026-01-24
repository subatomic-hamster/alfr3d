import { useState, useEffect, useCallback } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Volume2 } from 'lucide-react';
import { useSocketEvent } from '@/hooks/useSocket';
import { socketClient } from '@/lib/socket';
import type { CallState } from '@/types';

interface VoiceCallProps {
  userId: string;
}

export function VoiceCall({ userId }: VoiceCallProps) {
  const [callState, setCallState] = useState<CallState>({ status: 'idle' });
  const [isMuted, setIsMuted] = useState(false);
  const [transcript, setTranscript] = useState<string>('');
  const [aiResponse, setAiResponse] = useState<string>('');
  const [duration, setDuration] = useState(0);

  // Log userId for debugging (will be used when implementing user-specific calls)
  console.debug('VoiceCall for user:', userId);

  // Listen for call status updates
  useSocketEvent('call_status', (data) => {
    setCallState(data);
  });

  // Listen for transcripts
  useSocketEvent('transcript', (data) => {
    if (data.isFinal) {
      setTranscript(data.text);
    }
  });

  // Listen for AI responses
  useSocketEvent('ai_response', (data) => {
    setAiResponse(data.text);
  });

  // Duration timer
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (callState.status === 'active' && callState.startedAt) {
      interval = setInterval(() => {
        const start = new Date(callState.startedAt!).getTime();
        const now = Date.now();
        setDuration(Math.floor((now - start) / 1000));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [callState.status, callState.startedAt]);

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStartCall = useCallback(() => {
    setCallState({ status: 'connecting' });
    setTranscript('');
    setAiResponse('');
    socketClient.startCall();
  }, []);

  const handleEndCall = useCallback(() => {
    if (callState.callSid) {
      socketClient.endCall(callState.callSid);
    }
    setCallState({ status: 'idle' });
    setDuration(0);
  }, [callState.callSid]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
    // TODO: Actually mute the audio
  }, []);

  const isCallActive = callState.status === 'active' || callState.status === 'connecting' || callState.status === 'ringing';

  return (
    <div className="flex flex-col items-center justify-center p-8 bg-card rounded-2xl border border-border shadow-lg">
      {/* Status indicator */}
      <div className="mb-6">
        <div className={`w-4 h-4 rounded-full ${
          callState.status === 'active' ? 'bg-green-500 animate-pulse' :
          callState.status === 'connecting' || callState.status === 'ringing' ? 'bg-yellow-500 animate-pulse' :
          'bg-muted'
        }`} />
      </div>

      {/* Call status text */}
      <h2 className="text-2xl font-semibold mb-2">
        {callState.status === 'idle' && 'Ready to Call'}
        {callState.status === 'connecting' && 'Connecting...'}
        {callState.status === 'ringing' && 'Ringing...'}
        {callState.status === 'active' && 'Call Active'}
        {callState.status === 'ended' && 'Call Ended'}
      </h2>

      {/* Duration */}
      {isCallActive && (
        <p className="text-muted-foreground text-lg mb-6">
          {formatDuration(duration)}
        </p>
      )}

      {/* Main call button */}
      <div className="relative mb-8">
        {isCallActive && (
          <div className="absolute inset-0 rounded-full bg-red-500/20 animate-pulse-ring" />
        )}
        <button
          onClick={isCallActive ? handleEndCall : handleStartCall}
          className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-200 ${
            isCallActive
              ? 'bg-red-500 hover:bg-red-600 text-white'
              : 'bg-green-500 hover:bg-green-600 text-white'
          }`}
        >
          {isCallActive ? (
            <PhoneOff className="w-8 h-8" />
          ) : (
            <Phone className="w-8 h-8" />
          )}
        </button>
      </div>

      {/* Controls (when call is active) */}
      {callState.status === 'active' && (
        <div className="flex gap-4 mb-8">
          <button
            onClick={toggleMute}
            className={`p-4 rounded-full transition-colors ${
              isMuted
                ? 'bg-red-500/20 text-red-500'
                : 'bg-secondary hover:bg-secondary/80 text-secondary-foreground'
            }`}
          >
            {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>
          <button className="p-4 rounded-full bg-secondary hover:bg-secondary/80 text-secondary-foreground">
            <Volume2 className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* Voice visualization */}
      {callState.status === 'active' && (
        <div className="flex items-center gap-1 h-8 mb-6">
          {[...Array(7)].map((_, i) => (
            <div
              key={i}
              className="w-1 bg-primary rounded-full animate-waveform"
              style={{
                animationDelay: `${i * 0.1}s`,
                height: '4px',
              }}
            />
          ))}
        </div>
      )}

      {/* Transcript display */}
      {(transcript || aiResponse) && (
        <div className="w-full max-w-md space-y-4 mt-4">
          {transcript && (
            <div className="p-4 bg-secondary/50 rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">You said:</p>
              <p className="text-foreground">{transcript}</p>
            </div>
          )}
          {aiResponse && (
            <div className="p-4 bg-primary/10 rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">Alfred:</p>
              <p className="text-foreground">{aiResponse}</p>
            </div>
          )}
        </div>
      )}

      {/* Error display */}
      {callState.error && (
        <div className="mt-4 p-4 bg-destructive/10 text-destructive rounded-lg">
          {callState.error}
        </div>
      )}

      {/* Instructions */}
      {callState.status === 'idle' && (
        <p className="text-muted-foreground text-center mt-4 max-w-sm">
          Click the button to start a voice call with Alfred. 
          You can ask him to search files, check system status, or have a conversation.
        </p>
      )}
    </div>
  );
}
