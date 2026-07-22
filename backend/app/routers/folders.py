"""Folder HTTP routes."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.errors import BadRequestError, ConflictError, folder_not_found
from app.schemas.folder import (
    FolderCreate,
    FolderRead,
    FolderTree,
    FolderTreeNode,
    FolderUpdate,
)
from app.services import folders as folders_service
from app.services.folders import FolderConflictError, FolderNode, FolderValidationError

router = APIRouter(prefix="/folders", tags=["folders"])

FolderId = Annotated[str, Path(min_length=1, max_length=36, description="Folder UUID")]


def _to_tree_node(node: FolderNode) -> FolderTreeNode:
    return FolderTreeNode(
        id=node.folder.id,
        name=node.folder.name,
        parent_id=node.folder.parent_id,
        document_count=node.document_count,
        created_at=node.folder.created_at,
        updated_at=node.folder.updated_at,
        children=[_to_tree_node(child) for child in node.children],
    )


@router.get("", response_model=FolderTree, summary="List folders as a tree")
def list_folders(db: Annotated[Session, Depends(get_db)]) -> FolderTree:
    roots = folders_service.build_folder_tree(db)
    return FolderTree(items=[_to_tree_node(node) for node in roots])


@router.post(
    "",
    response_model=FolderRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a root or nested folder",
)
def create_folder(
    payload: FolderCreate,
    db: Annotated[Session, Depends(get_db)],
) -> FolderRead:
    try:
        folder = folders_service.create_folder(
            db, name=payload.name, parent_id=payload.parent_id
        )
    except FolderValidationError as exc:
        raise BadRequestError(str(exc), code="INVALID_FOLDER") from exc
    except FolderConflictError as exc:
        raise ConflictError(str(exc), code="FOLDER_NAME_CONFLICT") from exc
    db.commit()
    return FolderRead.from_model(folder, document_count=0)


@router.patch(
    "/{folder_id}",
    response_model=FolderRead,
    summary="Rename or move a folder",
)
def patch_folder(
    folder_id: FolderId,
    payload: FolderUpdate,
    db: Annotated[Session, Depends(get_db)],
) -> FolderRead:
    folder = folders_service.get_folder(db, folder_id)
    if folder is None:
        raise folder_not_found()

    provided = payload.model_fields_set
    try:
        updated = folders_service.update_folder(
            db,
            folder,
            name=payload.name,
            parent_id=payload.parent_id,
            parent_id_provided="parent_id" in provided,
        )
    except FolderValidationError as exc:
        raise BadRequestError(str(exc), code="INVALID_FOLDER") from exc
    except FolderConflictError as exc:
        raise ConflictError(str(exc), code="FOLDER_NAME_CONFLICT") from exc
    db.commit()
    count = folders_service.count_documents_in_folder(db, updated.id)
    return FolderRead.from_model(updated, document_count=count)


@router.delete(
    "/{folder_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an empty folder",
)
def delete_folder(
    folder_id: FolderId,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    folder = folders_service.get_folder(db, folder_id)
    if folder is None:
        raise folder_not_found()

    try:
        folders_service.delete_folder(db, folder)
    except FolderConflictError as exc:
        raise ConflictError(str(exc), code="FOLDER_NOT_EMPTY") from exc
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
