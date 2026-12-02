from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand, CommandError

from .setup_studio_roles import ROLE_DESCRIPTIONS


class Command(BaseCommand):
    help = "Assign one 254 Active Love Studio role to a staff account."

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument("--role", required=True, choices=tuple(ROLE_DESCRIPTIONS))

    def handle(self, *args, **options):
        User = get_user_model()
        try:
            user = User.objects.get(username=options["username"])
        except User.DoesNotExist as exc:
            raise CommandError(f"No user found with username '{options['username']}'.") from exc

        if not user.is_active or not user.is_staff:
            raise CommandError("The selected account must be active and marked as staff.")

        role_groups = Group.objects.filter(name__in=ROLE_DESCRIPTIONS)
        group, _ = Group.objects.get_or_create(name=options["role"])
        user.groups.remove(*role_groups)
        user.groups.add(group)
        self.stdout.write(self.style.SUCCESS(f"Assigned '{group.name}' to {user.username}."))
