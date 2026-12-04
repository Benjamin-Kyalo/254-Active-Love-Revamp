from django.urls import path

from . import studio, views

urlpatterns = [
    path("studio/session/", studio.SessionView.as_view(), name="studio-session"),
    path("studio/login/", studio.LoginView.as_view(), name="studio-login"),
    path("studio/logout/", studio.LogoutView.as_view(), name="studio-logout"),
    path("studio/password/", studio.PasswordView.as_view(), name="studio-password"),
    path("studio/manifest/", studio.ManifestView.as_view(), name="studio-manifest"),
    path("studio/dashboard/", studio.DashboardView.as_view(), name="studio-dashboard"),
    path("studio/logs/", studio.LogsView.as_view(), name="studio-logs"),
    path("studio/bulk/", studio.BulkActionView.as_view(), name="studio-bulk"),
    path("studio/override/", studio.AdminOverrideView.as_view(), name="studio-override"),
    path("studio/search/", studio.SearchView.as_view(), name="studio-search"),
    path("studio/appearance/", studio.AppearanceView.as_view(), name="studio-appearance"),
    path("studio/appearance/import/", studio.AppearanceImportView.as_view(), name="studio-appearance-import"),
    path("studio/preview/<slug:slug>/", studio.PreviewView.as_view(), name="studio-preview"),
    path("studio/upload/", studio.UploadView.as_view(), name="studio-upload"),
    path("pages/", views.PageListAPIView.as_view(), name="api-pages"),
    path("pages/<slug:slug>/", views.PageDetailAPIView.as_view(), name="api-page-detail"),
    path("team/", views.TeamMemberListAPIView.as_view(), name="api-team"),
    path("settings/", views.SiteSettingListAPIView.as_view(), name="api-settings"),
    path("ui-strings/", views.UiStringView.as_view(), name="api-ui-strings"),
    path("themes/active/", views.ActiveThemeAPIView.as_view(), name="api-active-theme"),
    path("brand/active/", views.ActiveBrandAPIView.as_view(), name="api-active-brand"),
    path("field-notes/", views.FieldNoteListAPIView.as_view(), name="api-field-notes"),
    path("field-notes/<slug:slug>/", views.FieldNoteDetailAPIView.as_view(), name="api-field-note-detail"),
    path("home-visits/", views.HomeVisitListAPIView.as_view(), name="api-home-visits"),
    path("home-visits/<slug:slug>/", views.HomeVisitDetailAPIView.as_view(), name="api-home-visit-detail"),
    path("activities/", views.ActivityListAPIView.as_view(), name="api-activities"),
    path("support-requests/", views.SupportRequestListAPIView.as_view(), name="api-support-requests"),
    path("volunteer-opportunities/", views.VolunteerOpportunityListAPIView.as_view(), name="api-volunteer-opportunities"),
    path("contributions/", views.ContributionListAPIView.as_view(), name="api-contributions"),
    path("reports/", views.ReportListAPIView.as_view(), name="api-reports"),
    path("enquiries/", views.EnquiryCreateAPIView.as_view(), name="api-enquiries"),
    path("newsletter/", views.NewsletterCreateAPIView.as_view(), name="api-newsletter"),
    path("volunteer-interests/", views.VolunteerInterestCreateAPIView.as_view(), name="api-volunteer-interests"),
    path("support-offers/", views.SupportOfferCreateAPIView.as_view(), name="api-support-offers"),
]

for resource_key, viewset in studio.VIEWSETS.items():
    urlpatterns += [
        path(
            f"studio/{resource_key}/",
            viewset.as_view({"get": "list", "post": "create"}),
            name=f"studio-{resource_key}-list",
        ),
        path(
            f"studio/{resource_key}/<int:pk>/",
            viewset.as_view({"get": "retrieve", "put": "update", "patch": "partial_update", "delete": "destroy"}),
            name=f"studio-{resource_key}-detail",
        ),
    ]
