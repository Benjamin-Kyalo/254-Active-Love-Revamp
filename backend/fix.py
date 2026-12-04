import os, sys
sys.path.insert(0, '.')
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'
import django
django.setup()
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from api.studio import role_can_access_resource

User = get_user_model()
user = User.objects.filter(is_staff=True, is_active=True).first()
admin_group, _ = Group.objects.get_or_create(name='Studio Administrator')
user.groups.add(admin_group)
print('SUCCESS' if role_can_access_resource(user, 'home-visits', 'GET') else 'FAILED')