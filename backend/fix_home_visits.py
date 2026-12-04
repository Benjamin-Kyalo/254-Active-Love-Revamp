#!/usr/bin/env python
"""
Fix the 'Home visits are not available in the studio manifest' error.

This script adds the Studio Administrator group to the first staff user,
which grants access to home-visits in the studio.
"""

import os
import sys

# Setup Django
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

# Find staff users
users = User.objects.filter(is_staff=True, is_active=True)
print(f"\nFound {users.count()} staff user(s)")

for user in users:
    print(f"\nProcessing user: {user.username}")
    
    # Add Studio Administrator group
    admin_group, created = Group.objects.get_or_create(name='Studio Administrator')
    user.groups.add(admin_group)
    
    print(f"  ✅ Added Studio Administrator group (created={created})")
    
    # Verify access
    can_access = role_can_access_resource(user, 'home-visits', 'GET')
    print(f"  Can access home-visits GET: {can_access}")

# Summary
print("\n" + "=" * 60)
print("VERIFICATION")
print("=" * 60)

all_staff = User.objects.filter(is_staff=True, is_active=True)
for user in all_staff:
    can_access = role_can_access_resource(user, 'home-visits', 'GET')
    status = "✅" if can_access else "❌"
    print(f"  {status} {user.username}: home-visits access = {can_access}")

print("\n" + "=" * 60)
if all(role_can_access_resource(u, 'home-visits', 'GET') for u in all_staff):
    print("✅ ALL STAFF USERS: Can now access home-visits in studio")
else:
    print("⚠️  SOME USERS: May need additional setup")
print("=" * 60)
print("\nNEXT STEPS:")
print("  1. Restart your Django server if running")
print("  2. Refresh the studio at http://127.0.0.1:5173/studio")
print("  3. Home visits should now appear in the admin personal section")
print("=" * 60)
