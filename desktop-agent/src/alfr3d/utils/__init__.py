"""Utilities package for alfr3d desktop agent."""

from .clipboard import (
    ClipboardContent,
    ClipboardManager,
    copy_to_clipboard,
    get_clipboard_manager,
    paste_from_clipboard,
)
from .file_search import (
    FileInfo,
    SearchQuery,
    SearchResult,
    find_recent_files,
    get_file_content_preview,
    get_file_info,
    search_by_extension,
    search_files,
)
from .file_transfer import (
    TransferProgress,
    TransferResult,
    calculate_checksum,
    copy_file,
    download_file,
    upload_file,
)
from .screenshot import (
    Screenshot,
    capture_and_save,
    capture_screenshot,
    get_screen_info,
    save_screenshot,
)
from .system_info import (
    DiskInfo,
    MemoryInfo,
    NetworkInfo,
    SystemInfo,
    get_battery_info,
    get_disk_info,
    get_memory_info,
    get_network_info,
    get_running_processes,
    get_system_info,
)
from .tray import (
    MenuItem,
    SystemTray,
    TrayStatus,
    get_system_tray,
    setup_default_menu,
)

__all__ = [
    # File search
    "FileInfo",
    "SearchQuery",
    "SearchResult",
    "search_files",
    "search_by_extension",
    "find_recent_files",
    "get_file_info",
    "get_file_content_preview",
    # File transfer
    "TransferProgress",
    "TransferResult",
    "upload_file",
    "download_file",
    "copy_file",
    "calculate_checksum",
    # System info
    "SystemInfo",
    "MemoryInfo",
    "DiskInfo",
    "NetworkInfo",
    "get_system_info",
    "get_memory_info",
    "get_disk_info",
    "get_network_info",
    "get_running_processes",
    "get_battery_info",
    # Screenshot
    "Screenshot",
    "capture_screenshot",
    "save_screenshot",
    "capture_and_save",
    "get_screen_info",
    # Clipboard
    "ClipboardContent",
    "ClipboardManager",
    "get_clipboard_manager",
    "copy_to_clipboard",
    "paste_from_clipboard",
    # System tray
    "SystemTray",
    "TrayStatus",
    "MenuItem",
    "get_system_tray",
    "setup_default_menu",
]
