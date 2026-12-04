import hashlib
import logging
from datetime import date

from django.core.cache import cache
from django.conf import settings
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.html import escape
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from config.env import ROOT_DIR

from site_api import models

from . import serializers

logger = logging.getLogger(__name__)


def client_ip(request):
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "") or "unknown"


def hash_ip(ip):
    salt = settings.SECRET_KEY
    return hashlib.sha256(f"{salt}:{ip}".encode("utf-8")).hexdigest()


def allow_submission(request, form_key, limit=5, window_seconds=3600):
    key = f"submission:{form_key}:{hash_ip(client_ip(request))}"
    attempts = cache.get(key, 0)
    if attempts >= limit:
        return False
    cache.set(key, attempts + 1, window_seconds)
    return True


def date_param(request, name):
    value = request.query_params.get(name, "").strip()
    if not value:
        return None
    try:
        year, month, day = (int(part) for part in value.split("-"))
        return date(year, month, day)
    except (ValueError, TypeError):
        return None


class SubmissionCreateMixin:
    form_key = "submission"
    limit = 5

    def create(self, request, *args, **kwargs):
        if not allow_submission(request, self.form_key, self.limit):
            return Response(
                {"detail": "Too many submissions. Please try again later."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("website"):
            return Response({"ok": True}, status=status.HTTP_201_CREATED)
        field_names = {field.name for field in serializer.Meta.model._meta.fields}
        extra = {"ip_hash": hash_ip(client_ip(request))}
        if "user_agent" in field_names:
            extra["user_agent"] = request.META.get("HTTP_USER_AGENT", "")[:1000]
        serializer.save(**extra)
        return Response({"ok": True}, status=status.HTTP_201_CREATED)


class UiStringView(APIView):
    """Return active UI strings as a key/value map for the public site and studio."""

    def get(self, request, *args, **kwargs):
        values = {
            item.key: item.value
            for item in models.UiString.objects.filter(is_active=True).only("key", "value")
        }
        return Response(values)


class PageListAPIView(generics.ListAPIView):
    serializer_class = serializers.PageSerializer

    def get_queryset(self):
        queryset = models.Page.objects.public().prefetch_related("sections")
        slug = self.request.query_params.get("slug")
        if slug:
            queryset = queryset.filter(slug=slug)
        return queryset


class PageDetailAPIView(generics.RetrieveAPIView):
    serializer_class = serializers.PageSerializer
    lookup_field = "slug"
    queryset = models.Page.objects.public().prefetch_related("sections")


class TeamMemberListAPIView(generics.ListAPIView):
    serializer_class = serializers.TeamMemberSerializer

    def get_queryset(self):
        queryset = models.TeamMember.objects.public().filter(is_active=True)
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search) | Q(role__icontains=search) | Q(description__icontains=search)
            )
        return queryset


class SiteSettingListAPIView(generics.ListAPIView):
    serializer_class = serializers.SiteSettingSerializer
    # Public API allow-list: newly added operational settings stay private by default.
    PUBLIC_SETTING_KEYS = (
        "organisation_name", "slogan", "tagline", "safeguarding_note",
        "giving_status", "public_phone", "public_whatsapp", "site_url",
    )

    def get_queryset(self):
        return models.SiteSetting.objects.filter(key__in=self.PUBLIC_SETTING_KEYS)


class ActiveThemeAPIView(generics.RetrieveAPIView):
    serializer_class = serializers.ThemeSerializer

    def get(self, request, *args, **kwargs):
        # A theme can be applied to the studio, the website, or both. Asking
        # for a scope that the active theme does not target returns an empty
        # payload, so the caller keeps the built-in default appearance without
        # treating a normal fallback as a failed request.
        scope = str(request.query_params.get("scope") or "public").strip().lower()
        if scope not in {"public", "admin"}:
            scope = "public"
        theme = models.Theme.objects.filter(is_active=True).first()
        if theme is None or not theme.applies_to(scope):
            return Response({})
        return Response(self.get_serializer(theme).data)


class ActiveBrandAPIView(generics.RetrieveAPIView):
    serializer_class = serializers.BrandAssetSerializer

    def get_object(self):
        return get_object_or_404(models.BrandAsset.objects.filter(is_active=True))


class FieldNoteListAPIView(generics.ListAPIView):
    serializer_class = serializers.FieldNoteSerializer

    def get_queryset(self):
        queryset = models.FieldNote.objects.public().prefetch_related("activities", "contributions", "reports")
        params = self.request.query_params
        search = params.get("search", "").strip()
        category = params.get("category", "").strip()
        year = params.get("year", "").strip()
        activity = params.get("activity", "").strip()
        visit = params.get("visit", "").strip().lower()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search) | Q(summary__icontains=search) | Q(body__icontains=search)
            )
        if category:
            queryset = queryset.filter(category__iexact=category)
        if year.isdigit():
            queryset = queryset.filter(published_at__year=int(year))
        if activity.isdigit():
            queryset = queryset.filter(activities__id=int(activity)).distinct()
        if visit in {"home", "home visit", "home visits", "homes visited"}:
            queryset = queryset.filter(home_visit__isnull=False)
        return queryset


class FieldNoteDetailAPIView(generics.RetrieveAPIView):
    serializer_class = serializers.FieldNoteSerializer
    lookup_field = "slug"
    queryset = models.FieldNote.objects.public().prefetch_related("activities", "contributions", "reports")


class HomeVisitListAPIView(generics.ListAPIView):
    serializer_class = serializers.HomeVisitSerializer

    def get_queryset(self):
        queryset = models.HomeVisit.objects.public().prefetch_related("field_notes")
        params = self.request.query_params
        search = params.get("search", "").strip()
        area = params.get("area", "").strip()
        year = params.get("year", "").strip()
        theme = params.get("theme", "").strip()
        if search:
            queryset = queryset.filter(
                Q(home_name__icontains=search)
                | Q(area__icontains=search)
                | Q(summary__icontains=search)
                | Q(support_focus__icontains=search)
            )
        if area:
            queryset = queryset.filter(area__iexact=area)
        if year.isdigit():
            queryset = queryset.filter(visited_on__year=int(year))
        if theme:
            queryset = queryset.filter(support_theme__iexact=theme)
        return queryset


class HomeVisitDetailAPIView(generics.RetrieveAPIView):
    serializer_class = serializers.HomeVisitSerializer
    lookup_field = "slug"
    queryset = models.HomeVisit.objects.public().prefetch_related("field_notes")


class ActivityListAPIView(generics.ListAPIView):
    serializer_class = serializers.ActivitySerializer

    def get_queryset(self):
        queryset = models.Activity.objects.public()
        params = self.request.query_params
        search = params.get("search", "").strip()
        category = params.get("category", "").strip()
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        if category:
            queryset = queryset.filter(category__iexact=category)
        return queryset


class SupportRequestListAPIView(generics.ListAPIView):
    serializer_class = serializers.SupportRequestSerializer

    def get_queryset(self):
        queryset = models.SupportRequest.objects.public()
        search = self.request.query_params.get("search", "").strip()
        category = self.request.query_params.get("category", "").strip()
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        if category:
            queryset = queryset.filter(category__iexact=category)
        return queryset


class VolunteerOpportunityListAPIView(generics.ListAPIView):
    serializer_class = serializers.VolunteerOpportunitySerializer

    def get_queryset(self):
        queryset = models.VolunteerOpportunity.objects.public()
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        return queryset


class ContributionListAPIView(generics.ListAPIView):
    serializer_class = serializers.ContributionSerializer

    def get_queryset(self):
        queryset = models.Contribution.objects.public().prefetch_related("related_activities")
        search = self.request.query_params.get("search", "").strip()
        contribution_type = self.request.query_params.get("type", "").strip()
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        if contribution_type:
            queryset = queryset.filter(contribution_type__iexact=contribution_type)
        return queryset


class ReportListAPIView(generics.ListAPIView):
    serializer_class = serializers.ReportSerializer

    def get_queryset(self):
        queryset = models.Report.objects.public().prefetch_related("activities", "contributions")
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        return queryset


class EnquiryCreateAPIView(SubmissionCreateMixin, generics.CreateAPIView):
    serializer_class = serializers.EnquirySerializer
    form_key = "enquiry"


class NewsletterCreateAPIView(SubmissionCreateMixin, generics.CreateAPIView):
    serializer_class = serializers.NewsletterSerializer
    form_key = "newsletter"

    def create(self, request, *args, **kwargs):
        if not allow_submission(request, self.form_key, self.limit):
            return Response({"detail": "Too many submissions. Please try again later."}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("website"):
            return Response({"ok": True}, status=status.HTTP_201_CREATED)
        email = serializer.validated_data["email"]
        subscriber = models.NewsletterSubscriber.objects.filter(email__iexact=email).first()
        if subscriber:
            subscriber.consent = serializer.validated_data["consent"]
            subscriber.status = models.SubmissionStatus.NEW
            subscriber.ip_hash = hash_ip(client_ip(request))
            subscriber.save(update_fields=["consent", "status", "ip_hash"])
        else:
            models.NewsletterSubscriber.objects.create(
                email=email,
                consent=serializer.validated_data["consent"],
                status=models.SubmissionStatus.NEW,
                ip_hash=hash_ip(client_ip(request)),
            )
        return Response({"ok": True}, status=status.HTTP_201_CREATED)


class VolunteerInterestCreateAPIView(SubmissionCreateMixin, generics.CreateAPIView):
    serializer_class = serializers.VolunteerInterestSerializer
    form_key = "volunteer-interest"


class SupportOfferCreateAPIView(SubmissionCreateMixin, generics.CreateAPIView):
    serializer_class = serializers.SupportOfferSerializer
    form_key = "support-offer"


def absolute_url(request, path):
    scheme = "https" if request.is_secure() else "http"
    return f"{scheme}://{request.get_host()}{path}"


def sitemap(request):
    paths = [
        "/",
        "/our-story/",
        "/how-we-help/",
        "/our-impact/",
        "/field-notes/",
        "/get-involved/",
        "/support-us/",
        "/contact/",
        "/privacy/",
        "/community-hub/",
        "/transparency/",
    ]
    paths += [f"/{page.slug}/" for page in models.Page.objects.public().exclude(slug__in=[p.strip("/") for p in paths])]
    paths += [f"/field-notes/{slug}/" for slug in models.FieldNote.objects.public().values_list("slug", flat=True)]
    paths += [f"/homes-we-visit/{slug}/" for slug in models.HomeVisit.objects.public().values_list("slug", flat=True)]
    entries = []
    for path in dict.fromkeys(paths):
        lastmod = timezone.now().date().isoformat()
        entries.append(
            f"  <url><loc>{escape(absolute_url(request, path))}</loc><lastmod>{lastmod}</lastmod></url>"
        )
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(entries) + "\n</urlset>\n"
    return HttpResponse(xml, content_type="application/xml")


def robots(request):
    body = f"User-agent: *\nAllow: /\nSitemap: {absolute_url(request, '/sitemap.xml')}\n"
    return HttpResponse(body, content_type="text/plain")


def spa(request):
    index = ROOT_DIR / "frontend" / "dist" / "index.html"
    if not index.exists():
        logger.error("Frontend build is missing at %s", index)
        return HttpResponse(
            "<!doctype html><title>254 Active Love</title><h1>Site temporarily unavailable</h1>"
            "<p>Please try again soon. Thank you for your patience.</p>",
            content_type="text/html",
            status=503,
        )
    return HttpResponse(index.read_text(encoding="utf-8"), content_type="text/html")
