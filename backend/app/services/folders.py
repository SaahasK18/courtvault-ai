"""Folder business logic."""

from __future__ import annotations

from dataclasses import dataclass, field

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.document import Document
from app.models.folder import Folder


class FolderValidationError(ValueError):
    """Raised for invalid folder mutations (bad parent, cycle) -> HTTP 400."""


class FolderConflictError(Exception):
    """Raised when a folder mutation conflicts with existing state -> HTTP 409.

    Covers duplicate sibling names and deleting a non-empty folder.
    """


@dataclass(slots=True)
class FolderNode:
    """A folder with its document count and nested children (service-level)."""

    folder: Folder
    document_count: int
    children: list["FolderNode"] = field(default_factory=list)


def list_folders(db: Session) -> list[Folder]:
    """Return all folders ordered by name."""
    stmt = select(Folder).order_by(Folder.name.asc())
    return list(db.execute(stmt).scalars().all())


def get_folder(db: Session, folder_id: str) -> Folder | None:
    return db.get(Folder, folder_id)


def document_counts(db: Session) -> dict[str, int]:
    """Map folder_id -> number of documents directly in that folder."""
    rows = db.execute(
        select(Document.folder_id, func.count())
        .where(Document.folder_id.is_not(None))
        .group_by(Document.folder_id)
    ).all()
    return {folder_id: count for folder_id, count in rows if folder_id is not None}


def count_documents_in_folder(db: Session, folder_id: str) -> int:
    return int(
        db.execute(
            select(func.count()).select_from(Document).where(Document.folder_id == folder_id)
        ).scalar_one()
        or 0
    )


def build_folder_tree(db: Session) -> list[FolderNode]:
    """Build the folder forest (roots + nested children) with document counts."""
    folders = list_folders(db)
    counts = document_counts(db)

    nodes: dict[str, FolderNode] = {
        folder.id: FolderNode(folder=folder, document_count=counts.get(folder.id, 0))
        for folder in folders
    }

    roots: list[FolderNode] = []
    for folder in folders:
        node = nodes[folder.id]
        parent_node = nodes.get(folder.parent_id) if folder.parent_id else None
        if parent_node is not None:
            parent_node.children.append(node)
        else:
            # Treat orphaned (dangling parent_id) folders as roots for safety.
            roots.append(node)
    return roots


def _sibling_name_taken(
    db: Session, *, parent_id: str | None, name: str, exclude_id: str | None = None
) -> bool:
    """Case-insensitive check for an existing sibling with the same name."""
    stmt = select(Folder.id).where(func.lower(Folder.name) == name.strip().lower())
    if parent_id is None:
        stmt = stmt.where(Folder.parent_id.is_(None))
    else:
        stmt = stmt.where(Folder.parent_id == parent_id)
    if exclude_id is not None:
        stmt = stmt.where(Folder.id != exclude_id)
    return db.execute(stmt).first() is not None


def create_folder(db: Session, *, name: str, parent_id: str | None) -> Folder:
    """Create a folder, validating the parent and enforcing unique sibling names."""
    cleaned_name = name.strip()
    if not cleaned_name:
        raise FolderValidationError("Folder name cannot be empty")

    if parent_id is not None and db.get(Folder, parent_id) is None:
        raise FolderValidationError("parent_id does not refer to an existing folder")

    if _sibling_name_taken(db, parent_id=parent_id, name=cleaned_name):
        raise FolderConflictError(
            "A folder with this name already exists in the same location"
        )

    folder = Folder(name=cleaned_name, parent_id=parent_id)
    db.add(folder)
    db.flush()
    db.refresh(folder)
    return folder


def update_folder(
    db: Session,
    folder: Folder,
    *,
    name: str | None = None,
    parent_id: str | None = None,
    parent_id_provided: bool = False,
) -> Folder:
    """Rename and/or reparent a folder, guarding cycles and duplicate siblings."""
    target_name = name.strip() if name is not None else folder.name
    if name is not None and not target_name:
        raise FolderValidationError("Folder name cannot be empty")

    target_parent_id = parent_id if parent_id_provided else folder.parent_id

    if parent_id_provided and parent_id is not None:
        if parent_id == folder.id:
            raise FolderValidationError("A folder cannot be its own parent")
        if db.get(Folder, parent_id) is None:
            raise FolderValidationError("parent_id does not refer to an existing folder")
        if _would_create_cycle(db, folder_id=folder.id, new_parent_id=parent_id):
            raise FolderValidationError(
                "Assigning this parent would create a cycle in the folder graph"
            )

    name_changed = name is not None and target_name.lower() != folder.name.lower()
    parent_changed = parent_id_provided and target_parent_id != folder.parent_id
    if (name_changed or parent_changed) and _sibling_name_taken(
        db, parent_id=target_parent_id, name=target_name, exclude_id=folder.id
    ):
        raise FolderConflictError(
            "A folder with this name already exists in the same location"
        )

    if name is not None:
        folder.name = target_name
    if parent_id_provided:
        folder.parent_id = parent_id

    db.flush()
    db.refresh(folder)
    return folder


def delete_folder(db: Session, folder: Folder) -> None:
    """Delete a folder only when it has no documents and no subfolders."""
    doc_count = count_documents_in_folder(db, folder.id)
    child_count = int(
        db.execute(
            select(func.count()).select_from(Folder).where(Folder.parent_id == folder.id)
        ).scalar_one()
        or 0
    )
    if doc_count > 0 or child_count > 0:
        raise FolderConflictError(
            "Folder is not empty; move or remove its documents and subfolders first"
        )

    db.delete(folder)
    db.flush()


def _would_create_cycle(db: Session, *, folder_id: str, new_parent_id: str) -> bool:
    """Walk up the ancestry from ``new_parent_id`` and detect ``folder_id``."""
    visited: set[str] = set()
    current: str | None = new_parent_id
    while current is not None:
        if current == folder_id:
            return True
        if current in visited:
            # Existing corrupt graph — treat as a cycle to fail safely.
            return True
        visited.add(current)
        parent = db.get(Folder, current)
        if parent is None:
            return False
        current = parent.parent_id
    return False
