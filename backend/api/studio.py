"""Authenticated JSON API used by the React studio.

This module deliberately keeps the public API untouched. It exposes a small
session-authenticated API for staff users, including a manifest that describes
the editable resources so the studio can generate its own navigation and forms.
"""

from dataclasses import dataclass
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
import json
import re

from PIL import Image, UnidentifiedImageError

from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models as django_models
from django.db.models import Q
from django.utils.decorators import method_decorator
from django.utils.text import slugify
from django.views.decorators.csrf import ensure_csrf_cookie

from rest_framework import exceptions, parsers, permissions, serializers, status, viewsets
from rest_framework.authentication import CSRFCheck, SessionAuthentication
from rest_framework.response import Response
from rest_framework.views import APIView

from api import storage
from site_api import models as site_models


READ_ONLY_FIELD_NAMES = frozenset({"id", "created_at", "updated_at", "ip_hash", "user_agent"})
MEDIA_STORAGE_FIELDS = frozenset({"file_url", "storage_path", "content_type", "contains_children_faces"})

GROUPS = [
    {"key": "content", "label": "Content", "order": 1},
    {"key": "site", "label": "Site & design", "order": 2},
    {"key": "submissions", "label": "Submissions", "order": 3},
]

# Django's default pluralisation is unsuitable for a few model names. Keep the
# studio navigation professional without changing the database schema.
RESOURCE_LABELS = {
    "activities": "Activities",
    "ui-strings": "UI Strings",
    "team-members": "Team Members",
    "volunteer-opportunities": "Volunteer Opportunities",
    "home-visits": "Home Visits",
    "enquiries": "Enquiries",
}

RESOURCE_SINGULAR_LABELS = {
    "activities": "Activity",
    "ui-strings": "UI String",
    "brand": "Brand Asset",
    "enquiries": "Enquiry",
    "settings": "Site Setting",
    "team-members": "Team Member",
    "volunteer-opportunities": "Volunteer Opportunity",
    "home-visits": "Home Visit",
}

# Curated navigation order keeps the everyday content at the top of each
# studio group instead of sorting everything alphabetically.
RESOURCE_ORDER = {
    "pages": 10,
    "activities": 20,
    "home-visits": 30,
    "field-notes": 35,
    "media-assets": 40,
    "team-members": 50,
    "support-requests": 60,
    "volunteer-opportunities": 70,
    "contributions": 80,
    "reports": 90,
    "page-sections": 100,
    "ui-strings": 110,
    "brand": 10,
    "themes": 20,
    "settings": 30,
    "enquiries": 10,
    "newsletter-subscribers": 20,
    "volunteer-interests": 30,
    "support-offers": 40,
}

CONTENT_ACTIONS = ("publish", "draft", "archive", "approve_safeguarding")
SUBMISSION_ACTIONS = ("in_progress", "resolved", "spam")
ACTIVATION_ACTIONS = ("activate", "deactivate")

ACTION_UPDATES = {
    "publish": {"status": site_models.Status.PUBLISHED},
    "draft": {"status": site_models.Status.DRAFT},
    "archive": {"status": site_models.Status.ARCHIVED},
    "approve_safeguarding": {"safeguarding_approved": True},
    "in_progress": {"status": site_models.SubmissionStatus.IN_PROGRESS},
    "resolved": {"status": site_models.SubmissionStatus.RESOLVED},
    "spam": {"status": site_models.SubmissionStatus.SPAM},
}

STATUS_LOG_ACTIONS = {
    site_models.Status.PUBLISHED: "publish",
    site_models.Status.DRAFT: "draft",
    site_models.Status.ARCHIVED: "archive",
    site_models.SubmissionStatus.IN_PROGRESS: "in_progress",
    site_models.SubmissionStatus.RESOLVED: "resolved",
    site_models.SubmissionStatus.SPAM: "spam",
}

SENSITIVE_LOG_FIELDS = frozenset({"password"})

SEARCH_CANDIDATES = (
    "title",
    "name",
    "role",
    "label",
    "key",
    "slug",
    "summary",
    "description",
    "body",
    "notes",
    "value",
    "message",
    "email",
    "contributor_name",
    "alt_text",
    "storage_path",
    "meta_title",
    "meta_description",
    "phone",
    "organisation",
    "category",
    "content_type",
    "home_name",
    "area",
    "support_focus",
    "support_theme",
    "quote_attribution",
)

FILTER_CANDIDATES = (
    "status",
    "safeguarding_approved",
    "is_active",
    "category",
    "kind",
    "template",
    "scope",
    "enquiry_type",
    "contribution_type",
    "show_wordmark",
    "contains_children_faces",
    "consent_confirmed",
    "is_featured",
    "support_theme",
    "area",
    "home_visit",
)

YEAR_FIELDS = (
    "published_at", "activity_date", "visited_on", "received_at", "needed_by",
    "closes_at", "created_at",
)

LIST_FIELDS = {
    "pages": ("id", "title", "slug", "status", "safeguarding_approved", "updated_at"),
    "page-sections": ("id", "page", "label", "kind", "order"),
    "settings": ("id", "label", "key", "kind", "value"),
    "ui-strings": ("id", "key", "category", "value", "is_active", "updated_at"),
    "themes": ("id", "name", "slug", "scope", "is_active", "updated_at"),
    "brand": ("id", "name", "is_active", "show_wordmark", "updated_at"),
    "media-assets": ("id", "title", "content_type", "status", "safeguarding_approved", "created_at"),
    "activities": ("id", "title", "activity_date", "category", "status", "safeguarding_approved"),
    "home-visits": ("id", "home_name", "area", "visited_on", "status", "safeguarding_approved", "consent_confirmed"),
    "contributions": ("id", "title", "contributor_name", "received_at", "status"),
    "reports": ("id", "title", "published_at", "status", "safeguarding_approved"),
    "field-notes": ("id", "title", "category", "published_at", "status", "safeguarding_approved"),
    "support-requests": ("id", "title", "category", "needed_by", "status"),
    "volunteer-opportunities": ("id", "title", "location", "closes_at", "status"),
    "team-members": ("id", "name", "role", "order", "is_active", "status", "safeguarding_approved"),
    "enquiries": ("id", "name", "email", "enquiry_type", "status", "created_at"),
    "newsletter-subscribers": ("id", "email", "status", "created_at"),
    "volunteer-interests": ("id", "name", "email", "opportunity", "status", "created_at"),
    "support-offers": ("id", "name", "email", "support_request", "status", "created_at"),
}


@dataclass(frozen=True)
class StudioResource:
    key: str
    model: type
    group: str
    label: str
    singular_label: str
    actions: tuple
    list_fields: tuple
    search_fields: tuple
    filters: tuple

    @property
    def endpoint(self):
        return f"/api/studio/{self.key}/"


def model_field_names(model):
    return [field.name for field in model._meta.fields] + [field.name for field in model._meta.many_to_many]


def has_field(model, name):
    return name in model_field_names(model)


def make_resource(key, model, group, actions=()):
    names = model_field_names(model)
    return StudioResource(
        key=key,
        model=model,
        group=group,
        label=RESOURCE_LABELS.get(
            key, str(model._meta.verbose_name_plural).replace("_", " ").title()
        ),
        singular_label=RESOURCE_SINGULAR_LABELS.get(
            key, str(model._meta.verbose_name).replace("_", " ").title()
        ),
        actions=tuple(actions),
        list_fields=tuple(name for name in LIST_FIELDS[key] if name in names),
        search_fields=tuple(name for name in SEARCH_CANDIDATES if name in names),
        filters=tuple(
            [name for name in FILTER_CANDIDATES if name in names]
            + (["year"] if any(name in names for name in YEAR_FIELDS) else [])
        ),
    )


RESOURCES = {
    resource.key: resource
    for resource in (
        make_resource("pages", site_models.Page, "content", CONTENT_ACTIONS),
        make_resource("page-sections", site_models.PageSection, "content"),
        make_resource("settings", site_models.SiteSetting, "site"),
        make_resource("ui-strings", site_models.UiString, "site"),
        make_resource("themes", site_models.Theme, "site", ACTIVATION_ACTIONS),
        make_resource("brand", site_models.BrandAsset, "site", ACTIVATION_ACTIONS),
        make_resource("media-assets", site_models.MediaAsset, "content", CONTENT_ACTIONS),
        make_resource("activities", site_models.Activity, "content", CONTENT_ACTIONS),
        make_resource("home-visits", site_models.HomeVisit, "content", CONTENT_ACTIONS),
        make_resource("contributions", site_models.Contribution, "content", CONTENT_ACTIONS),
        make_resource("reports", site_models.Report, "content", CONTENT_ACTIONS),
        make_resource("field-notes", site_models.FieldNote, "content", CONTENT_ACTIONS),
        make_resource("support-requests", site_models.SupportRequest, "content", CONTENT_ACTIONS),
        make_resource("volunteer-opportunities", site_models.VolunteerOpportunity, "content", CONTENT_ACTIONS),
        make_resource("team-members", site_models.TeamMember, "content", CONTENT_ACTIONS),
        make_resource("enquiries", site_models.Enquiry, "submissions", SUBMISSION_ACTIONS),
        make_resource("newsletter-subscribers", site_models.NewsletterSubscriber, "submissions", SUBMISSION_ACTIONS),
        make_resource("volunteer-interests", site_models.VolunteerInterest, "submissions", SUBMISSION_ACTIONS),
        make_resource("support-offers", site_models.SupportOffer, "submissions", SUBMISSION_ACTIONS),
    )
}

RESOURCE_KEYS_BY_MODEL = {resource.model: resource.key for resource in RESOURCES.values()}


def safe_log_value(value):
    """Return a compact JSON-safe representation of a model value."""
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, Decimal):
        return str(value)
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, (list, tuple, set)):
        return [safe_log_value(item) for item in value]
    if isinstance(value, dict):
        return {str(key): safe_log_value(item) for key, item in value.items()}
    if hasattr(value, "name") and not hasattr(value, "_meta"):
        return str(value.name)
    if hasattr(value, "pk"):
        return value.pk
    return str(value)


def snapshot_record(instance):
    """Capture editable field values so audit changes stay readable."""
    snapshot = {}
    for field in instance._meta.fields:
        if field.name in READ_ONLY_FIELD_NAMES or field.name in SENSITIVE_LOG_FIELDS:
            continue
        value = getattr(instance, field.name)
        if field.is_relation and value is not None:
            value = getattr(value, "pk", value)
        snapshot[field.name] = safe_log_value(value)
    for field in instance._meta.many_to_many:
        snapshot[field.name] = [
            safe_log_value(getattr(item, "pk", item)) for item in getattr(instance, field.name).all()
        ]
    return snapshot


def record_changes(before, after):
    return [
        {"field": name, "from": before.get(name), "to": after.get(name)}
        for name in sorted(set(before) | set(after))
        if before.get(name) != after.get(name)
    ]


def update_changes(instance, updates):
    return [
        {"field": name, "from": safe_log_value(getattr(instance, name, None)), "to": safe_log_value(value)}
        for name, value in updates.items()
    ]


def log_action_for_changes(changes):
    by_field = {change["field"]: change for change in changes}
    status = by_field.get("status")
    if status and str(status["to"]) in STATUS_LOG_ACTIONS:
        return STATUS_LOG_ACTIONS[str(status["to"])]
    safeguarding = by_field.get("safeguarding_approved")
    if safeguarding and safeguarding["to"] is True:
        return site_models.StudioLogAction.APPROVE_SAFEGUARDING
    is_active = by_field.get("is_active")
    if is_active:
        return site_models.StudioLogAction.ACTIVATE if is_active["to"] else site_models.StudioLogAction.DEACTIVATE
    return site_models.StudioLogAction.UPDATE


def action_label(action):
    return dict(site_models.StudioLogAction.choices).get(action, str(action).replace("_", " ").title())


def log_payload(log):
    return {
        "id": log.pk,
        "created_at": log.created_at,
        "user": log.username or (log.user.username if log.user else ""),
        "action": log.action,
        "actionLabel": log.get_action_display(),
        "resource": log.resource,
        "resourceKey": log.resource_key,
        "recordId": log.record_id,
        "recordLabel": log.record_label,
        "summary": log.summary,
        "changes": log.changes,
    }


def log_studio_action(
    request,
    action,
    *,
    resource_key="",
    record=None,
    record_label="",
    record_id="",
    summary="",
    changes=None,
    user=None,
    username="",
):
    """Write a studio audit event without touching public API data."""
    actor = user if user is not None else getattr(request, "user", None)
    if actor is not None and not getattr(actor, "is_authenticated", False):
        actor = None
    actor_name = getattr(actor, "username", "") if actor else ""
    resource = RESOURCES[resource_key].label if resource_key in RESOURCES else resource_key
    record_label = str(record_label or (record if record is not None else ""))[:240]
    if not record_id and record is not None and getattr(record, "pk", None) is not None:
        record_id = str(record.pk)
    if not summary:
        subject = record_label or resource or "Studio"
        summary = f"{action_label(action)} — {subject}"
    site_models.StudioLog.objects.create(
        user=actor,
        username=username or actor_name,
        action=action,
        resource=resource[:80],
        resource_key=resource_key[:80],
        record_id=str(record_id)[:40],
        record_label=record_label,
        summary=summary[:500],
        changes=changes or [],
    )


def mark_page_for_review(request, page):
    """Return a page to draft whenever its section content changes."""
    before = snapshot_record(page)
    page.status = site_models.Status.DRAFT
    page.safeguarding_approved = False
    page.save(update_fields=["status", "safeguarding_approved", "updated_at"])
    changes = record_changes(before, snapshot_record(page))
    if changes:
        action = log_action_for_changes(changes)
        log_studio_action(
            request,
            action,
            resource_key="pages",
            record=page,
            changes=changes,
            summary=f"Returned page for review after section changes: {page}",
        )


def enforce_csrf(request):
    """Enforce CSRF on unsafe studio requests, including anonymous login."""
    underlying = getattr(request, "_request", request)
    check = CSRFCheck(lambda received: None)
    check.process_request(underlying)
    reason = check.process_view(underlying, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f"CSRF Failed: {reason}")


class StudioCSRFMixin:
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method not in {"GET", "HEAD", "OPTIONS", "TRACE"}:
            enforce_csrf(request)


STUDIO_ROLE_NAMES = (
    "Studio Administrator",
    "Content Editor",
    "Finance & Reporting",
    "Safeguarding Reviewer",
    "Read-only Viewer",
)

STUDIO_READ_METHODS = {"GET", "HEAD", "OPTIONS"}
STUDIO_WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
CONTENT_RESOURCES = {
    "pages", "page-sections", "media-assets", "activities", "home-visits",
    "field-notes", "support-requests", "volunteer-opportunities", "team-members",
    "ui-strings",
}
SAFEGUARDING_RESOURCES = {
    "pages", "media-assets", "activities", "home-visits", "field-notes", "reports",
    "support-requests", "volunteer-opportunities", "team-members",
}
PUBLIC_IMAGE_REFERENCE_FIELDS = {
    "pages": ("hero_image_url",),
    "activities": ("image_url",),
    "home-visits": ("image_url",),
    "field-notes": ("image_url",),
    "support-requests": ("image_url",),
    "team-members": ("photo",),
}


class _ImageReferenceParser(HTMLParser):
    """Collect image URLs used by trusted CMS markup for review validation."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.urls = []
        self.in_style = False

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag.lower() == "img":
            if values.get("src"):
                self.urls.append(values["src"].strip())
            if values.get("srcset"):
                self.urls.extend(
                    candidate.strip().split()[0]
                    for candidate in values["srcset"].split(",")
                    if candidate.strip()
                )
        if tag.lower() == "source" and values.get("srcset"):
            self.urls.extend(
                candidate.strip().split()[0]
                for candidate in values["srcset"].split(",")
                if candidate.strip()
            )
        if tag.lower() == "video" and values.get("poster"):
            self.urls.append(values["poster"].strip())
        if tag.lower() == "image":
            image_href = values.get("href") or values.get("xlink:href")
            if image_href:
                self.urls.append(image_href.strip())
        if tag.lower() == "style":
            self.in_style = True
        if values.get("style"):
            self.urls.extend(re.findall(r"url\(['\"]?(.*?)['\"]?\)", values["style"], re.IGNORECASE))
        if values.get("background"):
            self.urls.append(values["background"].strip())

    def handle_endtag(self, tag):
        if tag.lower() == "style":
            self.in_style = False

    def handle_data(self, data):
        if self.in_style:
            self.urls.extend(re.findall(r"url\(['\"]?(.*?)['\"]?\)", data, re.IGNORECASE))


def is_published_image_asset(url):
    return site_models.MediaAsset.objects.filter(
        file_url=url,
        content_type__startswith="image/",
        status=site_models.Status.PUBLISHED,
        safeguarding_approved=True,
    ).exists()

ROLE_RESOURCE_METHODS = {
    "Content Editor": {key: STUDIO_READ_METHODS | STUDIO_WRITE_METHODS for key in CONTENT_RESOURCES},
    "Finance & Reporting": {
        "contributions": STUDIO_READ_METHODS | STUDIO_WRITE_METHODS,
        "reports": STUDIO_READ_METHODS | STUDIO_WRITE_METHODS,
        "activities": STUDIO_READ_METHODS,
        "field-notes": STUDIO_READ_METHODS,
        "pages": STUDIO_READ_METHODS,
    },
    "Safeguarding Reviewer": {
        key: STUDIO_READ_METHODS | {"PATCH"} for key in SAFEGUARDING_RESOURCES
    },
    "Read-only Viewer": {
        key: STUDIO_READ_METHODS for key in (
            "pages", "page-sections", "themes", "brand", "media-assets", "activities",
            "home-visits", "reports", "field-notes", "volunteer-opportunities",
            "team-members",
        )
    },
}


def studio_roles_for(user):
    if not user or not getattr(user, "is_authenticated", False):
        return set()
    return set(user.groups.filter(name__in=STUDIO_ROLE_NAMES).values_list("name", flat=True))


def is_studio_administrator(user):
    return bool(user and user.is_authenticated and (user.is_superuser or "Studio Administrator" in studio_roles_for(user)))


OVERRIDE_ACTIONS = frozenset({"publish", "approve_safeguarding"})
OVERRIDE_REASON_MIN_LENGTH = 10


def public_action_restrictions(obj, resource_key, action):
    """Describe the safeguards that would normally block a public action."""
    restrictions = []
    if action == "publish":
        if hasattr(obj, "safeguarding_approved") and not obj.safeguarding_approved:
            restrictions.append("Safeguarding approval is not recorded.")
        if getattr(obj, "contains_children_faces", False):
            restrictions.append("The media is flagged as containing identifiable children's faces.")
        if resource_key == "home-visits" and not getattr(obj, "consent_confirmed", False):
            restrictions.append("Consent from the home is not confirmed.")
    elif action == "approve_safeguarding" and resource_key == "media-assets":
        if getattr(obj, "contains_children_faces", False):
            restrictions.append("The media is flagged as containing identifiable children's faces.")
    return restrictions


def build_override_offer(request, resource_key, targets, action):
    """Return a preview of an administrator override, or None for other roles."""
    if not is_studio_administrator(request.user):
        return None
    records = []
    restrictions = set()
    for obj in targets:
        items = public_action_restrictions(obj, resource_key, action)
        if not items:
            continue
        restrictions.update(items)
        records.append({"id": str(obj.pk), "label": str(obj), "restrictions": items})
    if not records:
        return None
    return {
        "allowed": True,
        "resource": resource_key,
        "action": action,
        "ids": [record["id"] for record in records],
        "restrictions": sorted(restrictions),
        "records": records,
        "reasonRequired": True,
    }


def override_failure_response(request, resource_key, targets, action):
    offer = build_override_offer(request, resource_key, targets, action)
    restrictions = sorted({
        item
        for obj in targets
        for item in public_action_restrictions(obj, resource_key, action)
    })
    detail = "This action is blocked because " + " ".join(restrictions) if restrictions else "This action is blocked by a publication safeguard."
    if offer is None:
        return None
    return Response(
        {"detail": detail, "override": offer},
        status=status.HTTP_409_CONFLICT,
    )


def override_details(request):
    """Validate an administrator override reason and return it."""
    if not is_studio_administrator(request.user):
        raise exceptions.PermissionDenied(
            "Only a studio administrator can override publication safeguards."
        )
    reason = str(request.data.get("reason") or request.data.get("override_reason") or "").strip()
    if len(reason) < OVERRIDE_REASON_MIN_LENGTH:
        raise exceptions.ValidationError({
            "reason": [
                f"Give a short reason (at least {OVERRIDE_REASON_MIN_LENGTH} characters) so the override is clear in the audit log."
            ]
        })
    return reason


def role_can_access_resource(user, resource_key, method):
    if is_studio_administrator(user):
        return True
    roles = studio_roles_for(user)
    if not roles:
        # Backwards compatibility until the role groups have been created. Once the
        # setup command is run, unassigned staff are denied by default.
        from django.contrib.auth.models import Group
        configured = Group.objects.filter(name__in=STUDIO_ROLE_NAMES).exists()
        return bool(user and user.is_staff and user.is_active and not configured)
    return any(method in ROLE_RESOURCE_METHODS.get(role, {}).get(resource_key, set()) for role in roles)


class IsStudioStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_staff and user.is_active):
            return False

        resource_key = getattr(view, "resource_key", None)
        if resource_key:
            return role_can_access_resource(user, resource_key, request.method)

        from django.contrib.auth.models import Group
        roles_configured = Group.objects.filter(name__in=STUDIO_ROLE_NAMES).exists()
        if user.is_superuser or not roles_configured:
            return True
        return bool(studio_roles_for(user))


class IsStudioAdministrator(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user and request.user.is_authenticated and request.user.is_staff
            and request.user.is_active and is_studio_administrator(request.user)
        )


class StudioAPIView(StudioCSRFMixin, APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [permissions.IsAuthenticated]


class StaffStudioAPIView(StudioAPIView):
    permission_classes = [IsStudioStaff]


def user_payload(user):
    if not user or not user.is_authenticated:
        return None
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "is_staff": user.is_staff,
        "is_superuser": user.is_superuser,
        "roles": sorted(studio_roles_for(user)),
    }


class SessionView(StudioAPIView):
    permission_classes = [permissions.AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response(
            {
                "authenticated": bool(request.user and request.user.is_authenticated),
                "user": user_payload(request.user),
            }
        )


class LoginView(StudioAPIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        username = str(request.data.get("username") or "").strip()
        password = request.data.get("password") or ""
        user = authenticate(request=request._request, username=username, password=password)
        if user is None:
            log_studio_action(
                request._request,
                site_models.StudioLogAction.LOGIN_FAILED,
                username=username,
                summary=f"Failed sign-in attempt for {username or 'an unknown user'}",
            )
            return Response(
                {"detail": "Invalid username or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        login(request._request, user)
        log_studio_action(
            request._request,
            site_models.StudioLogAction.LOGIN,
            user=user,
            summary=f"Signed in as {user.username}",
        )
        return Response(user_payload(user))


class LogoutView(StudioAPIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        actor = request.user if getattr(request.user, "is_authenticated", False) else None
        if actor:
            log_studio_action(
                request._request,
                site_models.StudioLogAction.LOGOUT,
                user=actor,
                summary=f"Signed out {actor.username}",
            )
        logout(request._request)
        return Response({"detail": "Logged out."})


def truthy(value):
    if isinstance(value, bool):
        return value
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def validate_public_image_references(resource_key, payload):
    """Require public-facing image fields and CMS markup to use reviewed media."""
    fields = PUBLIC_IMAGE_REFERENCE_FIELDS.get(resource_key, ())
    for field_name in fields:
        url = str(payload.get(field_name) or "").strip()
        if url and not is_published_image_asset(url):
            raise exceptions.ValidationError({
                field_name: [
                    "Choose an image from Media Assets that has passed safeguarding review and been published. "
                    "Direct image uploads and unreviewed external image URLs are not accepted here."
                ]
            })

    if resource_key == "page-sections" and payload.get("body"):
        parser = _ImageReferenceParser()
        parser.feed(str(payload.get("body") or ""))
        unapproved = [url for url in parser.urls if not is_published_image_asset(url)]
        if unapproved:
            raise exceptions.ValidationError({
                "body": [
                    "Every image in page content must use a Media Assets URL that has passed safeguarding review and been published. "
                    "Remove unreviewed image URLs and upload them through Studio media review first."
                ]
            })


class PasswordView(StudioAPIView):
    def post(self, request):
        user = request.user
        old_password = request.data.get("old_password") or ""
        new_password = request.data.get("new_password") or ""
        errors = {}
        if not user.check_password(old_password):
            errors["old_password"] = ["The old password is incorrect."]
        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            errors["new_password"] = list(exc.messages)
        if errors:
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(new_password)
        user.save(update_fields=["password"])
        update_session_auth_hash(request._request, user)
        log_studio_action(
            request._request,
            site_models.StudioLogAction.PASSWORD_CHANGE,
            user=user,
            summary=f"Password changed for {user.username}",
        )
        return Response({"detail": "Password updated."})


def field_type(field):
    if isinstance(field, django_models.ForeignKey) or isinstance(field, django_models.ManyToManyField):
        return "relation"
    if isinstance(field, django_models.FileField):
        return "file"
    if isinstance(field, django_models.BooleanField):
        return "boolean"
    if isinstance(field, django_models.DateTimeField):
        return "datetime"
    if isinstance(field, django_models.DateField):
        return "date"
    if isinstance(field, (django_models.IntegerField, django_models.DecimalField, django_models.FloatField)):
        return "number"
    if isinstance(field, django_models.EmailField):
        return "email"
    if isinstance(field, django_models.URLField):
        return "url"
    if field.choices:
        return "select"
    if isinstance(field, django_models.TextField):
        return "textarea"
    return "text"


def field_choices(field):
    if not field.choices:
        return []
    return [{"value": value, "label": str(label)} for value, label in field.choices]


def is_hex_colour(field):
    from django.core.validators import RegexValidator

    return any(
        isinstance(validator, RegexValidator)
        and getattr(validator.regex, "pattern", "") == r"^#[0-9A-Fa-f]{6}$"
        for validator in field.validators
    )


NO_DEFAULT = object()


def json_field_default(field):
    """Return a JSON-safe model default so new studio forms start valid."""
    if not field.has_default():
        return NO_DEFAULT
    try:
        value = field.get_default()
    except Exception:
        return NO_DEFAULT
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return NO_DEFAULT


def describe_field(model, name):
    field = model._meta.get_field(name)
    auto_timestamp = bool(getattr(field, "auto_now", False) or getattr(field, "auto_now_add", False))
    related_model = getattr(field, "related_model", None)
    resource_key = RESOURCE_KEYS_BY_MODEL.get(model)
    widget = "color" if is_hex_colour(field) else None
    if resource_key and name in PUBLIC_IMAGE_REFERENCE_FIELDS.get(resource_key, ()):
        widget = "media"
    description = {
        "name": name,
        "label": str(field.verbose_name).replace("_", " ").title(),
        "type": field_type(field),
        "required": bool(
            field.editable
            and not field.blank
            and not field.null
            and not field.has_default()
            and not field.primary_key
            and not auto_timestamp
        ),
        "read_only": bool(
            name in READ_ONLY_FIELD_NAMES
            or (model is site_models.MediaAsset and name in MEDIA_STORAGE_FIELDS)
            or not field.editable
            or auto_timestamp
        ),
        "choices": field_choices(field),
        "relatedResource": RESOURCE_KEYS_BY_MODEL.get(related_model) if related_model else None,
        "widget": widget,
        "help_text": str(field.help_text or ""),
    }
    default = json_field_default(field)
    if default is not NO_DEFAULT:
        description["default"] = default
    return description


def manifest_resource(resource, user=None):
    allowed_methods = [
        method for method in ("GET", "POST", "PUT", "PATCH", "DELETE")
        if user is None or role_can_access_resource(user, resource.key, method)
    ]
    roles = studio_roles_for(user) if user is not None else set()
    if user is not None and is_studio_administrator(user):
        actions = list(resource.actions)
    elif "Safeguarding Reviewer" in roles:
        actions = [action for action in resource.actions if action == "approve_safeguarding"]
    elif "Content Editor" in roles:
        actions = [action for action in resource.actions if action != "approve_safeguarding"]
    elif "Finance & Reporting" in roles:
        actions = [action for action in resource.actions if action in CONTENT_ACTIONS and action != "approve_safeguarding"]
    elif "Read-only Viewer" in roles:
        actions = []
    else:
        actions = list(resource.actions)
    return {
        "key": resource.key,
        "label": resource.label,
        "singularLabel": resource.singular_label,
        "group": resource.group,
        "order": RESOURCE_ORDER.get(resource.key, 500),
        "endpoint": resource.endpoint,
        "fields": [describe_field(resource.model, name) for name in model_field_names(resource.model)],
        "listFields": list(resource.list_fields),
        "searchFields": list(resource.search_fields),
        "filters": list(resource.filters),
        "actions": actions,
        "allowedMethods": allowed_methods,
    }


class ManifestView(StaffStudioAPIView):
    def get(self, request):
        return Response(
            {
                "groups": [dict(group) for group in GROUPS],
                "roles": sorted(studio_roles_for(request.user)),
                "canOverride": is_studio_administrator(request.user),
                "resources": [
                    manifest_resource(resource, request.user)
                    for resource in RESOURCES.values()
                    if role_can_access_resource(request.user, resource.key, "GET")
                ],
            }
        )


def studio_url(key, pk=None):
    path = f"/studio/resources/{key}/"
    return f"{path}{pk}/" if pk is not None else path


class DashboardView(StaffStudioAPIView):
    def get(self, request):
        note_model = site_models.FieldNote
        activity_model = site_models.Activity
        media_model = site_models.MediaAsset
        submission_sources = (
            (site_models.Enquiry, "enquiries"),
            (site_models.VolunteerInterest, "volunteer-interests"),
            (site_models.SupportOffer, "support-offers"),
            (site_models.NewsletterSubscriber, "newsletter-subscribers"),
        )
        visible_submission_sources = [
            (model, key) for model, key in submission_sources
            if role_can_access_resource(request.user, key, "GET")
        ]
        new_submissions = sum(
            model.objects.filter(status=site_models.SubmissionStatus.NEW).count()
            for model, _key in visible_submission_sources
        )
        review_sources = (
            (note_model, "field-notes"),
            (activity_model, "activities"),
            (site_models.HomeVisit, "home-visits"),
            (media_model, "media-assets"),
        )
        visible_review_sources = [
            (model, key) for model, key in review_sources
            if role_can_access_resource(request.user, key, "GET")
        ]
        pending_review = sum(
            model.objects.filter(safeguarding_approved=False).count()
            for model, _key in visible_review_sources
        )
        draft_notes = note_model.objects.filter(status=site_models.Status.DRAFT).count()

        metrics = [
            {
                "label": "Published pages",
                "value": site_models.Page.objects.public().count(),
                "note": "Live on the website",
                "url": studio_url("pages"),
                "tone": "forest",
            },
            {
                "label": "Published Field Notes",
                "value": note_model.objects.public().count(),
                "note": f"{draft_notes} draft record(s) waiting",
                "url": studio_url("field-notes"),
                "tone": "green",
            },
            {
                "label": "New submissions",
                "value": new_submissions,
                "note": "Messages, volunteers and offers",
                "url": studio_url("enquiries"),
                "tone": "gold",
            },
            {
                "label": "Safeguarding review",
                "value": pending_review,
                "note": "Records needing approval",
                "url": studio_url("media-assets"),
                "tone": "coral",
            },
        ]

        metrics = [
            metric for metric in metrics
            if role_can_access_resource(request.user, metric["url"].rstrip("/").split("/")[-1], "GET")
        ]
        if visible_submission_sources:
            metrics = [
                metric for metric in metrics
                if metric["label"] != "New submissions"
            ] + [{
                "label": "New submissions",
                "value": new_submissions,
                "note": "Messages, volunteers and offers",
                "url": studio_url(visible_submission_sources[0][1]),
                "tone": "gold",
            }]
        else:
            metrics = [metric for metric in metrics if metric["label"] != "New submissions"]

        recent_sources = (
            (note_model, "Field Note", "field-notes"),
            (site_models.Enquiry, "Enquiry", "enquiries"),
            (site_models.VolunteerInterest, "Volunteer", "volunteer-interests"),
            (site_models.SupportOffer, "Support offer", "support-offers"),
            (activity_model, "Activity", "activities"),
        )
        recent_records = []
        for model, record_type, key in recent_sources:
            if not role_can_access_resource(request.user, key, "GET"):
                continue
            for obj in model.objects.order_by("-created_at")[:3]:
                recent_records.append(
                    {
                        "type": record_type,
                        "title": str(obj),
                        "status": obj.get_status_display(),
                        "date": obj.created_at,
                        "url": studio_url(key, obj.pk),
                    }
                )
        recent_records.sort(key=lambda item: item["date"], reverse=True)
        recent_records = recent_records[:6]

        attention = []
        for note in (note_model.objects.filter(status=site_models.Status.DRAFT).order_by("-updated_at")[:3]
                     if role_can_access_resource(request.user, "field-notes", "GET") else []):
            attention.append(
                {
                    "title": note.title,
                    "note": "Draft Field Note — review before publishing",
                    "url": studio_url("field-notes", note.pk),
                }
            )
        for media in (media_model.objects.filter(safeguarding_approved=False).order_by("-created_at")[:2]
                      if role_can_access_resource(request.user, "media-assets", "GET") else []):
            attention.append(
                {
                    "title": media.title,
                    "note": "Media asset — safeguarding approval required",
                    "url": studio_url("media-assets", media.pk),
                }
            )

        recent_activity = (
            [log_payload(log) for log in site_models.StudioLog.objects.select_related("user").all()[:5]]
            if is_studio_administrator(request.user)
            else []
        )

        return Response(
            {
                "metrics": metrics,
                "recent_records": recent_records,
                "attention": attention,
                "pending_review": pending_review,
                "recent_activity": recent_activity,
            }
        )


class LogsView(StaffStudioAPIView):
    """Read-only audit trail for platform administrators."""
    permission_classes = [IsStudioAdministrator]

    def get(self, request):
        queryset = site_models.StudioLog.objects.select_related("user").all()

        action = str(request.query_params.get("action") or "").strip()
        resource_key = str(request.query_params.get("resource") or "").strip()
        query = str(request.query_params.get("q") or "").strip()
        if action:
            queryset = queryset.filter(action=action)
        if resource_key in RESOURCES:
            queryset = queryset.filter(resource_key=resource_key)
        if query:
            queryset = queryset.filter(
                Q(summary__icontains=query)
                | Q(record_label__icontains=query)
                | Q(username__icontains=query)
                | Q(resource__icontains=query)
                | Q(action__icontains=query)
            )

        total = queryset.count()
        try:
            limit = int(request.query_params.get("limit", 100))
        except (TypeError, ValueError):
            limit = 100
        limit = min(max(limit, 1), 500)

        return Response(
            {
                "count": total,
                "results": [log_payload(log) for log in queryset[:limit]],
                "actions": [{"value": value, "label": label} for value, label in site_models.StudioLogAction.choices],
                "resources": [
                    {"value": resource.key, "label": resource.label} for resource in RESOURCES.values()
                ],
            }
        )


class BulkActionView(StaffStudioAPIView):
    def post(self, request):
        key = str(request.data.get("resource") or "").strip()
        resource = RESOURCES.get(key)
        if resource is None:
            return Response(
                {"detail": f"Unknown resource: {key or '(empty)'}. Choose one of: {', '.join(RESOURCES)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        action = str(request.data.get("action") or "").strip()
        if key == "media-assets" and action in {"draft", "archive"}:
            return Response(
                {"detail": "Change media publication one record at a time so its public storage object can be safely removed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if action not in resource.actions:
            return Response(
                {"detail": f"Action '{action or '(empty)'}' is not available for {key}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not is_studio_administrator(request.user):
            roles = studio_roles_for(request.user)
            if not roles and role_can_access_resource(request.user, key, "POST"):
                allowed = True
            else:
                allowed = False
            if "Safeguarding Reviewer" in roles:
                allowed = action == "approve_safeguarding" and key in SAFEGUARDING_RESOURCES
            if "Content Editor" in roles:
                allowed = allowed or (key in CONTENT_RESOURCES and action != "approve_safeguarding")
            if "Finance & Reporting" in roles:
                allowed = allowed or (key in {"contributions", "reports"} and action in CONTENT_ACTIONS and action != "approve_safeguarding")
            if not allowed:
                raise exceptions.PermissionDenied("Your studio role cannot perform this action.")

        raw_ids = request.data.get("ids")
        if not isinstance(raw_ids, (list, tuple)):
            return Response({"detail": "ids must be a list of record IDs."}, status=status.HTTP_400_BAD_REQUEST)
        pks = []
        for value in raw_ids:
            try:
                pks.append(int(value))
            except (TypeError, ValueError):
                return Response({"detail": "ids must contain only integer record IDs."}, status=status.HTTP_400_BAD_REQUEST)

        targets = list(resource.model.objects.filter(pk__in=pks))
        if action in OVERRIDE_ACTIONS:
            restricted = [
                obj for obj in targets
                if public_action_restrictions(obj, key, action)
            ]
            if restricted:
                blocked = override_failure_response(request, key, targets, action)
                if blocked is not None:
                    return blocked
                restrictions = sorted({
                    item for obj in restricted
                    for item in public_action_restrictions(obj, key, action)
                })
                return Response(
                    {"detail": "This action is blocked because " + " ".join(restrictions)},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        if action in ACTIVATION_ACTIONS:
            is_active = action == "activate"
            before = {obj.pk: snapshot_record(obj) for obj in targets}
            for obj in targets:
                obj.is_active = is_active
                obj.save(update_fields=["is_active"])
            for obj in targets:
                changes = record_changes(before[obj.pk], snapshot_record(obj))
                log_studio_action(
                    request,
                    action,
                    resource_key=key,
                    record=obj,
                    changes=changes,
                    summary=f"Bulk {action_label(action)} — {resource.label}: {obj}",
                )
            updated = len(targets)
        else:
            updates = dict(ACTION_UPDATES[action])
            if key == "team-members" and action == "publish":
                # The public team endpoint requires is_active as well as
                # published + safeguarding approval, so publishing a member
                # must also make them visible.
                updates["is_active"] = True
            # Publish media only after the asset is approved and the private-to-public
            # storage copy succeeds. Other resources retain the existing bulk update.
            if key == "media-assets" and action in {"publish", "approve_safeguarding"}:
                prepared = []
                try:
                    for obj in targets:
                        next_status = updates.get("status", obj.status)
                        next_approved = updates.get("safeguarding_approved", obj.safeguarding_approved)
                        if action == "approve_safeguarding" and obj.status == site_models.Status.PUBLISHED:
                            next_status = site_models.Status.DRAFT
                        next_url = obj.file_url
                        if next_status == site_models.Status.PUBLISHED and next_approved:
                            if ".invalid/" in (obj.file_url or ""):
                                next_url = storage.promote_file(obj.storage_path)
                        elif obj.status == site_models.Status.PUBLISHED and storage.is_managed_public_file(obj.file_url, obj.storage_path):
                            storage.delete_public_file(obj.storage_path)
                            next_url = storage.pending_url(obj.storage_path)
                        prepared.append((obj, next_url))
                except (storage.StorageNotConfigured, storage.StorageOperationError) as exc:
                    return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
                updated = 0
                for obj, next_url in prepared:
                    before = snapshot_record(obj)
                    for field, value in updates.items():
                        setattr(obj, field, value)
                    if action == "approve_safeguarding" and obj.status == site_models.Status.PUBLISHED:
                        obj.status = site_models.Status.DRAFT
                    if next_url != obj.file_url:
                        obj.file_url = next_url
                    obj.save()
                    changes = record_changes(before, snapshot_record(obj))
                    log_studio_action(
                        request,
                        action,
                        resource_key=key,
                        record=obj,
                        changes=changes,
                        summary=f"Bulk {action_label(action)} — {resource.label}: {obj}",
                    )
                    updated += 1
            else:
                for obj in targets:
                    object_updates = dict(updates)
                    if action == "approve_safeguarding" and getattr(obj, "status", None) == site_models.Status.PUBLISHED:
                        object_updates["status"] = site_models.Status.DRAFT
                    changes = update_changes(obj, object_updates)
                    log_studio_action(
                        request,
                        action,
                        resource_key=key,
                        record=obj,
                        changes=changes,
                        summary=f"Bulk {action_label(action)} — {resource.label}: {obj}",
                    )
                for obj in targets:
                    object_updates = dict(updates)
                    if action == "approve_safeguarding" and getattr(obj, "status", None) == site_models.Status.PUBLISHED:
                        object_updates["status"] = site_models.Status.DRAFT
                    obj.__class__.objects.filter(pk=obj.pk).update(**object_updates)
                updated = len(targets)
        return Response({"updated": updated})


class AdminOverrideView(StaffStudioAPIView):
    """Apply an explicit, audited administrator override for a public action."""

    def post(self, request):
        reason = override_details(request)
        key = str(request.data.get("resource") or "").strip()
        resource = RESOURCES.get(key)
        if resource is None:
            return Response(
                {"detail": f"Unknown resource: {key or '(empty)'}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        action = str(request.data.get("action") or "").strip()
        if action not in OVERRIDE_ACTIONS:
            return Response(
                {"detail": "Only publication and safeguarding approval can be overridden."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        raw_ids = request.data.get("ids")
        if not isinstance(raw_ids, (list, tuple)) or not raw_ids:
            return Response(
                {"detail": "ids must be a non-empty list of record IDs."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        pks = []
        for value in raw_ids:
            try:
                pks.append(int(value))
            except (TypeError, ValueError):
                return Response(
                    {"detail": "ids must contain only integer record IDs."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        targets = list(resource.model.objects.filter(pk__in=pks))
        if len(targets) != len(set(pks)):
            return Response(
                {"detail": "One or more records could not be found."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        model_fields = {field.name for field in resource.model._meta.fields}

        def override_updates(obj):
            updates = {}
            if action == "publish":
                if "status" in model_fields:
                    updates["status"] = site_models.Status.PUBLISHED
                if "safeguarding_approved" in model_fields:
                    updates["safeguarding_approved"] = True
                if key == "home-visits":
                    updates["consent_confirmed"] = True
                if key == "team-members":
                    updates["is_active"] = True
            elif "safeguarding_approved" in model_fields:
                updates["safeguarding_approved"] = True
                if key == "media-assets" and obj.status == site_models.Status.PUBLISHED:
                    updates["status"] = site_models.Status.DRAFT
            return updates

        if key == "media-assets":
            prepared = []
            try:
                for obj in targets:
                    updates = override_updates(obj)
                    next_status = updates.get("status", obj.status)
                    next_approved = updates.get("safeguarding_approved", obj.safeguarding_approved)
                    next_url = obj.file_url
                    if next_status == site_models.Status.PUBLISHED and next_approved:
                        if ".invalid/" in (obj.file_url or ""):
                            next_url = storage.promote_file(obj.storage_path)
                    elif obj.status == site_models.Status.PUBLISHED and storage.is_managed_public_file(
                        obj.file_url, obj.storage_path
                    ):
                        storage.delete_public_file(obj.storage_path)
                        next_url = storage.pending_url(obj.storage_path)
                    prepared.append((obj, updates, next_url))
            except (storage.StorageNotConfigured, storage.StorageOperationError) as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            for obj, updates, next_url in prepared:
                before = snapshot_record(obj)
                for field, value in updates.items():
                    setattr(obj, field, value)
                if next_url != obj.file_url:
                    obj.file_url = next_url
                obj.save()
                changes = record_changes(before, snapshot_record(obj))
                log_studio_action(
                    request,
                    site_models.StudioLogAction.OVERRIDE,
                    resource_key=key,
                    record=obj,
                    changes=changes,
                    summary=(
                        f"Administrator override — {action_label(action)} "
                        f"{resource.singular_label}: {obj}. Reason: {reason}"
                    ),
                )
        else:
            for obj in targets:
                before = snapshot_record(obj)
                updates = override_updates(obj)
                for field, value in updates.items():
                    setattr(obj, field, value)
                obj.save()
                changes = record_changes(before, snapshot_record(obj))
                log_studio_action(
                    request,
                    site_models.StudioLogAction.OVERRIDE,
                    resource_key=key,
                    record=obj,
                    changes=changes,
                    summary=(
                        f"Administrator override — {action_label(action)} "
                        f"{resource.singular_label}: {obj}. Reason: {reason}"
                    ),
                )
        return Response({"updated": len(targets), "overridden": True})


class SearchView(StaffStudioAPIView):
    """Search every studio-managed resource from a single endpoint."""

    TITLE_FIELDS = ("title", "name", "label", "key", "slug", "email")
    SUBTITLE_FIELDS = ("summary", "role", "description", "message", "notes", "email", "category", "slug")

    def get(self, request):
        query = str(request.query_params.get("q", "")).strip()
        if len(query) < 2:
            return Response({"query": query, "results": [], "total": 0})

        results = []
        for resource in RESOURCES.values():
            if not role_can_access_resource(request.user, resource.key, "GET"):
                continue
            search_fields = [
                name for name in resource.search_fields
                if not resource.model._meta.get_field(name).is_relation
            ]
            if not search_fields:
                continue
            predicate = Q()
            for name in search_fields:
                predicate |= Q(**{f"{name}__icontains": query})
            names = model_field_names(resource.model)
            queryset = resource.model.objects.filter(predicate).order_by("-pk")[:5]
            for obj in queryset:
                title = next((str(getattr(obj, name)) for name in self.TITLE_FIELDS if name in names and getattr(obj, name)), str(obj))
                subtitle = next(
                    (str(getattr(obj, name)) for name in self.SUBTITLE_FIELDS if name in names and getattr(obj, name)),
                    "",
                )
                results.append(
                    {
                        "id": obj.pk,
                        "title": title,
                        "subtitle": subtitle,
                        "resourceKey": resource.key,
                        "resourceLabel": resource.label,
                        "to": studio_url(resource.key, obj.pk),
                    }
                )

        return Response({"query": query, "results": results, "total": len(results)})


THEME_COLOR_FIELDS = (
    "primary",
    "primary_ink",
    "primary_dark",
    "surface_deep",
    "night",
    "soft",
    "accent",
    "accent_soft",
    "paper",
    "paper_alt",
    "ink",
    "muted",
    "line",
)

THEME_PALETTE_FIELDS = (
    ("primary", "Primary"),
    ("primary_dark", "Deep"),
    ("surface_deep", "Surface"),
    ("night", "Night"),
    ("soft", "Soft"),
    ("accent", "Accent"),
    ("accent_soft", "Accent soft"),
    ("paper", "Paper"),
    ("paper_alt", "Paper alt"),
    ("ink", "Ink"),
    ("muted", "Muted"),
    ("line", "Line"),
)

HEX_COLOUR_PATTERN = re.compile(r"^#[0-9A-Fa-f]{6}$")


def theme_payload(theme):
    if theme is None:
        return None
    return {
        "id": theme.pk,
        "name": theme.name,
        "slug": theme.slug,
        "description": theme.description,
        "scope": theme.scope,
        "scopeLabel": theme.get_scope_display(),
        "isActive": theme.is_active,
        "variables": theme.css_variables,
        "colors": {name: getattr(theme, name) for name in THEME_COLOR_FIELDS},
        "palette": [
            {"name": name, "label": label, "value": getattr(theme, name)}
            for name, label in THEME_PALETTE_FIELDS
        ],
        "updated_at": theme.updated_at,
    }


def appearance_payload(user):
    active = site_models.Theme.objects.filter(is_active=True).first()
    themes = [theme_payload(theme) for theme in site_models.Theme.objects.all()]
    return {
        "themes": themes,
        "activeTheme": theme_payload(active),
        "activePublic": theme_payload(active) if active and active.applies_to("public") else None,
        "activeAdmin": theme_payload(active) if active and active.applies_to("admin") else None,
        "scopeChoices": [
            {"value": value, "label": str(label)}
            for value, label in site_models.Theme.Scope.choices
        ],
        "paletteFields": [
            {"name": name, "label": label}
            for name, label in THEME_PALETTE_FIELDS
        ],
        "canManage": is_studio_administrator(user),
    }


class AppearanceView(StaffStudioAPIView):
    """Preview and apply studio-managed themes with an explicit target scope."""

    def get(self, request):
        return Response(appearance_payload(request.user))

    def post(self, request):
        if not is_studio_administrator(request.user):
            raise exceptions.PermissionDenied("Only a studio administrator can change the appearance.")
        action = str(request.data.get("action") or "apply").strip()
        if action == "reset":
            active = list(site_models.Theme.objects.filter(is_active=True))
            before = {theme.pk: snapshot_record(theme) for theme in active}
            site_models.Theme.objects.filter(is_active=True).update(is_active=False)
            for theme in active:
                changes = record_changes(before[theme.pk], snapshot_record(theme))
                log_studio_action(
                    request,
                    site_models.StudioLogAction.DEACTIVATE,
                    resource_key="themes",
                    record=theme,
                    changes=changes,
                    summary="Restored the default studio and website appearance.",
                )
            return Response(appearance_payload(request.user))

        if action != "apply":
            return Response(
                {"detail": "Choose the apply or reset appearance action."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            theme_id = int(request.data.get("theme"))
        except (TypeError, ValueError):
            return Response({"detail": "Choose a theme to apply."}, status=status.HTTP_400_BAD_REQUEST)

        scope = str(request.data.get("scope") or site_models.Theme.Scope.BOTH).strip()
        valid_scopes = {value for value, _label in site_models.Theme.Scope.choices}
        if scope not in valid_scopes:
            return Response(
                {"detail": "Choose where the theme should apply: the admin panel, the public website, or both."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        theme = site_models.Theme.objects.filter(pk=theme_id).first()
        if theme is None:
            raise exceptions.NotFound("That theme no longer exists.")

        before = snapshot_record(theme)
        site_models.Theme.objects.exclude(pk=theme.pk).filter(is_active=True).update(is_active=False)
        theme.scope = scope
        theme.is_active = True
        theme.save(update_fields=["scope", "is_active", "updated_at"])
        changes = record_changes(before, snapshot_record(theme))
        log_studio_action(
            request,
            site_models.StudioLogAction.ACTIVATE,
            resource_key="themes",
            record=theme,
            changes=changes,
            summary=f"Applied theme “{theme.name}” to {theme.get_scope_display().lower()}.",
        )
        return Response(appearance_payload(request.user))


class AppearanceImportView(StaffStudioAPIView):
    """Import a theme palette from a small JSON file, then apply it when ready."""

    MAX_IMPORT_BYTES = 64 * 1024

    def post(self, request):
        if not is_studio_administrator(request.user):
            raise exceptions.PermissionDenied("Only a studio administrator can import themes.")
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"detail": "Choose a theme JSON file to import."}, status=status.HTTP_400_BAD_REQUEST)
        if upload.size > self.MAX_IMPORT_BYTES:
            return Response(
                {"detail": "Theme files must be smaller than 64 KB."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            raw = b"".join(upload.chunks()).decode("utf-8-sig")
            payload = json.loads(raw)
        except (UnicodeDecodeError, json.JSONDecodeError):
            return Response(
                {"detail": "That file is not valid JSON. Export or create a theme JSON file and try again."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not isinstance(payload, dict):
            return Response({"detail": "The theme file must contain a JSON object."}, status=status.HTTP_400_BAD_REQUEST)

        raw_colours = payload.get("colors")
        if raw_colours is None:
            raw_colours = {name: payload[name] for name in THEME_COLOR_FIELDS if name in payload}
        if not isinstance(raw_colours, dict):
            return Response({"detail": "The colors value must be a JSON object."}, status=status.HTTP_400_BAD_REQUEST)

        colours = {}
        for name in THEME_COLOR_FIELDS:
            field = site_models.Theme._meta.get_field(name)
            value = raw_colours.get(name, field.get_default())
            value = str(value or "").strip()
            if not HEX_COLOUR_PATTERN.fullmatch(value):
                return Response(
                    {"detail": f"The {name.replace('_', ' ')} colour must be a six-digit hex value such as #174638."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            colours[name] = value

        name = str(request.data.get("name") or payload.get("name") or Path(upload.name or "").stem).strip()
        if not name:
            return Response({"detail": "Give the imported theme a name."}, status=status.HTTP_400_BAD_REQUEST)
        name = name[:100]

        requested_slug = str(payload.get("slug") or slugify(name) or "imported-theme").strip()
        if not re.fullmatch(r"[a-z0-9-]+", requested_slug):
            requested_slug = slugify(requested_slug) or "imported-theme"
        base_slug = requested_slug[:100]
        theme_slug = base_slug
        suffix = 2
        while site_models.Theme.objects.filter(slug=theme_slug).exists():
            theme_slug = f"{base_slug[:94]}-{suffix}"
            suffix += 1

        scope = str(payload.get("scope") or site_models.Theme.Scope.BOTH).strip()
        valid_scopes = {value for value, _label in site_models.Theme.Scope.choices}
        if scope not in valid_scopes:
            scope = site_models.Theme.Scope.BOTH

        theme = site_models.Theme.objects.create(
            name=name,
            slug=theme_slug,
            description=str(payload.get("description") or "").strip()[:2000],
            scope=scope,
            is_active=False,
            **colours,
        )
        log_studio_action(
            request,
            site_models.StudioLogAction.CREATE,
            resource_key="themes",
            record=theme,
            summary=f"Imported theme “{theme.name}” from {upload.name or 'a JSON file'}.",
        )
        return Response(
            {**appearance_payload(request.user), "importedTheme": theme_payload(theme)},
            status=status.HTTP_201_CREATED,
        )


class PreviewView(StaffStudioAPIView):
    """Return a page with all sections and team records, including drafts."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        roles = studio_roles_for(request.user)
        if roles and not (request.user.is_superuser or "Studio Administrator" in roles or "Content Editor" in roles or "Safeguarding Reviewer" in roles):
            raise exceptions.PermissionDenied("Your studio role cannot preview unpublished content.")

    def get(self, request, slug):
        page = site_models.Page.objects.filter(slug=slug).prefetch_related("sections").first()
        if page is None:
            return Response(
                {"detail": f"No page found with slug '{slug}'."},
                status=status.HTTP_404_NOT_FOUND,
            )

        team = []
        for member in site_models.TeamMember.objects.all().order_by("order", "name"):
            photo_url = member.photo or ""
            team.append(
                {
                    "id": member.pk,
                    "name": member.name,
                    "role": member.role,
                    "description": member.description,
                    "photo_url": photo_url,
                    "photo_alt": member.photo_alt,
                    "order": member.order,
                    "is_active": member.is_active,
                    "status": member.status,
                    "safeguarding_approved": member.safeguarding_approved,
                }
            )

        return Response(
            {
                "page": {
                    "id": page.pk,
                    "slug": page.slug,
                    "title": page.title,
                    "meta_title": page.meta_title,
                    "meta_description": page.meta_description,
                    "status": page.status,
                    "safeguarding_approved": page.safeguarding_approved,
                    "sections": [
                        {
                            "label": section.label,
                            "kind": section.kind,
                            "order": section.order,
                            "body": section.body,
                        }
                        for section in page.sections.all()
                    ],
                },
                "team": team,
            }
        )


def validate_media_upload(uploaded_file):
    """Validate the extension, declared MIME type and file signature/content."""
    extension = Path(uploaded_file.name or "").suffix.lower()
    declared_type = (uploaded_file.content_type or "").lower().strip()
    allowed = {
        ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
        ".webp": "image/webp", ".pdf": "application/pdf", ".mp4": "video/mp4",
    }
    expected_type = allowed.get(extension)
    if not expected_type or declared_type != expected_type:
        return "Upload a JPG, PNG, WebP, PDF or MP4 file with a matching file type."

    try:
        uploaded_file.seek(0)
        if expected_type.startswith("image/"):
            with Image.open(uploaded_file) as image_file:
                actual_format = (image_file.format or "").upper()
                expected_formats = {
                    "image/jpeg": {"JPEG"},
                    "image/png": {"PNG"},
                    "image/webp": {"WEBP"},
                }
                if actual_format not in expected_formats[expected_type]:
                    return "The uploaded image content does not match its file type."
                image_file.verify()
        elif expected_type == "application/pdf":
            if not uploaded_file.read(5).startswith(b"%PDF-"):
                return "The uploaded file is not a valid PDF document."
        elif expected_type == "video/mp4":
            header = uploaded_file.read(12)
            if len(header) < 12 or header[4:8] != b"ftyp":
                return "The uploaded file is not a valid MP4 video."
    except (UnidentifiedImageError, OSError, ValueError):
        return "The uploaded file is not a valid image, document or video."
    finally:
        try:
            uploaded_file.seek(0)
        except (AttributeError, OSError):
            pass
    return ""


class UploadView(StaffStudioAPIView):
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def post(self, request):
        roles = studio_roles_for(request.user)
        if not role_can_access_resource(request.user, "media-assets", "POST"):
            raise exceptions.PermissionDenied("Your studio role cannot upload website media.")
        title = str(request.data.get("title") or "").strip()
        uploaded_file = request.FILES.get("file")
        errors = {}
        if not title:
            errors["title"] = ["This field is required."]
        if uploaded_file is None:
            errors["file"] = ["This field is required."]
        contains_children_faces = truthy(request.data.get("contains_children_faces"))
        if uploaded_file is not None and uploaded_file.size > settings.STUDIO_UPLOAD_MAX_BYTES:
            errors["file"] = [
                f"Files must be no larger than {settings.STUDIO_UPLOAD_MAX_BYTES // (1024 * 1024)} MB."
            ]
        if uploaded_file is not None:
            upload_error = validate_media_upload(uploaded_file)
            if upload_error:
                errors["file"] = [upload_error]
        if contains_children_faces:
            errors["contains_children_faces"] = [
                "This file cannot be uploaded for public website use because it contains children's faces."
            ]
        if not truthy(request.data.get("safeguarding_confirmed")):
            errors["safeguarding_confirmed"] = [
                "Confirm that the file has permission to be stored and submitted for review. This does not approve it for publication."
            ]
        if errors:
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)

        try:
            uploaded = storage.upload_file(
                content=uploaded_file.read(),
                filename=uploaded_file.name,
                content_type=uploaded_file.content_type,
            )
        except (storage.StorageNotConfigured, storage.StorageOperationError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        # Local uploads return a root-relative path. Store an absolute URL so
        # the same value can be reused by team profiles and page image fields.
        file_url = uploaded["file_url"]
        if file_url.startswith("/"):
            file_url = request.build_absolute_uri(file_url)
        preview_url = uploaded.get("preview_url", "")
        if preview_url.startswith("/"):
            preview_url = request.build_absolute_uri(preview_url)

        asset = site_models.MediaAsset.objects.create(
            title=title,
            file_url=file_url,
            storage_path=uploaded["path"],
            alt_text=str(request.data.get("alt_text") or ""),
            content_type=uploaded["content_type"],
            notes=str(request.data.get("notes") or ""),
            contains_children_faces=False,
            safeguarding_approved=False,
            status=site_models.Status.DRAFT,
        )
        log_studio_action(
            request,
            site_models.StudioLogAction.UPLOAD,
            resource_key="media-assets",
            record=asset,
            summary=f"Uploaded media asset for review: {title}",
            changes=update_changes(asset, {"file_url": file_url, "storage_path": uploaded["path"]}),
        )
        serializer_class = build_serializer(RESOURCES["media-assets"].model)
        response_data = serializer_class(asset, context={"request": request}).data
        response_data["preview_url"] = preview_url
        return Response(response_data, status=status.HTTP_201_CREATED)


def build_serializer(model):
    names = model_field_names(model)
    read_only = tuple(
        name for name in (READ_ONLY_FIELD_NAMES | (MEDIA_STORAGE_FIELDS if model is site_models.MediaAsset else frozenset()))
        if name in names
    )
    fields = "__all__"
    attributes = {"__module__": __name__}
    if model is site_models.MediaAsset:
        # A signed preview is supplied only on an authenticated detail request,
        # not for every row in a list response.
        fields = tuple(names) + ("preview_url",)
        attributes["preview_url"] = serializers.SerializerMethodField()

        def get_preview_url(self, instance):
            request = self.context.get("request")
            view = self.context.get("view")
            if not (request and request.user.is_authenticated and getattr(view, "action", None) == "retrieve"):
                return ""
            if ".invalid/" not in (instance.file_url or ""):
                return instance.file_url
            return storage.create_signed_preview_url(instance.storage_path)

        attributes["get_preview_url"] = get_preview_url
    meta = type("Meta", (), {"model": model, "fields": fields, "read_only_fields": read_only})
    attributes["Meta"] = meta
    return type(f"{model.__name__}StudioSerializer", (serializers.ModelSerializer,), attributes)


def filter_queryset(resource, queryset, request):
    params = request.query_params
    names = model_field_names(resource.model)

    search = params.get("search", "").strip()
    if search and resource.search_fields:
        query = Q()
        for name in resource.search_fields:
            query |= Q(**{f"{name}__icontains": search})
        queryset = queryset.filter(query)

    for name in resource.filters:
        value = params.get(name)
        if value is None or str(value).strip() == "":
            continue
        value = str(value).strip()
        if name == "year":
            if not value.isdigit():
                continue
            for candidate in YEAR_FIELDS:
                if candidate in names:
                    queryset = queryset.filter(**{f"{candidate}__year": int(value)})
                    break
            continue
        if name not in names:
            continue
        field = resource.model._meta.get_field(name)
        if isinstance(field, django_models.BooleanField):
            queryset = queryset.filter(**{name: truthy(value)})
        elif getattr(field, "is_relation", False):
            if value.isdigit():
                queryset = queryset.filter(**{f"{name}_id": int(value)})
        elif field.choices:
            queryset = queryset.filter(**{name: value})
        elif isinstance(field, django_models.CharField):
            queryset = queryset.filter(**{f"{name}__iexact": value})
        else:
            queryset = queryset.filter(**{name: value})

    ordering = params.get("ordering", "").strip()
    if ordering:
        field_name = ordering.lstrip("-")
        if field_name in names:
            queryset = queryset.order_by(ordering)

    return queryset


def build_viewset(resource):
    serializer_cls = build_serializer(resource.model)

    class StudioResourceViewSet(StudioCSRFMixin, viewsets.ModelViewSet):
        authentication_classes = [SessionAuthentication]
        permission_classes = [IsStudioStaff]
        serializer_class = serializer_cls
        resource_key = resource.key

        def update(self, request, *args, **kwargs):
            roles = studio_roles_for(request.user)
            is_privileged = is_studio_administrator(request.user)
            is_reviewer = "Safeguarding Reviewer" in roles and not is_privileged
            candidate = self.get_object()
            request_fields = set(request.data.keys())

            if is_reviewer:
                if request.method != "PATCH" or request_fields != {"safeguarding_approved"} or resource.key not in SAFEGUARDING_RESOURCES:
                    raise exceptions.PermissionDenied("Safeguarding reviewers may only change the safeguarding approval field using a partial update.")
            if "safeguarding_approved" in request_fields and request_fields != {"safeguarding_approved"}:
                raise exceptions.ValidationError({
                    "safeguarding_approved": ["Safeguarding approval must be recorded separately from content edits or publication."]
                })
            if request.data.get("status") == site_models.Status.PUBLISHED:
                if request_fields != {"status"}:
                    raise exceptions.ValidationError({
                        "status": ["Publish an already-reviewed record separately. Content edits and publication cannot be combined."]
                    })
                restrictions = public_action_restrictions(candidate, resource.key, "publish")
                if restrictions:
                    blocked = override_failure_response(
                        request, resource.key, [candidate], "publish"
                    )
                    if blocked is not None:
                        return blocked
                    raise exceptions.ValidationError({
                        "status": ["This record cannot be published yet. " + " ".join(restrictions)]
                    })
            if resource.key == "media-assets" and truthy(request.data.get("safeguarding_approved")):
                if candidate.contains_children_faces:
                    blocked = override_failure_response(
                        request, resource.key, [candidate], "approve_safeguarding"
                    )
                    if blocked is not None:
                        return blocked
                    raise exceptions.PermissionDenied("Media flagged as containing identifiable children's faces cannot be approved for public use.")
            if "safeguarding_approved" in request_fields and not (is_privileged or "Safeguarding Reviewer" in roles):
                raise exceptions.PermissionDenied("Only a safeguarding reviewer or administrator can change safeguarding approval.")
            if resource.key == "media-assets" and MEDIA_STORAGE_FIELDS.intersection(request_fields):
                raise exceptions.PermissionDenied("Uploaded media storage details cannot be changed through the record editor. Upload a new asset instead.")
            validate_public_image_references(resource.key, request.data)
            if resource.key == "page-sections":
                section = candidate
                if "page" in request_fields and str(request.data.get("page")) != str(section.page_id):
                    raise exceptions.ValidationError({"page": ["Page sections cannot be moved to another page. Delete and recreate the section on the intended draft page."]})
                target_page = section.page
                if target_page and target_page.status == site_models.Status.PUBLISHED and target_page.safeguarding_approved:
                    raise exceptions.ValidationError({
                        "page": ["Move the parent page to draft before changing its sections, then review and publish the page again."]
                    })
            self._audit_before = snapshot_record(candidate)
            return super().update(request, *args, **kwargs)

        def partial_update(self, request, *args, **kwargs):
            return super().partial_update(request, *args, **kwargs)

        def perform_create(self, serializer):
            validate_public_image_references(resource.key, serializer.validated_data)
            if resource.key == "page-sections":
                target_page = serializer.validated_data.get("page")
                if target_page and target_page.status == site_models.Status.PUBLISHED and target_page.safeguarding_approved:
                    raise exceptions.ValidationError({
                        "page": ["Move the parent page to draft before adding sections, then review and publish the page again."]
                    })
            model_has_safeguarding = any(
                field.name == "safeguarding_approved" for field in serializer.Meta.model._meta.fields
            )
            if model_has_safeguarding:
                if truthy(serializer.validated_data.get("safeguarding_approved")):
                    raise exceptions.PermissionDenied("New content must be created as a draft and receive a separate safeguarding review.")
                if serializer.validated_data.get("status") == site_models.Status.PUBLISHED:
                    raise exceptions.PermissionDenied("Create new content as a draft, then submit it for a separate review and publication.")
            instance = serializer.save()
            log_studio_action(
                self.request,
                site_models.StudioLogAction.CREATE,
                resource_key=resource.key,
                record=instance,
                summary=f"Created {resource.singular_label}: {instance}",
            )
            if resource.key == "page-sections":
                mark_page_for_review(self.request, instance.page)

        def get_queryset(self):
            return filter_queryset(resource, resource.model.objects.all(), self.request)

        def perform_update(self, serializer):
            instance = serializer.instance
            if (
                resource.key == "team-members"
                and serializer.validated_data.get("status") == site_models.Status.PUBLISHED
            ):
                # Publishing a team member also makes them visible; the public
                # API requires is_active in addition to status and approval.
                serializer.validated_data["is_active"] = True
            if hasattr(instance, "safeguarding_approved"):
                exempt_fields = {"status", "safeguarding_approved"}
                if resource.key == "team-members":
                    # Visibility is not editorial content, so toggling it must
                    # not revoke safeguarding approval.
                    exempt_fields.add("is_active")
                changed_content = set(serializer.validated_data) - exempt_fields
                if changed_content:
                    requested_status = serializer.validated_data.get("status")
                    serializer.validated_data["safeguarding_approved"] = False
                    if instance.status == site_models.Status.PUBLISHED or requested_status == site_models.Status.PUBLISHED:
                        if requested_status != site_models.Status.ARCHIVED:
                            serializer.validated_data["status"] = site_models.Status.DRAFT
                elif "safeguarding_approved" in serializer.validated_data and instance.status == site_models.Status.PUBLISHED:
                    # Approval changes are not publication. A legacy/inconsistent
                    # published record must return to draft after either approval or revocation.
                    serializer.validated_data["status"] = site_models.Status.DRAFT
            removed_public_copy = False
            if resource.key == "media-assets" and instance.status == site_models.Status.PUBLISHED:
                next_status = serializer.validated_data.get("status", instance.status)
                next_approved = serializer.validated_data.get("safeguarding_approved", instance.safeguarding_approved)
                changes_media_content = bool(set(serializer.validated_data) - {"status", "safeguarding_approved"})
                if next_status != site_models.Status.PUBLISHED or not next_approved or changes_media_content:
                    if storage.is_managed_public_file(instance.file_url, instance.storage_path):
                        try:
                            storage.delete_public_file(instance.storage_path)
                        except (storage.StorageNotConfigured, storage.StorageOperationError) as exc:
                            raise exceptions.ValidationError({"status": str(exc)}) from exc
                        removed_public_copy = True
            if resource.key == "media-assets":
                next_status = serializer.validated_data.get("status", instance.status)
                next_approved = serializer.validated_data.get("safeguarding_approved", instance.safeguarding_approved)
                if next_status == site_models.Status.PUBLISHED and next_approved and (".invalid/" in (instance.file_url or "") or removed_public_copy):
                    try:
                        promoted_url = storage.promote_file(instance.storage_path)
                    except (storage.StorageNotConfigured, storage.StorageOperationError) as exc:
                        raise exceptions.ValidationError({"file_url": str(exc)}) from exc
                    serializer.save(file_url=promoted_url)
                elif removed_public_copy:
                    serializer.save(file_url=storage.pending_url(instance.storage_path))
                else:
                    super().perform_update(serializer)
            else:
                super().perform_update(serializer)
            instance = serializer.instance
            before = getattr(self, "_audit_before", None) or snapshot_record(instance)
            changes = record_changes(before, snapshot_record(instance))
            action = log_action_for_changes(changes)
            log_studio_action(
                self.request,
                action,
                resource_key=resource.key,
                record=instance,
                changes=changes,
                summary=f"{action_label(action)} {resource.singular_label}: {instance}",
            )
            if resource.key == "page-sections":
                mark_page_for_review(self.request, instance.page)

        def perform_destroy(self, instance):
            label = str(instance)
            record_id = str(instance.pk)
            parent_page = instance.page if resource.key == "page-sections" else None
            if resource.key == "media-assets":
                if storage.is_managed_public_file(instance.file_url, instance.storage_path):
                    try:
                        storage.delete_public_file(instance.storage_path)
                    except (storage.StorageNotConfigured, storage.StorageOperationError) as exc:
                        raise exceptions.ValidationError({"file_url": str(exc)}) from exc
                else:
                    storage.delete_local_file(instance.storage_path)
            super().perform_destroy(instance)
            log_studio_action(
                self.request,
                site_models.StudioLogAction.DELETE,
                resource_key=resource.key,
                record_label=label,
                record_id=record_id,
                summary=f"Deleted {resource.singular_label}: {label}",
            )
            if parent_page is not None:
                mark_page_for_review(self.request, parent_page)

    StudioResourceViewSet.__name__ = f"{resource.model.__name__}StudioViewSet"
    StudioResourceViewSet.__qualname__ = StudioResourceViewSet.__name__
    StudioResourceViewSet.__module__ = __name__
    return StudioResourceViewSet


VIEWSETS = {key: build_viewset(resource) for key, resource in RESOURCES.items()}
