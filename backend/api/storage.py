"""Minimal Supabase Storage helper using only the Python standard library.

Local PostgreSQL remains the source of truth. Supabase stores only approved
public files. Credentials are read from environment variables by settings.py.
"""

import json
import mimetypes
import uuid
from datetime import date
from urllib.parse import quote
from urllib.request import Request, urlopen

from django.conf import settings


class StorageNotConfigured(RuntimeError):
    pass


def is_configured():
    return bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY)


def public_url(object_path):
    bucket = quote(settings.SUPABASE_STORAGE_BUCKET, safe="")
    path = quote(object_path, safe="/")
    return f"{settings.SUPABASE_URL}/storage/v1/object/public/{bucket}/{path}"


def upload_file(*, content, filename, content_type=None):
    """Upload bytes to Supabase Storage and return path/public URL metadata."""
    if not is_configured():
        raise StorageNotConfigured(
            "Supabase Storage is not configured. Add SUPABASE_URL and "
            "SUPABASE_SERVICE_ROLE_KEY to the local .env file, then create the bucket."
        )
    safe_name = "".join(char for char in filename if char.isalnum() or char in "._-") or "file"
    object_path = f"{date.today():%Y/%m}/{uuid.uuid4().hex}-{safe_name}"
    guessed_type = content_type or mimetypes.guess_type(safe_name)[0] or "application/octet-stream"
    endpoint = (
        f"{settings.SUPABASE_URL}/storage/v1/object/"
        f"{quote(settings.SUPABASE_STORAGE_BUCKET, safe='')}/{quote(object_path, safe='/')}"
    )
    headers = {
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": settings.SUPABASE_ANON_KEY or settings.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": guessed_type,
        "x-upsert": "false",
    }
    request = Request(endpoint, data=content, headers=headers, method="POST")
    with urlopen(request, timeout=60) as response:
        response.read()
    return {"path": object_path, "public_url": public_url(object_path), "content_type": guessed_type}
