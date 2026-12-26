from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from posts.services.files_manager import FilesManager
from posts.services.links_manager import LinksManager


@login_required(login_url='/signin/')
@csrf_exempt
def file_upload(request):
    service = FilesManager()
    return JsonResponse(service.file_upload(request))


@login_required(login_url='/signin/')
@csrf_exempt
def file_by_url(request):
    service = FilesManager()
    return JsonResponse(service.file_by_url(request))


@login_required(login_url='/signin/')
@csrf_exempt
def link_tool(request):
    service = LinksManager()
    return JsonResponse(service.link_tool(request))
