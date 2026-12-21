import os
import sys

BACKEND_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "InventoryManagementBE")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

os.environ.setdefault("USE_SQLITE", "1")

from app import create_app  # noqa: E402

app = create_app()
