from django.db import migrations


SEEDED_MEDIA_IDS = tuple(range(200, 235))


def hide_legacy_urls(apps, schema_editor):
    MediaAsset = apps.get_model("site_api", "MediaAsset")
    for asset in MediaAsset.objects.filter(pk__in=SEEDED_MEDIA_IDS).iterator():
        # Do not expose historical URLs through Studio or public payloads. The
        # source files remain in private_archive for manual consent review.
        asset.file_url = f"https://archive-not-approved.invalid/{asset.pk}"
        asset.status = "draft"
        asset.safeguarding_approved = False
        asset.save(update_fields=["file_url", "status", "safeguarding_approved"])


def noop_reverse(apps, schema_editor):
    # Re-publication requires a fresh review and a newly uploaded approved asset.
    pass


class Migration(migrations.Migration):
    dependencies = [("site_api", "0009_review_unverified_seed_media")]

    operations = [migrations.RunPython(hide_legacy_urls, noop_reverse)]
