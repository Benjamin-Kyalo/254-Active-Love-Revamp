from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand


ROLE_DESCRIPTIONS = {
    "Studio Administrator": "Full access to all Studio resources, users, settings and audit records.",
    "Content Editor": "Manage public pages, activities, Field Notes, opportunities, support requests, team content and approved website copy. Cannot approve safeguarding.",
    "Finance & Reporting": "Manage contribution and report records; read related activity and story records.",
    "Safeguarding Reviewer": "Review content and change only the safeguarding approval field on eligible records.",
    "Read-only Viewer": "Read approved organisational content without editing or accessing private submissions.",
}


class Command(BaseCommand):
    help = "Create the standard 254 Active Love Studio role groups."

    def handle(self, *args, **options):
        for name, description in ROLE_DESCRIPTIONS.items():
            group, created = Group.objects.get_or_create(name=name)
            action = "Created" if created else "Found"
            self.stdout.write(f"{action}: {group.name} — {description}")
        self.stdout.write(self.style.SUCCESS("Studio roles are ready. Assign each staff account to the appropriate role."))
