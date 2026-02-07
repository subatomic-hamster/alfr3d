"""File transfer utilities for alfr3d desktop agent."""

from __future__ import annotations

import asyncio
import hashlib
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any, AsyncIterator, Callable, Optional

import aiofiles
import aiohttp

from ..config import settings

if TYPE_CHECKING:
    from loguru import Logger


def _get_logger() -> "Logger":
    """Get logger instance (lazy import)."""
    from loguru import logger

    return logger


@dataclass
class TransferProgress:
    """Progress information for a file transfer."""

    file_path: Path
    total_bytes: int
    transferred_bytes: int
    percentage: float
    speed_bytes_per_sec: float
    eta_seconds: Optional[float]

    def to_dict(self) -> dict:
        """Convert to dictionary for JSON serialization."""
        return {
            "filePath": str(self.file_path),
            "totalBytes": self.total_bytes,
            "transferredBytes": self.transferred_bytes,
            "percentage": self.percentage,
            "speedBytesPerSec": self.speed_bytes_per_sec,
            "etaSeconds": self.eta_seconds,
        }


@dataclass
class TransferResult:
    """Result of a file transfer operation."""

    success: bool
    file_path: Path
    file_size: int
    checksum: str
    transfer_time_seconds: float
    share_url: Optional[str] = None
    error: Optional[str] = None

    def to_dict(self) -> dict:
        """Convert to dictionary for JSON serialization."""
        return {
            "success": self.success,
            "filePath": str(self.file_path),
            "fileSize": self.file_size,
            "checksum": self.checksum,
            "transferTimeSeconds": self.transfer_time_seconds,
            "shareUrl": self.share_url,
            "error": self.error,
        }


async def calculate_checksum(path: Path, algorithm: str = "sha256") -> str:
    """Calculate file checksum.

    Args:
        path: Path to the file.
        algorithm: Hash algorithm to use (md5, sha1, sha256).

    Returns:
        Hexadecimal checksum string.
    """
    hash_obj = hashlib.new(algorithm)
    chunk_size = 8192

    async with aiofiles.open(path, "rb") as f:
        while chunk := await f.read(chunk_size):
            hash_obj.update(chunk)

    return hash_obj.hexdigest()


async def read_file_chunks(
    path: Path,
    chunk_size: int = 65536,
) -> AsyncIterator[bytes]:
    """Read file in chunks for streaming upload.

    Args:
        path: Path to the file.
        chunk_size: Size of each chunk in bytes.

    Yields:
        File data chunks.
    """
    async with aiofiles.open(path, "rb") as f:
        while chunk := await f.read(chunk_size):
            yield chunk


async def upload_file(
    path: Path,
    upload_url: Optional[str] = None,
    on_progress: Optional[Callable[[TransferProgress], Any]] = None,
) -> TransferResult:
    """Upload a file to the Vultr server.

    Args:
        path: Path to the file to upload.
        upload_url: URL to upload to. Defaults to Vultr server.
        on_progress: Optional callback for progress updates.

    Returns:
        TransferResult with upload details.
    """
    import time

    logger = _get_logger()

    if not path.exists():
        return TransferResult(
            success=False,
            file_path=path,
            file_size=0,
            checksum="",
            transfer_time_seconds=0,
            error=f"File not found: {path}",
        )

    start_time = time.time()
    file_size = path.stat().st_size
    checksum = await calculate_checksum(path)

    # Construct upload URL
    base_url = upload_url or f"{settings.vultr_server_url}/upload"

    try:
        async with aiohttp.ClientSession() as session:
        async with aiohttp.ClientSession(
            headers={"ngrok-skip-browser-warning": "true"}
        ) as session:
            # Prepare multipart form data
            data = aiohttp.FormData()
            data.add_field(
                "file",
                open(path, "rb"),
                filename=path.name,
                content_type="application/octet-stream",
            )
            data.add_field("userId", settings.user_id or "")
            data.add_field("checksum", checksum)

            async with session.post(base_url, data=data) as response:
                if response.status == 200:
                    result = await response.json()
                    transfer_time = time.time() - start_time

                    logger.info(
                        f"Uploaded {path.name} ({file_size} bytes) "
                        f"in {transfer_time:.1f}s"
                    )

                    return TransferResult(
                        success=True,
                        file_path=path,
                        file_size=file_size,
                        checksum=checksum,
                        transfer_time_seconds=transfer_time,
                        share_url=result.get("shareUrl"),
                    )
                else:
                    error_text = await response.text()
                    logger.error(f"Upload failed: {response.status} - {error_text}")
                    return TransferResult(
                        success=False,
                        file_path=path,
                        file_size=file_size,
                        checksum=checksum,
                        transfer_time_seconds=time.time() - start_time,
                        error=f"Upload failed: {response.status}",
                    )

    except aiohttp.ClientError as e:
        logger.error(f"Upload error: {e}")
        return TransferResult(
            success=False,
            file_path=path,
            file_size=file_size,
            checksum=checksum,
            transfer_time_seconds=time.time() - start_time,
            error=str(e),
        )


async def download_file(
    url: str,
    destination: Path,
    on_progress: Optional[Callable[[TransferProgress], Any]] = None,
) -> TransferResult:
    """Download a file from a URL.

    Args:
        url: URL to download from.
        destination: Path to save the file.
        on_progress: Optional callback for progress updates.

    Returns:
        TransferResult with download details.
    """
    import time

    logger = _get_logger()
    start_time = time.time()

    try:
        async with aiohttp.ClientSession() as session:
        async with aiohttp.ClientSession(
            headers={"ngrok-skip-browser-warning": "true"}
        ) as session:
            async with session.get(url) as response:
                if response.status != 200:
                    return TransferResult(
                        success=False,
                        file_path=destination,
                        file_size=0,
                        checksum="",
                        transfer_time_seconds=time.time() - start_time,
                        error=f"Download failed: {response.status}",
                    )

                total_size = int(response.headers.get("Content-Length", 0))
                transferred = 0

                # Ensure parent directory exists
                destination.parent.mkdir(parents=True, exist_ok=True)

                async with aiofiles.open(destination, "wb") as f:
                    async for chunk in response.content.iter_chunked(65536):
                        await f.write(chunk)
                        transferred += len(chunk)

                        if on_progress and total_size > 0:
                            progress = TransferProgress(
                                file_path=destination,
                                total_bytes=total_size,
                                transferred_bytes=transferred,
                                percentage=(transferred / total_size) * 100,
                                speed_bytes_per_sec=transferred
                                / (time.time() - start_time),
                                eta_seconds=(total_size - transferred)
                                / (transferred / (time.time() - start_time))
                                if transferred > 0
                                else None,
                            )
                            on_progress(progress)

                checksum = await calculate_checksum(destination)
                transfer_time = time.time() - start_time

                logger.info(
                    f"Downloaded {destination.name} ({transferred} bytes) "
                    f"in {transfer_time:.1f}s"
                )

                return TransferResult(
                    success=True,
                    file_path=destination,
                    file_size=transferred,
                    checksum=checksum,
                    transfer_time_seconds=transfer_time,
                )

    except aiohttp.ClientError as e:
        logger.error(f"Download error: {e}")
        return TransferResult(
            success=False,
            file_path=destination,
            file_size=0,
            checksum="",
            transfer_time_seconds=time.time() - start_time,
            error=str(e),
        )


async def copy_file(source: Path, destination: Path) -> TransferResult:
    """Copy a file to a new location.

    Args:
        source: Source file path.
        destination: Destination file path.

    Returns:
        TransferResult with copy details.
    """
    import shutil
    import time

    logger = _get_logger()
    start_time = time.time()

    if not source.exists():
        return TransferResult(
            success=False,
            file_path=source,
            file_size=0,
            checksum="",
            transfer_time_seconds=0,
            error=f"Source file not found: {source}",
        )

    try:
        # Ensure parent directory exists
        destination.parent.mkdir(parents=True, exist_ok=True)

        # Use thread pool for blocking copy operation
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, shutil.copy2, source, destination)

        file_size = destination.stat().st_size
        checksum = await calculate_checksum(destination)
        transfer_time = time.time() - start_time

        logger.info(f"Copied {source.name} to {destination} in {transfer_time:.1f}s")

        return TransferResult(
            success=True,
            file_path=destination,
            file_size=file_size,
            checksum=checksum,
            transfer_time_seconds=transfer_time,
        )

    except (OSError, shutil.Error) as e:
        logger.error(f"Copy error: {e}")
        return TransferResult(
            success=False,
            file_path=source,
            file_size=0,
            checksum="",
            transfer_time_seconds=time.time() - start_time,
            error=str(e),
        )
