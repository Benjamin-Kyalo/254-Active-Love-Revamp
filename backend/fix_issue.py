#!/usr/bin/env python
"""Fix the 'Home visits are not available in the studio manifest' error."""

import os
import sys

# Set up Django environment
sys.path.insert(0, '.')
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'

import django
django.setup()

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from api.studio import role_can_access_resource, studio_roles_for, STUDIO_ROLE_NAMES

print("=" * 60)
print("FIXING: Home visits not available in studio manifest")
print("=" * 60)

User = get_user_model()

# Step 1: Check if role groups are configured
print("\n[Step 1] Checking if role groups are configured...")
configured = Group.objects.filter(name__in=STUDIO_ROLE_NAMES).exists()
print(f"  Role groups in database: {configured}")

# Step 2: List all groups
print(f"\n[Step 2] All groups in database:")
all_groups = list(Group.objects.values_list('name', flat=True))
for g in all_groups:
    print(f"  - {g}")

# Step 3: Check staff users and their access
print(f"\n[Step 3] Checking staff users:")
users = User.objects.filter(is_staff=True, is_active=True)
for user in users:
    print(f"\n  User: {user.username}")
    print(f"    is_superuser: {user.is_superuser}")
    print(f"    Current groups: {list(user.groups.values_list('name', flat=True))}")
    print(f"    Roles: {studio_roles_for(user)}")
    can_access = role_can_access_resource(user, 'home-visits', 'GET')
    print(f"    Can access home-visits GET: {can_access}")

# Step 4: Fix - assign Studio Administrator to staff users who need it
print(f"\n[Step 4] Applying fix: Adding Studio Administrator group...")
for user in users:
    # Check if already in Studio Administrator group
    is_admin = user.groups.filter(name="Studio Administrator").exists()
    if not is_admin:
        admin_group, created = Group.objects.get_or_create(name="Studio Administrator")
        user.groups.add(admin_group)
        print(f"  ✅ Added Studio Administrator to {user.username} (created: {created})")
    else:
        print(f"  ✅ {user.username} already has Studio Administrator group")

# Step 5: Verify the fix
print(f"\n[Step 5] Verifying fix...")
all_good = True
for user in users:
    can_access = role_can_access_resource(user, 'home-visits', 'GET')
    print(f"  {user.username}: can_access_home_visits GET = {can_access}")
    if not can_access:
        all_good = False

# Summary
print(f"\n" + "=" * 60)
if all_good:
    print("✅ FIX SUCCESSFUL: All staff users can now access home-visits")
else:
    print("⚠️  PARTIAL FIX: Some users may still have issues")
    # Check if roles were not configured
    if not configured:
        print("\nNote: Role groups were not configured. System should have")
        print("      backwards compatibility for staff users. If issues persist,")
        print("      please ensure Django is restarted.")
print("=" * 60)
