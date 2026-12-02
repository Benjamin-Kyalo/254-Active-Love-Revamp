"""Supabase Storage helpers for private review and approved public media.

Unreviewed files are stored in a private bucket. Only safeguarding-approved
assets deliberately published by an authorised Studio user are copied to the
public bucket. Credentials are read from Django settings and never sent to the
browser.
"""

import json
import mimetypes
import uuid
from datetime import date
from urllib.parse import quote
from urllib.request import Request, urlopen

from django.conf import settings


class StorageNotConfigured(RuntimeError):
    """Raised when the required private/public storage configuration is absent."""


class StorageOperationError(RuntimeError):
    """Raised when Supabase rejects or cannot complete a storage operation."""


def is_configured():
    return bool(
        settings.SUPABASE_URL
        and settings.SUPABASE_SERVICE_ROLE_KEY
        and settings.SUPABASE_STORAGE_BUCKET
        and settings.SUPABASE_REVIEW_BUCKET
    )


def _headers(content_type="application/json"):
    key = settings.SUPABASE_SERVICE_ROLE_KEY
    return {
        "Authorization": f"Bearer {key}",
        "apikey": key,
        "Content-Type": content_type,
    }


def _request_json(path, *, payload=None, method="POST"):
    endpoint = f"{settings.SUPABASE_URL}/storage/v1{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = Request(endpoint, data=data, headers=_headers(), method=method)
    try:
        with urlopen(request, timeout=60) as response:
            raw = response.read()
    except Exception as exc:  # urllib exposes HTTP and network failures through different types
        raise StorageOperationError("Supabase Storage could not complete the requested operation.") from exc
    if not raw:
        return {}
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return {}


def public_url(object_path):
    bucket = quote(settings.SUPABASE_STORAGE_BUCKET, safe="")
    path = quote(object_path, safe="/")
    return f"{settings.SUPABASE_URL}/storage/v1/object/public/{bucket}/{path}"


def pending_url(object_path):
    """Non-resolving placeholder: never expose a private object as a public URL."""
    return f"https://pending-review.invalid/{quote(object_path, safe='/')}"


def upload_file(*, content, filename, content_type=None):
    """Upload to the private review bucket and return private object metadata."""
    if not is_configured():
        raise StorageNotConfigured(
            "Configure SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, "
            "SUPABASE_STORAGE_BUCKET and SUPABASE_REVIEW_BUCKET. The review "
            "bucket must be private and the public bucket must be public."
        )
    safe_name = "".join(char for char in filename if char.isalnum() or char in "._-") or "file"
    object_path = f"{date.today():%Y/%m}/{uuid.uuid4().hex}-{safe_name}"
    guessed_type = content_type or mimetypes.guess_type(safe_name)[0] or "application/octet-stream"
    endpoint = (
        f"{settings.SUPABASE_URL}/storage/v1/object/"
        f"{quote(settings.SUPABASE_REVIEW_BUCKET, safe='')}/{quote(object_path, safe='/')}"
    )
    headers = _headers(guessed_type)
    headers["x-upsert"] = "false"
    request = Request(endpoint, data=content, headers=headers, method="POST")
    try:
        with urlopen(request, timeout=60) as response:
            response.read()
    except Exception as exc:
        raise StorageOperationError("The file could not be uploaded to private review storage.") from exc
    return {
        "path": object_path,
        "file_url": pending_url(object_path),
        "preview_url": create_signed_preview_url(object_path),
        "content_type": guessed_type,
    }


def create_signed_preview_url(object_path, *, expires_in=900):
    """Create a short-lived URL for authorised Studio review of a private file."""
    if not is_configured() or not object_path:
        return ""
    bucket = quote(settings.SUPABASE_REVIEW_BUCKET, safe="")
    path = quote(object_path, safe="/")
    try:
        result = _request_json(
            f"/object/sign/{bucket}/{path}",
            payload={"expiresIn": max(60, min(int(expires_in), 3600))},
        )
    except StorageOperationError:
        return ""
    signed_path = result.get("signedURL") if isinstance(result, dict) else ""
    if not signed_path:
        return ""
    if signed_path.startswith("http://") or signed_path.startswith("https://"):
        return signed_path
    return f"{settings.SUPABASE_URL}/storage/v1{signed_path}"


def promote_file(object_path):
    """Copy an approved file from private review storage to public storage."""
    if not is_configured():
        raise StorageNotConfigured("Configure both private review and public Supabase Storage buckets first.")
    if not object_path:
        raise StorageOperationError("This media record has no storage object path to publish.")
    result = _request_json(
        "/object/copy",
        payload={
            "bucketId": settings.SUPABASE_REVIEW_BUCKET,
            "sourceKey": object_path,
            "destinationBucket": settings.SUPABASE_STORAGE_BUCKET,
            "destinationKey": object_path,
            "copyMetadata": True,
        },
    )
    if not isinstance(result, dict) or not result.get("Key"):
        raise StorageOperationError("Supabase did not confirm that the media asset was copied to public storage.")
    return public_url(object_path)


def is_managed_public_file(file_url, object_path):
    """Return true only for public URLs generated for this configured bucket."""
    if not file_url or not object_path or not settings.SUPABASE_URL or not settings.SUPABASE_STORAGE_BUCKET:
        return False
    return file_url == public_url(object_path)


def delete_public_file(object_path):
    """Remove a public object when its approval or publication is revoked."""
    if not is_configured():
        raise StorageNotConfigured(
            "Configure Supabase Storage before revoking publication of a managed public asset."
        )
    if not object_path:
        raise StorageOperationError("This published media asset has no storage object path to remove.")
    bucket = quote(settings.SUPABASE_STORAGE_BUCKET, safe="")
    _request_json(
        f"/object/{bucket}",
        payload={"prefixes": [object_path]},
        method="DELETE",
    )
