"""
Uniform Inventory persistence routes for IHEZA School Management System.

The Uniform Report page stores its stock levels, movement history and
"last updated" timestamps in MongoDB so the data is shared across every
device/session (not just the browser's localStorage).

Data is scoped per school chain (e.g. IHEZA, DUP, DLP, LALE, OLGUN) so each
school keeps its own uniform inventory. Directors/coordinators (IHEZA) see the
IHEZA-scoped inventory.

Endpoints:
- GET  /uniform-inventory : fetch the inventory for the current user's chain
- PUT  /uniform-inventory : create/update the inventory for the current user's chain
"""
from fastapi import APIRouter, HTTPException, Depends
from datetime import datetime, timezone
from typing import Dict, Any, Optional

from database import db
from dependencies import get_current_user, serialize_doc

router = APIRouter(tags=["Uniform Inventory"])

COLLECTION = "uniform_inventory"


# The uniform inventory is a SINGLE shared document for the whole system.
# The Coordinator edits it; every other user with access to the Uniform Report
# reads the exact same data (stock levels + movement history). We therefore use
# one fixed scope key instead of per-chain documents, so a principal/teacher on
# a school chain (DUP/DLP/LALE/OLGUN) sees the same history the Coordinator
# (IHEZA) saved.
SHARED_SCOPE = "SHARED"


def _inventory_key(current_user: Optional[dict]) -> dict:
    """Return the fixed key for the single shared inventory document.

    All users read/write the same document regardless of their chain, so the
    Coordinator's saved stock and movement history are visible to everyone.
    """
    return {"scope": SHARED_SCOPE}


async def _migrate_legacy_to_shared():
    """One-time migration: if no shared document exists yet, copy the most
    recently updated legacy per-chain document (e.g. the Coordinator's IHEZA
    inventory) into the shared scope so existing data is preserved."""
    shared = await db[COLLECTION].find_one({"scope": SHARED_SCOPE})
    if shared:
        return
    legacy = await db[COLLECTION].find_one(
        {"scope": {"$exists": False}},
        sort=[("updated_at", -1)],
    )
    if not legacy:
        return
    now = datetime.now(timezone.utc)
    migrated = {
        "scope": SHARED_SCOPE,
        "sizes": legacy.get("sizes", {}),
        "stock": legacy.get("stock", {}),
        "history": legacy.get("history", []),
        "lastUpdated": legacy.get("lastUpdated", {}),
        "savedAt": legacy.get("savedAt"),
        "updated_by": legacy.get("updated_by"),
        "updated_at": legacy.get("updated_at", now),
        "created_at": legacy.get("created_at", now),
    }
    await db[COLLECTION].update_one(
        {"scope": SHARED_SCOPE},
        {"$set": migrated},
        upsert=True,
    )


@router.get("/uniform-inventory")
async def get_uniform_inventory(current_user: dict = Depends(get_current_user)):
    """Return the shared uniform inventory (same data for every user)."""
    await _migrate_legacy_to_shared()
    key = _inventory_key(current_user)
    doc = await db[COLLECTION].find_one(key, {"_id": 0})
    if not doc:
        return {
            "sizes": {},
            "stock": {},
            "history": [],
            "lastUpdated": {},
            "savedAt": None,
        }
    return serialize_doc(doc)


@router.put("/uniform-inventory")
async def save_uniform_inventory(
    payload: Dict[str, Any],
    current_user: dict = Depends(get_current_user),
):
    """Create or update the uniform inventory for the current user's chain.

    Only the Coordinator may edit the uniform report. Everyone else is
    read-only (they can still GET the inventory and download the history).
    """
    role = ((current_user or {}).get("role") or "").lower()
    if role != "coordinator":
        raise HTTPException(
            status_code=403,
            detail="Only the Coordinator can edit the uniform report.",
        )

    stock = payload.get("stock")
    if not isinstance(stock, dict):
        raise HTTPException(status_code=400, detail="stock is required")

    history = payload.get("history")
    if history is not None and not isinstance(history, list):
        raise HTTPException(status_code=400, detail="history must be a list")

    last_updated = payload.get("lastUpdated")
    if last_updated is not None and not isinstance(last_updated, dict):
        raise HTTPException(status_code=400, detail="lastUpdated must be an object")

    sizes = payload.get("sizes")
    if sizes is not None and not isinstance(sizes, dict):
        raise HTTPException(status_code=400, detail="sizes must be an object")

    now = datetime.now(timezone.utc)
    key = _inventory_key(current_user)

    doc = {
        **key,
        "sizes": sizes or {},
        "stock": stock,
        "history": history or [],
        "lastUpdated": last_updated or {},
        "savedAt": payload.get("savedAt") or now.isoformat(),
        "updated_by": (current_user or {}).get("sub"),
        "updated_at": now,
    }

    await db[COLLECTION].update_one(
        key,
        {"$set": doc, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )

    return {"success": True, "savedAt": doc["savedAt"], "updated_at": now.isoformat()}
