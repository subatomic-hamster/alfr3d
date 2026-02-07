import { useState, useCallback } from 'react';
import { Search, File, Folder, Download, Share2, Clock, Filter, X, Loader2, Check, AlertCircle } from 'lucide-react';
import { useSocketEvent } from '@/hooks/useSocket';
import { socketClient } from '@/lib/socket';
import type { FileInfo, SearchResult, SearchQuery } from '@/types';

const TIME_RANGES = [
  { value: '', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
] as const;

const FILE_TYPES = [
  { value: '', label: 'All types' },
  { value: '.pdf', label: 'PDF' },
  { value: '.docx,.doc', label: 'Word' },
  { value: '.xlsx,.xls', label: 'Excel' },
  { value: '.pptx,.ppt', label: 'PowerPoint' },
  { value: '.png,.jpg,.jpeg,.gif', label: 'Images' },
  { value: '.mp4,.mov,.avi', label: 'Videos' },
  { value: '.mp3,.wav,.m4a', label: 'Audio' },
  { value: '.zip,.rar,.7z', label: 'Archives' },
] as const;

interface FileAction {
  filePath: string;
  type: 'download' | 'share';
  status: 'pending' | 'success' | 'error';
  message?: string;
  url?: string;
}

export function FileSearch() {
  const [query, setQuery] = useState('');
  const [timeRange, setTimeRange] = useState<SearchQuery['timeRange']>(undefined);
  const [fileType, setFileType] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [fileActions, setFileActions] = useState<Map<string, FileAction>>(new Map());
  const [error, setError] = useState<string | null>(null);

  // Listen for search results
  useSocketEvent('search_results', (data) => {
    setResults(data);
    setIsSearching(false);
    if (!data.success) {
      setError('Search failed. Make sure your desktop agent is running.');
    } else {
      setError(null);
    }
  });

  // Listen for errors
  useSocketEvent('error', (data) => {
    setError(data.message);
    setIsSearching(false);
  });

  // Listen for AI response (file ready notification from server)
  useSocketEvent('ai_response', (data) => {
    // When a file is ready, the server sends an ai_response with the file URL
    // This is a simplified approach - in production you'd want a dedicated event
    if (data.text.startsWith('File ready:') && data.audioUrl) {
      // Update the file action status
      setFileActions(prev => {
        const updated = new Map(prev);
        // Find the pending action and update it
        for (const [path, action] of updated) {
          if (action.status === 'pending') {
            updated.set(path, {
              ...action,
              status: 'success',
              url: data.audioUrl,
            });
            break;
          }
        }
        return updated;
      });
    }
  });

  const handleSearch = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsSearching(true);
    setError(null);
    const searchQuery: SearchQuery = {
      query: query.trim(),
      maxResults: 50,
    };

    if (timeRange) {
      searchQuery.timeRange = timeRange;
    }

    if (fileType) {
      searchQuery.extensions = fileType.split(',');
    }

    socketClient.searchFiles(searchQuery);
  }, [query, timeRange, fileType]);

  const handleDownload = useCallback((file: FileInfo) => {
    // Mark file as being processed
    setFileActions(prev => {
      const updated = new Map(prev);
      updated.set(file.path, {
        filePath: file.path,
        type: 'download',
        status: 'pending',
      });
      return updated;
    });

    // Request file from server (this will be routed to the desktop agent)
    // Note: This uses voice_command as a generic way to trigger actions
    // In a production app, you'd want a dedicated socket event
    socketClient.sendVoiceCommand('send_file', { filePath: file.path });

    // Set a timeout to handle cases where the file doesn't arrive
    setTimeout(() => {
      setFileActions(prev => {
        const updated = new Map(prev);
        const action = updated.get(file.path);
        if (action?.status === 'pending') {
          updated.set(file.path, {
            ...action,
            status: 'error',
            message: 'Request timed out. Please try again.',
          });
        }
        return updated;
      });
    }, 30000); // 30 second timeout
  }, []);

  const handleShare = useCallback((file: FileInfo) => {
    // Mark file as being processed
    setFileActions(prev => {
      const updated = new Map(prev);
      updated.set(file.path, {
        filePath: file.path,
        type: 'share',
        status: 'pending',
      });
      return updated;
    });

    // Request file upload to get a shareable link
    socketClient.sendVoiceCommand('send_file', { filePath: file.path });

    // Set a timeout
    setTimeout(() => {
      setFileActions(prev => {
        const updated = new Map(prev);
        const action = updated.get(file.path);
        if (action?.status === 'pending') {
          updated.set(file.path, {
            ...action,
            status: 'error',
            message: 'Request timed out. Please try again.',
          });
        }
        return updated;
      });
    }, 30000);
  }, []);

  const copyShareLink = useCallback((url: string) => {
    navigator.clipboard.writeText(url).then(() => {
      alert('Link copied to clipboard!');
    }).catch(() => {
      alert('Failed to copy link. URL: ' + url);
    });
  }, []);

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString();
  };

  const getFileIcon = (file: FileInfo) => {
    if (file.isDirectory) return <Folder className="w-5 h-5 text-warning" />;
    if (file.isDirectory) return <Folder className="w-5 h-5 text-yellow-500" />;
    return <File className="w-5 h-5 text-muted-foreground" />;
  };

  const clearFilters = () => {
    setTimeRange(undefined);
    setFileType('');
  };

  const hasFilters = timeRange || fileType;

  const getActionButton = (file: FileInfo, type: 'download' | 'share') => {
    const action = fileActions.get(file.path);
    const Icon = type === 'download' ? Download : Share2;
    
    if (action?.type === type) {
      if (action.status === 'pending') {
        return (
          <button className="p-2 hover:bg-secondary rounded-xl" disabled>
          <button className="p-2 hover:bg-secondary rounded-lg" disabled>
            <Loader2 className="w-4 h-4 animate-spin" />
          </button>
        );
      }
      if (action.status === 'success' && action.url) {
        if (type === 'download') {
          return (
            <a
              href={action.url}
              download={file.name}
              className="p-2 hover:bg-success/20 rounded-xl text-success"
              className="p-2 hover:bg-secondary rounded-lg text-green-500"
              title="Download ready - click to download"
            >
              <Check className="w-4 h-4" />
            </a>
          );
        } else {
          return (
            <button
              onClick={() => copyShareLink(action.url!)}
              className="p-2 hover:bg-success/20 rounded-xl text-success"
              className="p-2 hover:bg-secondary rounded-lg text-green-500"
              title="Click to copy share link"
            >
              <Check className="w-4 h-4" />
            </button>
          );
        }
      }
      if (action.status === 'error') {
        return (
          <button
            onClick={() => type === 'download' ? handleDownload(file) : handleShare(file)}
            className="p-2 hover:bg-danger/20 rounded-xl text-danger"
            className="p-2 hover:bg-secondary rounded-lg text-red-500"
            title={action.message || 'Failed - click to retry'}
          >
            <AlertCircle className="w-4 h-4" />
          </button>
        );
      }
    }

    return (
      <button
        onClick={() => type === 'download' ? handleDownload(file) : handleShare(file)}
        className="p-2 hover:bg-secondary rounded-xl transition-colors duration-200"
        className="p-2 hover:bg-secondary rounded-lg"
        title={type === 'download' ? 'Download' : 'Share'}
      >
        <Icon className="w-4 h-4" />
      </button>
    );
  };

  return (
    <div className="flex flex-col h-full animate-fade-up">
      {/* Search header */}
      <div className="p-5 border-b border-border/60 glass-panel">
        <form onSubmit={handleSearch} className="space-y-3">
          {/* Search input */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
    <div className="flex flex-col h-full">
      {/* Search header */}
      <div className="p-4 border-b border-border bg-card">
        <form onSubmit={handleSearch} className="space-y-3">
          {/* Search input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search files on your computer..."
              className="w-full pl-11 pr-12 py-3 bg-background/50 border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-primary/40 transition-all duration-200 placeholder:text-muted-foreground/60"
              className="w-full pl-10 pr-4 py-3 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-colors duration-200 ${
                hasFilters ? 'text-primary glow-primary-sm' : 'text-muted-foreground hover:text-foreground'
              className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded ${
                hasFilters ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Filter className="w-5 h-5" />
            </button>
          </div>

          {/* Filters */}
          {showFilters && (
            <div className="flex flex-wrap gap-3 items-center animate-fade-up">
              <select
                value={timeRange || ''}
                onChange={(e) => setTimeRange(e.target.value as SearchQuery['timeRange'] || undefined)}
                className="px-3 py-2 bg-background/50 border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200"
            <div className="flex flex-wrap gap-3 items-center">
              <select
                value={timeRange || ''}
                onChange={(e) => setTimeRange(e.target.value as SearchQuery['timeRange'] || undefined)}
                className="px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {TIME_RANGES.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>

              <select
                value={fileType}
                onChange={(e) => setFileType(e.target.value)}
                className="px-3 py-2 bg-background/50 border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200"
                className="px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {FILE_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors duration-200"
                  className="flex items-center gap-1 px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                  Clear
                </button>
              )}
            </div>
          )}
        </form>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mx-4 mt-3 p-3 bg-danger/10 border border-danger/20 rounded-xl flex items-center gap-2 text-danger animate-fade-up">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="text-sm">{error}</span>
          <button
            onClick={() => setError(null)}
            className="ml-auto p-1 hover:bg-danger/20 rounded-lg transition-colors duration-200"
        <div className="p-3 bg-destructive/10 border-b border-destructive/20 flex items-center gap-2 text-destructive">
          <AlertCircle className="w-4 h-4" />
          <span className="text-sm">{error}</span>
          <button
            onClick={() => setError(null)}
            className="ml-auto p-1 hover:bg-destructive/20 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Results */}
      <div className="flex-1 overflow-auto p-4">
        {isSearching ? (
          <div className="flex items-center justify-center h-40 animate-fade-up">
            <div className="text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
              <p className="mt-3 text-muted-foreground">Searching your files...</p>
          <div className="flex items-center justify-center h-40">
            <div className="text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
              <p className="mt-2 text-muted-foreground">Searching your files...</p>
            </div>
          </div>
        ) : results ? (
          <>
            {/* Results header */}
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-muted-foreground">
                Found <span className="text-foreground font-medium">{results.totalFound}</span> files in {results.searchTimeMs}ms
                Found {results.totalFound} files in {results.searchTimeMs}ms
              </p>
            </div>

            {/* File list */}
            {results.files.length > 0 ? (
              <div className="space-y-2 stagger-children">
                {results.files.map((file, index) => (
                  <div
                    key={`${file.path}-${index}`}
                    className="flex items-center gap-3 p-3.5 glass-panel rounded-xl hover:bg-accent/50 transition-all duration-200 group"
              <div className="space-y-2">
                {results.files.map((file, index) => (
                  <div
                    key={`${file.path}-${index}`}
                    className="flex items-center gap-3 p-3 bg-card border border-border rounded-lg hover:bg-accent/50 transition-colors group"
                  >
                    {getFileIcon(file)}
                    
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{file.name}</p>
                      <p className="text-sm text-muted-foreground truncate">{file.path}</p>
                    </div>

                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <span className="hidden sm:inline">{formatFileSize(file.sizeBytes)}</span>
                      <span className="hidden md:flex items-center gap-1.5">
                      <span className="hidden md:flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        {formatDate(file.modifiedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-all duration-200">
                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      {getActionButton(file, 'download')}
                      {getActionButton(file, 'share')}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground animate-fade-up">
                <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-secondary flex items-center justify-center">
                  <File className="w-8 h-8 opacity-50" />
                </div>
              <div className="text-center py-12 text-muted-foreground">
                <File className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No files found matching your search</p>
              </div>
            )}
          </>
        ) : (
          <div className="text-center py-12 text-muted-foreground animate-fade-up">
            <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-secondary flex items-center justify-center">
              <Search className="w-8 h-8 opacity-40" />
            </div>
            <p className="font-display text-lg text-foreground/60">Search for files on your computer</p>
          <div className="text-center py-12 text-muted-foreground">
            <Search className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>Search for files on your computer</p>
            <p className="text-sm mt-2">Try searching by filename, extension, or content</p>
          </div>
        )}
      </div>
    </div>
  );
}
