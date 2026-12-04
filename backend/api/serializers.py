from rest_framework import serializers

from site_api.models import (
    Activity,
    BrandAsset,
    Contribution,
    Enquiry,
    FieldNote,
    HomeVisit,
    NewsletterSubscriber,
    Page,
    PageSection,
    Report,
    SiteSetting,
    Theme,
    SupportOffer,
    SupportRequest,
    TeamMember,
    VolunteerInterest,
    VolunteerOpportunity,
)


class PageSectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = PageSection
        fields = ("label", "kind", "body", "order")


class PageSerializer(serializers.ModelSerializer):
    sections = PageSectionSerializer(many=True, read_only=True)

    class Meta:
        model = Page
        fields = (
            "id",
            "slug",
            "title",
            "meta_title",
            "meta_description",
            "template",
            "hero_image_url",
            "hero_image_alt",
            "updated_at",
            "sections",
        )


class TeamMemberSerializer(serializers.ModelSerializer):
    photo_url = serializers.SerializerMethodField()

    class Meta:
        model = TeamMember
        fields = ("id", "name", "role", "description", "photo_url", "photo_alt", "order", "is_active", "updated_at")

    def get_photo_url(self, obj):
        # Team portraits must reference an image that has passed the Media Assets
        # safeguarding and publication workflow. Do not serve a local upload URL.
        return obj.photo or ""


class SiteSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteSetting
        fields = ("key", "label", "value", "kind")


class ThemeSerializer(serializers.ModelSerializer):
    variables = serializers.ReadOnlyField(source="css_variables")
    scope_label = serializers.CharField(source="get_scope_display", read_only=True)

    class Meta:
        model = Theme
        fields = (
            "id", "name", "slug", "description", "scope", "scope_label",
            "is_active", "variables", "updated_at",
        )


class BrandAssetSerializer(serializers.ModelSerializer):
    logo_url = serializers.SerializerMethodField()
    favicon_url = serializers.SerializerMethodField()
    hero_image_url = serializers.SerializerMethodField()

    class Meta:
        model = BrandAsset
        fields = (
            "id",
            "name",
            "logo_url",
            "favicon_url",
            "hero_image_url",
            "alt_text",
            "show_wordmark",
            "updated_at",
        )

    def absolute_url(self, field):
        request = self.context.get("request")
        if not field:
            return ""
        url = field.url
        return request.build_absolute_uri(url) if request else url

    def get_logo_url(self, obj):
        return self.absolute_url(obj.logo)

    def get_favicon_url(self, obj):
        return self.absolute_url(obj.favicon or obj.logo)

    def get_hero_image_url(self, obj):
        return self.absolute_url(obj.hero_image)


class ActivitySummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = ("id", "title", "slug", "category", "activity_date", "summary")


class ContributionSummarySerializer(serializers.ModelSerializer):
    formatted_amount = serializers.ReadOnlyField()

    class Meta:
        model = Contribution
        fields = ("id", "title", "slug", "formatted_amount", "received_at")


class ReportSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ("id", "title", "slug", "file_url", "published_at")


class HomeVisitSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = HomeVisit
        fields = ("id", "home_name", "slug", "area", "visited_on")


class FieldNoteSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = FieldNote
        fields = ("id", "title", "slug", "summary", "category", "published_at")


class ActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = (
            "id",
            "title",
            "slug",
            "summary",
            "description",
            "category",
            "location",
            "activity_date",
            "image_url",
            "image_alt",
            "updated_at",
        )


class ContributionSerializer(serializers.ModelSerializer):
    related_activities = ActivitySummarySerializer(many=True, read_only=True)
    formatted_amount = serializers.ReadOnlyField()

    class Meta:
        model = Contribution
        fields = (
            "id",
            "title",
            "slug",
            "summary",
            "contribution_type",
            "formatted_amount",
            "currency",
            "received_at",
            "related_activities",
            "updated_at",
        )


class ReportSerializer(serializers.ModelSerializer):
    activities = ActivitySummarySerializer(many=True, read_only=True)
    contributions = ContributionSummarySerializer(many=True, read_only=True)

    class Meta:
        model = Report
        fields = (
            "id",
            "title",
            "slug",
            "summary",
            "file_url",
            "period_start",
            "period_end",
            "published_at",
            "activities",
            "contributions",
            "updated_at",
        )


class FieldNoteSerializer(serializers.ModelSerializer):
    home_visit = HomeVisitSummarySerializer(read_only=True)
    activities = ActivitySummarySerializer(many=True, read_only=True)
    contributions = ContributionSummarySerializer(many=True, read_only=True)
    reports = ReportSummarySerializer(many=True, read_only=True)

    class Meta:
        model = FieldNote
        fields = (
            "id",
            "title",
            "slug",
            "summary",
            "body",
            "category",
            "published_at",
            "image_url",
            "image_alt",
            "home_visit",
            "activities",
            "contributions",
            "reports",
            "updated_at",
        )


class HomeVisitSerializer(serializers.ModelSerializer):
    field_notes = serializers.SerializerMethodField()

    class Meta:
        model = HomeVisit
        fields = (
            "id",
            "home_name",
            "slug",
            "area",
            "visited_on",
            "summary",
            "quote",
            "quote_attribution",
            "story",
            "support_focus",
            "support_theme",
            "image_url",
            "image_alt",
            "is_featured",
            "order",
            "field_notes",
            "updated_at",
        )

    def get_field_notes(self, obj):
        notes = obj.field_notes.public().only(
            "id", "title", "slug", "summary", "category", "published_at"
        )
        return FieldNoteSummarySerializer(notes, many=True).data


class SupportRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportRequest
        fields = (
            "id",
            "title",
            "slug",
            "summary",
            "description",
            "category",
            "needed_by",
            "image_url",
            "image_alt",
            "updated_at",
        )


class VolunteerOpportunitySerializer(serializers.ModelSerializer):
    class Meta:
        model = VolunteerOpportunity
        fields = (
            "id",
            "title",
            "slug",
            "summary",
            "description",
            "location",
            "commitment",
            "closes_at",
            "updated_at",
        )


ENQUIRY_TYPES = {"general", "volunteer", "partnership", "donation", "support", "other"}


class ConsentMixin:
    def validate_consent(self, value):
        if not value:
            raise serializers.ValidationError("Please agree to the privacy policy.")
        return value


class EnquirySerializer(ConsentMixin, serializers.ModelSerializer):
    website = serializers.CharField(max_length=200, required=False, allow_blank=True, write_only=True)

    class Meta:
        model = Enquiry
        fields = ("name", "email", "phone", "organisation", "enquiry_type", "message", "consent", "website")

    def validate_enquiry_type(self, value):
        if value not in ENQUIRY_TYPES:
            raise serializers.ValidationError("Please choose a valid enquiry type.")
        return value


class NewsletterSerializer(ConsentMixin, serializers.ModelSerializer):
    website = serializers.CharField(max_length=200, required=False, allow_blank=True, write_only=True)

    class Meta:
        model = NewsletterSubscriber
        fields = ("email", "consent", "website")


class VolunteerInterestSerializer(ConsentMixin, serializers.ModelSerializer):
    website = serializers.CharField(max_length=200, required=False, allow_blank=True, write_only=True)

    class Meta:
        model = VolunteerInterest
        fields = ("opportunity", "name", "email", "phone", "message", "consent", "website")


class SupportOfferSerializer(ConsentMixin, serializers.ModelSerializer):
    website = serializers.CharField(max_length=200, required=False, allow_blank=True, write_only=True)

    class Meta:
        model = SupportOffer
        fields = ("support_request", "name", "email", "phone", "message", "consent", "website")
