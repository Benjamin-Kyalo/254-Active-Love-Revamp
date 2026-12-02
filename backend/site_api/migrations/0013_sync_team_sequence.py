from django.db import migrations


def sync_team_sequence(apps, schema_editor):
    """Advance the team sequence past any rows seeded with explicit IDs.

    Migration 0007 seeds Team Members with fixed primary keys but cannot fix
    databases where it was applied before the sequence reset was added. This
    idempotent pass keeps new Studio records from colliding with seeded ids.
    """
    if schema_editor.connection.vendor != "postgresql":
        return

    TeamMember = apps.get_model("site_api", "TeamMember")
    table = TeamMember._meta.db_table
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            "SELECT setval("
            "pg_get_serial_sequence(%s, %s), "
            f"COALESCE((SELECT MAX(id) FROM {table}), 1), "
            f"(SELECT COUNT(*) > 0 FROM {table})"
            ")",
            [table, "id"],
        )


class Migration(migrations.Migration):
    dependencies = [
        ("site_api", "0012_alter_theme_accent_alter_theme_accent_soft_and_more"),
    ]

    operations = [
        migrations.RunPython(sync_team_sequence, migrations.RunPython.noop),
    ]
