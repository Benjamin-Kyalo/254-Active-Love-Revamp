from datetime import date
from io import BytesIO
import json
from pathlib import Path
import shutil
import tempfile
from unittest.mock import patch

from PIL import Image
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

def make_test_png():
    buffer = BytesIO()
    Image.new("RGB", (2, 2), (40, 90, 60)).save(buffer, format="PNG")
    return buffer.getvalue()

from .models import (
    Activity,
    FieldNote,
    HomeVisit,
    MediaAsset,
    Page,
    PageSection,
    SiteSetting,
    StudioLog,
    TeamMember,
    Theme,
    UiString,
)


class PublicApiTests(APITestCase):
    def setUp(self):
        self.page = Page.objects.create(
            slug="home",
            title="Home",
            meta_title="254 Active Love",
            status="published",
            safeguarding_approved=True,
        )
        PageSection.objects.create(page=self.page, label="Hero", body="<h1>Love in action</h1>", order=1)
        self.activity = Activity.objects.create(
            title="Community visit",
            slug="community-visit",
            status="published",
            safeguarding_approved=True,
            activity_date=date(2026, 1, 15),
        )
        self.note = FieldNote.objects.create(
            title="A note from the field",
            slug="a-note-from-the-field",
            summary="Approved update",
            status="published",
            safeguarding_approved=True,
            published_at=date(2026, 1, 20),
        )
        self.note.activities.add(self.activity)
        FieldNote.objects.create(
            title="Hidden draft",
            slug="hidden-draft",
            status="draft",
            safeguarding_approved=True,
        )
        FieldNote.objects.create(
            title="Unapproved record",
            slug="unapproved-record",
            status="published",
            safeguarding_approved=False,
        )

    def test_published_page_is_available(self):
        response = self.client.get("/api/pages/home/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["title"], "Home")
        self.assertEqual(len(response.data["sections"]), 1)

    def test_only_approved_field_notes_are_public(self):
        response = self.client.get("/api/field-notes/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["slug"], "a-note-from-the-field")
        self.assertEqual(response.data[0]["activities"][0]["slug"], "community-visit")

    def test_only_approved_active_team_members_are_public(self):
        TeamMember.objects.create(
            name="Public Person", role="Volunteer lead", status="published", safeguarding_approved=True
        )
        TeamMember.objects.create(name="Draft Person", status="draft", safeguarding_approved=True)
        TeamMember.objects.create(
            name="Unapproved Person", status="published", safeguarding_approved=False
        )
        TeamMember.objects.create(
            name="Inactive Person", status="published", safeguarding_approved=True, is_active=False
        )

        response = self.client.get("/api/team/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["name"], "Public Person")
        self.assertEqual(response.data[0]["role"], "Volunteer lead")

        search = self.client.get("/api/team/", {"search": "volunteer"})
        self.assertEqual(len(search.data), 1)

    def test_public_settings_endpoint_returns_only_allowlisted_keys(self):
        SiteSetting.objects.create(key="public_phone", label="Public phone", value="0716000000", kind="text")
        SiteSetting.objects.create(key="internal_api_secret", label="Internal secret", value="must-not-leak", kind="text")
        response = self.client.get("/api/settings/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        keys = {item["key"] for item in response.data}
        self.assertIn("public_phone", keys)
        self.assertNotIn("internal_api_secret", keys)

    def test_public_contribution_list_does_not_expose_contributor_names(self):
        from .models import Contribution

        Contribution.objects.create(
            title="Community supplies", slug="community-supplies", contributor_name="Private Donor",
            contribution_type="supplies", status="published", safeguarding_approved=True,
        )
        response = self.client.get("/api/contributions/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertNotIn("contributor_name", response.data[0])
        self.assertNotIn("notes", response.data[0])

    def test_only_active_ui_strings_are_public(self):
        UiString.objects.create(key="public-test-label", value="Visible label", is_active=True)
        UiString.objects.create(key="hidden-test-label", value="Hidden label", is_active=False)

        response = self.client.get("/api/ui-strings/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["public-test-label"], "Visible label")
        self.assertNotIn("hidden-test-label", response.data)

    def test_field_note_filters(self):
        response = self.client.get("/api/field-notes/", {"category": "visit", "year": "2026"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 0)
        response = self.client.get("/api/field-notes/", {"search": "field"})
        self.assertEqual(len(response.data), 1)

    def test_enquiry_requires_consent(self):
        payload = {
            "name": "Test Person",
            "email": "test@example.com",
            "enquiry_type": "general",
            "message": "Hello",
            "consent": False,
        }
        response = self.client.post("/api/enquiries/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_enquiry_honeypot_does_not_store_a_record(self):
        from .models import Enquiry

        payload = {
            "name": "Bot",
            "email": "bot@example.com",
            "enquiry_type": "general",
            "message": "Spam",
            "consent": True,
            "website": "https://spam.example.com",
        }
        response = self.client.post("/api/enquiries/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Enquiry.objects.count(), 0)

    def test_valid_enquiry_is_stored(self):
        from .models import Enquiry

        payload = {
            "name": "Test Person",
            "email": "test@example.com",
            "enquiry_type": "volunteer",
            "message": "I would like to help.",
            "consent": True,
        }
        response = self.client.post("/api/enquiries/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Enquiry.objects.count(), 1)


class SitemapTests(TestCase):
    def test_sitemap_and_robots(self):
        FieldNote.objects.create(
            title="Sitemap note",
            slug="sitemap-note",
            status="published",
            safeguarding_approved=True,
        )
        from .models import HomeVisit
        HomeVisit.objects.create(
            home_name="Test Home",
            slug="test-home",
            area="Nairobi",
            status="published",
            safeguarding_approved=True,
            consent_confirmed=True,
        )
        sitemap = self.client.get("/sitemap.xml")
        self.assertEqual(sitemap.status_code, 200)
        self.assertIn(b"<urlset", sitemap.content)
        self.assertIn(b"/field-notes/sitemap-note/", sitemap.content)
        self.assertIn(b"/homes-we-visit/test-home/", sitemap.content)
        robots = self.client.get("/robots.txt")
        self.assertEqual(robots.status_code, 200)
        self.assertIn(b"Sitemap:", robots.content)


class HomeVisitApiTests(APITestCase):
    def setUp(self):
        from .models import HomeVisit
        self.public = HomeVisit.objects.create(
            home_name="Dream Home",
            slug="dream-home",
            area="Ngong",
            visited_on=date(2026, 1, 10),
            summary="A visit summary.",
            support_theme="music",
            status="published",
            safeguarding_approved=True,
            consent_confirmed=True,
        )
        HomeVisit.objects.create(
            home_name="Draft Home",
            slug="draft-home",
            area="Ruai",
            status="draft",
            safeguarding_approved=True,
            consent_confirmed=True,
        )
        HomeVisit.objects.create(
            home_name="No Consent Home",
            slug="no-consent-home",
            area="Mwiki",
            status="published",
            safeguarding_approved=True,
            consent_confirmed=False,
        )

    def test_public_home_visits_require_publication_safeguarding_and_consent(self):
        response = self.client.get("/api/home-visits/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["slug"], "dream-home")
        self.assertNotIn("consent_confirmed", response.data[0])

    def test_home_visit_filters(self):
        response = self.client.get("/api/home-visits/", {"area": "Ngong"})
        self.assertEqual(len(response.data), 1)
        response = self.client.get("/api/home-visits/", {"theme": "music"})
        self.assertEqual(len(response.data), 1)
        response = self.client.get("/api/home-visits/", {"year": "2026"})
        self.assertEqual(len(response.data), 1)
        response = self.client.get("/api/home-visits/", {"area": "Ruai"})
        self.assertEqual(len(response.data), 0)

    def test_home_visit_detail_is_public_only_when_cleared(self):
        ok = self.client.get("/api/home-visits/dream-home/")
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        missing = self.client.get("/api/home-visits/no-consent-home/")
        self.assertEqual(missing.status_code, status.HTTP_404_NOT_FOUND)


class StudioApiTests(APITestCase):
    password = "test-password-254"

    def setUp(self):
        self.user = get_user_model().objects.create_superuser(
            username="active_love", email="active@2026.test", password=self.password
        )
        self.non_staff = get_user_model().objects.create_user(
            username="visitor", email="visitor@example.com", password="visitor-password-254"
        )
        SiteSetting.objects.update_or_create(
            key="site_url",
            defaults={"label": "Website URL", "value": "https://254activelove.co.ke", "kind": "text"},
        )

    def login_staff(self):
        self.client.force_login(self.user)

    def test_login_success_and_failure(self):
        response = self.client.post(
            "/api/studio/login/",
            {"username": "active_love", "password": self.password},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            {
                "id": self.user.id,
                "username": "active_love",
                "email": "active@2026.test",
                "is_staff": True,
                "is_superuser": True,
                "roles": [],
            },
        )

        self.client.logout()
        bad = self.client.post(
            "/api/studio/login/",
            {"username": "active_love", "password": "definitely-wrong"},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(bad.data, {"detail": "Invalid username or password."})

    def test_session_sets_csrf_cookie_and_reports_user(self):
        response = self.client.get("/api/studio/session/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("csrftoken", response.cookies)
        self.assertEqual(response.data, {"authenticated": False, "user": None})

        self.login_staff()
        response = self.client.get("/api/studio/session/")
        self.assertTrue(response.data["authenticated"])
        self.assertEqual(response.data["user"]["username"], "active_love")
        self.assertTrue(response.data["user"]["is_staff"])

    def test_unsafe_requests_require_a_csrf_token(self):
        csrf_client = APIClient(enforce_csrf_checks=True)
        payload = {"username": "active_love", "password": self.password}
        rejected = csrf_client.post("/api/studio/login/", payload, format="json")
        self.assertEqual(rejected.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("CSRF Failed", rejected.data["detail"])

        token = csrf_client.get("/api/studio/session/").cookies["csrftoken"].value
        accepted = csrf_client.post("/api/studio/login/", payload, format="json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(accepted.status_code, status.HTTP_200_OK)

    def test_logout_invalidates_session(self):
        self.login_staff()
        response = self.client.post("/api/studio/logout/", {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {"detail": "Logged out."})

        session = self.client.get("/api/studio/session/")
        self.assertFalse(session.data["authenticated"])
        manifest = self.client.get("/api/studio/manifest/")
        self.assertIn(manifest.status_code, (401, 403))

    def test_staff_only_crud_and_filters(self):
        payload = {
            "title": "Studio created note",
            "slug": "studio-created-note",
            "summary": "Created via JSON",
            "status": "draft",
            "safeguarding_approved": False,
        }
        anonymous = self.client.post("/api/studio/field-notes/", payload, format="json")
        self.assertIn(anonymous.status_code, (401, 403))

        self.client.force_login(self.non_staff)
        non_staff = self.client.post("/api/studio/field-notes/", payload, format="json")
        self.assertEqual(non_staff.status_code, status.HTTP_403_FORBIDDEN)

        self.login_staff()
        created = self.client.post("/api/studio/field-notes/", payload, format="json")
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(created.data["slug"], "studio-created-note")
        self.assertTrue(FieldNote.objects.filter(slug="studio-created-note").exists())

        listed = self.client.get("/api/studio/field-notes/", {"search": "Studio created"})
        self.assertEqual(len(listed.data), 1)
        filtered = self.client.get("/api/studio/field-notes/", {"status": "draft"})
        self.assertEqual(len(filtered.data), 1)
        ordered = self.client.get("/api/studio/field-notes/", {"ordering": "-title"})
        self.assertEqual(ordered.data[0]["title"], "Studio created note")

        activity = Activity.objects.create(title="Visit", slug="studio-visit")
        updated = self.client.patch(
            f"/api/studio/field-notes/{created.data['id']}/",
            {"activities": [activity.id]},
            format="json",
        )
        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.assertEqual(updated.data["activities"], [activity.id])
        approved = self.client.patch(
            f"/api/studio/field-notes/{created.data['id']}/", {"safeguarding_approved": True}, format="json",
        )
        self.assertEqual(approved.status_code, status.HTTP_200_OK)
        published = self.client.patch(
            f"/api/studio/field-notes/{created.data['id']}/", {"status": "published"}, format="json",
        )
        self.assertEqual(published.status_code, status.HTTP_200_OK)

        deleted = self.client.delete(f"/api/studio/field-notes/{created.data['id']}/")
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(FieldNote.objects.filter(slug="studio-created-note").exists())

    def test_multipart_crud_supports_writable_image_fields(self):
        self.login_staff()
        media_root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media_root)
        buffer = BytesIO()
        Image.new("RGB", (1, 1), (255, 255, 255)).save(buffer, format="PNG")
        image_bytes = buffer.getvalue()
        with override_settings(MEDIA_ROOT=media_root):
            response = self.client.post(
                "/api/studio/brand/",
                {
                    "name": "Studio logo",
                    "logo": SimpleUploadedFile("studio-logo.png", image_bytes, content_type="image/png"),
                    "alt_text": "254 Active Love",
                    "is_active": "true",
                },
                format="multipart",
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
            self.assertIn("/media/brand/", response.data["logo"])
            brand_id = response.data["id"]
            updated = self.client.patch(
                f"/api/studio/brand/{brand_id}/",
                {"favicon": SimpleUploadedFile("favicon.png", image_bytes, content_type="image/png")},
                format="multipart",
            )
            self.assertEqual(updated.status_code, status.HTTP_200_OK)
            self.assertIn("favicon.png", updated.data["favicon"])

    def test_studio_sees_drafts_and_unapproved_records_that_public_api_hides(self):
        draft = FieldNote.objects.create(
            title="Studio draft", slug="studio-draft", status="draft", safeguarding_approved=True
        )
        FieldNote.objects.create(
            title="Studio unapproved", slug="studio-unapproved", status="published", safeguarding_approved=False
        )
        self.login_staff()

        studio_list = self.client.get("/api/studio/field-notes/")
        self.assertEqual(len(studio_list.data), 2)
        detail = self.client.get(f"/api/studio/field-notes/{draft.id}/")
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data["status"], "draft")

        public_list = self.client.get("/api/field-notes/")
        self.assertEqual(len(public_list.data), 0)

    def test_manifest_describes_resources_fields_and_filters(self):
        self.login_staff()
        response = self.client.get("/api/studio/manifest/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(json.loads(response.content), response.data)
        self.assertEqual(
            [group["key"] for group in response.data["groups"]], ["content", "site", "submissions"]
        )
        resources = {item["key"]: item for item in response.data["resources"]}
        self.assertEqual(
            set(resources),
            {
                "pages", "page-sections", "settings", "ui-strings", "themes", "brand", "media-assets",
                "activities", "home-visits", "contributions", "reports", "field-notes", "support-requests",
                "volunteer-opportunities", "team-members", "enquiries", "newsletter-subscribers",
                "volunteer-interests", "support-offers",
            },
        )
        self.assertEqual(resources["activities"]["label"], "Activities")
        self.assertEqual(
            resources["volunteer-opportunities"]["label"], "Volunteer Opportunities"
        )
        self.assertEqual(resources["enquiries"]["label"], "Enquiries")
        self.assertEqual(resources["team-members"]["label"], "Team Members")
        self.assertEqual(resources["ui-strings"]["label"], "UI Strings")
        self.assertIn("key", resources["ui-strings"]["listFields"])
        self.assertEqual(resources["team-members"]["singularLabel"], "Team Member")
        self.assertIn("name", resources["team-members"]["listFields"])
        self.assertIn("archive", resources["field-notes"]["actions"])
        self.assertIn("resolved", resources["enquiries"]["actions"])
        self.assertEqual(resources["field-notes"]["singularLabel"], "Field Note")
        self.assertEqual(
            resources["volunteer-opportunities"]["singularLabel"], "Volunteer Opportunity"
        )
        note = resources["field-notes"]
        self.assertEqual(note["endpoint"], "/api/studio/field-notes/")
        self.assertIn("status", note["filters"])
        self.assertIn("title", note["listFields"])
        activities = next(field for field in note["fields"] if field["name"] == "activities")
        self.assertEqual(activities["type"], "relation")
        self.assertEqual(activities["relatedResource"], "activities")
        status_field = next(field for field in note["fields"] if field["name"] == "status")
        self.assertEqual(status_field["type"], "select")
        self.assertIn({"value": "draft", "label": "Draft"}, status_field["choices"])
        primary = next(field for field in resources["themes"]["fields"] if field["name"] == "primary")
        self.assertEqual(primary["widget"], "color")
        enquiry_status = next(
            field for field in resources["enquiries"]["fields"] if field["name"] == "status"
        )
        self.assertEqual(enquiry_status["default"], "new")

    def test_dashboard_matches_admin_counts_with_studio_urls(self):
        Page.objects.create(
            slug="live", title="Live", status="published", safeguarding_approved=True
        )
        FieldNote.objects.create(
            title="Needs review", slug="needs-review", status="draft", safeguarding_approved=False
        )
        MediaAsset.objects.create(
            title="Photo", file_url="https://example.com/photo.jpg", safeguarding_approved=False
        )
        from .models import Enquiry

        Enquiry.objects.create(
            name="Writer", email="writer@example.com", enquiry_type="general", message="Hello", consent=True
        )
        self.login_staff()

        response = self.client.get("/api/studio/dashboard/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["metrics"]), 4)
        self.assertTrue(all(item["url"].startswith("/studio/resources/") for item in response.data["metrics"]))
        self.assertEqual(response.data["metrics"][0]["value"], 1)
        self.assertEqual(response.data["pending_review"], 2)
        self.assertTrue(any("Writer" in item["title"] for item in response.data["recent_records"]))
        self.assertTrue(any("safeguarding" in item["note"] for item in response.data["attention"]))

    def test_bulk_actions(self):
        first = FieldNote.objects.create(title="One", slug="bulk-one", status="draft", safeguarding_approved=True)
        second = FieldNote.objects.create(title="Two", slug="bulk-two", status="draft", safeguarding_approved=True)
        self.login_staff()

        response = self.client.post(
            "/api/studio/bulk/",
            {"resource": "field-notes", "ids": [first.id, second.id], "action": "publish"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {"updated": 2})
        self.assertEqual(FieldNote.objects.filter(status="published").count(), 2)

        invalid = self.client.post(
            "/api/studio/bulk/", {"resource": "unknown", "ids": [first.id], "action": "publish"}, format="json"
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)

        theme = Theme.objects.create(name="Theme", slug="studio-theme")
        activated = self.client.post(
            "/api/studio/bulk/", {"resource": "themes", "ids": [theme.id], "action": "activate"}, format="json"
        )
        self.assertEqual(activated.data, {"updated": 1})
        theme.refresh_from_db()
        self.assertTrue(theme.is_active)

    def test_bulk_actions_cover_archive_and_submission_statuses(self):
        from .models import Enquiry

        note = FieldNote.objects.create(title="Archive me", slug="archive-me", status="published")
        enquiry = Enquiry.objects.create(
            name="Review me",
            email="review@example.com",
            enquiry_type="general",
            message="Hello",
            consent=True,
        )
        self.login_staff()

        archived = self.client.post(
            "/api/studio/bulk/",
            {"resource": "field-notes", "ids": [note.id], "action": "archive"},
            format="json",
        )
        self.assertEqual(archived.data, {"updated": 1})
        note.refresh_from_db()
        self.assertEqual(note.status, "archived")

        for action, expected in (("in_progress", "in_progress"), ("resolved", "resolved")):
            response = self.client.post(
                "/api/studio/bulk/",
                {"resource": "enquiries", "ids": [enquiry.id], "action": action},
                format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            enquiry.refresh_from_db()
            self.assertEqual(enquiry.status, expected)

    def test_studio_crud_writes_audit_logs(self):
        self.login_staff()
        created = self.client.post(
            "/api/studio/field-notes/",
            {
                "title": "Logged note",
                "slug": "logged-note",
                "summary": "Original summary",
                "status": "draft",
                "safeguarding_approved": False,
            },
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        record_id = str(created.data["id"])

        create_log = StudioLog.objects.filter(action="create", record_id=record_id).first()
        self.assertIsNotNone(create_log)
        self.assertEqual(create_log.user, self.user)
        self.assertEqual(create_log.resource_key, "field-notes")
        self.assertEqual(create_log.record_label, "Logged note")

        updated = self.client.patch(
            f"/api/studio/field-notes/{created.data['id']}/", {"summary": "Reviewed summary"}, format="json",
        )
        self.assertEqual(updated.status_code, status.HTTP_200_OK, updated.data)
        self.assertFalse(updated.data["safeguarding_approved"])
        approved = self.client.patch(
            f"/api/studio/field-notes/{created.data['id']}/", {"safeguarding_approved": True}, format="json",
        )
        self.assertEqual(approved.status_code, status.HTTP_200_OK, approved.data)
        published = self.client.patch(
            f"/api/studio/field-notes/{created.data['id']}/", {"status": "published"}, format="json",
        )
        self.assertEqual(published.status_code, status.HTTP_200_OK, published.data)

        publish_log = StudioLog.objects.filter(action="publish", record_id=record_id).order_by("-id").first()
        self.assertIsNotNone(publish_log)
        changed_fields = {item["field"]: item for item in publish_log.changes}
        self.assertIn("status", changed_fields)
        self.assertEqual(changed_fields["status"]["to"], "published")
        self.assertNotIn("safeguarding_approved", changed_fields)
        self.assertTrue(StudioLog.objects.filter(action="approve_safeguarding", record_id=record_id).exists())

        deleted = self.client.delete(f"/api/studio/field-notes/{created.data['id']}/")
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        delete_log = StudioLog.objects.filter(action="delete", record_id=record_id).first()
        self.assertIsNotNone(delete_log)
        self.assertEqual(delete_log.record_label, "Logged note")

    def test_logs_endpoint_is_staff_only_and_filterable(self):
        note = FieldNote.objects.create(
            title="Searchable note", slug="searchable-note", status="draft", safeguarding_approved=True,
        )
        self.login_staff()
        self.client.post(
            "/api/studio/bulk/",
            {"resource": "field-notes", "ids": [note.id], "action": "publish"},
            format="json",
        )

        response = self.client.get(
            "/api/studio/logs/", {"resource": "field-notes", "action": "publish", "q": "Searchable"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["recordLabel"], "Searchable note")
        self.assertEqual(response.data["results"][0]["actionLabel"], "Published")
        self.assertTrue(response.data["actions"])
        self.assertTrue(response.data["resources"])

        self.client.logout()
        self.client.force_login(self.non_staff)
        denied = self.client.get("/api/studio/logs/")
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

    def test_authentication_and_password_changes_are_logged(self):
        StudioLog.objects.all().delete()
        failed = self.client.post(
            "/api/studio/login/",
            {"username": self.user.username, "password": "definitely-wrong"},
            format="json",
        )
        self.assertEqual(failed.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertTrue(StudioLog.objects.filter(action="login_failed").exists())

        signed_in = self.client.post(
            "/api/studio/login/",
            {"username": self.user.username, "password": self.password},
            format="json",
        )
        self.assertEqual(signed_in.status_code, status.HTTP_200_OK)
        self.assertTrue(StudioLog.objects.filter(action="login", username=self.user.username).exists())

        changed = self.client.post(
            "/api/studio/password/",
            {"old_password": self.password, "new_password": "Brand-New-Passphrase-2026!"},
            format="json",
        )
        self.assertEqual(changed.status_code, status.HTTP_200_OK)
        self.assertTrue(StudioLog.objects.filter(action="password_change").exists())

        signed_out = self.client.post("/api/studio/logout/", {}, format="json")
        self.assertEqual(signed_out.status_code, status.HTTP_200_OK)
        self.assertTrue(StudioLog.objects.filter(action="logout").exists())

    def test_team_member_crud_in_studio(self):
        self.login_staff()
        created = self.client.post(
            "/api/studio/team-members/",
            {
                "name": "New Team Member",
                "role": "Community lead",
                "description": "Supports local visits.",
                "order": 4,
                "status": "draft",
                "safeguarding_approved": False,
            },
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        member_id = created.data["id"]

        studio_list = self.client.get("/api/studio/team-members/", {"search": "community lead"})
        self.assertEqual(len(studio_list.data), 1)

        approval = self.client.patch(
            f"/api/studio/team-members/{member_id}/", {"safeguarding_approved": True}, format="json",
        )
        self.assertEqual(approval.status_code, status.HTTP_200_OK, approval.data)
        published = self.client.patch(
            f"/api/studio/team-members/{member_id}/", {"status": "published"}, format="json",
        )
        self.assertEqual(published.status_code, status.HTTP_200_OK, published.data)

        public = self.client.get("/api/team/")
        self.assertEqual(len(public.data), 1)
        self.assertEqual(public.data[0]["name"], "New Team Member")

        deleted = self.client.delete(f"/api/studio/team-members/{member_id}/")
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.client.get("/api/team/").data, [])

    def test_publishing_an_inactive_team_member_activates_them(self):
        member = TeamMember.objects.create(
            name="Inactive Member",
            status="published",
            safeguarding_approved=True,
            is_active=False,
        )
        self.assertEqual(self.client.get("/api/team/").data, [])

        self.login_staff()
        published = self.client.patch(
            f"/api/studio/team-members/{member.pk}/",
            {"status": "published"},
            format="json",
        )
        self.assertEqual(published.status_code, status.HTTP_200_OK, published.data)
        member.refresh_from_db()
        self.assertTrue(member.is_active)
        public = self.client.get("/api/team/")
        self.assertEqual([item["name"] for item in public.data], ["Inactive Member"])

    def test_bulk_publishing_team_members_activates_them(self):
        member = TeamMember.objects.create(
            name="Bulk Member",
            status="draft",
            safeguarding_approved=True,
            is_active=False,
        )
        self.login_staff()
        response = self.client.post(
            "/api/studio/bulk/",
            {"resource": "team-members", "action": "publish", "ids": [member.pk]},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        member.refresh_from_db()
        self.assertEqual(member.status, "published")
        self.assertTrue(member.is_active)
        public = self.client.get("/api/team/")
        self.assertEqual([item["name"] for item in public.data], ["Bulk Member"])

    def test_global_studio_search_covers_multiple_resources(self):
        Page.objects.create(
            slug="orchard-page", title="Orchard Page", status="draft", safeguarding_approved=False
        )
        FieldNote.objects.create(
            title="Orchard Note", slug="orchard-note", status="draft", safeguarding_approved=False
        )
        TeamMember.objects.create(name="Orchard Person", role="Lead", status="draft")
        self.login_staff()

        response = self.client.get("/api/studio/search/", {"q": "orchard"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        keys = {(item["resourceKey"], item["title"]) for item in response.data["results"]}
        self.assertIn(("pages", "Orchard Page"), keys)
        self.assertIn(("field-notes", "Orchard Note"), keys)
        self.assertIn(("team-members", "Orchard Person"), keys)
        self.assertTrue(all(item["to"].startswith("/studio/resources/") for item in response.data["results"]))

        short = self.client.get("/api/studio/search/", {"q": "o"})
        self.assertEqual(short.data, {"query": "o", "results": [], "total": 0})

        self.client.logout()
        anonymous = self.client.get("/api/studio/search/", {"q": "orchard"})
        self.assertIn(anonymous.status_code, (401, 403))

    def test_studio_preview_shows_unpublished_page_and_team_only_to_staff(self):
        # Seeded team records are present after migrations; keep this test
        # focused on the two records it creates.
        TeamMember.objects.all().delete()
        page = Page.objects.create(
            slug="preview-story", title="Preview Story", status="draft", safeguarding_approved=False
        )
        PageSection.objects.create(page=page, label="Intro", body="<p>New draft copy</p>", order=1)
        PageSection.objects.create(page=page, label="Our team", body="<p>Old team HTML</p>", order=7)
        TeamMember.objects.create(
            name="Preview Member", role="Lead", status="draft", safeguarding_approved=False
        )
        TeamMember.objects.create(
            name="Live Member", status="published", safeguarding_approved=True
        )
        self.login_staff()

        response = self.client.get("/api/studio/preview/preview-story/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["page"]["status"], "draft")
        self.assertEqual(len(response.data["page"]["sections"]), 2)
        self.assertEqual(
            {member["name"] for member in response.data["team"]},
            {"Preview Member", "Live Member"},
        )

        public = self.client.get("/api/pages/preview-story/")
        self.assertEqual(public.status_code, status.HTTP_404_NOT_FOUND)

        self.client.logout()
        anonymous = self.client.get("/api/studio/preview/preview-story/")
        self.assertIn(anonymous.status_code, (401, 403))

    @override_settings(SUPABASE_URL="", SUPABASE_SERVICE_ROLE_KEY="")
    def test_upload_saves_to_local_media_without_supabase_credentials(self):
        media_root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media_root)
        self.login_staff()
        with override_settings(MEDIA_ROOT=media_root):
            response = self.client.post(
                "/api/studio/upload/",
                {
                    "title": "Photo",
                    "file": SimpleUploadedFile("photo.png", make_test_png(), content_type="image/png"),
                    "safeguarding_confirmed": "true",
                },
                format="multipart",
            )
            self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
            asset = MediaAsset.objects.get(title="Photo")
            self.assertTrue(asset.storage_path.startswith("uploads/"))
            self.assertIn("/media/uploads/", asset.file_url)
            self.assertTrue(Path(media_root, asset.storage_path).is_file())
            self.assertEqual(asset.status, "draft")
            self.assertFalse(asset.safeguarding_approved)

    @override_settings(SUPABASE_URL="", SUPABASE_SERVICE_ROLE_KEY="")
    def test_local_media_can_be_published_without_moving_the_file(self):
        media_root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media_root)
        with override_settings(MEDIA_ROOT=media_root):
            asset = MediaAsset.objects.create(
                title="Local community image",
                file_url="http://testserver/media/uploads/2026/12/community.png",
                storage_path="uploads/2026/12/community.png",
                content_type="image/png",
                status="draft",
                safeguarding_approved=False,
            )
            target = Path(media_root, asset.storage_path)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(make_test_png())
            self.login_staff()

            approved = self.client.patch(
                f"/api/studio/media-assets/{asset.id}/", {"safeguarding_approved": True}, format="json",
            )
            self.assertEqual(approved.status_code, status.HTTP_200_OK, approved.data)
            published = self.client.patch(
                f"/api/studio/media-assets/{asset.id}/", {"status": "published"}, format="json",
            )
            self.assertEqual(published.status_code, status.HTTP_200_OK, published.data)
            asset.refresh_from_db()
            self.assertEqual(asset.status, "published")
            self.assertTrue(asset.safeguarding_approved)
            self.assertEqual(asset.file_url, "http://testserver/media/uploads/2026/12/community.png")
            self.assertTrue(target.is_file())

    @override_settings(SUPABASE_URL="https://supabase.example", SUPABASE_SERVICE_ROLE_KEY="service-key", SUPABASE_STORAGE_BUCKET="254-active-love", SUPABASE_REVIEW_BUCKET="254-active-love-review")
    def test_upload_records_draft_for_separate_review(self):
        self.login_staff()
        uploaded = {
            "path": "2026/11/photo.png",
            "file_url": "https://pending-review.invalid/2026/11/photo.png",
            "preview_url": "https://supabase.example/storage/v1/object/sign/254-active-love-review/2026/11/photo.png?token=test",
            "content_type": "image/png",
        }
        with patch("api.studio.storage.upload_file", return_value=uploaded) as mocked:
            response = self.client.post(
                "/api/studio/upload/",
                {
                    "title": "Approved photo",
                    "file": SimpleUploadedFile("photo.png", make_test_png(), content_type="image/png"),
                    "alt_text": "Community gathering",
                    "safeguarding_confirmed": "true",
                },
                format="multipart",
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        mocked.assert_called_once()
        asset = MediaAsset.objects.get(title="Approved photo")
        self.assertFalse(asset.safeguarding_approved)
        self.assertEqual(asset.status, "draft")
        self.assertFalse(asset.contains_children_faces)
        self.assertEqual(asset.storage_path, uploaded["path"])
        self.assertEqual(asset.file_url, uploaded["file_url"])
        self.assertIn("pending-review.invalid", asset.file_url)
        self.assertEqual(response.data["preview_url"], uploaded["preview_url"])

    @override_settings(SUPABASE_URL="https://supabase.example", SUPABASE_SERVICE_ROLE_KEY="service-key", SUPABASE_STORAGE_BUCKET="254-active-love", SUPABASE_REVIEW_BUCKET="254-active-love-review")
    def test_media_is_copied_to_public_storage_only_when_approved_and_published(self):
        asset = MediaAsset.objects.create(
            title="Review-ready community image",
            file_url="https://pending-review.invalid/2026/12/community.png",
            storage_path="2026/12/community.png",
            content_type="image/png",
            status="draft",
            safeguarding_approved=False,
        )
        self.login_staff()
        public_url = "https://supabase.example/storage/v1/object/public/254-active-love/2026/12/community.png"
        approval = self.client.patch(
            f"/api/studio/media-assets/{asset.id}/", {"safeguarding_approved": True}, format="json",
        )
        self.assertEqual(approval.status_code, status.HTTP_200_OK, approval.data)
        with patch("api.studio.storage.promote_file", return_value=public_url) as promote:
            response = self.client.patch(
                f"/api/studio/media-assets/{asset.id}/", {"status": "published"}, format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        promote.assert_called_once_with("2026/12/community.png")
        asset.refresh_from_db()
        self.assertTrue(asset.safeguarding_approved)
        self.assertEqual(asset.status, "published")
        self.assertEqual(asset.file_url, public_url)

    @override_settings(SUPABASE_URL="https://supabase.example", SUPABASE_SERVICE_ROLE_KEY="service-key", SUPABASE_STORAGE_BUCKET="254-active-love", SUPABASE_REVIEW_BUCKET="254-active-love-review")
    def test_editing_published_media_removes_public_copy_and_returns_it_to_review(self):
        public_url = "https://supabase.example/storage/v1/object/public/254-active-love/2026/12/community.png"
        asset = MediaAsset.objects.create(
            title="Published community image", file_url=public_url,
            storage_path="2026/12/community.png", content_type="image/png",
            status="published", safeguarding_approved=True,
        )
        self.login_staff()
        with patch("api.studio.storage.delete_public_file") as delete_public:
            response = self.client.patch(
                f"/api/studio/media-assets/{asset.id}/", {"alt_text": "Updated description"}, format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        delete_public.assert_called_once_with("2026/12/community.png")
        asset.refresh_from_db()
        self.assertEqual(asset.status, "draft")
        self.assertFalse(asset.safeguarding_approved)
        self.assertEqual(asset.alt_text, "Updated description")

    def test_review_and_publication_must_be_separate_and_content_edits_revoke_approval(self):
        self.login_staff()
        created = self.client.post(
            "/api/studio/field-notes/",
            {"title": "Review sequence", "slug": "review-sequence", "status": "draft"},
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        detail_url = f"/api/studio/field-notes/{created.data['id']}/"

        combined = self.client.patch(
            detail_url, {"safeguarding_approved": True, "status": "published"}, format="json",
        )
        self.assertEqual(combined.status_code, status.HTTP_400_BAD_REQUEST)

        approved = self.client.patch(detail_url, {"safeguarding_approved": True}, format="json")
        self.assertEqual(approved.status_code, status.HTTP_200_OK, approved.data)
        edited = self.client.patch(detail_url, {"summary": "Changed after review"}, format="json")
        self.assertEqual(edited.status_code, status.HTTP_200_OK, edited.data)
        self.assertFalse(edited.data["safeguarding_approved"])
        self.assertEqual(edited.data["status"], "draft")

        publish_without_new_review = self.client.patch(detail_url, {"status": "published"}, format="json")
        self.assertEqual(publish_without_new_review.status_code, status.HTTP_409_CONFLICT)
        self.assertIn("override", publish_without_new_review.data)

    def test_page_section_changes_return_parent_page_to_unapproved_draft(self):
        page = Page.objects.create(
            slug="section-reapproval", title="Section review", status="draft", safeguarding_approved=True,
        )
        self.login_staff()
        created = self.client.post(
            "/api/studio/page-sections/",
            {"page": page.id, "label": "Introduction", "kind": "html", "body": "<p>Reviewed text</p>", "order": 1},
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        page.refresh_from_db()
        self.assertEqual(page.status, "draft")
        self.assertFalse(page.safeguarding_approved)

        approved = self.client.patch(
            f"/api/studio/pages/{page.id}/", {"safeguarding_approved": True}, format="json",
        )
        self.assertEqual(approved.status_code, status.HTTP_200_OK, approved.data)
        edited = self.client.patch(
            f"/api/studio/page-sections/{created.data['id']}/", {"body": "<p>Revised text</p>"}, format="json",
        )
        self.assertEqual(edited.status_code, status.HTTP_200_OK, edited.data)
        page.refresh_from_db()
        self.assertEqual(page.status, "draft")
        self.assertFalse(page.safeguarding_approved)

    def test_published_page_sections_cannot_be_changed_without_returning_page_to_draft(self):
        page = Page.objects.create(
            slug="live-page-section-policy", title="Live page", status="published", safeguarding_approved=True,
        )
        self.login_staff()
        response = self.client.post(
            "/api/studio/page-sections/",
            {"page": page.id, "label": "New section", "kind": "html", "body": "<p>New content</p>", "order": 1},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("page", response.data)

    def test_page_content_images_must_reference_published_safeguarded_media_assets(self):
        page = Page.objects.create(slug="image-policy", title="Image policy", status="draft")
        self.login_staff()
        body = '<p>Community update</p><img src="https://outside.example/unknown-child-photo.jpg" alt="Community" />'
        rejected = self.client.post(
            "/api/studio/page-sections/",
            {"page": page.id, "label": "Image section", "kind": "html", "body": body, "order": 1},
            format="json",
        )
        self.assertEqual(rejected.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("body", rejected.data)

        approved_url = "https://supabase.example/storage/v1/object/public/254-active-love/community.png"
        MediaAsset.objects.create(
            title="Approved community image", file_url=approved_url, content_type="image/png",
            status="published", safeguarding_approved=True,
        )
        accepted = self.client.post(
            "/api/studio/page-sections/",
            {
                "page": page.id, "label": "Image section", "kind": "html",
                "body": f'<p>Community update</p><img src="{approved_url}" alt="Community" />', "order": 1,
            },
            format="json",
        )
        self.assertEqual(accepted.status_code, status.HTTP_201_CREATED, accepted.data)

    def test_team_member_photo_must_reference_a_published_safeguarded_media_asset(self):
        self.login_staff()
        rejected = self.client.post(
            "/api/studio/team-members/",
            {"name": "Team Member", "photo": "https://outside.example/portrait.jpg"},
            format="json",
        )
        self.assertEqual(rejected.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("photo", rejected.data)

        approved_url = "https://supabase.example/storage/v1/object/public/254-active-love/portrait.png"
        MediaAsset.objects.create(
            title="Approved portrait", file_url=approved_url, content_type="image/png",
            status="published", safeguarding_approved=True,
        )
        accepted = self.client.post(
            "/api/studio/team-members/",
            {"name": "Team Member", "photo": approved_url},
            format="json",
        )
        self.assertEqual(accepted.status_code, status.HTTP_201_CREATED, accepted.data)
        self.assertEqual(accepted.data["photo"], approved_url)

    def test_media_with_childrens_faces_cannot_be_approved(self):
        asset = MediaAsset.objects.create(
            title="Image requiring exclusion",
            file_url="https://pending-review.invalid/2026/12/face.png",
            storage_path="2026/12/face.png",
            content_type="image/png",
            contains_children_faces=True,
        )
        self.login_staff()
        response = self.client.patch(
            f"/api/studio/media-assets/{asset.id}/",
            {"safeguarding_approved": True},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["override"]["action"], "approve_safeguarding")
        self.assertTrue(response.data["override"]["reasonRequired"])
        self.assertFalse(response.data["override"]["records"][0]["restrictions"] == [])
        asset.refresh_from_db()
        self.assertFalse(asset.safeguarding_approved)

    @override_settings(SUPABASE_URL="https://supabase.example", SUPABASE_SERVICE_ROLE_KEY="service-key", SUPABASE_STORAGE_BUCKET="254-active-love", SUPABASE_REVIEW_BUCKET="254-active-love-review")
    def test_authorised_reviewer_receives_private_media_preview_on_detail(self):
        from django.contrib.auth.models import Group

        reviewer = get_user_model().objects.create_user(
            username="media_reviewer", email="media-reviewer@example.com",
            password="reviewer-password-254", is_staff=True,
        )
        reviewer.groups.add(Group.objects.create(name="Safeguarding Reviewer"))
        asset = MediaAsset.objects.create(
            title="Private review image",
            file_url="https://pending-review.invalid/2026/12/review.png",
            storage_path="2026/12/review.png", content_type="image/png",
        )
        self.client.force_login(reviewer)
        signed_url = "https://supabase.example/storage/v1/object/sign/254-active-love-review/review.png?token=short-lived"
        with patch("api.studio.storage.create_signed_preview_url", return_value=signed_url) as sign:
            response = self.client.get(f"/api/studio/media-assets/{asset.id}/")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["preview_url"], signed_url)
        sign.assert_called_once_with("2026/12/review.png")

    def test_administrator_override_requires_a_reason_and_is_logged(self):
        asset = MediaAsset.objects.create(
            title="Child protection review",
            file_url="https://pending-review.invalid/2026/12/protection.png",
            storage_path="2026/12/protection.png",
            content_type="image/png",
            contains_children_faces=True,
        )
        self.login_staff()
        blocked = self.client.patch(
            f"/api/studio/media-assets/{asset.id}/",
            {"safeguarding_approved": True},
            format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_409_CONFLICT)

        short = self.client.post(
            "/api/studio/override/",
            {"resource": "media-assets", "ids": [asset.id], "action": "approve_safeguarding", "reason": "ok"},
            format="json",
        )
        self.assertEqual(short.status_code, status.HTTP_400_BAD_REQUEST)
        asset.refresh_from_db()
        self.assertFalse(asset.safeguarding_approved)

        reason = "Guardian consent confirmed in writing and faces reviewed with the home."
        allowed = self.client.post(
            "/api/studio/override/",
            {"resource": "media-assets", "ids": [asset.id], "action": "approve_safeguarding", "reason": reason},
            format="json",
        )
        self.assertEqual(allowed.status_code, status.HTTP_200_OK, allowed.data)
        asset.refresh_from_db()
        self.assertTrue(asset.safeguarding_approved)
        self.assertTrue(asset.contains_children_faces)
        log = StudioLog.objects.filter(action="override").order_by("-id").first()
        self.assertIsNotNone(log)
        self.assertIn("Administrator override", log.summary)
        self.assertIn(reason, log.summary)

    def test_administrator_can_override_publication_of_a_restricted_record(self):
        note = FieldNote.objects.create(
            title="Restricted story", slug="restricted-story", status="draft", safeguarding_approved=False,
        )
        self.login_staff()
        blocked = self.client.post(
            "/api/studio/bulk/",
            {"resource": "field-notes", "ids": [note.id], "action": "publish"},
            format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_409_CONFLICT)
        self.assertIn("override", blocked.data)
        note.refresh_from_db()
        self.assertEqual(note.status, "draft")

        reason = "Safeguarding lead reviewed the story and approved publication by email."
        overridden = self.client.post(
            "/api/studio/override/",
            {"resource": "field-notes", "ids": [note.id], "action": "publish", "reason": reason},
            format="json",
        )
        self.assertEqual(overridden.status_code, status.HTTP_200_OK, overridden.data)
        note.refresh_from_db()
        self.assertEqual(note.status, "published")
        self.assertTrue(note.safeguarding_approved)
        log = StudioLog.objects.filter(action="override").order_by("-id").first()
        self.assertIn(reason, log.summary)

    def test_home_visit_override_records_consent_and_publication(self):
        visit = HomeVisit.objects.create(
            home_name="Override Home",
            slug="override-home",
            area="Ngong",
            summary="A visit under review.",
            status="draft",
            safeguarding_approved=False,
            consent_confirmed=False,
        )
        self.login_staff()
        blocked = self.client.post(
            "/api/studio/bulk/",
            {"resource": "home-visits", "ids": [visit.id], "action": "publish"},
            format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_409_CONFLICT)
        self.assertTrue(any("Consent" in item for item in blocked.data["override"]["restrictions"]))

        allowed = self.client.post(
            "/api/studio/override/",
            {"resource": "home-visits", "ids": [visit.id], "action": "publish", "reason": "Written consent is filed with the home."},
            format="json",
        )
        self.assertEqual(allowed.status_code, status.HTTP_200_OK, allowed.data)
        visit.refresh_from_db()
        self.assertEqual(visit.status, "published")
        self.assertTrue(visit.safeguarding_approved)
        self.assertTrue(visit.consent_confirmed)

    def test_non_administrator_cannot_override_publication_safeguards(self):
        from django.contrib.auth.models import Group

        editor = get_user_model().objects.create_user(
            username="content_editor", email="editor@example.com",
            password="editor-password-254", is_staff=True,
        )
        editor.groups.add(Group.objects.create(name="Content Editor"))
        note = FieldNote.objects.create(
            title="Editor restricted", slug="editor-restricted", status="draft", safeguarding_approved=False,
        )
        self.client.force_login(editor)
        blocked = self.client.patch(
            f"/api/studio/field-notes/{note.id}/", {"status": "published"}, format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn("override", blocked.data)

        forbidden = self.client.post(
            "/api/studio/override/",
            {"resource": "field-notes", "ids": [note.id], "action": "publish", "reason": "Trying an unauthorised override."},
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)
        note.refresh_from_db()
        self.assertEqual(note.status, "draft")

    @override_settings(SUPABASE_URL="https://supabase.example", SUPABASE_SERVICE_ROLE_KEY="service-key", SUPABASE_STORAGE_BUCKET="254-active-love", SUPABASE_REVIEW_BUCKET="254-active-love-review")
    def test_upload_rejects_files_flagged_with_childrens_faces(self):
        self.login_staff()
        with patch("api.studio.storage.upload_file") as mocked:
            response = self.client.post(
                "/api/studio/upload/",
                {
                    "title": "Image with children faces",
                    "file": SimpleUploadedFile("photo.png", make_test_png(), content_type="image/png"),
                    "contains_children_faces": "true",
                    "safeguarding_confirmed": "true",
                },
                format="multipart",
            )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("contains_children_faces", response.data)
        mocked.assert_not_called()
        self.assertFalse(MediaAsset.objects.filter(title="Image with children faces").exists())

    def test_studio_roles_limit_resource_access(self):
        from django.contrib.auth.models import Group

        editor = get_user_model().objects.create_user(
            username="content_editor", email="editor@example.com", password="editor-password-254", is_staff=True
        )
        editor.groups.add(Group.objects.create(name="Content Editor"))
        self.client.force_login(editor)

        allowed = self.client.get("/api/studio/field-notes/")
        denied = self.client.get("/api/studio/enquiries/")
        manifest = self.client.get("/api/studio/manifest/")
        self.assertEqual(allowed.status_code, status.HTTP_200_OK)
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
        resources = {item["key"]: item for item in manifest.data["resources"]}
        self.assertIn("PATCH", resources["field-notes"]["allowedMethods"])
        self.assertNotIn("enquiries", resources)
        self.assertNotIn("approve_safeguarding", resources["field-notes"]["actions"])

    def test_safeguarding_reviewer_can_only_change_approval_on_reviewable_records(self):
        from django.contrib.auth.models import Group

        reviewer = get_user_model().objects.create_user(
            username="safeguarding_reviewer", email="reviewer@example.com",
            password="reviewer-password-254", is_staff=True,
        )
        reviewer.groups.add(Group.objects.create(name="Safeguarding Reviewer"))
        note = FieldNote.objects.create(
            title="Needs review", slug="review-boundary", status="draft", safeguarding_approved=False,
        )
        self.client.force_login(reviewer)

        approved = self.client.patch(
            f"/api/studio/field-notes/{note.id}/", {"safeguarding_approved": True}, format="json",
        )
        self.assertEqual(approved.status_code, status.HTTP_200_OK, approved.data)
        note.refresh_from_db()
        self.assertTrue(note.safeguarding_approved)
        self.assertEqual(note.status, "draft")

        rejected = self.client.patch(
            f"/api/studio/field-notes/{note.id}/", {"title": "Changed by reviewer"}, format="json",
        )
        self.assertEqual(rejected.status_code, status.HTTP_403_FORBIDDEN)
        private_records = self.client.get("/api/studio/contributions/")
        self.assertEqual(private_records.status_code, status.HTTP_403_FORBIDDEN)

    def test_password_change_and_keep_session(self):
        self.login_staff()
        wrong = self.client.post(
            "/api/studio/password/",
            {"old_password": "not-the-old-password", "new_password": "Brand-New-Passphrase-2026!"},
            format="json",
        )
        self.assertEqual(wrong.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("old_password", wrong.data)

        response = self.client.post(
            "/api/studio/password/",
            {"old_password": self.password, "new_password": "Brand-New-Passphrase-2026!"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {"detail": "Password updated."})
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("Brand-New-Passphrase-2026!"))
        self.assertTrue(self.client.get("/api/studio/session/").data["authenticated"])

    def test_admin_routes_are_gone(self):
        self.assertEqual(self.client.get("/admin/").status_code, 404)
        self.assertEqual(self.client.get("/admin/login/").status_code, 404)
        self.assertEqual(self.client.get("/admin/storage/upload/").status_code, 404)


class ThemeAndBrandTests(APITestCase):
    def test_active_theme_exposes_css_variables(self):
        from .models import Theme

        theme = Theme.objects.create(name="Green", slug="green", is_active=True, primary="#186D50")
        response = self.client.get("/api/themes/active/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["slug"], "green")
        self.assertEqual(response.data["variables"]["--purple"], "#186D50")

        replacement = Theme.objects.create(name="Purple", slug="purple", is_active=True, primary="#AC40B0")
        theme.refresh_from_db()
        self.assertFalse(theme.is_active)
        self.assertTrue(replacement.is_active)

    def test_active_brand_exposes_logo_and_favicon_urls(self):
        from .models import BrandAsset

        media_root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media_root)
        with override_settings(MEDIA_ROOT=media_root):
            brand = BrandAsset.objects.create(
                name="Primary logo",
                logo=SimpleUploadedFile("logo.png", b"image-bytes", content_type="image/png"),
                favicon=SimpleUploadedFile("favicon.png", b"image-bytes", content_type="image/png"),
                alt_text="254 Active Love",
                is_active=True,
            )
            response = self.client.get("/api/brand/active/")
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(response.data["alt_text"], "254 Active Love")
            self.assertIn("/media/brand/", response.data["logo_url"])
            self.assertIn("favicon.png", response.data["favicon_url"])
            self.assertEqual(response.data["hero_image_url"], "")
            self.assertTrue(brand.logo.name.startswith("brand/"))

    def test_active_brand_exposes_homepage_hero_image_url(self):
        from .models import BrandAsset

        media_root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media_root)
        with override_settings(MEDIA_ROOT=media_root):
            BrandAsset.objects.create(
                name="Hero brand",
                logo=SimpleUploadedFile("logo.png", b"image-bytes", content_type="image/png"),
                hero_image=SimpleUploadedFile("hero.png", b"image-bytes", content_type="image/png"),
                is_active=True,
            )
            response = self.client.get("/api/brand/active/")
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertIn("/media/brand/", response.data["hero_image_url"])
            self.assertIn("hero.png", response.data["hero_image_url"])


class StudioAppearanceTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser(
            username="appearance-admin", email="appearance@2026.test", password="appearance-password-254"
        )
        self.client.force_login(self.user)

    def test_appearance_payload_reports_only_the_scoped_active_theme(self):
        theme = Theme.objects.create(
            name="Public palette",
            slug="public-palette",
            scope=Theme.Scope.PUBLIC,
            is_active=True,
            primary="#123456",
        )

        response = self.client.get("/api/studio/appearance/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["canManage"])
        self.assertEqual(response.data["activeTheme"]["id"], theme.pk)
        self.assertEqual(response.data["activePublic"]["slug"], "public-palette")
        self.assertIsNone(response.data["activeAdmin"])
        self.assertEqual(
            {choice["value"] for choice in response.data["scopeChoices"]},
            {"both", "admin", "public"},
        )

        public = self.client.get("/api/themes/active/", {"scope": "public"})
        admin = self.client.get("/api/themes/active/", {"scope": "admin"})
        self.assertEqual(public.status_code, status.HTTP_200_OK)
        self.assertEqual(public.data["slug"], "public-palette")
        self.assertEqual(admin.status_code, status.HTTP_200_OK)
        self.assertEqual(admin.data, {})

    def test_applying_a_theme_updates_scope_and_deactivates_the_previous_theme(self):
        previous = Theme.objects.create(
            name="Previous palette",
            slug="previous-palette",
            scope=Theme.Scope.BOTH,
            is_active=True,
        )
        replacement = Theme.objects.create(
            name="Admin palette",
            slug="admin-palette",
            scope=Theme.Scope.PUBLIC,
        )

        response = self.client.post(
            "/api/studio/appearance/",
            {"action": "apply", "theme": replacement.pk, "scope": "admin"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        previous.refresh_from_db()
        replacement.refresh_from_db()
        self.assertFalse(previous.is_active)
        self.assertTrue(replacement.is_active)
        self.assertEqual(replacement.scope, Theme.Scope.ADMIN)
        self.assertEqual(response.data["activeAdmin"]["slug"], "admin-palette")
        self.assertIsNone(response.data["activePublic"])
        admin_response = self.client.get("/api/themes/active/", {"scope": "admin"})
        public_response = self.client.get("/api/themes/active/", {"scope": "public"})
        self.assertEqual(admin_response.status_code, status.HTTP_200_OK)
        self.assertEqual(public_response.status_code, status.HTTP_200_OK)
        self.assertEqual(public_response.data, {})

    def test_reset_restores_the_builtin_appearance(self):
        theme = Theme.objects.create(
            name="Active palette",
            slug="active-palette",
            scope=Theme.Scope.BOTH,
            is_active=True,
        )

        response = self.client.post(
            "/api/studio/appearance/",
            {"action": "reset"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        theme.refresh_from_db()
        self.assertFalse(theme.is_active)
        self.assertIsNone(response.data["activeTheme"])
        self.assertIsNone(response.data["activePublic"])
        self.assertIsNone(response.data["activeAdmin"])
        fallback = self.client.get("/api/themes/active/")
        self.assertEqual(fallback.status_code, status.HTTP_200_OK)
        self.assertEqual(fallback.data, {})

    def test_import_creates_an_inactive_theme_and_preserves_defaults(self):
        payload = {
            "name": "Imported field palette",
            "scope": "public",
            "description": "Warm, readable colours.",
            "colors": {"primary": "#112233", "accent": "#FFCC00"},
        }
        upload = SimpleUploadedFile(
            "imported-theme.json",
            json.dumps(payload).encode("utf-8"),
            content_type="application/json",
        )

        response = self.client.post(
            "/api/studio/appearance/import/",
            {"file": upload},
            format="multipart",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

        imported = response.data["importedTheme"]
        self.assertEqual(imported["name"], "Imported field palette")
        self.assertEqual(imported["scope"], "public")
        self.assertFalse(imported["isActive"])
        self.assertEqual(imported["colors"]["primary"], "#112233")
        self.assertEqual(imported["colors"]["accent"], "#FFCC00")
        self.assertEqual(imported["colors"]["paper"], "#FFFFFF")
        self.assertTrue(Theme.objects.filter(slug="imported-field-palette", is_active=False).exists())

    def test_only_an_administrator_can_change_the_appearance(self):
        viewer = get_user_model().objects.create_user(
            username="appearance-viewer", email="viewer@2026.test", password="viewer-password-254"
        )
        self.client.force_login(viewer)
        theme = Theme.objects.create(name="Locked palette", slug="locked-palette")

        response = self.client.post(
            "/api/studio/appearance/",
            {"action": "apply", "theme": theme.pk, "scope": "both"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
