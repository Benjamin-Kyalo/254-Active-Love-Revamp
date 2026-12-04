"""Grant Studio Administrator permissions to fix home-visits access."""
import os
import sys
sys.path.insert(0, '.')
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

# Check result
from api.studio import role_can_access_resource
can_access = role_can_access_resource(user, 'home-visits', 'GET')

print("=" * 50)
if can_access:
    print("✅ SUCCESS: Home visits will now appear in studio")
else:
    print("⚠️  Check: Role groups may need configuration")
print("=" * 50)
print(f"User: {user.username}")
print(f"Groups: {list(user.groups.values_list('name', flat=True))}")
print(f"home-visits access: {can_access}")
