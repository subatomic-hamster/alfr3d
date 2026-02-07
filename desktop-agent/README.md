# alfr3d Desktop Agent

The desktop agent is a Python background service that runs on your computer, enabling remote file access, system monitoring, and integration with the alfr3d ecosystem.

## Features

- **File Search**: Search for files by name, extension, or modification date
- **File Transfer**: Upload and download files securely
- **System Info**: Monitor CPU, memory, disk, and network status
- **Screenshot Capture**: Take screenshots on demand
- **Clipboard Sync**: Synchronize clipboard content (optional)
- **WebSocket Connection**: Real-time communication with the Vultr server

## Installation

```bash
# Clone the repository
cd desktop-agent

# Install uv (if not already installed)
# See: https://docs.astral.sh/uv/getting-started/installation/

# Sync dependencies (creates venv automatically)
uv sync

# Or install with dev dependencies
uv sync --all-extras
```

## Configuration

Copy the example environment file and configure your settings:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```bash
# Required
VULTR_SERVER_URL=https://your-vultr-server.com
USER_ID=your-user-id

# Optional
COMPUTER_NAME=MyComputer
LOG_LEVEL=INFO
```

## Usage

### Running the Agent

```bash
# Using uv run
uv run alfr3d

# Or directly with Python
uv run python -m alfr3d.main
```

### Running Tests

```bash
# Run all tests
uv run pytest

# Run a single test file
uv run pytest tests/test_file_search.py

# Run a single test
uv run pytest tests/test_file_search.py::TestSearchFiles::test_search_by_name -v

# Run with coverage
uv run pytest --cov=alfr3d
```

### Linting and Formatting

```bash
# Check code style
uv run ruff check .

# Format code
uv run ruff format .

# Type checking
uv run mypy .
```

## Architecture

```
src/alfr3d/
├── __init__.py          # Package initialization
├── main.py              # Entry point
├── config.py            # Configuration management
├── logging.py           # Logging setup
├── handlers/            # Socket event handlers
│   ├── __init__.py
│   └── events.py        # Event handler implementations
├── services/            # External service clients
│   ├── __init__.py
│   └── vultr_client.py  # WebSocket client for Vultr server
└── utils/               # Utility modules
    ├── __init__.py
    ├── file_search.py   # File search utilities
    ├── file_transfer.py # File transfer utilities
    ├── system_info.py   # System information utilities
    ├── screenshot.py    # Screenshot capture utilities
    └── clipboard.py     # Clipboard utilities
```

## Socket Events

The agent responds to the following events from the server:

| Event             | Description                        |
| ----------------- | ---------------------------------- |
| `search_files`    | Search for files matching criteria |
| `upload_file`     | Upload a file to the server        |
| `get_system_info` | Get system status information      |
| `take_screenshot` | Capture a screenshot               |
| `clipboard_get`   | Get clipboard content              |
| `clipboard_set`   | Set clipboard content              |
| `ping`            | Health check                       |

## Development

### Adding a New Handler

1. Add the handler function in `handlers/events.py`:

```python
@client.on("my_event")
async def handle_my_event(data: dict[str, Any]) -> None:
    logger.info(f"Received my_event: {data}")
    # Handle the event
    await client.emit("my_event_result", {"success": True})
```

### Adding a New Utility

1. Create a new file in `utils/`
2. Export functions from `utils/__init__.py`
3. Add tests in `tests/`

## License

MIT
