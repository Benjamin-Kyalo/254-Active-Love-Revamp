"""Authenticated JSON API used by the React studio.

This module deliberately keeps the public API untouched. It exposes a small
session-authenticated API for staff users, including a manifest that describes
the editable resources so the studio can generate its own navigation and forms.
"""

from dataclasses import dataclass
from decimal import Decimal

from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models as django_models
from django.db.models import Q
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie

from rest_framework import exceptions, parsers, permissions, serializers, status, viewsets
from rest_framework.authentication import CSRFCheck, SessionAuthentication
from rest_framework.response import Response
from rest_framework.views import APIView

from api import storage
from site_api import models as site_models


READ_ONLY_FIELD_NAMES = frozenset({"id", "created_at", "updated_at", "ip_hash", "user_agent"})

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
)

FILTER_CANDIDATES = (
    "status",
    "safeguarding_approved",
    "is_active",
    "category",
    "kind",
    "template",
    "enquiry_type",
    "contribution_type",
    "show_wordmark",
    "contains_children_faces",
)

YEAR_FIELDS = ("published_at", "activity_date", "received_at", "needed_by", "closes_at", "created_at")

LIST_FIELDS = {
    "pages": ("id", "title", "slug", "status", "safeguarding_approved", "updated_at"),
    "page-sections": ("id", "page", "label", "kind", "order"),
    "settings": ("id", "label", "key", "kind", "value"),
    "ui-strings": ("id", "key", "category", "value", "is_active", "updated_at"),
    "themes": ("id", "name", "slug", "is_active", "updated_at"),
    "brand": ("id", "name", "is_active", "show_wordmark", "updated_at"),
    "media-assets": ("id", "title", "content_type", "contains_children_faces", "safeguarding_approved", "created_at"),
    "activities": ("id", "title", "activity_date", "category", "status", "safeguarding_approved"),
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


class IsStudioStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_staff and user.is_active)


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
        "read_only": bool(name in READ_ONLY_FIELD_NAMES or not field.editable or auto_timestamp),
        "choices": field_choices(field),
        "relatedResource": RESOURCE_KEYS_BY_MODEL.get(related_model) if related_model else None,
        "widget": "color" if is_hex_colour(field) else None,
        "help_text": str(field.help_text or ""),
    }
    default = json_field_default(field)
    if default is not NO_DEFAULT:
        description["default"] = default
    return description


def manifest_resource(resource):
    return {
        "key": resource.key,
        "label": resource.label,
        "singularLabel": resource.singular_label,
        "group": resource.group,
        "endpoint": resource.endpoint,
        "fields": [describe_field(resource.model, name) for name in model_field_names(resource.model)],
        "listFields": list(resource.list_fields),
        "searchFields": list(resource.search_fields),
        "filters": list(resource.filters),
        "actions": list(resource.actions),
    }


class ManifestView(StaffStudioAPIView):
    def get(self, request):
        return Response(
            {
                "groups": [dict(group) for group in GROUPS],
                "resources": [manifest_resource(resource) for resource in RESOURCES.values()],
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
        submission_models = (
            site_models.Enquiry,
            site_models.VolunteerInterest,
            site_models.SupportOffer,
            site_models.NewsletterSubscriber,
        )

        new_submissions = sum(
            model.objects.filter(status=site_models.SubmissionStatus.NEW).count() for model in submission_models
        )
        pending_review = (
            note_model.objects.filter(safeguarding_approved=False).count()
            + activity_model.objects.filter(safeguarding_approved=False).count()
            + media_model.objects.filter(safeguarding_approved=False).count()
        )
        draft_notes = note_model.objects.filter(status=site_models.Status.DRAFT).count()

        metrics = [
            {
                "label": "Published pages",
                "value": site_models.Page.objects.public().count(),
                "note": "Live on the website",
                "url": studio_url("pages"),
                "tone": "purple",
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
                "tone": "rose",
            },
        ]

        recent_sources = (
            (note_model, "Field Note", "field-notes"),
            (site_models.Enquiry, "Enquiry", "enquiries"),
            (site_models.VolunteerInterest, "Volunteer", "volunteer-interests"),
            (site_models.SupportOffer, "Support offer", "support-offers"),
            (activity_model, "Activity", "activities"),
        )
        recent_records = []
        for model, record_type, key in recent_sources:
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
        for note in note_model.objects.filter(status=site_models.Status.DRAFT).order_by("-updated_at")[:3]:
            attention.append(
                {
                    "title": note.title,
                    "note": "Draft Field Note — review before publishing",
                    "url": studio_url("field-notes", note.pk),
                }
            )
        for media in media_model.objects.filter(safeguarding_approved=False).order_by("-created_at")[:2]:
            attention.append(
                {
                    "title": media.title,
                    "note": "Media asset — safeguarding approval required",
                    "url": studio_url("media-assets", media.pk),
                }
            )

        recent_activity = [
            log_payload(log)
            for log in site_models.StudioLog.objects.select_related("user").all()[:5]
        ]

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
    """Read-only audit trail for staff activity in the studio."""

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
        if action not in resource.actions:
            return Response(
                {"detail": f"Action '{action or '(empty)'}' is not available for {key}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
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
            updates = ACTION_UPDATES[action]
            for obj in targets:
                changes = update_changes(obj, updates)
                log_studio_action(
                    request,
                    action,
                    resource_key=key,
                    record=obj,
                    changes=changes,
                    summary=f"Bulk {action_label(action)} — {resource.label}: {obj}",
                )
            updated = resource.model.objects.filter(pk__in=pks).update(**updates)
        return Response({"updated": updated})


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


class PreviewView(StaffStudioAPIView):
    """Return a page with all sections and team records, including drafts."""

    def get(self, request, slug):
        page = site_models.Page.objects.filter(slug=slug).prefetch_related("sections").first()
        if page is None:
            return Response(
                {"detail": f"No page found with slug '{slug}'."},
                status=status.HTTP_404_NOT_FOUND,
            )

        team = []
        for member in site_models.TeamMember.objects.all().order_by("order", "name"):
            photo_url = ""
            if member.photo:
                photo_url = request.build_absolute_uri(member.photo.url)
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


class UploadView(StaffStudioAPIView):
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def post(self, request):
        if not storage.is_configured():
            return Response(
                {
                    "detail": "Asset storage is not configured. Add SUPABASE_URL and "
                    "SUPABASE_SERVICE_ROLE_KEY to the local .env file, then create the bucket."
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        title = str(request.data.get("title") or "").strip()
        uploaded_file = request.FILES.get("file")
        errors = {}
        if not title:
            errors["title"] = ["This field is required."]
        if uploaded_file is None:
            errors["file"] = ["This field is required."]
        if not truthy(request.data.get("safeguarding_confirmed")):
            errors["safeguarding_confirmed"] = ["Confirm safeguarding approval before uploading."]
        if errors:
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)

        try:
            uploaded = storage.upload_file(
                content=uploaded_file.read(),
                filename=uploaded_file.name,
                content_type=uploaded_file.content_type,
            )
        except storage.StorageNotConfigured as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        asset = site_models.MediaAsset.objects.create(
            title=title,
            file_url=uploaded["public_url"],
            storage_path=uploaded["path"],
            alt_text=str(request.data.get("alt_text") or ""),
            content_type=uploaded["content_type"],
            notes=str(request.data.get("notes") or ""),
            contains_children_faces=truthy(request.data.get("contains_children_faces")),
            safeguarding_approved=True,
            status=site_models.Status.PUBLISHED,
        )
        log_studio_action(
            request,
            site_models.StudioLogAction.UPLOAD,
            resource_key="media-assets",
            record=asset,
            summary=f"Uploaded media asset: {title}",
            changes=update_changes(asset, {"file_url": uploaded["public_url"], "storage_path": uploaded["path"]}),
        )
        serializer_class = build_serializer(RESOURCES["media-assets"].model)
        return Response(serializer_class(asset, context={"request": request}).data, status=status.HTTP_201_CREATED)


def build_serializer(model):
    names = model_field_names(model)
    read_only = tuple(name for name in READ_ONLY_FIELD_NAMES if name in names)
    meta = type("Meta", (), {"model": model, "fields": "__all__", "read_only_fields": read_only})
    return type(
        f"{model.__name__}StudioSerializer",
        (serializers.ModelSerializer,),
        {"Meta": meta, "__module__": __name__},
    )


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

        def get_queryset(self):
            return filter_queryset(resource, resource.model.objects.all(), self.request)

        def perform_create(self, serializer):
            instance = serializer.save()
            log_studio_action(
                self.request,
                site_models.StudioLogAction.CREATE,
                resource_key=resource.key,
                record=instance,
                summary=f"Created {resource.singular_label}: {instance}",
            )

        def update(self, request, *args, **kwargs):
            self._audit_before = snapshot_record(self.get_object())
            return super().update(request, *args, **kwargs)

        def perform_update(self, serializer):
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

        def perform_destroy(self, instance):
            label = str(instance)
            record_id = str(instance.pk)
            super().perform_destroy(instance)
            log_studio_action(
                self.request,
                site_models.StudioLogAction.DELETE,
                resource_key=resource.key,
                record_label=label,
                record_id=record_id,
                summary=f"Deleted {resource.singular_label}: {label}",
            )

    StudioResourceViewSet.__name__ = f"{resource.model.__name__}StudioViewSet"
    StudioResourceViewSet.__qualname__ = StudioResourceViewSet.__name__
    StudioResourceViewSet.__module__ = __name__
    return StudioResourceViewSet


VIEWSETS = {key: build_viewset(resource) for key, resource in RESOURCES.items()}
