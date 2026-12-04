from decimal import Decimal

from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone


class Status(models.TextChoices):
    DRAFT = "draft", "Draft"
    PUBLISHED = "published", "Published"
    ARCHIVED = "archived", "Archived"


class SubmissionStatus(models.TextChoices):
    NEW = "new", "New"
    IN_PROGRESS = "in_progress", "In progress"
    RESOLVED = "resolved", "Resolved"
    SPAM = "spam", "Spam"


class PublicQuerySet(models.QuerySet):
    def public(self):
        return self.filter(status=Status.PUBLISHED, safeguarding_approved=True)


class PublicModel(models.Model):
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT, db_index=True)
    safeguarding_approved = models.BooleanField(
        default=False,
        help_text="Confirm that the record has been reviewed and is approved for publication.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = PublicQuerySet.as_manager()

    class Meta:
        abstract = True


class Page(PublicModel):
    slug = models.SlugField(max_length=120, unique=True)
    title = models.CharField(max_length=180)
    meta_title = models.CharField(max_length=200, blank=True)
    meta_description = models.TextField(blank=True)
    template = models.CharField(max_length=40, default="standard")
    hero_image_url = models.URLField(blank=True)
    hero_image_alt = models.CharField(max_length=240, blank=True)

    class Meta:
        ordering = ["title"]

    def __str__(self):
        return self.title


class PageSection(models.Model):
    page = models.ForeignKey(Page, on_delete=models.CASCADE, related_name="sections")
    label = models.CharField(max_length=120)
    kind = models.CharField(max_length=40, default="html")
    body = models.TextField(help_text="Trusted HTML fragment edited by authorised administrators.")
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"{self.page.title} — {self.label}"


class TeamMember(PublicModel):
    """A structured, studio-managed member of the team shown on Our Story."""

    name = models.CharField(max_length=160)
    role = models.CharField(max_length=160, blank=True)
    description = models.TextField(blank=True)
    photo = models.URLField(max_length=1000, blank=True, help_text="Use the public URL of an approved image from Media Assets.")
    photo_alt = models.CharField(max_length=240, blank=True)
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ["order", "name"]

    def __str__(self):
        return self.name


class SiteSetting(models.Model):
    key = models.SlugField(max_length=80, unique=True)
    label = models.CharField(max_length=160)
    value = models.TextField(blank=True)
    kind = models.CharField(max_length=30, default="text")

    class Meta:
        ordering = ["label"]

    def __str__(self):
        return self.label


class UiString(models.Model):
    """An editable runtime label or message used by the public site and studio."""

    key = models.SlugField(max_length=160, unique=True)
    value = models.TextField()
    description = models.TextField(blank=True)
    category = models.CharField(max_length=40, default="common", db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["key"]

    def __str__(self):
        return self.key


HEX_COLOR = RegexValidator(
    r"^#[0-9A-Fa-f]{6}$",
    "Use a six-digit hex colour, for example #AC40B0.",
)


class Theme(models.Model):
    """A studio-managed visual palette applied to the frontend CSS variables."""

    class Scope(models.TextChoices):
        BOTH = "both", "Admin panel and public website"
        ADMIN = "admin", "Admin panel only"
        PUBLIC = "public", "Public website only"

    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    scope = models.CharField(
        max_length=10,
        choices=Scope.choices,
        default=Scope.BOTH,
        db_index=True,
        help_text="Choose where this theme is applied when it is active.",
    )
    is_active = models.BooleanField(default=False, db_index=True)
    primary = models.CharField(max_length=7, default="#174638", validators=[HEX_COLOR])
    primary_ink = models.CharField(max_length=7, default="#12382D", validators=[HEX_COLOR])
    primary_dark = models.CharField(max_length=7, default="#0D3025", validators=[HEX_COLOR])
    surface_deep = models.CharField(max_length=7, default="#102F25", validators=[HEX_COLOR])
    night = models.CharField(max_length=7, default="#0B211A", validators=[HEX_COLOR])
    soft = models.CharField(max_length=7, default="#EAF1EC", validators=[HEX_COLOR])
    accent = models.CharField(max_length=7, default="#E0B544", validators=[HEX_COLOR])
    accent_soft = models.CharField(max_length=7, default="#FFF3CA", validators=[HEX_COLOR])
    paper = models.CharField(max_length=7, default="#FFFFFF", validators=[HEX_COLOR])
    paper_alt = models.CharField(max_length=7, default="#E5EEE7", validators=[HEX_COLOR])
    ink = models.CharField(max_length=7, default="#0B211A", validators=[HEX_COLOR])
    muted = models.CharField(max_length=7, default="#53665B", validators=[HEX_COLOR])
    line = models.CharField(
        max_length=7,
        default="#0B211A",
        validators=[HEX_COLOR],
        help_text="Border colour; the frontend applies it at 16% opacity.",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def applies_to(self, area):
        """Return whether this theme should be used in a studio/public area."""
        return self.scope == self.Scope.BOTH or self.scope == area

    @property
    def css_variables(self):
        return {
            "--purple": self.primary,
            "--clay": self.primary,
            "--purple-ink": self.primary_ink,
            "--clay-ink": self.primary_ink,
            "--purple-dark": self.primary_dark,
            "--purple-deep": self.surface_deep,
            "--ink-2": self.surface_deep,
            "--night": self.night,
            "--paper-2": self.soft,
            "--purple-soft": self.soft,
            "--highlight": self.accent,
            "--lime": self.accent,
            "--highlight-soft": self.accent_soft,
            "--lime-soft": self.accent_soft,
            "--paper": self.paper,
            "--paper-3": self.paper_alt,
            "--ink": self.ink,
            "--muted": self.muted,
            "--line": self.line,
        }

    def save(self, *args, **kwargs):
        if self.is_active:
            Theme.objects.exclude(pk=self.pk).filter(is_active=True).update(is_active=False)
        super().save(*args, **kwargs)


class BrandAsset(models.Model):
    """The active site logo and favicon, uploaded and edited in the studio."""

    name = models.CharField(max_length=100)
    logo = models.ImageField(upload_to="brand/")
    favicon = models.ImageField(upload_to="brand/", blank=True)
    hero_image = models.ImageField(
        upload_to="brand/",
        blank=True,
        help_text=(
            "Optional image for the large homepage hero stamp. "
            "Leave empty to use the main logo."
        ),
    )
    alt_text = models.CharField(max_length=240, default="254 Active Love")
    show_wordmark = models.BooleanField(
        default=False,
        help_text="Show the ACTIVE LOVE text next to the logo. Leave off if the logo already includes the name.",
    )
    is_active = models.BooleanField(default=False, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if self.is_active:
            BrandAsset.objects.exclude(pk=self.pk).filter(is_active=True).update(is_active=False)
        super().save(*args, **kwargs)


class MediaAsset(PublicModel):
    title = models.CharField(max_length=180)
    file_url = models.URLField()
    storage_path = models.CharField(max_length=500, blank=True)
    alt_text = models.CharField(max_length=300, blank=True)
    content_type = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True)
    contains_children_faces = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class Activity(PublicModel):
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    summary = models.TextField(blank=True)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=100, blank=True)
    location = models.CharField(max_length=180, blank=True)
    activity_date = models.DateField(null=True, blank=True, db_index=True)
    image_url = models.URLField(blank=True)
    image_alt = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-activity_date", "-created_at"]

    def __str__(self):
        return self.title


class Contribution(PublicModel):
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    summary = models.TextField(blank=True)
    contributor_name = models.CharField(max_length=180, blank=True, help_text="Leave blank if the contributor wishes to remain anonymous.")
    contribution_type = models.CharField(max_length=100, blank=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=10, blank=True, default="KSh")
    received_at = models.DateField(null=True, blank=True, db_index=True)
    notes = models.TextField(blank=True)
    related_activities = models.ManyToManyField(Activity, blank=True, related_name="contributions")

    class Meta:
        ordering = ["-received_at", "-created_at"]

    def __str__(self):
        return self.title

    @property
    def formatted_amount(self):
        if self.amount is None:
            return ""
        amount = f"{self.amount:,.2f}".rstrip("0").rstrip(".")
        return f"{self.currency} {amount}".strip()


class Report(PublicModel):
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    summary = models.TextField(blank=True)
    file_url = models.URLField(blank=True, help_text="Supabase public URL for an approved PDF or document.")
    period_start = models.DateField(null=True, blank=True)
    period_end = models.DateField(null=True, blank=True)
    published_at = models.DateField(null=True, blank=True, db_index=True)
    activities = models.ManyToManyField(Activity, blank=True, related_name="reports")
    contributions = models.ManyToManyField(Contribution, blank=True, related_name="reports")

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def __str__(self):
        return self.title


class HomeVisitQuerySet(PublicQuerySet):
    def public(self):
        # A home visit is only readable after the home has agreed to its story
        # being shared, in addition to the normal publication and safeguarding gate.
        return super().public().filter(consent_confirmed=True)


class HomeVisit(PublicModel):
    """A children's home visit shared at area level, never with a street address."""

    home_name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    area = models.CharField(
        max_length=120,
        help_text="Use the town or estate only. Do not store a street address, gate number or coordinates.",
    )
    visited_on = models.DateField(null=True, blank=True, db_index=True)
    summary = models.TextField(blank=True)
    quote = models.TextField(blank=True, help_text="A short quote from the visit that has been cleared for publication.")
    quote_attribution = models.CharField(max_length=180, blank=True)
    story = models.TextField(blank=True, help_text="Trusted HTML about the visit, cleared for publication.")
    support_focus = models.CharField(
        max_length=240,
        blank=True,
        help_text="Short description of what the visit involved, for example food, learning materials or play.",
    )
    support_theme = models.CharField(
        max_length=40,
        blank=True,
        choices=(
            ("food", "Food"),
            ("supplies", "Supplies"),
            ("music", "Music"),
            ("play", "Play"),
            ("learning", "Learning"),
            ("mentoring", "Mentoring"),
        ),
        db_index=True,
    )
    image_url = models.URLField(blank=True)
    image_alt = models.CharField(max_length=300, blank=True)
    is_featured = models.BooleanField(default=False, db_index=True)
    consent_confirmed = models.BooleanField(
        default=False,
        help_text="The home has agreed that this visit may be described publicly at area level.",
    )
    consent_notes = models.TextField(blank=True, help_text="Internal note about who gave consent and when.")
    consent_document_url = models.URLField(blank=True, help_text="Optional link to the consent record stored in approved media or document storage.")
    order = models.PositiveIntegerField(default=0)

    objects = HomeVisitQuerySet.as_manager()

    class Meta:
        ordering = ["order", "-visited_on", "home_name"]
        verbose_name = "Home Visit"
        verbose_name_plural = "Home Visits"

    def __str__(self):
        return self.home_name


class FieldNote(PublicModel):
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    summary = models.TextField(blank=True)
    body = models.TextField(blank=True)
    category = models.CharField(max_length=100, blank=True, db_index=True)
    published_at = models.DateField(null=True, blank=True, db_index=True)
    image_url = models.URLField(blank=True)
    image_alt = models.CharField(max_length=300, blank=True)
    home_visit = models.ForeignKey(
        HomeVisit,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="field_notes",
    )
    activities = models.ManyToManyField(Activity, blank=True, related_name="field_notes")
    contributions = models.ManyToManyField(Contribution, blank=True, related_name="field_notes")
    reports = models.ManyToManyField(Report, blank=True, related_name="field_notes")

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def __str__(self):
        return self.title


class SupportRequest(PublicModel):
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    summary = models.TextField(blank=True)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=100, blank=True, db_index=True)
    needed_by = models.DateField(null=True, blank=True, db_index=True)
    image_url = models.URLField(blank=True)
    image_alt = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class VolunteerOpportunity(PublicModel):
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    summary = models.TextField(blank=True)
    description = models.TextField(blank=True)
    location = models.CharField(max_length=180, blank=True)
    commitment = models.CharField(max_length=180, blank=True)
    closes_at = models.DateField(null=True, blank=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class Enquiry(models.Model):
    name = models.CharField(max_length=160)
    email = models.EmailField()
    phone = models.CharField(max_length=50, blank=True)
    organisation = models.CharField(max_length=180, blank=True)
    enquiry_type = models.CharField(max_length=50)
    message = models.TextField()
    consent = models.BooleanField(default=False)
    website = models.CharField(max_length=200, blank=True, help_text="Spam trap. Leave blank.")
    status = models.CharField(max_length=20, choices=SubmissionStatus.choices, default=SubmissionStatus.NEW, db_index=True)
    ip_hash = models.CharField(max_length=128, blank=True)
    user_agent = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} — {self.enquiry_type}" if self.enquiry_type else self.name


class NewsletterSubscriber(models.Model):
    email = models.EmailField(unique=True)
    consent = models.BooleanField(default=False)
    website = models.CharField(max_length=200, blank=True, help_text="Spam trap. Leave blank.")
    status = models.CharField(max_length=20, choices=SubmissionStatus.choices, default=SubmissionStatus.NEW, db_index=True)
    ip_hash = models.CharField(max_length=128, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.email


class VolunteerInterest(models.Model):
    opportunity = models.ForeignKey(VolunteerOpportunity, on_delete=models.SET_NULL, null=True, blank=True, related_name="interests")
    name = models.CharField(max_length=160)
    email = models.EmailField()
    phone = models.CharField(max_length=50, blank=True)
    message = models.TextField(blank=True)
    consent = models.BooleanField(default=False)
    website = models.CharField(max_length=200, blank=True, help_text="Spam trap. Leave blank.")
    status = models.CharField(max_length=20, choices=SubmissionStatus.choices, default=SubmissionStatus.NEW, db_index=True)
    ip_hash = models.CharField(max_length=128, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} — volunteer interest"


class SupportOffer(models.Model):
    support_request = models.ForeignKey(SupportRequest, on_delete=models.SET_NULL, null=True, blank=True, related_name="offers")
    name = models.CharField(max_length=160)
    email = models.EmailField()
    phone = models.CharField(max_length=50, blank=True)
    message = models.TextField(blank=True)
    consent = models.BooleanField(default=False)
    website = models.CharField(max_length=200, blank=True, help_text="Spam trap. Leave blank.")
    status = models.CharField(max_length=20, choices=SubmissionStatus.choices, default=SubmissionStatus.NEW, db_index=True)
    ip_hash = models.CharField(max_length=128, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} — support offer"


class StudioLogAction(models.TextChoices):
    LOGIN = "login", "Signed in"
    LOGIN_FAILED = "login_failed", "Sign-in failed"
    LOGOUT = "logout", "Signed out"
    PASSWORD_CHANGE = "password_change", "Password changed"
    CREATE = "create", "Created"
    UPDATE = "update", "Updated"
    DELETE = "delete", "Deleted"
    PUBLISH = "publish", "Published"
    DRAFT = "draft", "Moved to draft"
    ARCHIVE = "archive", "Archived"
    APPROVE_SAFEGUARDING = "approve_safeguarding", "Safeguarding approved"
    OVERRIDE = "override", "Administrator override"
    ACTIVATE = "activate", "Activated"
    DEACTIVATE = "deactivate", "Deactivated"
    IN_PROGRESS = "in_progress", "Marked in progress"
    RESOLVED = "resolved", "Resolved"
    SPAM = "spam", "Marked as spam"
    UPLOAD = "upload", "Uploaded"


class StudioLog(models.Model):
    """A studio audit event. Public data is never written to this table."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="studio_logs",
    )
    username = models.CharField(max_length=150, blank=True, db_index=True)
    action = models.CharField(max_length=32, choices=StudioLogAction.choices, db_index=True)
    resource = models.CharField(max_length=80, blank=True)
    resource_key = models.CharField(max_length=80, blank=True, db_index=True)
    record_id = models.CharField(max_length=40, blank=True, db_index=True)
    record_label = models.CharField(max_length=240, blank=True)
    summary = models.TextField(blank=True)
    changes = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["action", "-created_at"]),
            models.Index(fields=["resource_key", "-created_at"]),
        ]

    def __str__(self):
        return self.summary or f"{self.get_action_display()} {self.record_label}".strip()
