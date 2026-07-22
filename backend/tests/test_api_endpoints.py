"""End-to-end endpoint tests: document CRUD, folders, search, and stats.

These run against the in-process app with AI disabled (no API key in the test
env), so uploads complete using the deterministic offline fallback. No network
calls are made.
"""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.database import SessionLocal
from app.models.document import Document


def _upload(client: TestClient, name: str, content: bytes, folder_id: str | None = None):
    files = [("files", (name, content, "text/plain"))]
    data: dict[str, object] = {}
    if folder_id is not None:
        data["folder_id"] = folder_id
    return client.post("/api/documents/upload", files=files, data=data)


def _upload_doc(client: TestClient, name: str, content: bytes, folder_id: str | None = None) -> dict:
    response = _upload(client, name, content, folder_id)
    assert response.status_code == 200, response.text
    item = response.json()["results"][0]
    assert item["status"] == "created", item
    return item["document"]


# --------------------------------------------------------------------------
# Documents: list, filter, sort, search
# --------------------------------------------------------------------------


def test_list_supports_pagination(client: TestClient) -> None:
    for i in range(5):
        _upload_doc(client, f"doc-{i}.txt", f"content number {i}".encode())

    page1 = client.get("/api/documents?page=1&page_size=2").json()
    assert page1["pagination"] == {
        "page": 1,
        "page_size": 2,
        "total_items": 5,
        "total_pages": 3,
    }
    assert len(page1["items"]) == 2

    page3 = client.get("/api/documents?page=3&page_size=2").json()
    assert len(page3["items"]) == 1


def test_list_search_is_case_insensitive(client: TestClient) -> None:
    _upload_doc(client, "Zone-Defense-Report.txt", b"zone content body")
    _upload_doc(client, "offense.txt", b"offense content body")

    listed = client.get("/api/documents?search=zone").json()
    assert len(listed["items"]) == 1
    assert listed["items"][0]["original_filename"] == "Zone-Defense-Report.txt"


def test_list_filters_by_favorite_and_category(client: TestClient) -> None:
    a = _upload_doc(client, "a.txt", b"alpha")
    _upload_doc(client, "b.txt", b"beta")

    client.patch(f"/api/documents/{a['id']}", json={"is_favorite": True, "category": "scouting_report"})

    favorites = client.get("/api/documents?favorite=true").json()
    assert [item["id"] for item in favorites["items"]] == [a["id"]]

    by_category = client.get("/api/documents?category=scouting_report").json()
    assert [item["id"] for item in by_category["items"]] == [a["id"]]


def test_list_sorts_by_filename(client: TestClient) -> None:
    _upload_doc(client, "charlie.txt", b"c")
    _upload_doc(client, "alpha.txt", b"a")
    _upload_doc(client, "bravo.txt", b"b")

    listed = client.get(
        "/api/documents?sort_by=original_filename&sort_order=asc"
    ).json()
    names = [item["original_filename"] for item in listed["items"]]
    assert names == ["alpha.txt", "bravo.txt", "charlie.txt"]


# --------------------------------------------------------------------------
# Documents: detail, patch, download, delete
# --------------------------------------------------------------------------


def test_detail_includes_content_but_no_paths(client: TestClient) -> None:
    doc = _upload_doc(client, "notes.txt", b"Detailed scouting content.")

    detail = client.get(f"/api/documents/{doc['id']}").json()
    assert detail["extracted_text"] == "Detailed scouting content."
    assert "markdown_content" in detail
    for leaked in ("file_path", "markdown_path", "stored_filename"):
        assert leaked not in detail


def test_patch_updates_editable_metadata(client: TestClient) -> None:
    folder = client.post("/api/folders", json={"name": "Playbooks"}).json()
    doc = _upload_doc(client, "old-name.txt", b"content")

    response = client.patch(
        f"/api/documents/{doc['id']}",
        json={
            "original_filename": "new-name.txt",
            "folder_id": folder["id"],
            "is_favorite": True,
            "category": "play_diagram",
            "tags": ["pnr", "iso"],
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["original_filename"] == "new-name.txt"
    assert body["folder_id"] == folder["id"]
    assert body["is_favorite"] is True
    assert body["category"] == "play_diagram"
    assert body["tags"] == ["pnr", "iso"]


def test_patch_rejects_unknown_folder(client: TestClient) -> None:
    doc = _upload_doc(client, "x.txt", b"content")
    response = client.patch(f"/api/documents/{doc['id']}", json={"folder_id": "nope"})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_FOLDER_REFERENCE"


def test_patch_missing_document_returns_404(client: TestClient) -> None:
    response = client.patch("/api/documents/missing", json={"is_favorite": True})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "DOCUMENT_NOT_FOUND"


def test_download_returns_original_file(client: TestClient) -> None:
    doc = _upload_doc(client, "report.txt", b"Original bytes here")
    response = client.get(f"/api/documents/{doc['id']}/download")

    assert response.status_code == 200
    assert response.content == b"Original bytes here"
    assert "report.txt" in response.headers.get("content-disposition", "")


def test_download_missing_document_returns_404(client: TestClient) -> None:
    response = client.get("/api/documents/missing/download")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "DOCUMENT_NOT_FOUND"


def test_delete_removes_record_and_files(client: TestClient) -> None:
    doc = _upload_doc(client, "to-delete.txt", b"delete me")

    settings = get_settings()
    with SessionLocal() as session:
        stored = session.get(Document, doc["id"])
        assert stored is not None
        original_path = Path(stored.file_path)
        markdown_path = Path(stored.markdown_path) if stored.markdown_path else None
    assert original_path.is_file()
    assert markdown_path is not None and markdown_path.is_file()

    response = client.delete(f"/api/documents/{doc['id']}")
    assert response.status_code == 204

    assert client.get(f"/api/documents/{doc['id']}").status_code == 404
    assert not original_path.exists()
    assert not markdown_path.exists()
    assert not (settings.generated_dir / f"{doc['id']}.md").exists()


def test_delete_missing_document_returns_404(client: TestClient) -> None:
    response = client.delete("/api/documents/missing")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "DOCUMENT_NOT_FOUND"


# --------------------------------------------------------------------------
# Folders: tree, counts, nesting, rename, dedupe, empty-only delete, cycles
# --------------------------------------------------------------------------


def test_folder_tree_nests_children_with_counts(client: TestClient) -> None:
    root = client.post("/api/folders", json={"name": "Season"}).json()
    child = client.post(
        "/api/folders", json={"name": "Opponents", "parent_id": root["id"]}
    ).json()
    _upload_doc(client, "scout.txt", b"content", folder_id=child["id"])

    tree = client.get("/api/folders").json()["items"]
    assert len(tree) == 1
    assert tree[0]["id"] == root["id"]
    assert tree[0]["document_count"] == 0
    assert len(tree[0]["children"]) == 1
    assert tree[0]["children"][0]["id"] == child["id"]
    assert tree[0]["children"][0]["document_count"] == 1


def test_rename_folder(client: TestClient) -> None:
    folder = client.post("/api/folders", json={"name": "Temp"}).json()
    response = client.patch(f"/api/folders/{folder['id']}", json={"name": "Renamed"})
    assert response.status_code == 200
    assert response.json()["name"] == "Renamed"


def test_duplicate_sibling_name_is_rejected_case_insensitively(client: TestClient) -> None:
    client.post("/api/folders", json={"name": "Scouting"})
    dup = client.post("/api/folders", json={"name": "scouting"})
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "FOLDER_NAME_CONFLICT"


def test_rename_into_duplicate_sibling_is_rejected(client: TestClient) -> None:
    client.post("/api/folders", json={"name": "Alpha"})
    beta = client.post("/api/folders", json={"name": "Beta"}).json()
    response = client.patch(f"/api/folders/{beta['id']}", json={"name": "ALPHA"})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "FOLDER_NAME_CONFLICT"


def test_same_name_allowed_under_different_parents(client: TestClient) -> None:
    root_a = client.post("/api/folders", json={"name": "A"}).json()
    root_b = client.post("/api/folders", json={"name": "B"}).json()
    assert (
        client.post("/api/folders", json={"name": "Shared", "parent_id": root_a["id"]}).status_code
        == 201
    )
    assert (
        client.post("/api/folders", json={"name": "Shared", "parent_id": root_b["id"]}).status_code
        == 201
    )


def test_delete_folder_with_documents_conflicts(client: TestClient) -> None:
    folder = client.post("/api/folders", json={"name": "Full"}).json()
    _upload_doc(client, "inside.txt", b"content", folder_id=folder["id"])

    response = client.delete(f"/api/folders/{folder['id']}")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "FOLDER_NOT_EMPTY"


def test_delete_folder_with_subfolder_conflicts(client: TestClient) -> None:
    root = client.post("/api/folders", json={"name": "Parent"}).json()
    client.post("/api/folders", json={"name": "Child", "parent_id": root["id"]})

    response = client.delete(f"/api/folders/{root['id']}")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "FOLDER_NOT_EMPTY"


def test_cannot_create_circular_parent(client: TestClient) -> None:
    root = client.post("/api/folders", json={"name": "Root"}).json()
    child = client.post(
        "/api/folders", json={"name": "Child", "parent_id": root["id"]}
    ).json()

    # Try to make the root a child of its own descendant.
    response = client.patch(f"/api/folders/{root['id']}", json={"parent_id": child["id"]})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_FOLDER"


def test_patch_missing_folder_returns_404(client: TestClient) -> None:
    response = client.patch("/api/folders/missing", json={"name": "x"})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "FOLDER_NOT_FOUND"


# --------------------------------------------------------------------------
# Search
# --------------------------------------------------------------------------


def test_search_matches_extracted_text_with_snippet(client: TestClient) -> None:
    _upload_doc(
        client,
        "practice.txt",
        b"The team practiced the pick and roll continuation drill for an hour.",
    )
    _upload_doc(client, "unrelated.txt", b"Nothing relevant here.")

    result = client.get("/api/search?q=continuation").json()
    assert result["pagination"]["total_items"] == 1
    hit = result["items"][0]
    assert hit["document"]["original_filename"] == "practice.txt"
    assert hit["snippet"] is not None
    assert "continuation" in hit["snippet"].lower()


def test_search_matches_filename(client: TestClient) -> None:
    _upload_doc(client, "Doncic-scouting.txt", b"body text")
    result = client.get("/api/search?q=doncic").json()
    assert result["pagination"]["total_items"] == 1


def test_search_matches_tags(client: TestClient) -> None:
    doc = _upload_doc(client, "tagged.txt", b"body")
    client.patch(f"/api/documents/{doc['id']}", json={"tags": ["transition-defense"]})

    result = client.get("/api/search?q=transition-defense").json()
    assert result["pagination"]["total_items"] == 1


def test_search_supports_filters(client: TestClient) -> None:
    keep = _upload_doc(client, "keep.txt", b"shared keyword body one")
    _upload_doc(client, "drop.txt", b"shared keyword body two")
    client.patch(f"/api/documents/{keep['id']}", json={"is_favorite": True})

    result = client.get("/api/search?q=keyword&favorite=true").json()
    assert [item["document"]["id"] for item in result["items"]] == [keep["id"]]


def test_search_caps_page_size(client: TestClient) -> None:
    assert client.get("/api/search?q=x&page_size=51").status_code == 422


def test_search_requires_query(client: TestClient) -> None:
    assert client.get("/api/search").status_code == 422


# --------------------------------------------------------------------------
# Stats
# --------------------------------------------------------------------------


def test_stats_reports_aggregates(client: TestClient) -> None:
    d1 = _upload_doc(client, "one.txt", b"first")
    d2 = _upload_doc(client, "two.txt", b"second body")
    client.patch(
        f"/api/documents/{d1['id']}", json={"is_favorite": True, "category": "scouting_report"}
    )
    client.patch(f"/api/documents/{d2['id']}", json={"category": "scouting_report"})

    stats = client.get("/api/stats").json()
    assert stats["total_documents"] == 2
    assert stats["total_storage_bytes"] == len(b"first") + len(b"second body")
    # AI is disabled in tests, so uploads complete via the deterministic fallback.
    assert stats["completed_count"] == 2
    assert stats["processing_count"] == 0
    assert stats["failed_count"] == 0
    assert stats["favorite_count"] == 1
    assert stats["documents_by_category"]["scouting_report"] == 2
    assert len(stats["recent_uploads"]) == 2
    assert "file_path" not in stats["recent_uploads"][0]


def test_stats_empty_vault(client: TestClient) -> None:
    stats = client.get("/api/stats").json()
    assert stats["total_documents"] == 0
    assert stats["total_storage_bytes"] == 0
    assert stats["documents_by_category"] == {}
    assert stats["recent_uploads"] == []
