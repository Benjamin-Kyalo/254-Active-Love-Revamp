import json
from pathlib import Path

from django.db import migrations, models


SEED_FILE = Path(__file__).resolve().parents[1] / "fixtures" / "ui_strings.json"


def load_ui_strings(apps, schema_editor):
    UiString = apps.get_model("site_api", "UiString")
    records = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    for record in records:
        fields = dict(record["fields"])
        UiString.objects.update_or_create(key=fields["key"], defaults=fields)


def unload_ui_strings(apps, schema_editor):
    UiString = apps.get_model("site_api", "UiString")
    records = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    keys = [record["fields"]["key"] for record in records]
    UiString.objects.filter(key__in=keys).delete()


class Migration(migrations.Migration):
    dependencies = [("site_api", "0007_seed_team")]

    operations = [
        migrations.CreateModel(
            name="UiString",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("key", models.SlugField(max_length=160, unique=True)),
                ("value", models.TextField()),
                ("description", models.TextField(blank=True)),
                ("category", models.CharField(db_index=True, default="common", max_length=40)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={"ordering": ["key"]},
        ),
        migrations.RunPython(load_ui_strings, unload_ui_strings),
    ]
