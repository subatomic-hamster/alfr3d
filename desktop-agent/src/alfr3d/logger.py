"""Logging configuration for alfr3d desktop agent."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from loguru import Logger


def setup_logging() -> "Logger":
    """Configure loguru logger based on settings.
    
    Returns:
        Configured logger instance.
    """
    from loguru import logger

    from .config import settings

    # Remove default handler
    logger.remove()

    # Console handler with color
    logger.add(
        sys.stderr,
        format=(
            "<green>{time:YYYY-MM-DD HH:mm:ss}</green> | "
            "<level>{level: <8}</level> | "
            "<cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan> | "
            "<level>{message}</level>"
        ),
        level=settings.log_level.upper(),
        colorize=True,
    )

    # File handler if configured
    if settings.log_file:
        log_path = Path(settings.log_file)
        logger.add(
            log_path,
            format="{time:YYYY-MM-DD HH:mm:ss} | {level: <8} | {name}:{function}:{line} | {message}",
            level=settings.log_level.upper(),
            rotation="10 MB",
            retention="7 days",
            compression="zip",
        )

    logger.info(f"Logging initialized at {settings.log_level} level")
    return logger


def get_logger() -> "Logger":
    """Get the loguru logger instance.
    
    Returns:
        Logger instance.
    """
    from loguru import logger
    return logger


__all__ = ["setup_logging", "get_logger"]
