from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path, re_path
from django.views.static import serve

from api import views

urlpatterns = [
    path("api/", include("api.urls")),
    path("sitemap.xml", views.sitemap, name="sitemap"),
    path("robots.txt", views.robots, name="robots"),
    path("studio/", views.spa, name="studio"),
    re_path(r"^studio/.+$", views.spa, name="studio-page"),
]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)

urlpatterns += [
    re_path(
        r"^media/(?P<path>.*)$",
        serve,
        {"document_root": settings.MEDIA_ROOT},
        name="media",
    ),
    # No Django Admin routes remain; /admin/ is intentionally excluded from the SPA.
    re_path(r"^(?!api/|admin/|assets/|media/).*$", views.spa, name="spa"),
]
