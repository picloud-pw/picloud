from django.contrib import admin

from posts.models import *


class UserFileAdmin(admin.ModelAdmin):
    list_display = ('storage_path', 'user', 'size', 'content_type', 'created_at')
    search_fields = ['storage_path', 'id']
    ordering = ['-created_at']


class PostsAdmin(admin.ModelAdmin):
    list_display = ('title', 'created_date', 'link')
    search_fields = ['title', 'id']
    ordering = ['-created_date']


admin.site.register(UserFile, UserFileAdmin)
admin.site.register(PostType)
admin.site.register(Post, PostsAdmin)
admin.site.register(Comment)
