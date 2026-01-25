"""Vultr WebSocket client for communicating with the server."""

from __future__ import annotations

import asyncio
import uuid
from typing import TYPE_CHECKING, Any, Callable, Coroutine, Optional

import socketio

from ..config import settings

if TYPE_CHECKING:
    from loguru import Logger

# Type alias for event handlers
EventHandler = Callable[..., Coroutine[Any, Any, Any]]


def _get_logger() -> "Logger":
    """Get logger instance (lazy import to avoid circular imports)."""
    from loguru import logger

    return logger


class VultrClient:
    """Socket.IO client for connecting to the Vultr server.

    This client manages the WebSocket connection to the Vultr server,
    handles reconnection, and dispatches events to registered handlers.
    """

    def __init__(self, server_url: Optional[str] = None) -> None:
        """Initialize the Vultr client.

        Args:
            server_url: URL of the Vultr server. Defaults to settings value.
        """
        self.server_url = server_url or settings.vultr_server_url
        self._sio = socketio.AsyncClient(
            reconnection=True,
            reconnection_attempts=0,  # Infinite retries
            reconnection_delay=1,
            reconnection_delay_max=30,
            logger=False,
            engineio_logger=False,
        )
        self._handlers: dict[str, list[EventHandler]] = {}
        self._connected = False
        self._setup_internal_handlers()

    def _setup_internal_handlers(self) -> None:
        """Set up internal Socket.IO event handlers."""
        logger = _get_logger()

        @self._sio.event
        async def connect() -> None:
            self._connected = True
            _get_logger().info(f"Connected to Vultr server at {self.server_url}")
            await self._register_agent()

        @self._sio.event
        async def disconnect() -> None:
            self._connected = False
            _get_logger().warning("Disconnected from Vultr server")

        @self._sio.event
        async def connect_error(data: Any) -> None:
            _get_logger().error(f"Connection error: {data}")

    async def _register_agent(self) -> None:
        """Register this agent with the server after connecting."""
        # Generate a unique agent ID based on computer name and user
        agent_id = f"{settings.effective_computer_name}_{settings.user_id}"

        registration_data = {
            "agentId": agent_id,
            "userId": settings.user_id,
            "computerName": settings.effective_computer_name,
            "userName": settings.user_name,
            "capabilities": self._get_capabilities(),
        }
        await self.emit("register_agent", registration_data)
        _get_logger().info(f"Registered agent: {registration_data['computerName']}")

    def _get_capabilities(self) -> list[str]:
        """Get list of enabled capabilities.

        Returns:
            List of capability strings.
        """
        capabilities = ["file_search", "file_transfer", "system_info"]
        if settings.enable_screenshot:
            capabilities.append("screenshot")
        if settings.enable_clipboard_sync:
            capabilities.append("clipboard")
        if settings.enable_file_watcher:
            capabilities.append("file_watcher")
        return capabilities

    def on(self, event: str) -> Callable[[EventHandler], EventHandler]:
        """Decorator to register an event handler.

        Args:
            event: Name of the event to handle.

        Returns:
            Decorator function.

        Example:
            @client.on("search_files")
            async def handle_search(data):
                # Handle search request
                pass
        """

        def decorator(handler: EventHandler) -> EventHandler:
            self.register_handler(event, handler)
            return handler

        return decorator

    def register_handler(self, event: str, handler: EventHandler) -> None:
        """Register an event handler for a specific event.

        Args:
            event: Name of the event.
            handler: Async function to handle the event.
        """
        if event not in self._handlers:
            self._handlers[event] = []

            # Create Socket.IO handler that dispatches to all registered handlers
            @self._sio.on(event)
            async def dispatch(*args: Any, **kwargs: Any) -> None:
                for h in self._handlers[event]:
                    try:
                        await h(*args, **kwargs)
                    except Exception as e:
                        _get_logger().error(f"Error in handler for {event}: {e}")

        self._handlers[event].append(handler)
        _get_logger().debug(f"Registered handler for event: {event}")

    async def connect(self, max_retries: int = 5, retry_delay: float = 2.0) -> None:
        """Connect to the Vultr server with retry logic.

        Args:
            max_retries: Maximum number of connection attempts.
            retry_delay: Delay between retries in seconds.
        """
        logger = _get_logger()
        if self._connected:
            logger.warning("Already connected to server")
            return

        last_error: Optional[Exception] = None

        for attempt in range(1, max_retries + 1):
            logger.info(
                f"Connecting to Vultr server at {self.server_url}... (attempt {attempt}/{max_retries})"
            )
            try:
                await self._sio.connect(
                    self.server_url,
                    transports=["websocket", "polling"],
                    auth={"type": "desktop"},
                    wait_timeout=10,
                    headers={"ngrok-skip-browser-warning": "true"},
                )
                return  # Success
            except Exception as e:
                last_error = e
                error_msg = str(e)

                # Provide helpful error messages
                if "Connection refused" in error_msg or "Connection error" in error_msg:
                    logger.warning(
                        f"Server not reachable at {self.server_url}. Is the server running?"
                    )
                elif "timeout" in error_msg.lower():
                    logger.warning(
                        f"Connection timed out. Server may be slow to respond."
                    )
                else:
                    logger.warning(f"Connection attempt {attempt} failed: {e}")

                if attempt < max_retries:
                    logger.info(f"Retrying in {retry_delay} seconds...")
                    await asyncio.sleep(retry_delay)

        # All retries exhausted
        logger.error(f"Failed to connect to server after {max_retries} attempts")
        raise last_error or Exception("Connection failed")

    async def disconnect(self) -> None:
        """Disconnect from the Vultr server."""
        if self._sio.connected:
            await self._sio.disconnect()
            self._connected = False
            _get_logger().info("Disconnected from Vultr server")
        # Ensure cleanup even if not connected
        elif hasattr(self._sio, "eio") and self._sio.eio:
            await self._sio.disconnect()
            self._connected = False

    async def emit(self, event: str, data: Any = None) -> None:
        """Emit an event to the server.

        Args:
            event: Name of the event.
            data: Data to send with the event.
        """
        if not self._connected:
            _get_logger().warning(f"Cannot emit {event}: not connected")
            return

        await self._sio.emit(event, data)
        _get_logger().debug(f"Emitted event: {event}")

    async def wait(self) -> None:
        """Wait for the connection to close."""
        await self._sio.wait()

    @property
    def connected(self) -> bool:
        """Check if connected to the server."""
        return self._connected


# Singleton instance
_client: Optional[VultrClient] = None


def get_client() -> VultrClient:
    """Get or create the Vultr client singleton.

    Returns:
        The VultrClient instance.
    """
    global _client
    if _client is None:
        _client = VultrClient()
    return _client


async def connect_to_server() -> VultrClient:
    """Connect to the Vultr server and return the client.

    Returns:
        Connected VultrClient instance.
    """
    client = get_client()
    await client.connect()
    return client
