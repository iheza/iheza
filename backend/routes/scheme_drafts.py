"""
Scheme of Work draft persistence routes for IHEZA School Management System.

Drafts are tied to the logged-in user (JWT `sub`) and their chain, so each
teacher keeps their own in-progress scheme and it follows them across devices.

- GET    /scheme-drafts/current : fetch the current user's saved draft
- PUT    /scheme-drafts/current : create/update the current user's draft
- DELETE /scheme-drafts/current : clear the current user's draft
"""
from fastapi import APIRouter, HTTPException, Depends
from datetime import datetime, timezone
from typing import Dict, Any

from database import db
from dependencies import get_current_user, serialize_doc

router = APIRouter(tags=["Scheme of Work Drafts"])

COLLECTION = "scheme_of_work_drafts"


def _draft_key(current_user: dict) -> dict:
    """Build the unique key identifying a user's draft (user id + chain)."""
    user_id = current_user.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"user_id": user_id, "chain": current_user.get("chain")}


@router.get("/scheme-drafts/current")
async def get_scheme_draft(current_user: dict = Depends(get_current_user)):
    """Return the current user's saved scheme draft (or null if none)."""
    if not current_user:
        raise HTTPException(status_code=401, detail="Not authenticated")

    draft = await db[COLLECTION].find_one(_draft_key(current_user), {"_id": 0})
    if not draft:
        return {"draft": None}
    return {"draft": serialize_doc(draft)}


@router.put("/scheme-drafts/current")
async def save_scheme_draft(payload: Dict[str, Any], current_user: dict = Depends(get_current_user)):
    """Create or update the current user's scheme draft."""
    if not current_user:
        raise HTTPException(status_code=401, detail="Not authenticated")

    form_data = payload.get("formData")
    if not isinstance(form_data, dict):
        raise HTTPException(status_code=400, detail="formData is required")

    now = datetime.now(timezone.utc)
    doc = {
        **_draft_key(current_user),
        "formData": form_data,
        "teacherId": payload.get("teacherId", ""),
        "updated_at": now,
    }

    await db[COLLECTION].update_one(
        _draft_key(current_user),
        {"$set": doc, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    return {"success": True, "updated_at": now.isoformat()}


@router.delete("/scheme-drafts/current")
async def delete_scheme_draft(current_user: dict = Depends(get_current_user)):
    """Delete the current user's scheme draft."""
    if not current_user:
        raise HTTPException(status_code=401, detail="Not authenticated")

    await db[COLLECTION].delete_one(_draft_key(current_user))
    return {"success": True}
