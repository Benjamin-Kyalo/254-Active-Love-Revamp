#!/usr/bin/env python
"""
Diagnose and FIX the 'Home visits are not available in the studio manifest' error.

This script:
1. Diagnoses the current state (groups, users, permissions)
2. Applies the fix automatically
3. Verifies the fix worked
"""

import os
import sys
sys.path.insert(0, '.')
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'

import django
django.setup()

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from api.studio import role_can_access_resource, STUDIO_ROLE_NAMES, ROLE_RESOURCE_METHODS, CONTENT_RESOURCES

print("=" * 70)
print("DIAGNOSING: Home visits not available in studio manifest")
print("=" * 70)

User = get_user_model()
users = User.objects.filter(is_staff=True, is_active=True)

# ========== DIAGNOSIS PHASE ==========
print("\n[DIAGNOSIS] Checking current state...")

# 1. Check role groups in database
configured_groups = Group.objects.filter(name__in=STUDIO_ROLE_NAMES).exists()
print(f"1. Role groups in DB: {configured_groups}")

# 2. List all groups
all_groups = list(Group.objects.values_list('name', flat=True))
print(f"2. All groups in DB: {all_groups}")

# 3. Check each staff user
print(f"\n3. Staff users: {users.count()}")
for user in users:
    user_groups = list(user.groups.values_list('name', flat=True))
    print(f"   User: {user.username}")
    print(f"   Groups: {user_groups}")
    
    # Check if Studio Administrator group exists for this user
    is_admin = user.groups.filter(name='Studio Administrator').exists()
    print(f"   Has Studio Administrator: {is_admin}")
    
    # Check permissions
    can_access = role_can_access_resource(user, 'home-visits', 'GET')
    print(f"   Can access home-visits GET: {can_access}")

# 4. Check ROLE_RESOURCE_METHODS for home-visits
print(f"\n4. ROLE_RESOURCE_METHODS for home-visits:")
for role_name, resources in ROLE_RESOURCE_METHODS.items():
    hv = resources.get('home-visits', set())
    print(f"   {role_name:20s}: {hv}")

# 5. Check CONTENT_RESOURCES
print(f"\n5. home-visits in CONTENT_RESOURCES: {'home-visits' in CONTENT_RESOURCES}")

# ========== FIX PHASE ==========
print("\n" + "=" * 70)
print("APPLYING FIX...")
print("=" * 70)

# The fix: Add Studio Administrator group to all staff users who need it
for user in users:
    # Check if user already has Studio Administrator
    has_admin = user.groups.filter(name='Studio Administrator').exists()
    
    if not has_admin:
        # Add Studio Administrator group
        admin_group, created = Group.objects.get_or_create(name='Studio Administrator')
        user.groups.add(admin_group)
        print(f"✅ Added Studio Administrator to {user.username} (created={created})")
    else:
        print(f"✅ {user.username} already has Studio Administrator group")

# ========== VERIFICATION PHASE ==========
print("\n" + "=" * 70)
print("VERIFICATION...")
print("=" * 70)

all_passed = True
for user in users:
    can_access = role_can_access_resource(user, 'home-visits', 'GET')
    has_admin = user.groups.filter(name='Studio Administrator').exists()
    status = "✅" if can_access else "❌"
    print(f"  {status} {user.username}:")
    print(f"     - Groups: {list(user.groups.values_list('name', flat=True))}")
    print(f"     - Can access home-visits GET: {can_access}")
    
    if not can_access:
        all_passed = False

# Summary
print("\n" + "=" * 70)
if all_passed:
    print("✅ FIX SUCCESSFUL: All staff users can now access home-visits")
    print("   The 'Home visits are not available' error should be resolved")
else:
    print("⚠️  PARTIAL FIX: Some users may still have issues")
    print("   Check if Django server needs restart")
print("=" * 70)

# Final command for user
print("\nNEXT STEPS:")
print("  1. Restart your Django server if running")
print("  2. Refresh http://127.0.0.1:5173/studio/visits")
print("  3. Home visits section should now load successfully")
print("=" * 70)
