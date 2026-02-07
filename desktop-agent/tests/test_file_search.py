"""Tests for file search utilities."""

import tempfile
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from alfr3d.utils.file_search import (
    FileInfo,
    SearchQuery,
    get_file_info,
    search_files,
)


@pytest.fixture
def temp_dir():
    """Create a temporary directory with test files."""
    with tempfile.TemporaryDirectory() as tmpdir:
        tmppath = Path(tmpdir)

        # Create test files
        (tmppath / "test.txt").write_text("Hello World")
        (tmppath / "document.pdf").write_bytes(b"PDF content")
        (tmppath / "video.mp4").write_bytes(b"Video content")
        (tmppath / "photo.jpg").write_bytes(b"Image content")

        # Create subdirectory with files
        subdir = tmppath / "subdir"
        subdir.mkdir()
        (subdir / "nested.txt").write_text("Nested file")

        yield tmppath


class TestGetFileInfo:
    """Tests for get_file_info function."""

    def test_returns_file_info_for_existing_file(self, temp_dir):
        """Should return FileInfo for an existing file."""
        test_file = temp_dir / "test.txt"
        info = get_file_info(test_file)

        assert info is not None
        assert info.name == "test.txt"
        assert info.extension == ".txt"
        assert info.size > 0
        assert info.is_directory is False

    def test_returns_none_for_nonexistent_file(self, temp_dir):
        """Should return None for a non-existent file."""
        info = get_file_info(temp_dir / "nonexistent.txt")
        assert info is None

    def test_to_dict_serialization(self, temp_dir):
        """Should serialize FileInfo to dict correctly."""
        test_file = temp_dir / "test.txt"
        info = get_file_info(test_file)
        data = info.to_dict()

        assert "path" in data
        assert "name" in data
        assert data["name"] == "test.txt"
        assert "createdAt" in data
        assert "modifiedAt" in data


class TestSearchFiles:
    """Tests for search_files function."""

    @pytest.mark.asyncio
    async def test_search_by_name(self, temp_dir):
        """Should find files by name."""
        query = SearchQuery(
            query="test",
            paths=[temp_dir],
            max_results=10,
        )
        result = await search_files(query)

        assert result.total_found >= 1
        assert any(f.name == "test.txt" for f in result.files)

    @pytest.mark.asyncio
    async def test_search_by_extension(self, temp_dir):
        """Should filter files by extension."""
        query = SearchQuery(
            query="",
            extensions=[".txt"],
            paths=[temp_dir],
            max_results=10,
        )
        result = await search_files(query)

        # Should find test.txt and nested.txt
        assert all(f.extension == ".txt" for f in result.files)

    @pytest.mark.asyncio
    async def test_search_respects_max_results(self, temp_dir):
        """Should respect max_results limit."""
        query = SearchQuery(
            query="",
            paths=[temp_dir],
            max_results=2,
        )
        result = await search_files(query)

        assert len(result.files) <= 2

    @pytest.mark.asyncio
    async def test_search_returns_timing(self, temp_dir):
        """Should return search timing information."""
        query = SearchQuery(
            query="test",
            paths=[temp_dir],
        )
        result = await search_files(query)

        assert result.search_time_ms >= 0


class TestSearchQuery:
    """Tests for SearchQuery dataclass."""

    def test_default_values(self):
        """Should have sensible default values."""
        query = SearchQuery(query="test")

        assert query.max_results == 50
        assert query.include_hidden is False
        assert query.extensions == []

    def test_custom_values(self):
        """Should accept custom values."""
        query = SearchQuery(
            query="test",
            extensions=[".mp4", ".mov"],
            max_results=100,
            include_hidden=True,
        )

        assert query.max_results == 100
        assert query.include_hidden is True
        assert ".mp4" in query.extensions
