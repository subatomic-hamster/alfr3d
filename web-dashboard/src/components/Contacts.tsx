import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  Plus,
  Trash2,
  Edit2,
  X,
  Check,
  User,
  ImageIcon,
  Clock,
  Eye,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Download,
  Upload,
  Loader2,
  Cloud,
  CloudOff,
  HardDrive,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@/auth';
import { hybridContactService, type StorageMode } from '@/lib/hybridContactService';
import type { Contact, ContactMetadata } from '@/types';

interface ContactFormData {
  name: string;
  relationship: string;
  notes: string;
  metadata: ContactMetadata;
}

interface ContactCardProps {
  contact: Contact;
  onEdit: (contact: Contact) => void;
  onDelete: (contact: Contact) => void;
  onRemoveFace: (contact: Contact, faceIndex: number) => void;
}

function ContactCard({ contact, onEdit, onDelete, onRemoveFace }: ContactCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="glass-panel glass-panel-highlight rounded-2xl overflow-hidden hover:border-primary/20 transition-all duration-200">
      <div className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/15 flex items-center justify-center glow-primary-sm">
              <User className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">{contact.name}</h3>
    <div className="bg-card border border-border rounded-lg overflow-hidden">
      <div className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
              <User className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">{contact.name}</h3>
              {contact.relationship && (
                <p className="text-sm text-muted-foreground capitalize">{contact.relationship}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onEdit(contact)}
              className="p-2 hover:bg-secondary rounded-xl transition-colors duration-200"
              className="p-2 hover:bg-secondary rounded-lg transition-colors"
              title="Edit contact"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => onDelete(contact)}
              className="p-2 hover:bg-danger/20 text-danger rounded-xl transition-colors duration-200"
              className="p-2 hover:bg-destructive/20 text-destructive rounded-lg transition-colors"
              title="Delete contact"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="mt-4 flex items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <ImageIcon className="w-4 h-4" />
            <span>{contact.faceDescriptors.length} face samples</span>
          </div>
          <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1">
            <ImageIcon className="w-4 h-4" />
            <span>{contact.faceDescriptors.length} face samples</span>
          </div>
          <div className="flex items-center gap-1">
            <Eye className="w-4 h-4" />
            <span>Seen {contact.seenCount} times</span>
          </div>
        </div>

        {contact.lastSeenAt && (
          <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="w-3 h-3" />
            <span>Last seen: {new Date(contact.lastSeenAt).toLocaleString()}</span>
          </div>
        )}

        {contact.notes && (
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{contact.notes}</p>
          <p className="mt-3 text-sm text-muted-foreground">{contact.notes}</p>
        )}

        {/* Metadata */}
        {contact.metadata && (contact.metadata.email || contact.metadata.phone || contact.metadata.organization) && (
          <div className="mt-3 space-y-1 text-sm">
            {contact.metadata.email && (
              <p className="text-muted-foreground">Email: {contact.metadata.email}</p>
            )}
            {contact.metadata.phone && (
              <p className="text-muted-foreground">Phone: {contact.metadata.phone}</p>
            )}
            {contact.metadata.organization && (
              <p className="text-muted-foreground">Org: {contact.metadata.organization}</p>
            )}
          </div>
        )}

        {/* Tags */}
        {contact.metadata?.tags && contact.metadata.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {contact.metadata.tags.map((tag, i) => (
              <span key={i} className="px-2.5 py-0.5 bg-primary/10 text-primary text-xs rounded-full border border-primary/20">
          <div className="mt-3 flex flex-wrap gap-1">
            {contact.metadata.tags.map((tag, i) => (
              <span key={i} className="px-2 py-0.5 bg-secondary text-xs rounded-full">
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Expandable face descriptors section */}
        {contact.faceDescriptors.length > 0 && (
          <div className="mt-4 border-t border-border/40 pt-4">
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center justify-between w-full text-sm font-medium hover:text-primary transition-colors duration-200"
          <div className="mt-4 border-t border-border pt-4">
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center justify-between w-full text-sm font-medium"
            >
              <span>Face Samples ({contact.faceDescriptors.length})</span>
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {expanded && (
              <div className="mt-3 space-y-2">
                {contact.faceDescriptors.map((fd, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-2.5 bg-secondary/50 rounded-xl"
                    className="flex items-center justify-between p-2 bg-secondary/50 rounded"
                  >
                    <div className="text-xs">
                      <p>Sample #{index + 1}</p>
                      <p className="text-muted-foreground">
                        Confidence: {Math.round(fd.confidence * 100)}%
                      </p>
                      <p className="text-muted-foreground">
                        Captured: {new Date(fd.capturedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      onClick={() => onRemoveFace(contact, index)}
                      className="p-1.5 hover:bg-danger/20 text-danger rounded-xl transition-colors duration-200"
                      className="p-1 hover:bg-destructive/20 text-destructive rounded"
                      title="Remove this face sample"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface EditContactModalProps {
  contact: Contact | null;
  onSave: (data: ContactFormData) => void;
  onClose: () => void;
}

function EditContactModal({ contact, onSave, onClose }: EditContactModalProps) {
  const [formData, setFormData] = useState<ContactFormData>({
    name: contact?.name || '',
    relationship: contact?.relationship || '',
    notes: contact?.notes || '',
    metadata: {
      email: contact?.metadata?.email || '',
      phone: contact?.metadata?.phone || '',
      organization: contact?.metadata?.organization || '',
      tags: contact?.metadata?.tags || [],
    },
  });
  const [tagInput, setTagInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    onSave(formData);
  };

  const addTag = () => {
    const tag = tagInput.trim();
    if (tag && !formData.metadata.tags?.includes(tag)) {
      setFormData({
        ...formData,
        metadata: {
          ...formData.metadata,
          tags: [...(formData.metadata.tags || []), tag],
        },
      });
      setTagInput('');
    }
  };

  const removeTag = (tagToRemove: string) => {
    setFormData({
      ...formData,
      metadata: {
        ...formData.metadata,
        tags: formData.metadata.tags?.filter((t) => t !== tagToRemove) || [],
      },
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="glass-panel rounded-2xl w-full max-w-lg max-h-[90vh] overflow-auto animate-fade-up">
        <div className="flex items-center justify-between p-5 border-b border-border/40 sticky top-0 glass-panel rounded-t-2xl">
          <h3 className="font-display text-lg">{contact ? 'Edit Contact' : 'New Contact'}</h3>
          <button onClick={onClose} className="p-1.5 hover:bg-secondary rounded-xl transition-colors duration-200">
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card border border-border rounded-lg w-full max-w-lg max-h-[90vh] overflow-auto">
        <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card">
          <h3 className="font-semibold">{contact ? 'Edit Contact' : 'New Contact'}</h3>
          <button onClick={onClose} className="p-1 hover:bg-secondary rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Name *</label>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Enter name"
              className="w-full px-3.5 py-2.5 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-all duration-200"
              className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Relationship</label>
            <select
              value={formData.relationship}
              onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200"
            <label className="block text-sm font-medium mb-1">Relationship</label>
            <select
              value={formData.relationship}
              onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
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
            <label className="block text-sm font-medium mb-1.5">Notes</label>
            <label className="block text-sm font-medium mb-1">Notes</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Add notes about this contact..."
              rows={3}
              className="w-full px-3.5 py-2.5 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200 resize-none"
            />
          </div>

          <div className="border-t border-border/40 pt-4">
              className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </div>

          <div className="border-t border-border pt-4">
            <h4 className="text-sm font-medium mb-3">Contact Info</h4>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Email</label>
                <input
                  type="email"
                  value={formData.metadata.email || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      metadata: { ...formData.metadata, email: e.target.value },
                    })
                  }
                  placeholder="email@example.com"
                  className="w-full px-3.5 py-2.5 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200 text-sm"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">Phone</label>
                <input
                  type="tel"
                  value={formData.metadata.phone || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      metadata: { ...formData.metadata, phone: e.target.value },
                    })
                  }
                  placeholder="+1 (555) 123-4567"
                  className="w-full px-3.5 py-2.5 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200 text-sm"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">Organization</label>
                <input
                  type="text"
                  value={formData.metadata.organization || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      metadata: { ...formData.metadata, organization: e.target.value },
                    })
                  }
                  placeholder="Company or organization"
                  className="w-full px-3.5 py-2.5 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200 text-sm"
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">Tags</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                    placeholder="Add a tag"
                    className="flex-1 px-3.5 py-2.5 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200 text-sm"
                    className="flex-1 px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                  />
                  <button
                    type="button"
                    onClick={addTag}
                    className="px-3.5 py-2.5 bg-secondary hover:bg-secondary/80 rounded-xl transition-colors duration-200"
                    className="px-3 py-2 bg-secondary hover:bg-secondary/80 rounded-lg"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {formData.metadata.tags && formData.metadata.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {formData.metadata.tags.map((tag, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-0.5 bg-primary/10 text-primary text-xs rounded-full flex items-center gap-1 border border-primary/20"
                  <div className="mt-2 flex flex-wrap gap-1">
                    {formData.metadata.tags.map((tag, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 bg-secondary text-xs rounded-full flex items-center gap-1"
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() => removeTag(tag)}
                          className="hover:text-danger transition-colors duration-200"
                          className="hover:text-destructive"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-4 border-t border-border/40">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-secondary hover:bg-secondary/80 rounded-xl font-medium transition-colors duration-200"
          <div className="flex gap-2 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 px-4 bg-secondary hover:bg-secondary/80 rounded-lg font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!formData.name.trim()}
              className="flex-1 py-2.5 px-4 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed glow-primary-sm"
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

export function Contacts() {
  const { getAccessToken, isAuthenticated } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [filteredContacts, setFilteredContacts] = useState<Contact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [relationshipFilter, setRelationshipFilter] = useState('');
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [showNewContact, setShowNewContact] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<Contact | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode>('checking');

  // Initialize service with auth token
  useEffect(() => {
    const initService = async () => {
      if (isAuthenticated) {
        try {
          const token = await getAccessToken();
          hybridContactService.setToken(token);
        } catch (err) {
          console.error('Failed to get access token:', err);
          hybridContactService.setToken(null);
        }
      } else {
        hybridContactService.setToken(null);
      }
    };

    initService();
  }, [isAuthenticated, getAccessToken]);

  // Subscribe to mode changes
  useEffect(() => {
    const unsubscribe = hybridContactService.onModeChange((mode) => {
      setStorageMode(mode);
    });
    return unsubscribe;
  }, []);

  // Load contacts
  const loadContacts = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const loadedContacts = await hybridContactService.getContacts();
      setContacts(loadedContacts);
      setStorageMode(hybridContactService.getMode());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load contacts');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContacts();
  }, [loadContacts, isAuthenticated]);

  // Filter contacts
  useEffect(() => {
    let result = contacts;

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (c) =>
          c.name.toLowerCase().includes(query) ||
          c.notes?.toLowerCase().includes(query) ||
          c.metadata?.email?.toLowerCase().includes(query) ||
          c.metadata?.organization?.toLowerCase().includes(query)
      );
    }

    if (relationshipFilter) {
      result = result.filter((c) => c.relationship === relationshipFilter);
    }

    // Sort by name
    result = [...result].sort((a, b) => a.name.localeCompare(b.name));

    setFilteredContacts(result);
  }, [contacts, searchQuery, relationshipFilter]);

  // Handle create/update contact
  const handleSaveContact = useCallback(
    async (data: ContactFormData) => {
      setIsLoading(true);
      setError(null);

      try {
        if (editingContact) {
          // Update existing contact
          await hybridContactService.updateContact(editingContact.id, {
            name: data.name,
            relationship: data.relationship || undefined,
            notes: data.notes || undefined,
          });
        } else {
          // Create new contact
          await hybridContactService.createContact({
            name: data.name,
            relationship: data.relationship || undefined,
            notes: data.notes || undefined,
          });
        }

        await loadContacts();
        setEditingContact(null);
        setShowNewContact(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save contact');
      } finally {
        setIsLoading(false);
      }
    },
    [editingContact, loadContacts]
  );

  // Handle delete contact
  const handleDeleteContact = useCallback(
    async (contact: Contact) => {
      setIsLoading(true);
      setError(null);

      try {
        await hybridContactService.deleteContact(contact.id);
        await loadContacts();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to delete contact');
      } finally {
        setIsLoading(false);
        setDeleteConfirm(null);
      }
    },
    [loadContacts]
  );

  // Handle remove face from contact
  const handleRemoveFace = useCallback(
    async (contact: Contact, faceIndex: number) => {
      try {
        await hybridContactService.removeFaceFromContact(contact.id, faceIndex);
        await loadContacts();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to remove face');
      }
    },
    [loadContacts]
  );

  // Export contacts (local backup)
  const handleExport = useCallback(() => {
    const json = hybridContactService.exportLocal();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `friday-contacts-${new Date().toISOString().split('T')[0]}.json`;
    a.download = `alfr3d-contacts-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  // Import contacts (to local)
  const handleImport = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const json = event.target?.result as string;
      const count = hybridContactService.importLocal(json);
      alert(`Imported ${count} contacts to local storage`);
      await loadContacts();
    };
    reader.readAsText(file);

    // Reset input
    e.target.value = '';
  }, [loadContacts]);

  // Refresh connection
  const handleRefreshConnection = useCallback(async () => {
    setIsLoading(true);
    try {
      await hybridContactService.refresh();
      await loadContacts();
    } finally {
      setIsLoading(false);
    }
  }, [loadContacts]);

  // Get unique relationships for filter
  const relationships = [...new Set(contacts.map((c) => c.relationship).filter(Boolean))];

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-border/40 glass-panel rounded-none">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
      <div className="p-4 border-b border-border bg-card">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Users className="w-5 h-5" />
              Contacts
            </h2>
            <div className="flex items-center gap-4 mt-1">
              <p className="text-sm text-muted-foreground">
                {contacts.length} contacts, {contacts.reduce((sum, c) => sum + c.faceDescriptors.length, 0)} face samples
              </p>
              <StorageModeIndicator mode={storageMode} onRefresh={handleRefreshConnection} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExport}
              disabled={contacts.length === 0}
              className="p-2 hover:bg-primary/10 rounded-xl transition-colors disabled:opacity-50"
              className="p-2 hover:bg-secondary rounded-lg transition-colors disabled:opacity-50"
              title="Export local backup"
            >
              <Download className="w-5 h-5" />
            </button>
            <label className="p-2 hover:bg-primary/10 rounded-xl transition-colors cursor-pointer" title="Import to local">
            <label className="p-2 hover:bg-secondary rounded-lg transition-colors cursor-pointer" title="Import to local">
              <Upload className="w-5 h-5" />
              <input
                type="file"
                accept=".json"
                onChange={handleImport}
                className="hidden"
              />
            </label>
            <button
              onClick={() => setShowNewContact(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-medium transition-colors glow-primary-sm"
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Contact
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search contacts..."
              className="w-full pl-10 pr-4 py-2 bg-background/50 border border-border/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-colors"
              className="w-full pl-10 pr-4 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <select
            value={relationshipFilter}
            onChange={(e) => setRelationshipFilter(e.target.value)}
            className="px-3 py-2 bg-background/50 border border-border/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-colors"
            className="px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">All Relationships</option>
            {relationships.map((rel) => (
              <option key={rel} value={rel}>
                {rel ? rel.charAt(0).toUpperCase() + rel.slice(1) : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        {/* Error */}
        {error && (
          <div className="mb-4 flex items-center gap-3 p-4 bg-danger/10 border border-danger/20 rounded-xl text-danger animate-fade-up">
          <div className="mb-4 flex items-center gap-3 p-4 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm">{error}</p>
            <button
              onClick={() => setError(null)}
              className="ml-auto p-1 hover:bg-danger/20 rounded-xl transition-colors"
              className="ml-auto p-1 hover:bg-destructive/20 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Offline mode notice */}
        {storageMode === 'local' && (
          <div className="mb-4 flex items-center gap-3 p-3 bg-warning/10 border border-warning/20 rounded-xl text-warning animate-fade-up">
          <div className="mb-4 flex items-center gap-3 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg text-yellow-600 dark:text-yellow-500">
            <CloudOff className="w-5 h-5 shrink-0" />
            <p className="text-sm">
              Database not connected. Contacts are being saved locally in your browser.
            </p>
          </div>
        )}

        {/* Loading */}
        {isLoading && contacts.length === 0 && (
          <div className="flex items-center justify-center p-8">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        )}

        {/* Empty state */}
        {!isLoading && contacts.length === 0 && (
          <div className="flex flex-col items-center justify-center p-8 text-center animate-fade-up">
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <Users className="w-16 h-16 text-muted-foreground/50 mb-4" />
            <h3 className="font-medium mb-2">No contacts yet</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Add contacts manually or use the Face Recognition feature to create contacts from detected faces.
            </p>
            <button
              onClick={() => setShowNewContact(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-medium transition-colors glow-primary-sm"
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Contact
            </button>
          </div>
        )}

        {/* No results */}
        {!isLoading && contacts.length > 0 && filteredContacts.length === 0 && (
          <div className="flex flex-col items-center justify-center p-8 text-center animate-fade-up">
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <Search className="w-12 h-12 text-muted-foreground/50 mb-4" />
            <p className="text-sm text-muted-foreground">No contacts match your search.</p>
          </div>
        )}

        {/* Contact grid */}
        {filteredContacts.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 stagger-children">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredContacts.map((contact) => (
              <ContactCard
                key={contact.id}
                contact={contact}
                onEdit={setEditingContact}
                onDelete={setDeleteConfirm}
                onRemoveFace={handleRemoveFace}
              />
            ))}
          </div>
        )}
      </div>

      {/* Edit/New Contact Modal */}
      {(editingContact || showNewContact) && (
        <EditContactModal
          contact={editingContact}
          onSave={handleSaveContact}
          onClose={() => {
            setEditingContact(null);
            setShowNewContact(false);
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="glass-panel rounded-2xl w-full max-w-sm p-6 animate-fade-up">
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card border border-border rounded-lg w-full max-w-sm p-6">
            <h3 className="font-semibold mb-2">Delete Contact</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Are you sure you want to delete "{deleteConfirm.name}"? This will also remove all
              face samples associated with this contact.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 py-2 px-4 bg-secondary hover:bg-secondary/80 rounded-xl font-medium transition-colors"
                className="flex-1 py-2 px-4 bg-secondary hover:bg-secondary/80 rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteContact(deleteConfirm)}
                className="flex-1 py-2 px-4 bg-danger text-white hover:bg-danger/90 rounded-xl font-medium transition-colors"
                className="flex-1 py-2 px-4 bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-lg font-medium transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
