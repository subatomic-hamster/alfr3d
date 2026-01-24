"""System information utilities for alfr3d desktop agent."""

from __future__ import annotations

import platform
import socket
from dataclasses import dataclass
from datetime import datetime
from typing import TYPE_CHECKING, Optional

import psutil

if TYPE_CHECKING:
    from loguru import Logger


def _get_logger() -> "Logger":
    """Get logger instance (lazy import)."""
    from loguru import logger
    return logger


@dataclass
class DiskInfo:
    """Information about a disk/partition."""

    mount_point: str
    device: str
    filesystem: str
    total_bytes: int
    used_bytes: int
    free_bytes: int
    percent_used: float

    def to_dict(self) -> dict:
        """Convert to dictionary for JSON serialization."""
        return {
            "mountPoint": self.mount_point,
            "device": self.device,
            "filesystem": self.filesystem,
            "totalBytes": self.total_bytes,
            "usedBytes": self.used_bytes,
            "freeBytes": self.free_bytes,
            "percentUsed": self.percent_used,
        }


@dataclass
class MemoryInfo:
    """Information about system memory."""

    total_bytes: int
    available_bytes: int
    used_bytes: int
    percent_used: float

    def to_dict(self) -> dict:
        """Convert to dictionary for JSON serialization."""
        return {
            "totalBytes": self.total_bytes,
            "availableBytes": self.available_bytes,
            "usedBytes": self.used_bytes,
            "percentUsed": self.percent_used,
        }


@dataclass
class NetworkInfo:
    """Information about network interfaces."""

    hostname: str
    ip_addresses: list[str]
    mac_addresses: list[str]

    def to_dict(self) -> dict:
        """Convert to dictionary for JSON serialization."""
        return {
            "hostname": self.hostname,
            "ipAddresses": self.ip_addresses,
            "macAddresses": self.mac_addresses,
        }


@dataclass
class SystemInfo:
    """Comprehensive system information."""

    hostname: str
    platform: str
    platform_release: str
    platform_version: str
    architecture: str
    processor: str
    cpu_count: int
    cpu_percent: float
    memory: MemoryInfo
    disks: list[DiskInfo]
    network: NetworkInfo
    boot_time: datetime
    uptime_seconds: float
    python_version: str

    def to_dict(self) -> dict:
        """Convert to dictionary for JSON serialization."""
        return {
            "hostname": self.hostname,
            "platform": self.platform,
            "platformRelease": self.platform_release,
            "platformVersion": self.platform_version,
            "architecture": self.architecture,
            "processor": self.processor,
            "cpuCount": self.cpu_count,
            "cpuPercent": self.cpu_percent,
            "memory": self.memory.to_dict(),
            "disks": [d.to_dict() for d in self.disks],
            "network": self.network.to_dict(),
            "bootTime": self.boot_time.isoformat(),
            "uptimeSeconds": self.uptime_seconds,
            "pythonVersion": self.python_version,
        }


def get_memory_info() -> MemoryInfo:
    """Get current memory usage information.

    Returns:
        MemoryInfo object with memory statistics.
    """
    mem = psutil.virtual_memory()
    return MemoryInfo(
        total_bytes=mem.total,
        available_bytes=mem.available,
        used_bytes=mem.used,
        percent_used=mem.percent,
    )


def get_disk_info() -> list[DiskInfo]:
    """Get information about all disk partitions.

    Returns:
        List of DiskInfo objects for each partition.
    """
    disks = []
    for partition in psutil.disk_partitions(all=False):
        try:
            usage = psutil.disk_usage(partition.mountpoint)
            disks.append(
                DiskInfo(
                    mount_point=partition.mountpoint,
                    device=partition.device,
                    filesystem=partition.fstype,
                    total_bytes=usage.total,
                    used_bytes=usage.used,
                    free_bytes=usage.free,
                    percent_used=usage.percent,
                )
            )
        except (PermissionError, OSError) as e:
            _get_logger().debug(f"Cannot access partition {partition.mountpoint}: {e}")
    return disks


def get_network_info() -> NetworkInfo:
    """Get network interface information.

    Returns:
        NetworkInfo object with network details.
    """
    hostname = socket.gethostname()
    ip_addresses = []
    mac_addresses = []

    for interface, addrs in psutil.net_if_addrs().items():
        for addr in addrs:
            if addr.family == socket.AF_INET:  # IPv4
                ip_addresses.append(addr.address)
            elif addr.family == psutil.AF_LINK:  # MAC address
                if addr.address and addr.address != "00:00:00:00:00:00":
                    mac_addresses.append(addr.address)

    return NetworkInfo(
        hostname=hostname,
        ip_addresses=ip_addresses,
        mac_addresses=mac_addresses,
    )


def get_system_info() -> SystemInfo:
    """Get comprehensive system information.

    Returns:
        SystemInfo object with all system details.
    """
    boot_time = datetime.fromtimestamp(psutil.boot_time())
    uptime = (datetime.now() - boot_time).total_seconds()
    cpu_count = psutil.cpu_count() or 1  # Default to 1 if None

    return SystemInfo(
        hostname=socket.gethostname(),
        platform=platform.system(),
        platform_release=platform.release(),
        platform_version=platform.version(),
        architecture=platform.machine(),
        processor=platform.processor(),
        cpu_count=cpu_count,
        cpu_percent=psutil.cpu_percent(interval=0.1),
        memory=get_memory_info(),
        disks=get_disk_info(),
        network=get_network_info(),
        boot_time=boot_time,
        uptime_seconds=uptime,
        python_version=platform.python_version(),
    )


def get_running_processes(limit: int = 20) -> list[dict]:
    """Get list of running processes.

    Args:
        limit: Maximum number of processes to return.

    Returns:
        List of process dictionaries sorted by CPU usage.
    """
    processes = []
    for proc in psutil.process_iter(["pid", "name", "cpu_percent", "memory_percent"]):
        try:
            info = proc.info
            processes.append(
                {
                    "pid": info["pid"],
                    "name": info["name"],
                    "cpuPercent": info["cpu_percent"],
                    "memoryPercent": info["memory_percent"],
                }
            )
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            pass

    # Sort by CPU usage and limit
    processes.sort(key=lambda p: p["cpuPercent"] or 0, reverse=True)
    return processes[:limit]


def get_battery_info() -> Optional[dict]:
    """Get battery information if available.

    Returns:
        Dictionary with battery info or None if not available.
    """
    battery = psutil.sensors_battery()
    if battery is None:
        return None

    return {
        "percent": battery.percent,
        "plugged": battery.power_plugged,
        "secondsLeft": battery.secsleft if battery.secsleft != -1 else None,
    }
