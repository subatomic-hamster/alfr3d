"""Screenshot and screen capture utilities for alfr3d desktop agent."""

import asyncio
import io
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any, Optional

if TYPE_CHECKING:
    from loguru import Logger


def _get_logger() -> "Logger":
    """Get logger instance (lazy import)."""
    from loguru import logger

    return logger


try:
    from PIL import Image, ImageGrab

    PIL_AVAILABLE = True
except ImportError:
    PIL_AVAILABLE = False
    _get_logger().warning("PIL not available - screenshot functionality disabled")


@dataclass
class Screenshot:
    """Captured screenshot data."""

    image_data: bytes
    width: int
    height: int
    format: str
    timestamp: datetime
    file_path: Optional[Path] = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization (without image data)."""
        return {
            "width": self.width,
            "height": self.height,
            "format": self.format,
            "timestamp": self.timestamp.isoformat(),
            "filePath": str(self.file_path) if self.file_path else None,
            "sizeBytes": len(self.image_data),
        }


async def capture_screenshot(
    region: Optional[tuple[int, int, int, int]] = None,
    format: str = "PNG",
    quality: int = 85,
) -> Optional[Screenshot]:
    """Capture a screenshot of the screen.

    Args:
        region: Optional tuple (left, top, right, bottom) for partial capture.
        format: Image format (PNG, JPEG).
        quality: JPEG quality (1-100), ignored for PNG.

    Returns:
        Screenshot object or None if capture failed.
    """
    if not PIL_AVAILABLE:
        _get_logger().error("Screenshot capture requires PIL (Pillow)")
        return None

    try:
        # Capture in thread pool to avoid blocking
        loop = asyncio.get_event_loop()

        def _capture() -> Any:
            try:
                if region:
                    return ImageGrab.grab(bbox=region)
                return ImageGrab.grab()
            except Exception as e:
                _get_logger().error(f"Failed to capture screenshot: {e}")
                return None

        image = await loop.run_in_executor(None, _capture)

        if image is None:
            return None

        # Convert to bytes
        buffer = io.BytesIO()
        save_kwargs: dict[str, Any] = {"format": format}
        if format.upper() == "JPEG":
            save_kwargs["quality"] = quality

        image.save(buffer, **save_kwargs)
        image_data = buffer.getvalue()

        _get_logger().info(f"Captured screenshot: {image.width}x{image.height} {format}")

        return Screenshot(
            image_data=image_data,
            width=image.width,
            height=image.height,
            format=format,
            timestamp=datetime.now(),
        )

    except Exception as e:
        _get_logger().error(f"Screenshot capture error: {e}")
        return None


async def save_screenshot(
    screenshot: Screenshot,
    path: Optional[Path] = None,
) -> Optional[Path]:
    """Save a screenshot to disk.

    Args:
        screenshot: Screenshot object to save.
        path: Optional path to save to. If None, generates a default path.

    Returns:
        Path where screenshot was saved, or None on failure.
    """
    if path is None:
        # Default to user's pictures directory
        pictures_dir = Path.home() / "Pictures" / "alfr3d_screenshots"
        pictures_dir.mkdir(parents=True, exist_ok=True)
        timestamp = screenshot.timestamp.strftime("%Y%m%d_%H%M%S")
        ext = screenshot.format.lower()
        path = pictures_dir / f"screenshot_{timestamp}.{ext}"

    try:
        import aiofiles

        async with aiofiles.open(path, "wb") as f:
            await f.write(screenshot.image_data)

        _get_logger().info(f"Saved screenshot to {path}")
        return path

    except Exception as e:
        _get_logger().error(f"Failed to save screenshot: {e}")
        return None


async def capture_and_save(
    path: Optional[Path] = None,
    region: Optional[tuple[int, int, int, int]] = None,
    format: str = "PNG",
) -> Optional[Path]:
    """Capture a screenshot and save it to disk.

    Args:
        path: Optional path to save to.
        region: Optional region to capture.
        format: Image format.

    Returns:
        Path where screenshot was saved, or None on failure.
    """
    screenshot = await capture_screenshot(region=region, format=format)
    if screenshot:
        return await save_screenshot(screenshot, path)
    return None


def get_screen_info() -> list[dict[str, Any]]:
    """Get information about connected screens/monitors.

    Returns:
        List of dictionaries with screen information.
    """
    screens: list[dict[str, Any]] = []

    try:
        # Try to get multi-monitor info (platform-specific)
        if PIL_AVAILABLE:
            # PIL can only capture the primary screen dimensions via grab
            img = ImageGrab.grab()
            screens.append(
                {
                    "index": 0,
                    "width": img.width,
                    "height": img.height,
                    "primary": True,
                }
            )
            img.close()
    except Exception as e:
        _get_logger().debug(f"Could not get screen info: {e}")

    return screens
