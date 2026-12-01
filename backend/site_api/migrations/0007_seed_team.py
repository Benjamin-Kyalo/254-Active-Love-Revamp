import json
from pathlib import Path

from django.db import migrations


SEED_FILE = Path(__file__).resolve().parents[1] / "fixtures" / "team_seed.json"
SEEDED_IDS = list(range(1, 9))


def load_team(apps, schema_editor):
    TeamMember = apps.get_model("site_api", "TeamMember")
    PageSection = apps.get_model("site_api", "PageSection")
    records = json.loads(SEED_FILE.read_text(encoding="utf-8"))

    for record in records:
        fields = dict(record["fields"])
        TeamMember.objects.update_or_create(pk=record["pk"], defaults=fields)

    PageSection.objects.filter(pk=32).update(body="")


def unload_team(apps, schema_editor):
    TeamMember = apps.get_model("site_api", "TeamMember")
    TeamMember.objects.filter(pk__in=SEEDED_IDS).delete()


class Migration(migrations.Migration):
    dependencies = [("site_api", "0006_studiolog")]

    operations = [migrations.RunPython(load_team, unload_team)]
