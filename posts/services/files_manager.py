import io
import logging
import os
import json

from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from pillow_heif import register_heif_opener
from datetime import datetime
from secrets import token_urlsafe

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage

from posts.models import UserFile
from students.models import StudentInfo

register_heif_opener()

LOGGER = logging.getLogger('posts')


class FilesManager:

    FILE_NAME_ORIGINAL = False
    FILE_UPLOAD_PATH = "resources/posts/"
    FILE_UPLOAD_PATH_DATE = "%Y/%m/%d/"
    FILE_MAX_SIZE = 1024 * 1024 * 10  # 10 Mb in bytes
    ALLOWED_TYPES = [
        'image/heic',
        'image/heif',
        'image/jpeg',
        'image/jpg',
        'image/pjpeg',
        'image/x-png',
        'image/png',
        'image/webp',
        'image/gif',

        'application/pdf',
        'application/zip',
        'application/x-7z-compressed',
        'application/x-tar',
        'application/vnd.rar',
        'application/gzip',
        'application/msword',
        'application/vnd.ms-excel',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ]

    def generate_file_name(self):
        return token_urlsafe(8)

    def compress_file(self, the_file):
        filename, extension = os.path.splitext(the_file.name)

        is_image = the_file.content_type.startswith('image/')
        is_gif = the_file.content_type == 'image/gif'

        if is_image and not is_gif:
            try:
                the_file.seek(0)
                img = Image.open(the_file)
                img.load()

                output = io.BytesIO()
                # convert mode if necessary
                if img.mode not in ('RGB', 'RGBA'):
                    img = img.convert('RGBA' if 'A' in img.getbands() else 'RGB')
                # save in webp
                img.save(output, **{
                    'format': 'WEBP',
                    'quality': 80,
                    'optimize': True,
                    'method': 6,
                })
                output.seek(0)

                compressed_content = ContentFile(output.read())
                compressed_extension = '.webp'
                compressed_mime = 'image/webp'
                compressed_size = compressed_content.size
            except Exception as e:
                the_file.seek(0)
                compressed_content = the_file
                compressed_extension = extension
                compressed_mime = the_file.content_type
                compressed_size = the_file.size
        else:
            the_file.seek(0)
            compressed_content = the_file
            compressed_extension = extension
            compressed_mime = the_file.content_type
            compressed_size = the_file.size

        return compressed_content, compressed_extension, compressed_mime, compressed_size

    def file_upload(self, request):
        user_info = StudentInfo.objects.get(user=request.user)

        for f_n, f in request.FILES.items():
            the_file = request.FILES[f_n]
            if the_file.content_type not in self.ALLOWED_TYPES:
                return {'success': 0, 'message': 'You can only upload images, PDFs, archives, and MS office documents.'}
            if the_file.size > self.FILE_MAX_SIZE:
                return {'success': 0, 'message': f'Maximum file size exceeded - {self.FILE_MAX_SIZE} bytes.'}

            used_storage, total_storage = user_info.storage_info()
            if the_file.size > (total_storage - used_storage) and not user_info.user.is_superuser:
                return {'success': 0, 'message': f'Maximum Storage size exceeded - {total_storage} bytes.'}

            filename, extension = os.path.splitext(the_file.name)
            base_filename = self.generate_file_name() if not self.FILE_NAME_ORIGINAL else filename

            cmp_content, cmp_extension, cmp_mime, cmp_size = self.compress_file(the_file)
            filename = f"{base_filename}{cmp_extension}"

            upload_path = self.FILE_UPLOAD_PATH
            if self.FILE_UPLOAD_PATH_DATE:
                upload_path += datetime.now().strftime(self.FILE_UPLOAD_PATH_DATE)

            path = default_storage.save(os.path.join(upload_path, filename), cmp_content)
            link = default_storage.url(path)

            UserFile.objects.create(
                user=request.user,
                storage_path=link,
                filename=filename,
                size=cmp_size,
                content_type=cmp_mime,
            )

            return {
                'success': 1,
                'file': {
                    "url": link,
                    "size": cmp_size,
                    "name": filename,
                    "extension": cmp_extension.replace('.', ''),
                    "content_type": cmp_mime,
                },
            }
        return {'success': 0}

    def save_user_file(self, the_file: SimpleUploadedFile, user):
        upload_path = self.FILE_UPLOAD_PATH
        if self.FILE_UPLOAD_PATH_DATE:
            upload_path += datetime.now().strftime(self.FILE_UPLOAD_PATH_DATE)

        path = default_storage.save(os.path.join(upload_path, the_file.name), the_file)
        link = default_storage.url(path)

        user_file = UserFile.objects.create(
            user=user,
            storage_path=link,
            filename=the_file.name,
            size=the_file.size,
            content_type=the_file.content_type,
        )
        return user_file

    def file_by_url(self, request):
        body = json.loads(request.body.decode())
        if 'url' in body:
            return {'success': 1, 'file': {"url": body['url']}}
        return {'success': 0}
