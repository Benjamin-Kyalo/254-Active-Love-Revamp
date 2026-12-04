#!/usr/bin/env python
import os
import sys

sys.path.insert(0, '.')
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'

import django
django.setup()

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from api.studio import role_can_access_resource

print("=" * 60)
print("FIXING: Home visits not available in studio manifest")
print("=" * 60)

User = get_user_model()
user = User.objects.filter(is_staff=True, is_active=True).first()

print(f"\nUser: {user.username}")
print(f"Before - Groups: {list(user.groups.values_list('name', flat=True))}")

# Add Studio Administrator group
admin_group, created = Group.objects.get_or_create(name='Studio Administrator')
user.groups.add(admin_group)

print(f"After - Groups: {list(user.groups.values_list('name', flat=True))}")
print(f"Created group: {created}")

# Verify access
can_access = role_can_access_resource(user, 'home-visits', 'GET')
print(f"\nCan access home-visits GET: {can_access}")

print()
print("=" * 60)
if can_access:
    print("✅ SUCCESS: Refresh http://127.0.0.1:5173/studio/visits")
else:
    print("❌ FAILED: Check database/configuration")
print("=" * 60)
