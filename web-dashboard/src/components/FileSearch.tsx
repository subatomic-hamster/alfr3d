import { useState, useCallback } from 'react';
import { Search, File, Folder, Download, Share2, Clock, Filter, X } from 'lucide-react';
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

export function FileSearch() {
  const [query, setQuery] = useState('');
  const [timeRange, setTimeRange] = useState<SearchQuery['timeRange']>(undefined);
  const [fileType, setFileType] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  // Listen for search results
  useSocketEvent('search_results', (data) => {
    setResults(data);
    setIsSearching(false);
  });

  const handleSearch = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsSearching(true);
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
    if (file.isDirectory) return <Folder className="w-5 h-5 text-yellow-500" />;
    return <File className="w-5 h-5 text-muted-foreground" />;
  };

  const clearFilters = () => {
    setTimeRange(undefined);
    setFileType('');
  };

  const hasFilters = timeRange || fileType;

  return (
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
              className="w-full pl-10 pr-4 py-3 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded ${
                hasFilters ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Filter className="w-5 h-5" />
            </button>
          </div>

          {/* Filters */}
          {showFilters && (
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

      {/* Results */}
      <div className="flex-1 overflow-auto p-4">
        {isSearching ? (
          <div className="flex items-center justify-center h-40">
            <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
          </div>
        ) : results ? (
          <>
            {/* Results header */}
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-muted-foreground">
                Found {results.totalFound} files in {results.searchTimeMs}ms
              </p>
            </div>

            {/* File list */}
            {results.files.length > 0 ? (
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
                      <span className="hidden md:flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        {formatDate(file.modifiedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        className="p-2 hover:bg-secondary rounded-lg"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        className="p-2 hover:bg-secondary rounded-lg"
                        title="Share"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                <File className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No files found matching your search</p>
              </div>
            )}
          </>
        ) : (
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
