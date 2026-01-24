"""File search utilities for alfr3d desktop agent."""

from __future__ import annotations

import asyncio
import os
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING, Optional

import aiofiles

from ..config import settings

if TYPE_CHECKING:
    from loguru import Logger


def _get_logger() -> "Logger":
    """Get logger instance (lazy import)."""
    from loguru import logger
    return logger


@dataclass
class FileInfo:
    """Information about a file."""

    path: Path
    name: str
    extension: str
    size: int
    created_at: datetime
    modified_at: datetime
    is_directory: bool = False
    mime_type: Optional[str] = None

    def to_dict(self) -> dict:
        """Convert to dictionary for JSON serialization."""
        return {
            "path": str(self.path),
            "name": self.name,
            "extension": self.extension,
            "size": self.size,
            "createdAt": self.created_at.isoformat(),
            "modifiedAt": self.modified_at.isoformat(),
            "isDirectory": self.is_directory,
            "mimeType": self.mime_type,
        }


@dataclass
class SearchQuery:
    """Parameters for file search."""

    query: str
    extensions: list[str] = field(default_factory=list)
    paths: list[Path] = field(default_factory=list)
    max_results: int = 50
    include_hidden: bool = False
    modified_after: Optional[datetime] = None
    modified_before: Optional[datetime] = None
    min_size: Optional[int] = None
    max_size: Optional[int] = None


@dataclass
class SearchResult:
    """Result of a file search operation."""

    files: list[FileInfo]
    total_found: int
    search_time_ms: float
    query: SearchQuery


def get_file_info(path: Path) -> Optional[FileInfo]:
    """Get information about a file.

    Args:
        path: Path to the file.

    Returns:
        FileInfo object or None if file doesn't exist.
    """
    try:
        stat = path.stat()
        return FileInfo(
            path=path,
            name=path.name,
            extension=path.suffix.lower(),
            size=stat.st_size,
            created_at=datetime.fromtimestamp(stat.st_ctime),
            modified_at=datetime.fromtimestamp(stat.st_mtime),
            is_directory=path.is_dir(),
            mime_type=_guess_mime_type(path.suffix),
        )
    except (OSError, PermissionError) as e:
        _get_logger().debug(f"Cannot access file {path}: {e}")
        return None


def _guess_mime_type(extension: str) -> Optional[str]:
    """Guess MIME type from file extension.

    Args:
        extension: File extension (with or without dot).

    Returns:
        MIME type string or None.
    """
    mime_types = {
        ".mp4": "video/mp4",
        ".mov": "video/quicktime",
        ".avi": "video/x-msvideo",
        ".mkv": "video/x-matroska",
        ".webm": "video/webm",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif",
        ".webp": "image/webp",
        ".pdf": "application/pdf",
        ".doc": "application/msword",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xls": "application/vnd.ms-excel",
        ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".txt": "text/plain",
        ".json": "application/json",
        ".xml": "application/xml",
        ".zip": "application/zip",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".flac": "audio/flac",
    }
    ext = extension.lower() if extension.startswith(".") else f".{extension.lower()}"
    return mime_types.get(ext)


def _matches_query(path: Path, query: SearchQuery) -> bool:
    """Check if a file matches the search query.

    Args:
        path: Path to check.
        query: Search parameters.

    Returns:
        True if file matches, False otherwise.
    """
    name_lower = path.name.lower()
    query_lower = query.query.lower()

    # Check name match (empty query matches all)
    if query_lower and query_lower not in name_lower:
        return False

    # Check extension filter
    if query.extensions:
        ext = path.suffix.lower()
        if ext not in [e.lower() for e in query.extensions]:
            return False

    # Check hidden files
    if not query.include_hidden and path.name.startswith("."):
        return False

    try:
        stat = path.stat()

        # Check date filters
        if query.modified_after:
            if datetime.fromtimestamp(stat.st_mtime) < query.modified_after:
                return False

        if query.modified_before:
            if datetime.fromtimestamp(stat.st_mtime) > query.modified_before:
                return False

        # Check size filters
        if query.min_size is not None and stat.st_size < query.min_size:
            return False

        if query.max_size is not None and stat.st_size > query.max_size:
            return False

    except (OSError, PermissionError):
        return False

    return True


async def search_files(query: SearchQuery) -> SearchResult:
    """Search for files matching the query.

    Args:
        query: Search parameters.

    Returns:
        SearchResult containing matching files.
    """
    import time

    logger = _get_logger()
    start_time = time.time()

    # Use configured paths or defaults
    search_paths = query.paths if query.paths else settings.get_search_paths()
    results: list[FileInfo] = []
    total_found = 0

    # Directories to skip for performance
    skip_dirs = {
        ".git",
        "node_modules",
        "__pycache__",
        ".venv",
        "venv",
        ".cache",
        "Library",
        "AppData",
        ".Trash",
    }

    def search_directory(directory: Path) -> None:
        nonlocal total_found

        try:
            for entry in os.scandir(directory):
                path = Path(entry.path)

                # Skip certain directories
                if entry.is_dir():
                    if entry.name in skip_dirs or entry.name.startswith("."):
                        continue
                    # Recursively search subdirectories
                    search_directory(path)
                elif entry.is_file():
                    if _matches_query(path, query):
                        total_found += 1
                        if len(results) < query.max_results:
                            file_info = get_file_info(path)
                            if file_info:
                                results.append(file_info)

        except (PermissionError, OSError) as e:
            _get_logger().debug(f"Cannot access directory {directory}: {e}")

    # Run search in thread pool to avoid blocking
    loop = asyncio.get_running_loop()
    for search_path in search_paths:
        if search_path.exists():
            await loop.run_in_executor(None, search_directory, search_path)
        else:
            logger.warning(f"Search path does not exist: {search_path}")

    # Sort by modified date (most recent first)
    results.sort(key=lambda f: f.modified_at, reverse=True)

    search_time = (time.time() - start_time) * 1000

    logger.info(
        f"Search completed: found {total_found} files matching '{query.query}' "
        f"in {search_time:.1f}ms"
    )

    return SearchResult(
        files=results[: query.max_results],
        total_found=total_found,
        search_time_ms=search_time,
        query=query,
    )


async def search_by_extension(
    extensions: list[str],
    paths: Optional[list[Path]] = None,
    max_results: int = 50,
) -> list[FileInfo]:
    """Search for files by extension.

    Args:
        extensions: List of file extensions to search for.
        paths: Paths to search in. Defaults to configured paths.
        max_results: Maximum number of results.

    Returns:
        List of matching FileInfo objects.
    """
    query = SearchQuery(
        query="",  # Match any name
        extensions=extensions,
        paths=paths or [],
        max_results=max_results,
    )

    result = await search_files(query)
    return result.files


async def find_recent_files(
    hours: int = 24,
    extensions: Optional[list[str]] = None,
    max_results: int = 50,
) -> list[FileInfo]:
    """Find files modified within the last N hours.

    Args:
        hours: Number of hours to look back.
        extensions: Optional list of extensions to filter.
        max_results: Maximum number of results.

    Returns:
        List of recently modified FileInfo objects.
    """
    from datetime import timedelta

    query = SearchQuery(
        query="",
        extensions=extensions or [],
        max_results=max_results,
        modified_after=datetime.now() - timedelta(hours=hours),
    )

    result = await search_files(query)
    return result.files


async def get_file_content_preview(
    path: Path,
    max_bytes: int = 1024,
) -> Optional[str]:
    """Get a preview of text file content.

    Args:
        path: Path to the file.
        max_bytes: Maximum bytes to read.

    Returns:
        String preview or None for binary files.
    """
    text_extensions = {".txt", ".md", ".json", ".xml", ".csv", ".log", ".py", ".js"}

    if path.suffix.lower() not in text_extensions:
        return None

    try:
        async with aiofiles.open(path, mode="r", encoding="utf-8") as f:
            content = await f.read(max_bytes)
            if len(content) == max_bytes:
                content += "..."
            return content
    except (OSError, UnicodeDecodeError) as e:
        _get_logger().debug(f"Cannot read file preview for {path}: {e}")
        return None
