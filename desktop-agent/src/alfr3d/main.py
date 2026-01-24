"""Main entry point for alfr3d desktop agent."""

from __future__ import annotations

import sys


def main() -> None:
    """Main entry point."""
    # Import asyncio first before any other imports that might use it
    import asyncio

    # Now import the rest after asyncio is ready
    from .logging import setup_logging

    setup_logging()

    # Import logger after setup
    from loguru import logger

    from .config import settings
    from .handlers import register_handlers
    from .services import connect_to_server, get_client

    async def shutdown(sig_name: str | None = None) -> None:
        """Gracefully shutdown the agent."""
        if sig_name:
            logger.info(f"Received exit signal {sig_name}")

        logger.info("Shutting down alfr3d agent...")

        client = get_client()
        if client.connected:
            await client.disconnect()

        # Cancel all running tasks
        tasks = [t for t in asyncio.all_tasks() if t is not asyncio.current_task()]
        for task in tasks:
            task.cancel()

        await asyncio.gather(*tasks, return_exceptions=True)
        logger.info("Shutdown complete")

    async def run_agent() -> None:
        """Run the desktop agent."""
        logger.info("=" * 50)
        logger.info("alfr3d Desktop Agent starting...")
        logger.info("=" * 50)
        logger.info(f"User ID: {settings.user_id or 'Not configured'}")
        logger.info(f"Computer: {settings.computer_name or 'Unknown'}")
        logger.info(f"Server: {settings.vultr_server_url}")
        logger.info("=" * 50)

        # Register event handlers
        register_handlers()

        # Connect to server
        try:
            client = await connect_to_server()
            logger.info("Agent is running. Press Ctrl+C to stop.")
            await client.wait()

        except KeyboardInterrupt:
            logger.info("Keyboard interrupt received")
        except Exception as e:
            logger.error(f"Agent error: {e}")
            raise
        finally:
            await shutdown()

    # Run the agent
    try:
        asyncio.run(run_agent())
    except KeyboardInterrupt:
        pass
    except Exception as e:
        logger.error(f"Fatal error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
