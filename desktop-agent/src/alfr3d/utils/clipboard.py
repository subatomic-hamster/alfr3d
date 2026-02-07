"""Clipboard utilities for alfr3d desktop agent."""

import asyncio
from dataclasses import dataclass
from datetime import datetime
from typing import TYPE_CHECKING, Any, Callable, Optional

if TYPE_CHECKING:
    from loguru import Logger


def _get_logger() -> "Logger":
    """Get logger instance (lazy import)."""
    from loguru import logger

    return logger


try:
    import pyperclip

    PYPERCLIP_AVAILABLE = True
except ImportError:
    PYPERCLIP_AVAILABLE = False
    _get_logger().warning("pyperclip not available - clipboard functionality disabled")


@dataclass
class ClipboardContent:
    """Content from the clipboard."""

    text: str
    timestamp: datetime
    source: str = "local"

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "text": self.text,
            "timestamp": self.timestamp.isoformat(),
            "source": self.source,
            "length": len(self.text),
        }


class ClipboardManager:
    """Manager for clipboard operations with change detection."""

    def __init__(self) -> None:
        """Initialize the clipboard manager."""
        self._last_content: Optional[str] = None
        self._on_change_callbacks: list[Callable[..., Any]] = []

    def on_change(self, callback: Callable[..., Any]) -> Callable[..., Any]:
        """Register a callback for clipboard changes.

        Args:
            callback: Async function to call when clipboard changes.

        Returns:
            The callback function (for use as decorator).
        """
        self._on_change_callbacks.append(callback)
        return callback

    async def get_content(self) -> Optional[ClipboardContent]:
        """Get current clipboard content.

        Returns:
            ClipboardContent object or None if clipboard is empty/unavailable.
        """
        if not PYPERCLIP_AVAILABLE:
            _get_logger().error("Clipboard access requires pyperclip")
            return None

        try:
            loop = asyncio.get_event_loop()
            text = await loop.run_in_executor(None, pyperclip.paste)

            if text:
                return ClipboardContent(
                    text=text,
                    timestamp=datetime.now(),
                )
            return None

        except Exception as e:
            _get_logger().error(f"Failed to read clipboard: {e}")
            return None

    async def set_content(self, text: str) -> bool:
        """Set clipboard content.

        Args:
            text: Text to copy to clipboard.

        Returns:
            True if successful, False otherwise.
        """
        if not PYPERCLIP_AVAILABLE:
            _get_logger().error("Clipboard access requires pyperclip")
            return False

        try:
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(None, pyperclip.copy, text)
            self._last_content = text
            _get_logger().debug(f"Set clipboard content ({len(text)} chars)")
            return True

        except Exception as e:
            _get_logger().error(f"Failed to set clipboard: {e}")
            return False

    async def watch(self, interval: float = 1.0) -> None:
        """Watch for clipboard changes.

        Args:
            interval: Check interval in seconds.
        """
        if not PYPERCLIP_AVAILABLE:
            _get_logger().error("Clipboard watching requires pyperclip")
            return

        _get_logger().info(f"Starting clipboard watcher (interval: {interval}s)")

        while True:
            try:
                content = await self.get_content()

                if content and content.text != self._last_content:
                    self._last_content = content.text

                    # Notify callbacks
                    for callback in self._on_change_callbacks:
                        try:
                            await callback(content)
                        except Exception as e:
                            _get_logger().error(f"Error in clipboard change callback: {e}")

                await asyncio.sleep(interval)

            except asyncio.CancelledError:
                _get_logger().info("Clipboard watcher stopped")
                break
            except Exception as e:
                _get_logger().error(f"Clipboard watcher error: {e}")
                await asyncio.sleep(interval)


# Singleton instance
_clipboard_manager: Optional[ClipboardManager] = None


def get_clipboard_manager() -> ClipboardManager:
    """Get or create the clipboard manager singleton.

    Returns:
        ClipboardManager instance.
    """
    global _clipboard_manager
    if _clipboard_manager is None:
        _clipboard_manager = ClipboardManager()
    return _clipboard_manager


async def copy_to_clipboard(text: str) -> bool:
    """Copy text to clipboard.

    Args:
        text: Text to copy.

    Returns:
        True if successful.
    """
    return await get_clipboard_manager().set_content(text)


async def paste_from_clipboard() -> Optional[str]:
    """Get text from clipboard.

    Returns:
        Clipboard text or None.
    """
    content = await get_clipboard_manager().get_content()
    return content.text if content else None
