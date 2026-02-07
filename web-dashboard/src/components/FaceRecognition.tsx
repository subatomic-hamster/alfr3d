import { useCallback, useState, useEffect, useRef } from 'react';
import {
  Camera,
  CameraOff,
  Loader2,
  AlertCircle,
  Users,
  Settings2,
  UserPlus,
  X,
  Check,
  User,
  RefreshCw,
  Mic,
  MicOff,
  MessageSquare,
  Download,
  Upload,
  Trash2,
  Cloud,
  CloudOff,
  HardDrive,
  Sparkles,
  Brain,
  ChevronDown,
  ChevronUp,
  Building,
  Tag,
  CheckCircle,
  Phone,
  PhoneOff,
  Volume2,
} from 'lucide-react';
import { useFaceDetection, type FaceDetectionOptions } from '@/hooks/useFaceDetection';
import { useFaceRecognition, type RecognizedFace } from '@/hooks/useFaceRecognition';
import { useElevenLabsTranscription } from '@/hooks/useElevenLabsTranscription';
import { useConversationAnalysis, type PendingContactSuggestion, type AutoCreatedContact } from '@/hooks/useConversationAnalysis';
import { useVoiceCall } from '@/hooks/useVoiceCall';
import type { Contact, ContactMetadata } from '@/types';
import type { StorageMode } from '@/lib/hybridContactService';
import type { ExtractedContactInfo } from '@/lib/api';

interface AddContactModalProps {
  contacts: Contact[];
  suggestedName?: string;
  suggestedMetadata?: Partial<ExtractedContactInfo>;
  onAddNew: (name: string, metadata?: { relationship?: string; notes?: string; organization?: string; tags?: string[] }) => void;
  onAddToExisting: (contactId: string) => void;
  onClose: () => void;
}

function AddContactModal({
  contacts,
  suggestedName = '',
  suggestedMetadata,
  onAddNew,
  onAddToExisting,
  onClose,
}: AddContactModalProps) {
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [name, setName] = useState(suggestedName);
  const [relationship, setRelationship] = useState(suggestedMetadata?.relationship || '');
  const [organization, setOrganization] = useState(suggestedMetadata?.organization || '');
  const [notes, setNotes] = useState(suggestedMetadata?.notes || '');
  const [selectedContactId, setSelectedContactId] = useState('');

  // Update fields when suggestions change - this is intentional synchronization
  // of external suggestion state to local form state when modal opens with new suggestion
  useEffect(() => {
    if (suggestedName) {
      setName(suggestedName); // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, [suggestedName]);

  useEffect(() => {
    if (suggestedMetadata) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (suggestedMetadata.relationship) setRelationship(suggestedMetadata.relationship);
      if (suggestedMetadata.organization) setOrganization(suggestedMetadata.organization);
      if (suggestedMetadata.notes) setNotes(suggestedMetadata.notes);
    }
  }, [suggestedMetadata]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'new' && name.trim()) {
      const metadata: { relationship?: string; notes?: string; organization?: string; tags?: string[] } = {};
      if (relationship) metadata.relationship = relationship;
      if (notes) metadata.notes = notes;
      if (organization) metadata.organization = organization;
      if (suggestedMetadata?.tags) metadata.tags = suggestedMetadata.tags;
      onAddNew(name.trim(), Object.keys(metadata).length > 0 ? metadata : undefined);
    } else if (mode === 'existing' && selectedContactId) {
      onAddToExisting(selectedContactId);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="glass-panel rounded-2xl w-full max-w-md animate-fade-up">
        <div className="flex items-center justify-between p-4 border-b border-border/40">
          <h3 className="font-semibold">Add Contact</h3>
          <button onClick={onClose} className="p-1 hover:bg-primary/10 rounded-xl transition-colors">
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card border border-border rounded-lg w-full max-w-md">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="font-semibold">Add Contact</h3>
          <button onClick={onClose} className="p-1 hover:bg-secondary rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Mode toggle */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`flex-1 py-2 px-4 rounded-xl text-sm font-medium transition-colors ${
                mode === 'new'
                  ? 'bg-primary text-primary-foreground glow-primary-sm'
              className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                mode === 'new'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary hover:bg-secondary/80'
              }`}
            >
              New Contact
            </button>
            <button
              type="button"
              onClick={() => setMode('existing')}
              className={`flex-1 py-2 px-4 rounded-xl text-sm font-medium transition-colors ${
                mode === 'existing'
                  ? 'bg-primary text-primary-foreground glow-primary-sm'
              className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                mode === 'existing'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary hover:bg-secondary/80'
              }`}
            >
              Add to Existing
            </button>
          </div>

          {mode === 'new' ? (
            <>
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter name"
                  className="w-full px-3 py-2 bg-background/50 border border-border/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-colors"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Relationship</label>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="w-full px-3 py-2 bg-background/50 border border-border/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-colors"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Select...</option>
                  <option value="family">Family</option>
                  <option value="friend">Friend</option>
                  <option value="colleague">Colleague</option>
                  <option value="acquaintance">Acquaintance</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Organization</label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="Company, school, etc."
                  className="w-full px-3 py-2 bg-background/50 border border-border/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-colors"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any notes about this person..."
                  rows={2}
                  className="w-full px-3 py-2 bg-background/50 border border-border/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-colors resize-none"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                />
              </div>
              {suggestedMetadata?.tags && suggestedMetadata.tags.length > 0 && (
                <div>
                  <label className="block text-sm font-medium mb-1">Tags (AI suggested)</label>
                  <div className="flex flex-wrap gap-1">
                    {suggestedMetadata.tags.map((tag, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 bg-primary/20 text-primary text-xs rounded-full"
                        className="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded-full"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div>
              <label className="block text-sm font-medium mb-1">Select Contact</label>
              {contacts.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No contacts yet. Create a new contact first.
                </p>
              ) : (
                <select
                  value={selectedContactId}
                  onChange={(e) => setSelectedContactId(e.target.value)}
                  className="w-full px-3 py-2 bg-background/50 border border-border/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-colors"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Select a contact...</option>
                  {contacts.map((contact) => (
                    <option key={contact.id} value={contact.id}>
                      {contact.name} ({contact.faceDescriptors.length} face samples)
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 px-4 bg-secondary hover:bg-secondary/80 rounded-xl font-medium transition-colors"
              className="flex-1 py-2 px-4 bg-secondary hover:bg-secondary/80 rounded-lg font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                (mode === 'new' && !name.trim()) || (mode === 'existing' && !selectedContactId)
              }
              className="flex-1 py-2 px-4 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed glow-primary-sm"
              className="flex-1 py-2 px-4 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check className="w-4 h-4 inline mr-1" />
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Storage mode indicator component
 */
function StorageModeIndicator({ 
  mode, 
  onRefresh 
}: { 
  mode: StorageMode; 
  onRefresh: () => void;
}) {
  const getIcon = () => {
    switch (mode) {
      case 'api':
        return <Cloud className="w-4 h-4" />;
      case 'local':
        return <HardDrive className="w-4 h-4" />;
      case 'checking':
        return <Loader2 className="w-4 h-4 animate-spin" />;
    }
  };

  const getLabel = () => {
    switch (mode) {
      case 'api':
        return 'Cloud (MongoDB)';
      case 'local':
        return 'Local Storage';
      case 'checking':
        return 'Checking...';
    }
  };

  const getColor = () => {
    switch (mode) {
      case 'api':
        return 'text-success';
      case 'local':
        return 'text-warning';
        return 'text-green-500';
      case 'local':
        return 'text-yellow-500';
      case 'checking':
        return 'text-muted-foreground';
    }
  };

  return (
    <div className={`flex items-center gap-2 text-sm ${getColor()}`}>
      {getIcon()}
      <span>{getLabel()}</span>
      {mode !== 'checking' && (
        <button
          onClick={onRefresh}
          className="p-1 hover:bg-primary/10 rounded-xl transition-colors"
          className="p-1 hover:bg-secondary rounded"
          title="Check connection"
        >
          <RefreshCw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

/**
 * Auto-create notification toast
 */
function AutoCreateToast({
  contact,
  onDismiss,
}: {
  contact: AutoCreatedContact;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div className="flex items-center gap-3 p-3 bg-success/10 border border-success/30 rounded-xl text-success animate-fade-up">
    <div className="flex items-center gap-3 p-3 bg-green-500/10 border border-green-500/30 rounded-lg text-green-600 dark:text-green-400 animate-in slide-in-from-top-2 duration-300">
      <CheckCircle className="w-5 h-5 shrink-0" />
      <div className="flex-1">
        <p className="font-medium text-sm">Contact created automatically</p>
        <p className="text-xs opacity-80">
          {contact.name}
          {contact.relationship && ` (${contact.relationship})`}
          {' '}— {Math.round(contact.confidence * 100)}% confidence
        </p>
      </div>
      <button onClick={onDismiss} className="p-1 hover:bg-success/20 rounded-xl transition-colors">
      <button onClick={onDismiss} className="p-1 hover:bg-green-500/20 rounded">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

/**
 * Format seconds into MM:SS display
 */
function formatCallDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * AI Contact Suggestion Card Component
 */
function AISuggestionCard({
  suggestion,
  onAccept,
  onReject,
  onSelectFace,
}: {
  suggestion: PendingContactSuggestion;
  onAccept: () => void;
  onReject: () => void;
  onSelectFace: () => void;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const info = suggestion.extractedInfo;

  return (
    <div className="bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/30 rounded-xl p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary shrink-0" />
    <div className="bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/30 rounded-lg p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-purple-500 shrink-0" />
          <div>
            <p className="font-medium text-sm">{info.name}</p>
            <p className="text-xs text-muted-foreground">
              {Math.round(info.confidence * 100)}% confidence
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onAccept}
            className="p-1.5 bg-success/20 hover:bg-success/30 text-success rounded-xl transition-colors"
            className="p-1.5 bg-green-500/20 hover:bg-green-500/30 text-green-500 rounded transition-colors"
            title="Accept suggestion"
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            onClick={onReject}
            className="p-1.5 bg-danger/20 hover:bg-danger/30 text-danger rounded-xl transition-colors"
            className="p-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-500 rounded transition-colors"
            title="Reject suggestion"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick info row */}
      <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
        {info.relationship && (
          <span className="px-2 py-0.5 bg-primary/20 rounded-full capitalize">
          <span className="px-2 py-0.5 bg-secondary rounded-full capitalize">
            {info.relationship}
          </span>
        )}
        {info.organization && (
          <span className="flex items-center gap-1 px-2 py-0.5 bg-primary/20 rounded-full">
          <span className="flex items-center gap-1 px-2 py-0.5 bg-secondary rounded-full">
            <Building className="w-3 h-3" />
            {info.organization}
          </span>
        )}
        {info.tags && info.tags.length > 0 && (
          <span className="flex items-center gap-1 px-2 py-0.5 bg-primary/20 rounded-full">
          <span className="flex items-center gap-1 px-2 py-0.5 bg-secondary rounded-full">
            <Tag className="w-3 h-3" />
            {info.tags.length} tags
          </span>
        )}
      </div>

      {/* Expandable details */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center gap-1 text-xs text-muted-foreground mt-2 hover:text-foreground transition-colors"
      >
        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        {isExpanded ? 'Hide details' : 'Show details'}
      </button>

      {isExpanded && (
        <div className="mt-2 pt-2 border-t border-border/40 text-xs space-y-1">
        <div className="mt-2 pt-2 border-t border-border/50 text-xs space-y-1">
          <p className="text-muted-foreground">
            <span className="font-medium">Why:</span> {info.extractionReason}
          </p>
          {info.notes && (
            <p className="text-muted-foreground">
              <span className="font-medium">Notes:</span> {info.notes}
            </p>
          )}
          {suggestion.associatedFace && (
            <button
              onClick={onSelectFace}
              className="text-primary hover:underline"
            >
              Associate with detected face
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function FaceRecognition() {
  const [options, setOptions] = useState<FaceDetectionOptions>({
    detectionInterval: 200,
    minConfidence: 0.5,
    withDescriptors: true,
    withLandmarks: true,
    useTinyModel: false,
  });
  const [showSettings, setShowSettings] = useState(false);
  const [selectedFace, setSelectedFace] = useState<RecognizedFace | null>(null);
  const [suggestedName, setSuggestedName] = useState('');
  const [suggestedMetadata, setSuggestedMetadata] = useState<Partial<ExtractedContactInfo> | undefined>();
  const [showTranscript, setShowTranscript] = useState(true);
  const [showAISuggestions, setShowAISuggestions] = useState(true);
  const [showDataTools, setShowDataTools] = useState(false);
  const [autoCreateToasts, setAutoCreateToasts] = useState<AutoCreatedContact[]>([]);
  const [sidebarTab, setSidebarTab] = useState<'faces' | 'conversation'>('faces');
  const canvasOverlayRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Ref to track faces for auto-create callback
  const recognizedFacesRef = useRef<RecognizedFace[]>([]);

  const {
    videoRef,
    canvasRef,
    isModelLoaded,
    isWebcamActive,
    error: detectionError,
    detectedFaces,
    startDetection,
    stopDetection,
    loadingProgress,
  } = useFaceDetection(options);

  const {
    recognizeFaces,
    recognizedFaces,
    addContact,
    addFaceToContact,
    loadContacts,
    contacts,
    exportContacts,
    importContacts,
    clearLocalContacts,
    storageMode,
    refreshConnection,
    isLoading: isRecognitionLoading,
    error: recognitionError,
    clearError,
  } = useFaceRecognition();

  const {
    isAvailable: isSpeechAvailable,
    isCheckingAvailability,
    isListening,
    isTranscribing,
    isSpeechDetected,
    audioLevel,
    transcript,
    transcriptHistory,
    error: speechError,
    startListening,
    stopListening,
    toggleListening,
    clearTranscripts,
  } = useElevenLabsTranscription({
    transcriptionIntervalMs: 3000,
    minAudioDurationMs: 1000,
    enableVAD: true,
    vadThreshold: 0.015,
    minSpeechDurationMs: 500,
  });

  // Voice call hook for talking to Friday
  // Voice call hook for talking to Alfr3d
  const voiceCall = useVoiceCall({
    autoPlayAudio: true,
    playbackRate: 1.15,
    onMessage: () => {
      // Auto-switch to conversation tab when call is active and we get messages
      if (sidebarTab !== 'conversation') {
        setSidebarTab('conversation');
      }
    },
  });

  /**
   * Callback to auto-create a contact when AI extracts a name with high confidence
   * This finds the face by ID and creates the contact using the face recognition hook
   */
  const handleAutoCreateContact = useCallback(
    async (
      faceId: string,
      name: string,
      metadata?: { relationship?: string; notes?: string; organization?: string; tags?: string[] }
    ): Promise<boolean> => {
      // Find the face in current recognized faces
      const face = recognizedFacesRef.current.find(f => f.id === faceId);
      
      if (!face || !face.descriptor) {
        console.warn(`Auto-create: Face ${faceId} not found or has no descriptor`);
        return false;
      }

      // Check if face already has a contact
      if (face.contact) {
        console.warn(`Auto-create: Face ${faceId} already has contact ${face.contact.name}`);
        return false;
      }

      // Build metadata for contact creation
      const contactMetadata: { relationship?: string; notes?: string; metadata?: ContactMetadata } = {};
      if (metadata?.relationship) contactMetadata.relationship = metadata.relationship;
      if (metadata?.notes) contactMetadata.notes = metadata.notes;
      if (metadata?.organization || metadata?.tags) {
        contactMetadata.metadata = {};
        if (metadata.organization) contactMetadata.metadata.organization = metadata.organization;
        if (metadata.tags) contactMetadata.metadata.tags = metadata.tags;
      }

      // Create the contact
      const contact = await addContact(
        face,
        name,
        Object.keys(contactMetadata).length > 0 ? contactMetadata : undefined
      );

      return !!contact;
    },
    [addContact]
  );

  /**
   * Callback when a contact is auto-created - shows toast notification
   */
  const handleContactAutoCreated = useCallback((contact: AutoCreatedContact) => {
    setAutoCreateToasts(prev => [...prev, contact]);
  }, []);

  /**
   * Dismiss a toast notification
   */
  const dismissToast = useCallback((faceId: string) => {
    setAutoCreateToasts(prev => prev.filter(t => t.faceId !== faceId));
  }, []);

  // Conversation analysis hook for AI-powered contact extraction
  const {
    isAnalyzing,
    pendingSuggestions,
    // autoCreatedContacts - available but not currently displayed
    error: analysisError,
    transcriptBuffer,
    addTranscript,
    updateFaces,
    updateExistingContacts,
    acceptSuggestion,
    rejectSuggestion,
    clearSuggestions,
    clearBuffer,
    clearError: clearAnalysisError,
    clearAutoCreated,
  } = useConversationAnalysis({
    minTranscriptLength: 30,
    analysisDebounceMs: 3000,
    enableQuickNameExtraction: true,
    analyzeOnSilence: true,
    silenceThresholdMs: 4000,
    enableAutoCreate: true,
    autoCreateThreshold: 0.7,
    onAutoCreateContact: handleAutoCreateContact,
    onContactAutoCreated: handleContactAutoCreated,
  });

  // Process detected faces through recognition
  useEffect(() => {
    if (detectedFaces.length > 0 && isWebcamActive) {
      recognizeFaces(detectedFaces);
    }
  }, [detectedFaces, isWebcamActive, recognizeFaces]);

  // Keep recognizedFacesRef updated for auto-create callback
  useEffect(() => {
    recognizedFacesRef.current = recognizedFaces;
  }, [recognizedFaces]);

  // Keep conversation analysis updated with current faces
  useEffect(() => {
    updateFaces(recognizedFaces);
  }, [recognizedFaces, updateFaces]);

  // Keep conversation analysis updated with existing contacts
  useEffect(() => {
    updateExistingContacts(contacts);
  }, [contacts, updateExistingContacts]);

  // Feed transcript to conversation analysis
  useEffect(() => {
    if (transcript && isListening) {
      // Add interim transcript
      addTranscript(transcript, false);
    }
  }, [transcript, isListening, addTranscript]);

  // Feed final transcripts to conversation analysis
  useEffect(() => {
    const lastHistory = transcriptHistory[transcriptHistory.length - 1];
    if (lastHistory && lastHistory.isFinal) {
      addTranscript(lastHistory.transcript, true);
    }
  }, [transcriptHistory, addTranscript]);

  // Feed final transcripts to voice call when call is active
  useEffect(() => {
    const lastHistory = transcriptHistory[transcriptHistory.length - 1];
    if (lastHistory && lastHistory.isFinal && voiceCall.isCallActive) {
      voiceCall.processTranscript(lastHistory.transcript);
    }
  }, [transcriptHistory, voiceCall]);

  // Auto-scroll conversation messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [voiceCall.messages]);

  // Clear transcript buffer when camera stops
  useEffect(() => {
    if (!isWebcamActive) {
      clearBuffer();
      clearSuggestions();
      clearAutoCreated();
      setAutoCreateToasts([]); // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, [isWebcamActive, clearBuffer, clearSuggestions, clearAutoCreated]);

  // Draw recognition results on overlay canvas
  useEffect(() => {
    if (!canvasOverlayRef.current || !videoRef.current || !isWebcamActive) return;

    const canvas = canvasOverlayRef.current;
    const video = videoRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Match canvas size to video
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    // Clear previous drawings
    ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw recognition results
      for (const face of recognizedFaces) {
        const { x, y, width, height } = face.box;
        const isRecognized = !!face.contact;
        const isMatching = !!face.isMatching;

        // Draw box
        if (isMatching) {
          ctx.strokeStyle = '#3b82f6'; // Blue for verifying
          ctx.setLineDash([5, 5]); // Dashed line
        } else {
          ctx.strokeStyle = isRecognized ? '#22c55e' : '#eab308'; // Green if recognized, yellow if not
          ctx.setLineDash([]);
        }
        
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, width, height);
        ctx.setLineDash([]); // Reset

        // Draw label background
        let label = face.contact?.name || '?';
        if (isMatching) label = 'Verifying...';
        
        const confidence = face.matchConfidence
          ? `${Math.round(face.matchConfidence * 100)}%`
          : '';
        const fullLabel = confidence ? `${label} (${confidence})` : label;

        ctx.font = 'bold 16px Arial';
        const textWidth = ctx.measureText(fullLabel).width;
        const textHeight = 24;
        const padding = 6;

        if (isMatching) {
          ctx.fillStyle = 'rgba(59, 130, 246, 0.9)'; // Blue
        } else {
          ctx.fillStyle = isRecognized ? 'rgba(34, 197, 94, 0.9)' : 'rgba(234, 179, 8, 0.9)';
        }
        
        ctx.fillRect(x, y - textHeight - padding, textWidth + padding * 2, textHeight + padding);

        // Draw label text
        ctx.fillStyle = '#000000';
        ctx.fillText(fullLabel, x + padding, y - padding - 4);

        // Draw detection confidence at bottom
        ctx.font = '12px Arial';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.fillText(`${Math.round(face.confidence * 100)}% detection`, x + 4, y + height - 4);
      }
  }, [recognizedFaces, isWebcamActive, videoRef]);

  const handleToggleCamera = useCallback(async () => {
    if (isWebcamActive) {
      stopDetection();
      stopListening();
      // End voice call if active
      if (voiceCall.isCallActive) {
        voiceCall.endCall();
      }
    } else {
      await startDetection();
      // Auto-start speech recognition if available
      if (isSpeechAvailable) {
        startListening();
      }
    }
  }, [isWebcamActive, startDetection, stopDetection, isSpeechAvailable, startListening, stopListening, voiceCall]);

  const handleToggleVoiceCall = useCallback(async () => {
    if (voiceCall.isCallActive) {
      voiceCall.endCall();
      setSidebarTab('faces');
    } else {
      await voiceCall.startCall();
      setSidebarTab('conversation');
      // Ensure mic is on when starting call
      if (!isListening && isSpeechAvailable) {
        startListening();
      }
    }
  }, [voiceCall, isListening, isSpeechAvailable, startListening]);

  const handleAddContact = useCallback(
    async (name: string, metadata?: { relationship?: string; notes?: string; organization?: string; tags?: string[] }) => {
      if (!selectedFace) return;
      
      // Convert to the format expected by addContact
      const contactMetadata: { relationship?: string; notes?: string; metadata?: ContactMetadata } = {};
      if (metadata?.relationship) contactMetadata.relationship = metadata.relationship;
      if (metadata?.notes) contactMetadata.notes = metadata.notes;
      if (metadata?.organization || metadata?.tags) {
        contactMetadata.metadata = {};
        if (metadata.organization) contactMetadata.metadata.organization = metadata.organization;
        if (metadata.tags) contactMetadata.metadata.tags = metadata.tags;
      }
      
      const contact = await addContact(selectedFace, name, Object.keys(contactMetadata).length > 0 ? contactMetadata : undefined);
      if (contact) {
        setSelectedFace(null);
        setSuggestedName('');
        setSuggestedMetadata(undefined);
      }
    },
    [selectedFace, addContact]
  );

  const handleAddToExisting = useCallback(
    async (contactId: string) => {
      if (!selectedFace) return;
      const contact = await addFaceToContact(selectedFace, contactId);
      if (contact) {
        setSelectedFace(null);
        setSuggestedName('');
      }
    },
    [selectedFace, addFaceToContact]
  );

  const handleCloseModal = useCallback(() => {
    setSelectedFace(null);
    setSuggestedName('');
    setSuggestedMetadata(undefined);
  }, []);

  const handleExport = useCallback(() => {
    const json = exportContacts();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `friday-contacts-${new Date().toISOString().split('T')[0]}.json`;
    a.download = `alfr3d-contacts-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [exportContacts]);

  const handleImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        const json = event.target?.result as string;
        const count = importContacts(json);
        alert(`Imported ${count} contacts to local storage`);
      };
      reader.readAsText(file);

      // Reset input
      e.target.value = '';
    },
    [importContacts]
  );

  const handleClearLocal = useCallback(() => {
    if (confirm('Are you sure you want to delete ALL local contacts? This cannot be undone.')) {
      clearLocalContacts();
    }
  }, [clearLocalContacts]);

  // Handle accepting an AI suggestion
  const handleAcceptSuggestion = useCallback((suggestion: PendingContactSuggestion) => {
    const info = acceptSuggestion(suggestion.id);
    if (info) {
      setSuggestedName(info.name);
      setSuggestedMetadata(info);
      
      // If suggestion has an associated face, use it; otherwise use first unknown face
      if (suggestion.associatedFace) {
        setSelectedFace(suggestion.associatedFace);
      } else {
        const unknownFace = recognizedFaces.find(f => !f.contact && f.descriptor);
        if (unknownFace) {
          setSelectedFace(unknownFace);
        }
      }
    }
  }, [acceptSuggestion, recognizedFaces]);

  // Handle rejecting an AI suggestion
  const handleRejectSuggestion = useCallback((suggestionId: string) => {
    rejectSuggestion(suggestionId);
  }, [rejectSuggestion]);

  // Handle selecting face from suggestion
  const handleSelectFaceFromSuggestion = useCallback((suggestion: PendingContactSuggestion) => {
    if (suggestion.associatedFace) {
      setSuggestedName(suggestion.extractedInfo.name);
      setSuggestedMetadata(suggestion.extractedInfo);
      setSelectedFace(suggestion.associatedFace);
      acceptSuggestion(suggestion.id);
    }
  }, [acceptSuggestion]);

  const error = detectionError || recognitionError || speechError || analysisError || voiceCall.error;
  const knownFaces = recognizedFaces.filter((f) => f.contact);
  const unknownFaces = recognizedFaces.filter((f) => !f.contact);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-border/40 glass-panel rounded-none">
      <div className="p-4 border-b border-border bg-card">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Face Recognition</h2>
            <div className="flex items-center gap-4 mt-1">
              <p className="text-sm text-muted-foreground">
                {contacts.length} contacts
              </p>
              <StorageModeIndicator mode={storageMode} onRefresh={refreshConnection} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowDataTools(!showDataTools)}
              className={`p-2 rounded-xl transition-colors ${
                showDataTools ? 'bg-primary text-primary-foreground' : 'hover:bg-primary/10'
              className={`p-2 rounded-lg transition-colors ${
                showDataTools ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary'
              }`}
              title="Import/Export"
            >
              <Download className="w-5 h-5" />
            </button>
            <button
              onClick={loadContacts}
              disabled={isRecognitionLoading}
              className="p-2 hover:bg-primary/10 rounded-xl transition-colors disabled:opacity-50"
              className="p-2 hover:bg-secondary rounded-lg transition-colors disabled:opacity-50"
              title="Refresh contacts"
            >
              <RefreshCw className={`w-5 h-5 ${isRecognitionLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="p-2 hover:bg-primary/10 rounded-xl transition-colors"
              className="p-2 hover:bg-secondary rounded-lg transition-colors"
              title="Settings"
            >
              <Settings2 className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Data tools panel */}
        {showDataTools && (
          <div className="mt-4 p-4 glass-panel rounded-xl">
          <div className="mt-4 p-4 bg-secondary/50 rounded-lg">
            <h3 className="text-sm font-medium mb-3">Local Data Management</h3>
            <p className="text-xs text-muted-foreground mb-3">
              {storageMode === 'api' 
                ? 'Contacts are stored in the cloud. Local backup options below.'
                : 'Contacts are stored locally in your browser.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleExport}
                className="flex items-center gap-2 px-3 py-2 bg-background/50 border border-border/40 rounded-xl hover:bg-primary/10 transition-colors"
                className="flex items-center gap-2 px-3 py-2 bg-background border border-input rounded-lg hover:bg-secondary transition-colors"
              >
                <Download className="w-4 h-4" />
                Export Local
              </button>
              <button
                onClick={handleImport}
                className="flex items-center gap-2 px-3 py-2 bg-background/50 border border-border/40 rounded-xl hover:bg-primary/10 transition-colors"
                className="flex items-center gap-2 px-3 py-2 bg-background border border-input rounded-lg hover:bg-secondary transition-colors"
              >
                <Upload className="w-4 h-4" />
                Import to Local
              </button>
              <button
                onClick={handleClearLocal}
                className="flex items-center gap-2 px-3 py-2 bg-danger/10 border border-danger/30 text-danger rounded-xl hover:bg-danger/20 transition-colors"
                className="flex items-center gap-2 px-3 py-2 bg-destructive/10 border border-destructive/30 text-destructive rounded-lg hover:bg-destructive/20 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Clear Local
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        )}

        {/* Settings panel */}
        {showSettings && (
          <div className="mt-4 p-4 glass-panel rounded-xl space-y-4">
          <div className="mt-4 p-4 bg-secondary/50 rounded-lg space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Detection Model</label>
                <select
                  value={options.useTinyModel ? 'tiny' : 'ssd'}
                  onChange={(e) =>
                    setOptions({ ...options, useTinyModel: e.target.value === 'tiny' })
                  }
                  disabled={isWebcamActive}
                  className="w-full px-3 py-2 bg-background/50 border border-border/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-colors disabled:opacity-50"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                >
                  <option value="ssd">SSD MobileNet (More Accurate)</option>
                  <option value="tiny">Tiny Face Detector (Faster)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  Detection Interval: {options.detectionInterval}ms
                </label>
                <input
                  type="range"
                  min="100"
                  max="1000"
                  step="100"
                  value={options.detectionInterval}
                  onChange={(e) =>
                    setOptions({ ...options, detectionInterval: Number(e.target.value) })
                  }
                  disabled={isWebcamActive}
                  className="w-full disabled:opacity-50 accent-primary"
                  className="w-full disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  Min Confidence: {Math.round((options.minConfidence || 0.5) * 100)}%
                </label>
                <input
                  type="range"
                  min="0.3"
                  max="0.9"
                  step="0.1"
                  value={options.minConfidence}
                  onChange={(e) =>
                    setOptions({ ...options, minConfidence: Number(e.target.value) })
                  }
                  disabled={isWebcamActive}
                  className="w-full disabled:opacity-50 accent-primary"
                  className="w-full disabled:opacity-50"
                />
              </div>
            </div>
            {isWebcamActive && (
              <p className="text-xs text-muted-foreground">
                Stop the camera to change settings
              </p>
            )}
          </div>
        )}
      </div>

      {/* Main content */}
      <div className="flex-1 p-4 flex flex-col gap-4 overflow-auto">
        {/* Model loading state */}
        {!isModelLoaded && (
          <div className="flex items-center justify-center p-8 animate-fade-up">
          <div className="flex items-center justify-center p-8">
            <div className="flex flex-col items-center gap-4 text-center">
              <Loader2 className="w-12 h-12 animate-spin text-primary" />
              <div>
                <p className="font-medium">Loading face detection models...</p>
                <p className="text-sm text-muted-foreground mt-1">Progress: {loadingProgress}%</p>
              </div>
              <div className="w-64 h-2 bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300 glow-primary-sm"
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${loadingProgress}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="flex items-center justify-between gap-3 p-4 bg-danger/10 border border-danger/20 rounded-xl text-danger animate-fade-up">
          <div className="flex items-center justify-between gap-3 p-4 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p className="text-sm">{error}</p>
            </div>
            {(recognitionError || speechError || analysisError) && (
              <button 
                onClick={() => {
                  clearError();
                  clearAnalysisError();
                }} 
                className="p-1 hover:bg-danger/20 rounded-xl transition-colors"
                className="p-1 hover:bg-destructive/20 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Offline mode notice */}
        {storageMode === 'local' && (
          <div className="flex items-center gap-3 p-3 bg-warning/10 border border-warning/20 rounded-xl text-warning animate-fade-up">
          <div className="flex items-center gap-3 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg text-yellow-600 dark:text-yellow-500">
            <CloudOff className="w-5 h-5 shrink-0" />
            <p className="text-sm">
              Database not connected. Contacts are being saved locally in your browser.
            </p>
          </div>
        )}

        {/* Auto-create toast notifications */}
        {autoCreateToasts.length > 0 && (
          <div className="space-y-2">
            {autoCreateToasts.map((toast) => (
              <AutoCreateToast
                key={toast.faceId}
                contact={toast}
                onDismiss={() => dismissToast(toast.faceId)}
              />
            ))}
          </div>
        )}

        {/* Camera view */}
        {isModelLoaded && (
          <div className="flex-1 flex flex-col lg:flex-row gap-4">
            {/* Video section */}
            <div className="flex-1 flex flex-col items-center gap-4">
              {/* Video container */}
              <div className="relative bg-black rounded-2xl overflow-hidden w-full max-w-2xl aspect-[4/3] border border-border/40">
              <div className="relative bg-black rounded-lg overflow-hidden w-full max-w-2xl aspect-[4/3]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-contain"
                />
                {/* Original detection canvas (hidden, used by useFaceDetection) */}
                <canvas ref={canvasRef} className="hidden" />
                {/* Recognition overlay canvas */}
                <canvas
                  ref={canvasOverlayRef}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />
                {!isWebcamActive && (
                  <div className="absolute inset-0 flex items-center justify-center bg-background/80">
                    <div className="text-center">
                      <Camera className="w-16 h-16 mx-auto mb-4 text-primary/50" />
                  <div className="absolute inset-0 flex items-center justify-center bg-secondary/80">
                    <div className="text-center">
                      <Camera className="w-16 h-16 mx-auto mb-4 opacity-50" />
                      <p className="text-muted-foreground">Camera is off</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Click the button below to start
                      </p>
                    </div>
                  </div>
                )}

                {/* Speech indicator overlay */}
                {isWebcamActive && isListening && (
                  <div className="absolute top-4 right-4 flex items-center gap-2 bg-black/60 backdrop-blur-sm px-3 py-2 rounded-full">
                    <div className={`w-3 h-3 rounded-full ${
                      isTranscribing ? 'bg-warning' : 
                      isSpeechDetected ? 'bg-success' : 
                      'bg-danger'
                  <div className="absolute top-4 right-4 flex items-center gap-2 bg-black/60 px-3 py-2 rounded-full">
                    <div className={`w-3 h-3 rounded-full ${
                      isTranscribing ? 'bg-yellow-500' : 
                      isSpeechDetected ? 'bg-green-500' : 
                      'bg-red-500'
                    } animate-pulse`} />
                    <span className="text-white text-sm">
                      {isTranscribing ? 'Transcribing...' : isSpeechDetected ? 'Speaking...' : 'Waiting for speech...'}
                    </span>
                    {/* Audio level indicator */}
                    <div className="w-16 h-2 bg-white/10 rounded-full overflow-hidden">
                      <div 
                        className={`h-full transition-all duration-75 ${
                          isSpeechDetected ? 'bg-success' : 'bg-muted-foreground'
                    <div className="w-16 h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div 
                        className={`h-full transition-all duration-75 ${
                          isSpeechDetected ? 'bg-green-500' : 'bg-gray-500'
                        }`}
                        style={{ width: `${Math.min(audioLevel * 500, 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Voice call status overlay */}
                {isWebcamActive && voiceCall.isCallActive && (
                  <div className="absolute top-4 left-4 flex items-center gap-2 bg-success/90 backdrop-blur-sm px-3 py-2 rounded-full">
                  <div className="absolute top-4 left-4 flex items-center gap-2 bg-green-600/90 px-3 py-2 rounded-full">
                    <Phone className="w-4 h-4 text-white" />
                    <span className="text-white text-sm font-medium">
                      {formatCallDuration(voiceCall.callDuration)}
                    </span>
                    {voiceCall.isProcessing && (
                      <Loader2 className="w-4 h-4 text-white animate-spin" />
                    )}
                    {voiceCall.isSpeaking && (
                      <Volume2 className="w-4 h-4 text-white animate-pulse" />
                    )}
                  </div>
                )}
              </div>

              {/* Controls */}
              <div className="flex items-center gap-4">
                <button
                  onClick={handleToggleCamera}
                  disabled={!isModelLoaded}
                  className={`flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    isWebcamActive
                      ? 'bg-danger text-white hover:bg-danger/90'
                      : 'bg-primary text-primary-foreground hover:bg-primary/90 glow-primary-sm'
                  className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    isWebcamActive
                      ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                      : 'bg-primary text-primary-foreground hover:bg-primary/90'
                  }`}
                >
                  {isWebcamActive ? (
                    <>
                      <CameraOff className="w-5 h-5" />
                      Stop
                    </>
                  ) : (
                    <>
                      <Camera className="w-5 h-5" />
                      Start
                    </>
                  )}
                </button>

                {/* Speech controls */}
                {isSpeechAvailable && isWebcamActive && (
                  <button
                    onClick={toggleListening}
                    className={`flex items-center gap-2 px-4 py-3 rounded-xl font-medium transition-colors ${
                      isListening
                        ? 'bg-danger text-white hover:bg-danger/90'
                    className={`flex items-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors ${
                      isListening
                        ? 'bg-red-500 text-white hover:bg-red-600'
                        : 'bg-secondary hover:bg-secondary/80'
                    }`}
                    title={isListening ? 'Stop listening' : 'Start listening'}
                  >
                    {isListening ? (
                      <MicOff className="w-5 h-5" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                  </button>
                )}

                {/* Voice call button */}
                {isWebcamActive && (
                  <button
                    onClick={handleToggleVoiceCall}
                    className={`flex items-center gap-2 px-4 py-3 rounded-xl font-medium transition-colors ${
                      voiceCall.isCallActive
                        ? 'bg-danger text-white hover:bg-danger/90'
                        : 'bg-success text-white hover:bg-success/90'
                    }`}
                    title={voiceCall.isCallActive ? 'End call' : 'Call Friday'}
                    className={`flex items-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors ${
                      voiceCall.isCallActive
                        ? 'bg-red-500 text-white hover:bg-red-600'
                        : 'bg-green-500 text-white hover:bg-green-600'
                    }`}
                    title={voiceCall.isCallActive ? 'End call' : 'Call Alfr3d'}
                  >
                    {voiceCall.isCallActive ? (
                      <>
                        <PhoneOff className="w-5 h-5" />
                        End Call
                      </>
                    ) : (
                      <>
                        <Phone className="w-5 h-5" />
                        Call Friday
                        Call Alfr3d
                      </>
                    )}
                  </button>
                )}

                {/* Toggle transcript visibility */}
                {isWebcamActive && transcriptHistory.length > 0 && (
                  <button
                    onClick={() => setShowTranscript(!showTranscript)}
                    className={`p-3 rounded-xl transition-colors ${
                    className={`p-3 rounded-lg transition-colors ${
                      showTranscript ? 'bg-primary text-primary-foreground' : 'bg-secondary'
                    }`}
                    title="Toggle transcript"
                  >
                    <MessageSquare className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Stats */}
              {isWebcamActive && (
                <div className="flex flex-wrap items-center justify-center gap-4 p-4 glass-panel rounded-xl">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-primary" />
                    <span className="font-medium text-glow">{recognizedFaces.length}</span>
                <div className="flex flex-wrap items-center justify-center gap-4 p-4 bg-card border border-border rounded-lg">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-primary" />
                    <span className="font-medium">{recognizedFaces.length}</span>
                    <span className="text-muted-foreground">
                      {recognizedFaces.length === 1 ? 'face' : 'faces'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-success">
                    <User className="w-4 h-4" />
                    <span>{knownFaces.length} known</span>
                  </div>
                  <div className="flex items-center gap-2 text-warning">
                  <div className="flex items-center gap-2 text-green-500">
                    <User className="w-4 h-4" />
                    <span>{knownFaces.length} known</span>
                  </div>
                  <div className="flex items-center gap-2 text-yellow-500">
                    <User className="w-4 h-4" />
                    <span>{unknownFaces.length} unknown</span>
                  </div>
                </div>
              )}

              {/* Speech Recognition Debug Panel */}
              {isWebcamActive && (
                <div className="w-full max-w-2xl glass-panel rounded-xl p-4 border-info/30">
                  <h4 className="text-sm font-medium text-info mb-2">ElevenLabs Transcription</h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>Service Available: <span className={isSpeechAvailable ? 'text-success' : 'text-danger'}>{isCheckingAvailability ? 'Checking...' : isSpeechAvailable ? 'Yes' : 'No'}</span></div>
                    <div>Is Listening: <span className={isListening ? 'text-success' : 'text-danger'}>{isListening ? 'Yes' : 'No'}</span></div>
                    <div>Is Transcribing: <span className={isTranscribing ? 'text-warning' : 'text-muted-foreground'}>{isTranscribing ? 'Yes' : 'No'}</span></div>
                    <div>Transcript Count: <span className="text-foreground">{transcriptHistory.length}</span></div>
                    <div className="col-span-2">Current Transcript: <span className="text-foreground">{transcript || '(empty)'}</span></div>
                    <div className="col-span-2">Analysis Buffer: <span className="text-foreground">{transcriptBuffer?.slice(0, 50) || '(empty)'}{transcriptBuffer && transcriptBuffer.length > 50 ? '...' : ''}</span></div>
                    <div>AI Analyzing: <span className={isAnalyzing ? 'text-warning' : 'text-muted-foreground'}>{isAnalyzing ? 'Yes' : 'No'}</span></div>
                    <div>Pending Suggestions: <span className="text-foreground">{pendingSuggestions.length}</span></div>
                  </div>
                  {speechError && (
                    <p className="text-xs text-danger mt-2">
                <div className="w-full max-w-2xl bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
                  <h4 className="text-sm font-medium text-blue-600 mb-2">ElevenLabs Transcription</h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>Service Available: <span className={isSpeechAvailable ? 'text-green-500' : 'text-red-500'}>{isCheckingAvailability ? 'Checking...' : isSpeechAvailable ? 'Yes' : 'No'}</span></div>
                    <div>Is Listening: <span className={isListening ? 'text-green-500' : 'text-red-500'}>{isListening ? 'Yes' : 'No'}</span></div>
                    <div>Is Transcribing: <span className={isTranscribing ? 'text-yellow-500' : 'text-muted-foreground'}>{isTranscribing ? 'Yes' : 'No'}</span></div>
                    <div>Transcript Count: <span className="text-foreground">{transcriptHistory.length}</span></div>
                    <div className="col-span-2">Current Transcript: <span className="text-foreground">{transcript || '(empty)'}</span></div>
                    <div className="col-span-2">Analysis Buffer: <span className="text-foreground">{transcriptBuffer?.slice(0, 50) || '(empty)'}{transcriptBuffer && transcriptBuffer.length > 50 ? '...' : ''}</span></div>
                    <div>AI Analyzing: <span className={isAnalyzing ? 'text-yellow-500' : 'text-muted-foreground'}>{isAnalyzing ? 'Yes' : 'No'}</span></div>
                    <div>Pending Suggestions: <span className="text-foreground">{pendingSuggestions.length}</span></div>
                  </div>
                  {speechError && (
                    <p className="text-xs text-red-500 mt-2">
                      Error: {speechError}
                    </p>
                  )}
                  {!isSpeechAvailable && !isCheckingAvailability && (
                    <p className="text-xs text-warning mt-2">
                    <p className="text-xs text-yellow-500 mt-2">
                      ElevenLabs service not available. Check server configuration.
                    </p>
                  )}
                </div>
              )}

              {/* Speech transcript display */}
              {isWebcamActive && showTranscript && (transcriptHistory.length > 0 || transcript) && (
                <div className="w-full max-w-2xl glass-panel rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-medium flex items-center gap-2">
                      <Mic className="w-4 h-4 text-primary" />
                      Speech Transcript
                      {isTranscribing && (
                        <span className="text-xs text-warning animate-pulse">transcribing...</span>
                <div className="w-full max-w-2xl bg-card border border-border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-medium flex items-center gap-2">
                      <Mic className="w-4 h-4" />
                      Speech Transcript
                      {isTranscribing && (
                        <span className="text-xs text-yellow-500 animate-pulse">transcribing...</span>
                      )}
                    </h4>
                    <button
                      onClick={clearTranscripts}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-1 text-sm">
                    {transcriptHistory.slice(-5).map((result, i) => (
                      <p key={i} className="text-muted-foreground">
                        {result.transcript}
                      </p>
                    ))}
                    {transcript && (
                      <p className="text-foreground font-medium">{transcript}</p>
                    )}
                  </div>
                  {!isSpeechAvailable && !isCheckingAvailability && (
                    <p className="text-xs text-warning mt-2">
                    <p className="text-xs text-yellow-500 mt-2">
                      ElevenLabs transcription not available
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground mt-2">
                    <span className="text-success">Auto-create enabled:</span> Say "This is [Name]" or "My name is [Name]" to automatically create contacts
                    <span className="text-green-500">✨ Auto-create enabled:</span> Say "This is [Name]" or "My name is [Name]" to automatically create contacts
                  </p>
                </div>
              )}
            </div>

            {/* Sidebar - Face list, AI Suggestions, and Conversation */}
            {isWebcamActive && (
              <div className="lg:w-80 space-y-4">
                {/* Sidebar tabs */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setSidebarTab('faces')}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-medium transition-colors ${
                      sidebarTab === 'faces'
                        ? 'bg-primary text-primary-foreground glow-primary-sm'
                    className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                      sidebarTab === 'faces'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary hover:bg-secondary/80'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Faces
                    {recognizedFaces.length > 0 && (
                      <span className="text-xs bg-white/20 px-1.5 rounded-full">
                        {recognizedFaces.length}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setSidebarTab('conversation')}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-medium transition-colors ${
                      sidebarTab === 'conversation'
                        ? 'bg-primary text-primary-foreground glow-primary-sm'
                        : voiceCall.isCallActive
                        ? 'bg-success/20 text-success hover:bg-success/30'
                    className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                      sidebarTab === 'conversation'
                        ? 'bg-primary text-primary-foreground'
                        : voiceCall.isCallActive
                        ? 'bg-green-500/20 text-green-500 hover:bg-green-500/30'
                        : 'bg-secondary hover:bg-secondary/80'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    Chat
                    {voiceCall.messages.length > 0 && (
                      <span className="text-xs bg-white/20 px-1.5 rounded-full">
                        {voiceCall.messages.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Conversation Tab Content */}
                {sidebarTab === 'conversation' && (
                  <div className="space-y-3">
                    {/* Call status header */}
                    {voiceCall.isCallActive ? (
                      <div className="flex items-center justify-between p-3 bg-success/10 border border-success/30 rounded-xl">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-success rounded-full animate-pulse" />
                          <span className="text-sm font-medium text-success">Call Active</span>
                          <span className="text-sm text-success/80">
                      <div className="flex items-center justify-between p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                          <span className="text-sm font-medium text-green-500">Call Active</span>
                          <span className="text-sm text-green-500/80">
                            {formatCallDuration(voiceCall.callDuration)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {voiceCall.isProcessing && (
                            <Loader2 className="w-4 h-4 text-warning animate-spin" />
                          )}
                          {voiceCall.isSpeaking && (
                            <Volume2 className="w-4 h-4 text-success animate-pulse" />
                            <Loader2 className="w-4 h-4 text-yellow-500 animate-spin" />
                          )}
                          {voiceCall.isSpeaking && (
                            <Volume2 className="w-4 h-4 text-green-500 animate-pulse" />
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 glass-panel rounded-xl text-center">
                        <p className="text-sm text-muted-foreground">
                          Click "Call Friday" to start a voice conversation
                      <div className="p-3 bg-secondary/50 border border-border rounded-lg text-center">
                        <p className="text-sm text-muted-foreground">
                          Click "Call Alfr3d" to start a voice conversation
                        </p>
                      </div>
                    )}

                    {/* Messages */}
                    <div className="space-y-2 max-h-96 overflow-auto">
                      {voiceCall.messages.length === 0 ? (
                        <div className="p-4 text-center text-muted-foreground text-sm">
                          {voiceCall.isCallActive 
                            ? 'Start speaking to chat with Friday...'
                            ? 'Start speaking to chat with Alfr3d...'
                            : 'No messages yet'}
                        </div>
                      ) : (
                        voiceCall.messages.map((message) => (
                          <div
                            key={message.id}
                            className={`p-3 rounded-xl text-sm ${
                              message.role === 'user'
                                ? 'bg-primary/10 border border-primary/20 ml-4'
                                : 'glass-panel mr-4'
                            className={`p-3 rounded-lg text-sm ${
                              message.role === 'user'
                                ? 'bg-primary/10 border border-primary/20 ml-4'
                                : 'bg-secondary border border-border mr-4'
                            }`}
                          >
                            <div className="flex items-center gap-2 mb-1">
                              {message.role === 'user' ? (
                                <User className="w-3 h-3 text-primary" />
                              ) : (
                                <Sparkles className="w-3 h-3 text-primary" />
                              )}
                              <span className="text-xs font-medium">
                                {message.role === 'user' ? 'You' : 'Friday'}
                                <Sparkles className="w-3 h-3 text-purple-500" />
                              )}
                              <span className="text-xs font-medium">
                                {message.role === 'user' ? 'You' : 'Alfr3d'}
                              </span>
                              <span className="text-xs text-muted-foreground ml-auto">
                                {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <p className="text-foreground">{message.content}</p>
                          </div>
                        ))
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Clear messages button */}
                    {voiceCall.messages.length > 0 && (
                      <button
                        onClick={voiceCall.clearMessages}
                        className="w-full text-xs text-muted-foreground hover:text-foreground py-2"
                      >
                        Clear conversation
                      </button>
                    )}
                  </div>
                )}

                {/* Faces Tab Content */}
                {sidebarTab === 'faces' && (
                  <>
                    {/* AI Suggestions Panel - Only shows for low-confidence suggestions not auto-created */}
                    {(pendingSuggestions.length > 0 || isAnalyzing) && showAISuggestions && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium flex items-center gap-2">
                        <Brain className="w-4 h-4 text-primary" />
                        Review Suggestions
                        {isAnalyzing && (
                          <Loader2 className="w-3 h-3 animate-spin text-primary" />
                        <Brain className="w-4 h-4 text-purple-500" />
                        Review Suggestions
                        {isAnalyzing && (
                          <Loader2 className="w-3 h-3 animate-spin text-purple-500" />
                        )}
                      </h3>
                      <button
                        onClick={() => setShowAISuggestions(false)}
                        className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        Hide
                      </button>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      Lower confidence extractions for manual review
                    </p>
                    
                    {pendingSuggestions.length > 0 ? (
                      <div className="space-y-2 max-h-64 overflow-auto">
                        {pendingSuggestions.map((suggestion) => (
                          <AISuggestionCard
                            key={suggestion.id}
                            suggestion={suggestion}
                            onAccept={() => handleAcceptSuggestion(suggestion)}
                            onReject={() => handleRejectSuggestion(suggestion.id)}
                            onSelectFace={() => handleSelectFaceFromSuggestion(suggestion)}
                          />
                        ))}
                      </div>
                    ) : isAnalyzing ? (
                      <div className="p-3 bg-primary/10 border border-primary/20 rounded-xl text-center">
                      <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-lg text-center">
                        <p className="text-xs text-muted-foreground">
                          Analyzing conversation...
                        </p>
                      </div>
                    ) : null}
                    
                    {transcriptBuffer && (
                      <p className="text-xs text-muted-foreground">
                        Buffered: {transcriptBuffer.length} chars
                      </p>
                    )}
                  </div>
                )}

                {/* Show AI toggle when hidden but there are suggestions */}
                {!showAISuggestions && pendingSuggestions.length > 0 && (
                  <button
                    onClick={() => setShowAISuggestions(true)}
                    className="w-full flex items-center justify-center gap-2 p-2 bg-primary/10 border border-primary/30 rounded-xl text-primary text-sm hover:bg-primary/20 transition-colors"
                    className="w-full flex items-center justify-center gap-2 p-2 bg-purple-500/10 border border-purple-500/30 rounded-lg text-purple-500 text-sm hover:bg-purple-500/20 transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    {pendingSuggestions.length} AI suggestion{pendingSuggestions.length > 1 ? 's' : ''}
                  </button>
                )}

                {/* Detected Faces */}
                {recognizedFaces.length > 0 && (
                  <>
                    <h3 className="text-sm font-medium">Detected Faces</h3>
                    <div className="space-y-2 max-h-96 overflow-auto">
                      {recognizedFaces.map((face, index) => (
                        <div
                          key={face.id}
                          className={`p-3 border rounded-xl text-sm ${
                            face.contact
                              ? 'bg-success/10 border-success/30'
                              : 'bg-warning/10 border-warning/30'
                          className={`p-3 border rounded-lg text-sm ${
                            face.contact
                              ? 'bg-green-500/10 border-green-500/30'
                              : 'bg-yellow-500/10 border-yellow-500/30'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <User
                                className={`w-4 h-4 ${face.contact ? 'text-success' : 'text-warning'}`}
                                className={`w-4 h-4 ${face.contact ? 'text-green-500' : 'text-yellow-500'}`}
                              />
                              <span className="font-medium">
                                {face.contact?.name || `Unknown #${index + 1}`}
                              </span>
                            </div>
                            {!face.contact && face.descriptor && (
                              <button
                                onClick={() => {
                                  setSelectedFace(face);
                                }}
                                className="p-1 hover:bg-primary/20 rounded-xl text-primary transition-colors"
                                className="p-1 hover:bg-primary/20 rounded text-primary"
                                title="Add as contact"
                              >
                                <UserPlus className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            {face.contact && face.matchConfidence && (
                              <span className="text-success">
                              <span className="text-green-500">
                                Match: {Math.round(face.matchConfidence * 100)}%
                              </span>
                            )}
                            {face.contact?.relationship && (
                              <span className="ml-2 capitalize">{face.contact.relationship}</span>
                            )}
                            {!face.contact && (
                              <span className="text-warning">Click + to add as contact</span>
                              <span className="text-yellow-500">Click + to add as contact</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add Contact Modal */}
      {selectedFace && (
        <AddContactModal
          contacts={contacts}
          suggestedName={suggestedName}
          suggestedMetadata={suggestedMetadata}
          onAddNew={handleAddContact}
          onAddToExisting={handleAddToExisting}
          onClose={handleCloseModal}
        />
      )}
    </div>
  );
}
