"""Event handlers for Vultr server socket events."""

from datetime import datetime, timedelta
from pathlib import Path
from typing import TYPE_CHECKING, Any, Optional

if TYPE_CHECKING:
    from loguru import Logger


def _get_logger() -> "Logger":
    """Get logger instance (lazy import)."""
    from loguru import logger

    return logger


from ..services.vultr_client import get_client
from ..services.face_recognition import FaceRecognitionService
from ..utils import (
    SearchQuery,
    capture_screenshot,
    copy_to_clipboard,
    get_system_info,
    paste_from_clipboard,
    save_screenshot,
    search_files,
    upload_file,
)

# Initialize face recognition service (lazy loaded)
face_service = None


def get_face_service():
    global face_service
    if face_service is None:
        face_service = FaceRecognitionService()
    return face_service


def register_handlers() -> None:
    """Register all event handlers with the Vultr client."""
    client = get_client()

    @client.on("verify_face")
    async def handle_verify_face(data: dict[str, Any]) -> None:
        """Handle face verification request."""
        request_id = data.get("requestId", "")
        client_request_id = data.get("clientRequestId", "")
        image_data = data.get("image", "")

        _get_logger().info(f"verify_face received: requestId={request_id}, clientRequestId={client_request_id}, image_len={len(image_data) if image_data else 0}")

        try:
            service = get_face_service()
            _get_logger().info(f"Face service has {len(service.known_faces)} known identities")
            results = service.recognize(image_data)
            _get_logger().info(f"Recognition results: {results}")

            # Find the best match
            match = None
            if results:
                # Sort by confidence
                results.sort(key=lambda x: x["confidence"], reverse=True)
                match = results[0]

            await client.emit(
                "face_verified",
                {
                    "requestId": request_id,
                    "clientRequestId": client_request_id,
                    "success": True,
                    "match": match,  # {name, confidence, bbox}
                    "all_matches": results,
                },
            )
        except Exception as e:
            _get_logger().error(f"Error verifying face: {e}")
            await client.emit(
                "face_verified",
                {
                    "requestId": request_id,
                    "clientRequestId": client_request_id,
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("register_face")
    async def handle_register_face(data: dict[str, Any]) -> None:
        """Handle face registration request."""
        request_id = data.get("requestId", "")
        image_data = data.get("image", "")
        name = data.get("name", "")

        try:
            service = get_face_service()
            success = service.register_face(name, image_data)

            await client.emit(
                "face_registered",
                {
                    "requestId": request_id,
                    "success": success,
                    "name": name,
                },
            )
        except Exception as e:
            _get_logger().error(f"Error registering face: {e}")
            await client.emit(
                "face_registered",
                {
                    "requestId": request_id,
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("search_request")
    async def handle_search_request(data: dict[str, Any]) -> None:
        """Handle file search requests from the server.

        Expected data:
            requestId: str - Request ID for routing response back
            query: str - Search query
            extensions: list[str] - Optional file extensions
            timeRange: str - Optional time range (today, yesterday, week, month)
            maxResults: int - Optional max results
        """
        _get_logger().info(f"Received search_request: {data}")
        request_id = data.get("requestId", "")

        try:
            # Parse time range
            modified_after: Optional[datetime] = None
            time_range = data.get("timeRange", "").lower()

            if time_range == "today":
                modified_after = datetime.now().replace(
                    hour=0, minute=0, second=0, microsecond=0
                )
            elif time_range == "yesterday":
                modified_after = datetime.now().replace(
                    hour=0, minute=0, second=0, microsecond=0
                ) - timedelta(days=1)
            elif time_range == "week":
                modified_after = datetime.now() - timedelta(days=7)
            elif time_range == "month":
                modified_after = datetime.now() - timedelta(days=30)

            # Build search query
            query = SearchQuery(
                query=data.get("query", ""),
                extensions=data.get("extensions", []),
                max_results=data.get("maxResults", 50),
                modified_after=modified_after,
            )

            # Execute search
            result = await search_files(query)

            # Send results back with requestId
            await client.emit(
                "search_results",
                {
                    "requestId": request_id,
                    "success": True,
                    "files": [f.to_dict() for f in result.files],
                    "totalFound": result.total_found,
                    "searchTimeMs": result.search_time_ms,
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling search_request: {e}")
            await client.emit(
                "search_results",
                {
                    "requestId": request_id,
                    "success": False,
                    "error": str(e),
                    "files": [],
                    "totalFound": 0,
                    "searchTimeMs": 0,
                },
            )

    # Keep old handler for backward compatibility (direct client requests)
    @client.on("search_files")
    async def handle_search_files(data: dict[str, Any]) -> None:
        """Handle file search requests (legacy/direct).

        Expected data:
            query: str - Search query
            extensions: list[str] - Optional file extensions
            timeRange: str - Optional time range (today, yesterday, week, month)
            maxResults: int - Optional max results
        """
        _get_logger().info(f"Received search_files request: {data}")

        try:
            # Parse time range
            modified_after: Optional[datetime] = None
            time_range = data.get("timeRange", "").lower()

            if time_range == "today":
                modified_after = datetime.now().replace(
                    hour=0, minute=0, second=0, microsecond=0
                )
            elif time_range == "yesterday":
                modified_after = datetime.now().replace(
                    hour=0, minute=0, second=0, microsecond=0
                ) - timedelta(days=1)
            elif time_range == "week":
                modified_after = datetime.now() - timedelta(days=7)
            elif time_range == "month":
                modified_after = datetime.now() - timedelta(days=30)

            # Build search query
            query = SearchQuery(
                query=data.get("query", ""),
                extensions=data.get("extensions", []),
                max_results=data.get("maxResults", 50),
                modified_after=modified_after,
            )

            # Execute search
            result = await search_files(query)

            # Send results back
            await client.emit(
                "search_results",
                {
                    "success": True,
                    "files": [f.to_dict() for f in result.files],
                    "totalFound": result.total_found,
                    "searchTimeMs": result.search_time_ms,
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling search_files: {e}")
            await client.emit(
                "search_results",
                {
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("upload_file")
    async def handle_upload_file(data: dict[str, Any]) -> None:
        """Handle file upload requests.

        Expected data:
            filePath: str - Path to the file to upload
            recipient: str - Optional recipient email
        """
        _get_logger().info(f"Received upload_file request: {data}")

        try:
            file_path = Path(data.get("filePath", ""))

            if not file_path.exists():
                await client.emit(
                    "upload_result",
                    {
                        "success": False,
                        "error": f"File not found: {file_path}",
                    },
                )
                return

            result = await upload_file(file_path)

            await client.emit(
                "upload_result",
                {
                    "success": result.success,
                    "shareUrl": result.share_url,
                    "fileSize": result.file_size,
                    "checksum": result.checksum,
                    "error": result.error,
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling upload_file: {e}")
            await client.emit(
                "upload_result",
                {
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("get_system_info")
    async def handle_get_system_info(data: dict[str, Any]) -> None:
        """Handle system info requests."""
        _get_logger().info("Received get_system_info request")
        request_id = data.get("requestId", "")

        try:
            info = get_system_info()
            await client.emit(
                "system_info",
                {
                    "requestId": request_id,
                    "success": True,
                    "data": info.to_dict(),
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling get_system_info: {e}")
            await client.emit(
                "system_info",
                {
                    "requestId": request_id,
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("take_screenshot")
    async def handle_take_screenshot(data: dict[str, Any]) -> None:
        """Handle screenshot requests.

        Expected data:
            requestId: str - Request ID for routing response back
            save: bool - Whether to save to disk
            format: str - Image format (PNG, JPEG)
        """
        _get_logger().info(f"Received take_screenshot request: {data}")
        request_id = data.get("requestId", "")

        try:
            screenshot = await capture_screenshot(
                format=data.get("format", "PNG"),
            )

            if screenshot is None:
                await client.emit(
                    "screenshot_result",
                    {
                        "requestId": request_id,
                        "success": False,
                        "error": "Failed to capture screenshot",
                    },
                )
                return

            # Save if requested
            file_path = None
            if data.get("save", False):
                file_path = await save_screenshot(screenshot)

            await client.emit(
                "screenshot_result",
                {
                    "requestId": request_id,
                    "success": True,
                    "data": screenshot.to_dict(),
                    "filePath": str(file_path) if file_path else None,
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling take_screenshot: {e}")
            await client.emit(
                "screenshot_result",
                {
                    "requestId": request_id,
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("clipboard_get")
    async def handle_clipboard_get(data: dict[str, Any]) -> None:
        """Handle clipboard read requests."""
        _get_logger().info("Received clipboard_get request")

        try:
            content = await paste_from_clipboard()
            await client.emit(
                "clipboard_content",
                {
                    "success": True,
                    "text": content,
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling clipboard_get: {e}")
            await client.emit(
                "clipboard_content",
                {
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("clipboard_set")
    async def handle_clipboard_set(data: dict[str, Any]) -> None:
        """Handle clipboard write requests.

        Expected data:
            text: str - Text to copy to clipboard
        """
        _get_logger().info("Received clipboard_set request")

        try:
            text = data.get("text", "")
            success = await copy_to_clipboard(text)

            await client.emit(
                "clipboard_set_result",
                {
                    "success": success,
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling clipboard_set: {e}")
            await client.emit(
                "clipboard_set_result",
                {
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("ping")
    async def handle_ping(data: dict[str, Any]) -> None:
        """Handle ping requests for health checks."""
        await client.emit(
            "pong",
            {
                "timestamp": datetime.now().isoformat(),
                "status": "healthy",
            },
        )

    @client.on("execute_command")
    async def handle_execute_command(data: dict[str, Any]) -> None:
        """Handle generic command execution.

        This is a dispatcher for voice commands processed by Gemini.

        Expected data:
            command: str - Command type
            params: dict - Command parameters
        """
        _get_logger().info(f"Received execute_command: {data}")

        command = data.get("command", "")
        params = data.get("params", {})

        try:
            if command == "find_files":
                # Delegate to search handler
                await handle_search_files(params)

            elif command == "send_file":
                # Delegate to upload handler
                await handle_upload_file(params)

            elif command == "screenshot":
                await handle_take_screenshot(params)

            elif command == "system_status":
                await handle_get_system_info(params)

            else:
                _get_logger().warning(f"Unknown command: {command}")
                await client.emit(
                    "command_result",
                    {
                        "success": False,
                        "command": command,
                        "error": f"Unknown command: {command}",
                    },
                )

        except Exception as e:
            _get_logger().error(f"Error executing command {command}: {e}")
            await client.emit(
                "command_result",
                {
                    "success": False,
                    "command": command,
                    "error": str(e),
                },
            )

    @client.on("file_request")
    async def handle_file_request(data: dict[str, Any]) -> None:
        """Handle file request from server (for file transfer).

        Expected data:
            requestId: str - Request ID for routing response back
            filePath: str - Path to the file to transfer
        """
        _get_logger().info(f"Received file_request: {data}")
        request_id = data.get("requestId", "")
        file_path_str = data.get("filePath", "")

        try:
            file_path = Path(file_path_str)

            if not file_path.exists():
                await client.emit(
                    "file_ready",
                    {
                        "requestId": request_id,
                        "success": False,
                        "error": f"File not found: {file_path}",
                    },
                )
                return

            # Upload the file and get share URL
            result = await upload_file(file_path)

            await client.emit(
                "file_ready",
                {
                    "requestId": request_id,
                    "fileUrl": result.share_url or "",
                    "fileName": file_path.name,
                    "success": result.success,
                    "error": result.error,
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling file_request: {e}")
            await client.emit(
                "file_ready",
                {
                    "requestId": request_id,
                    "success": False,
                    "error": str(e),
                },
            )

    @client.on("get_clipboard")
    async def handle_get_clipboard_routed(data: dict[str, Any]) -> None:
        """Handle clipboard get request from server (routed with requestId).

        Expected data:
            requestId: str - Request ID for routing response back
        """
        _get_logger().info(f"Received get_clipboard: {data}")
        request_id = data.get("requestId", "")

        try:
            content = await paste_from_clipboard()
            await client.emit(
                "clipboard_content",
                {
                    "requestId": request_id,
                    "success": True,
                    "text": content,
                },
            )

        except Exception as e:
            _get_logger().error(f"Error handling get_clipboard: {e}")
            await client.emit(
                "clipboard_content",
                {
                    "requestId": request_id,
                    "success": False,
                    "error": str(e),
                },
            )

    _get_logger().info("Registered all event handlers")
