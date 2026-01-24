"""Tests for system info utilities."""

import pytest

from alfr3d.utils.system_info import (
    get_battery_info,
    get_disk_info,
    get_memory_info,
    get_network_info,
    get_running_processes,
    get_system_info,
)


class TestGetSystemInfo:
    """Tests for get_system_info function."""

    def test_returns_system_info(self):
        """Should return SystemInfo with all fields populated."""
        info = get_system_info()

        assert info.hostname is not None
        assert info.platform is not None
        assert info.cpu_count > 0
        assert info.python_version is not None

    def test_to_dict_serialization(self):
        """Should serialize to dict correctly."""
        info = get_system_info()
        data = info.to_dict()

        assert "hostname" in data
        assert "platform" in data
        assert "cpuCount" in data
        assert "memory" in data
        assert "disks" in data


class TestGetMemoryInfo:
    """Tests for get_memory_info function."""

    def test_returns_memory_info(self):
        """Should return valid memory information."""
        info = get_memory_info()

        assert info.total_bytes > 0
        assert info.available_bytes > 0
        assert 0 <= info.percent_used <= 100


class TestGetDiskInfo:
    """Tests for get_disk_info function."""

    def test_returns_disk_list(self):
        """Should return list of disk info."""
        disks = get_disk_info()

        assert isinstance(disks, list)
        assert len(disks) > 0

    def test_disk_has_required_fields(self):
        """Should have all required fields."""
        disks = get_disk_info()
        disk = disks[0]

        assert disk.mount_point is not None
        assert disk.total_bytes > 0


class TestGetNetworkInfo:
    """Tests for get_network_info function."""

    def test_returns_network_info(self):
        """Should return network information."""
        info = get_network_info()

        assert info.hostname is not None
        assert isinstance(info.ip_addresses, list)


class TestGetRunningProcesses:
    """Tests for get_running_processes function."""

    def test_returns_process_list(self):
        """Should return list of processes."""
        processes = get_running_processes(limit=10)

        assert isinstance(processes, list)
        assert len(processes) <= 10

    def test_process_has_required_fields(self):
        """Should have required fields."""
        processes = get_running_processes(limit=1)
        if processes:
            proc = processes[0]
            assert "pid" in proc
            assert "name" in proc


class TestGetBatteryInfo:
    """Tests for get_battery_info function."""

    def test_returns_battery_or_none(self):
        """Should return battery info or None on desktops."""
        info = get_battery_info()

        # May be None on desktop systems
        if info is not None:
            assert "percent" in info
            assert "plugged" in info
