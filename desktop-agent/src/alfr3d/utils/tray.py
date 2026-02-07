"""System tray interface for alfr3d desktop agent.

This module provides a system tray icon with status indicators and quick actions.
Note: This is a stub implementation. Full implementation requires platform-specific
GUI libraries like pystray.
"""

from dataclasses import dataclass
from enum import Enum
from typing import TYPE_CHECKING, Callable, Optional

if TYPE_CHECKING:
    from loguru import Logger


def _get_logger() -> "Logger":
    """Get logger instance (lazy import)."""
    from loguru import logger

    return logger


class TrayStatus(Enum):
    """Status indicators for the tray icon."""

    DISCONNECTED = "disconnected"
    CONNECTING = "connecting"
    CONNECTED = "connected"
    ERROR = "error"


@dataclass
class MenuItem:
    """Menu item for the tray context menu."""

    label: str
    callback: Optional[Callable[[], None]] = None
    enabled: bool = True
    checked: bool = False
    separator: bool = False


class SystemTray:
    """System tray interface for the desktop agent.

    This is a stub implementation that provides the interface without
    actual GUI functionality. To enable the system tray:

    1. Install pystray: pip install pystray
    2. Replace this implementation with pystray-based code

    Example with pystray:
        from pystray import Icon, MenuItem, Menu
        from PIL import Image

        icon = Icon("alfr3d", image, menu=Menu(...))
        icon.run()
    """

    def __init__(self) -> None:
        """Initialize the system tray."""
        self._status = TrayStatus.DISCONNECTED
        self._tooltip = "alfr3d Desktop Agent"
        self._menu_items: list[MenuItem] = []
        self._running = False

    @property
    def status(self) -> TrayStatus:
        """Get current status."""
        return self._status

    @status.setter
    def status(self, value: TrayStatus) -> None:
        """Set status and update icon."""
        self._status = value
        _get_logger().debug(f"Tray status changed to: {value.value}")
        self._update_icon()

    @property
    def tooltip(self) -> str:
        """Get current tooltip."""
        return self._tooltip

    @tooltip.setter
    def tooltip(self, value: str) -> None:
        """Set tooltip text."""
        self._tooltip = value
        _get_logger().debug(f"Tray tooltip changed to: {value}")

    def add_menu_item(
        self,
        label: str,
        callback: Optional[Callable[[], None]] = None,
        enabled: bool = True,
    ) -> None:
        """Add a menu item to the context menu.

        Args:
            label: Display text for the menu item.
            callback: Function to call when clicked.
            enabled: Whether the item is clickable.
        """
        self._menu_items.append(
            MenuItem(label=label, callback=callback, enabled=enabled)
        )

    def add_separator(self) -> None:
        """Add a separator line to the menu."""
        self._menu_items.append(MenuItem(label="", separator=True))

    def _update_icon(self) -> None:
        """Update the tray icon based on status.

        Stub: In a real implementation, this would change the icon image.
        """
        icon_map = {
            TrayStatus.DISCONNECTED: "icon_gray",
            TrayStatus.CONNECTING: "icon_yellow",
            TrayStatus.CONNECTED: "icon_green",
            TrayStatus.ERROR: "icon_red",
        }
        _get_logger().debug(f"Would update icon to: {icon_map.get(self._status)}")

    def show_notification(
        self,
        title: str,
        message: str,
        timeout: int = 5,
    ) -> None:
        """Show a notification balloon.

        Args:
            title: Notification title.
            message: Notification message.
            timeout: Display duration in seconds.
        """
        _get_logger().info(f"Notification: {title} - {message}")
        # Stub: In a real implementation, this would show a system notification

    def run(self) -> None:
        """Run the system tray (blocking).

        Stub: This is a no-op in the stub implementation.
        """
        _get_logger().info("System tray would start here (stub implementation)")
        self._running = True

    def stop(self) -> None:
        """Stop the system tray."""
        _get_logger().info("System tray stopping")
        self._running = False


# Singleton instance
_tray: Optional[SystemTray] = None


def get_system_tray() -> SystemTray:
    """Get or create the system tray singleton.

    Returns:
        SystemTray instance.
    """
    global _tray
    if _tray is None:
        _tray = SystemTray()
    return _tray


def setup_default_menu(
    on_open_dashboard: Optional[Callable[[], None]] = None,
    on_quit: Optional[Callable[[], None]] = None,
) -> None:
    """Set up the default tray menu items.

    Args:
        on_open_dashboard: Callback for "Open Dashboard" action.
        on_quit: Callback for "Quit" action.
    """
    tray = get_system_tray()

    tray.add_menu_item("alfr3d Desktop Agent", enabled=False)
    tray.add_separator()
    tray.add_menu_item("Open Dashboard", on_open_dashboard)
    tray.add_menu_item("Status: Disconnected", enabled=False)
    tray.add_separator()
    tray.add_menu_item("Quit", on_quit)

    _get_logger().info("Default tray menu configured")
