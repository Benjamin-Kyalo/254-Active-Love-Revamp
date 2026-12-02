from django.db import migrations


def activate_published_team(apps, schema_editor):
    """Make already-published, approved team members visible on the site.

    Studio publish actions used to set only ``status``, so seeded members that
    were published and approved stayed hidden by the public API's
    ``is_active=True`` filter. Publishing now activates the record; this
    one-time pass repairs rows published before that fix.
    """
    TeamMember = apps.get_model("site_api", "TeamMember")
    TeamMember.objects.filter(
        status="published",
        safeguarding_approved=True,
        is_active=False,
    ).update(is_active=True)


class Migration(migrations.Migration):
    dependencies = [("site_api", "0013_sync_team_sequence")]

    operations = [
        migrations.RunPython(activate_published_team, migrations.RunPython.noop),
    ]
