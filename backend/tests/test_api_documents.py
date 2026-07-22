"""Smoke tests for the document + folder route wiring."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_list_documents_empty(client: TestClient) -> None:
    response = client.get("/api/documents")

    assert response.status_code == 200
    body = response.json()
    assert body["items"] == []
    assert body["pagination"] == {
        "page": 1,
        "page_size": 20,
        "total_items": 0,
        "total_pages": 0,
    }


def test_list_documents_validates_pagination(client: TestClient) -> None:
    assert client.get("/api/documents?page=0").status_code == 422
    assert client.get("/api/documents?page_size=0").status_code == 422
    assert client.get("/api/documents?page_size=1000").status_code == 422


def test_list_documents_validates_sort_options(client: TestClient) -> None:
    assert client.get("/api/documents?sort_by=nonsense").status_code == 422
    assert client.get("/api/documents?sort_order=sideways").status_code == 422


def test_get_missing_document_returns_404(client: TestClient) -> None:
    response = client.get("/api/documents/does-not-exist")
    assert response.status_code == 404
    body = response.json()
    assert body["error"]["code"] == "DOCUMENT_NOT_FOUND"
    assert body["error"]["message"] == "Document not found"
    assert body["error"]["details"] is None


def test_create_and_list_folder(client: TestClient) -> None:
    create = client.post("/api/folders", json={"name": "Scouting"})
    assert create.status_code == 201, create.text
    created = create.json()
    assert created["name"] == "Scouting"
    assert created["parent_id"] is None
    assert created["document_count"] == 0

    listed = client.get("/api/folders")
    assert listed.status_code == 200
    items = listed.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == created["id"]
    assert items[0]["children"] == []


def test_create_folder_with_invalid_parent(client: TestClient) -> None:
    response = client.post(
        "/api/folders",
        json={"name": "Orphan", "parent_id": "does-not-exist"},
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_FOLDER"


def test_patch_folder_prevents_self_parent(client: TestClient) -> None:
    created = client.post("/api/folders", json={"name": "Root"}).json()
    response = client.patch(f"/api/folders/{created['id']}", json={"parent_id": created["id"]})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_FOLDER"


def test_delete_empty_folder_succeeds(client: TestClient) -> None:
    created = client.post("/api/folders", json={"name": "Temp"}).json()
    response = client.delete(f"/api/folders/{created['id']}")
    assert response.status_code == 204

    listed = client.get("/api/folders")
    assert listed.json()["items"] == []
