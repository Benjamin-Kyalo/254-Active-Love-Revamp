from django.db import migrations


SEEDED_TEAM_IDS = (1, 2, 3, 4, 5, 6, 7, 8)
SEEDED_MEDIA_IDS = tuple(range(200, 235))


def require_review(apps, schema_editor):
    TeamMember = apps.get_model("site_api", "TeamMember")
    MediaAsset = apps.get_model("site_api", "MediaAsset")

    # Historical team entries and archive media were imported without a
    # per-person publication-consent record in the supplied project. Keep the
    # records for private administrative review, not public display.
    TeamMember.objects.filter(pk__in=SEEDED_TEAM_IDS).update(
        photo="",
        photo_alt="",
        is_active=False,
        status="draft",
        safeguarding_approved=False,
    )
    MediaAsset.objects.filter(pk__in=SEEDED_MEDIA_IDS).update(
        status="draft",
        safeguarding_approved=False,
    )


def restore_previous_values(apps, schema_editor):
    # Deliberately do not restore publication on rollback. Re-publishing these
    # records requires a fresh consent and safeguarding review.
    pass


class Migration(migrations.Migration):
    dependencies = [("site_api", "0008_uistrings")]

    operations = [migrations.RunPython(require_review, restore_previous_values)]
