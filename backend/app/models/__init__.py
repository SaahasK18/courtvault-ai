"""SQLAlchemy ORM models.

Importing this package registers all model classes on ``Base.metadata`` so
``Base.metadata.create_all`` picks them up.
"""

from app.models.document import Document, ProcessingStatus
from app.models.folder import Folder

__all__ = ["Document", "Folder", "ProcessingStatus"]
