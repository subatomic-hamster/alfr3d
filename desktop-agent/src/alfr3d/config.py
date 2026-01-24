"""Configuration management for alfr3d desktop agent."""

from pathlib import Path
from typing import Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # Vultr Server Configuration
    vultr_server_url: str = Field(
        default="http://localhost:3000",
        description="URL of the Vultr WebSocket server",
    )
    vultr_api_key: Optional[str] = Field(
        default=None,
        description="API key for Vultr server authentication",
    )

    # API Keys
    gemini_api_key: Optional[str] = Field(
        default=None,
        description="Google Gemini API key for AI features",
    )

    # User Configuration
    user_id: Optional[str] = Field(
        default=None,
        description="Unique user identifier",
    )
    user_name: Optional[str] = Field(
        default=None,
        description="Display name for the user",
    )
    computer_name: Optional[str] = Field(
        default=None,
        description="Name of this computer",
    )

    # Search Configuration
    search_paths: Optional[str] = Field(
        default=None,
        description="Comma-separated list of paths to search",
    )
    priority_extensions: Optional[str] = Field(
        default=None,
        description="Comma-separated list of priority file extensions",
    )

    # Logging
    log_level: str = Field(default="INFO", description="Logging level")
    log_file: Optional[str] = Field(
        default="alfr3d.log",
        description="Log file path",
    )

    # Feature Flags
    enable_clipboard_sync: bool = Field(
        default=False,
        description="Enable clipboard synchronization",
    )
    enable_screenshot: bool = Field(
        default=True,
        description="Enable screenshot capability",
    )
    enable_file_watcher: bool = Field(
        default=True,
        description="Enable file system watching",
    )

    def get_search_paths(self) -> list[Path]:
        """Get list of paths to search for files.

        Returns:
            List of Path objects for directories to search.
        """
        if self.search_paths:
            return [Path(p.strip()) for p in self.search_paths.split(",")]
        # Default to user's home directory
        return [Path.home()]

    def get_priority_extensions(self) -> list[str]:
        """Get list of priority file extensions.

        Returns:
            List of file extensions (with leading dot).
        """
        if self.priority_extensions:
            exts = [e.strip() for e in self.priority_extensions.split(",")]
            # Ensure extensions start with a dot
            return [e if e.startswith(".") else f".{e}" for e in exts]
        # Default extensions for common media/document types
        return [
            ".mp4",
            ".mov",
            ".avi",
            ".mkv",
            ".png",
            ".jpg",
            ".jpeg",
            ".pdf",
            ".docx",
            ".xlsx",
        ]


# Global settings instance
settings = Settings()
