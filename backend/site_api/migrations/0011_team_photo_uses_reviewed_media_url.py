from django.db import migrations, models


def clear_unreviewed_local_photo_paths(apps, schema_editor):
    TeamMember = apps.get_model("site_api", "TeamMember")
    # Existing ImageField paths were not linked to per-image consent or review
    # records. Keep source files in the private archive; do not publish paths.
    TeamMember.objects.exclude(photo="").update(photo="")


class Migration(migrations.Migration):
    dependencies = [("site_api", "0010_hide_unverified_media_urls")]

    operations = [
        migrations.RunPython(clear_unreviewed_local_photo_paths, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="teammember",
            name="photo",
            field=models.URLField(
                blank=True,
                help_text="Use the public URL of an approved image from Media Assets.",
                max_length=1000,
            ),
        ),
    ]
