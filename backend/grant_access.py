#!/usr/bin/env python
"""Grant Studio Administrator access to staff users."""

import os
import sys

os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'

import django
django.setup()

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group

User = get_user_model()
user = User.objects.filter(is_staff=True, is_active=True).first()

# Add Studio Administrator group
admin_group, created = Group.objects.get_or_create(name='Studio Administrator')
user.groups.add(admin_group)

# Verify
can_access = False
from api.studio import role_can_access_resource
can_access = role_can_access_resource(user, 'home-visits', 'GET')

print("=" * 50)
print("FIX APPLIED")
print("=" * 50)
print(f"User: {user.username}")
print(f"Added Studio Administrator group: {created}")
print(f"Can access home-visits GET: {can_access}")
print("=" * 50)
print("\nNow refresh the studio at http://127.0.0.1:5173/studio")
print("The 'Home visits are not available' error should be resolved.")
