import os
import sys
print('Starting debug script...', flush=True)

sys.path.insert(0, '.')

os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'

import django
print(' Django setup...', flush=True)
django.setup()

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from api.studio import role_can_access_resource, studio_roles_for, STUDIO_ROLE_NAMES

User = get_user_model()

# Check if role groups are configured
configured = Group.objects.filter(name__in=STUDIO_ROLE_NAMES).exists()
print(f'Role groups configured: {configured}', flush=True)

# List all groups
print(f'All groups: {list(Group.objects.values_list("name", flat=True))}')

# Check staff users
users = User.objects.filter(is_staff=True, is_active=True)
print(f'\nStaff users: {users.count()}')
for user in users:
    print(f'  - {user.username}')
    print(f'    is_superuser: {user.is_superuser}')
    print(f'    groups: {list(user.groups.values_list("name", flat=True))}')
    print(f'    roles: {studio_roles_for(user)}')
    print(f'    can_access_home_visits GET: {role_can_access_resource(user, "home-visits", "GET")}')
