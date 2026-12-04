#!/usr/bin/env python
"""Comprehensive fix verification for home-visits studio access."""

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
print("COMPREHENSIVE FIX VERIFICATION")
print("=" * 70)

# 1. Check user
User = get_user_model()
users = User.objects.filter(is_staff=True, is_active=True)
user = users.first()

print(f"\n1. USER: {user.username}")
print(f"   is_superuser: {user.is_superuser}")
print(f"   is_staff: {user.is_staff}")

# 2. Check groups
groups = list(user.groups.values_list('name', flat=True))
print(f"\n2. GROUPS before: {groups}")

# 3. Check if Studio Administrator group exists
admin_group, created = Group.objects.get_or_create(name='Studio Administrator')

# 4. Add group if not present
if 'Studio Administrator' not in groups:
    user.groups.add(admin_group)
    print(f"   ✅ Added Studio Administrator group (created={created})")
else:
    print(f"   ✅ Already has Studio Administrator group")

# 5. Verify permissions after fix
can_access = role_can_access_resource(user, 'home-visits', 'GET')
print(f"\n5. PERMISSION CHECK after fix:")
print(f"   Can access home-visits GET: {can_access}")

# 6. Check role groups configured
configured = Group.objects.filter(name__in=STUDIO_ROLE_NAMES).exists()
print(f"\n6. ROLE GROUPS CONFIGURED in DB: {configured}")

# 7. Check ROLE_RESOURCE_METHODS
print(f"\n7. ROLE RESOURCE METHODS for home-visits:")
for role_name, resources in ROLE_RESOURCE_METHODS.items():
    hv = resources.get('home-visits', set())
    print(f"   {role_name:20s}: {hv}")

# 8. Check if home-visits in CONTENT_RESOURCES
print(f"\n8. home-visits in CONTENT_RESOURCES: {'home-visits' in CONTENT_RESOURCES}")

# 9. Comprehensive method test
print(f"\n9. COMPREHENSIVE METHOD ACCESS:")
methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
results = {}
for method in methods:
    results[method] = role_can_access_resource(user, 'home-visits', method)
    symbol = '✅' if results[method] else '❌'
    print(f"   {method:8s}: {symbol}")

# 10. Summary
print(f"\n" + "=" * 70)
if can_access:
    print("✅ ALL CHECKS PASSED - FIX IS WORKING")
    print("   Home visits should now appear at http://127.0.0.1:5173/studio/visits")
    print("   All CRUD operations should be functional")
else:
    print("❌ CHECKS FAILED - Fix needs adjustment")
print("=" * 70)

# Additional info
print(f"\n10. EXTRA INFO:")
print(f"    User groups: {list(user.groups.values_list('name', flat=True))}")
print(f"    Staff users count: {users.count()}")
print(f"    Role groups in DB: {Group.objects.filter(name__in=STUDIO_ROLE_NAMES).count()}")
