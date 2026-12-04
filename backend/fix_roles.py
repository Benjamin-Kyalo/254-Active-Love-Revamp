import os
import sys
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

import django
django.setup()

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group

User = get_user_model()

# Find staff users
users = User.objects.filter(is_staff=True, is_active=True)
print(f"Found {users.count()} staff users:", flush=True)
for user in users:
    print(f"  - {user.username} (is_superuser: {user.is_superuser})", flush=True)
    
    # Check current groups
    groups = list(user.groups.values_list('name', flat=True))
    print(f"    Current groups: {groups}", flush=True)
    
    # Add Studio Administrator role
    admin_group, created = Group.objects.get_or_create(name="Studio Administrator")
    user.groups.add(admin_group)
    print(f"    ✅ Added 'Studio Administrator' group", flush=True)
    
    # Verify access now
    from api.studio import role_can_access_resource, studio_roles_for
    roles = studio_roles_for(user)
    can_access = role_can_access_resource(user, 'home-visits', 'GET')
    print(f"    Roles after: {roles}", flush=True)
    print(f"    Can access home-visits GET: {can_access}", flush=True)
    print("", flush=True)
