"""MongoDB connection and collection helpers for VendorDesk AgentMesh."""

import os
from pathlib import Path
from threading import Lock
from typing import Any

from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.collection import Collection
from pymongo.database import Database


# Resolve the backend directory so the environment file is independent of the
# process's current working directory.
BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"

# Load database configuration from the backend environment file.
load_dotenv(dotenv_path=ENV_FILE)

# Read the MongoDB settings after loading the environment file.
MONGODB_URI = os.getenv("MONGODB_URI")
MONGODB_DB_NAME = os.getenv("MONGODB_DB_NAME")

# Reuse the client and database for all collection getters.
_mongo_client: MongoClient[Any] | None = None
_database: Database[Any] | None = None

# Protect one-time client creation while the Django server handles parallel saves.
_mongo_client_lock = Lock()


def get_database_connection() -> Database[Any]:
    """Create or reuse the configured MongoDB database connection."""
    global _mongo_client, _database

    # Require both settings before attempting to create the connection.
    if not MONGODB_URI:
        raise ValueError("MONGODB_URI is not configured in backend/.env.")
    if not MONGODB_DB_NAME:
        raise ValueError("MONGODB_DB_NAME is not configured in backend/.env.")

    # Guard initialization so concurrent requests reuse the same client.
    with _mongo_client_lock:
        if _mongo_client is None:
            # Fail promptly when MongoDB is not reachable so API requests can report it.
            _mongo_client = MongoClient(
                MONGODB_URI,
                serverSelectionTimeoutMS=3000,
            )
            _database = _mongo_client[MONGODB_DB_NAME]

    # The database is initialized together with the client above.
    if _database is None:
        raise RuntimeError("The MongoDB database connection was not initialized.")

    return _database


def get_requests_collection() -> Collection[Any]:
    """Return the requests collection."""
    # Resolve the shared database, then return its requests collection.
    return get_database_connection()["requests"]


def get_agent_logs_collection() -> Collection[Any]:
    """Return the agent_logs collection."""
    # Resolve the shared database, then return its agent_logs collection.
    return get_database_connection()["agent_logs"]


def get_purchase_orders_collection() -> Collection[Any]:
    """Return the purchase_orders collection."""
    # Resolve the shared database, then return its purchase_orders collection.
    return get_database_connection()["purchase_orders"]