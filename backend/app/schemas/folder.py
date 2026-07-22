"""Folder request and response schemas."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.folder import Folder


class FolderCreate(BaseModel):
    """Payload for ``POST /api/folders``."""

    name: str = Field(min_length=1, max_length=255)
    parent_id: str | None = Field(default=None, max_length=36)


class FolderUpdate(BaseModel):
    """Payload for ``PATCH /api/folders/{id}``. All fields optional."""

    name: str | None = Field(default=None, min_length=1, max_length=255)
    parent_id: str | None = Field(default=None, max_length=36)


class FolderRead(BaseModel):
    """Public representation of a folder, with a direct document count."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    parent_id: str | None
    document_count: int = 0
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_model(cls, folder: Folder, document_count: int = 0) -> "FolderRead":
        return cls(
            id=folder.id,
            name=folder.name,
            parent_id=folder.parent_id,
            document_count=document_count,
            created_at=folder.created_at,
            updated_at=folder.updated_at,
        )


class FolderTreeNode(BaseModel):
    """A folder plus its nested children, for tree rendering."""

    id: str
    name: str
    parent_id: str | None
    document_count: int
    created_at: datetime
    updated_at: datetime
    children: list["FolderTreeNode"] = Field(default_factory=list)


class FolderTree(BaseModel):
    """Folder hierarchy rooted at top-level (parentless) folders."""

    items: list[FolderTreeNode]


class FolderList(BaseModel):
    """Flat list of folders (kept for compatibility / simple consumers)."""

    items: list[FolderRead]
