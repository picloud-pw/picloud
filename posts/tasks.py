import mimetypes
import os
from pathlib import Path

from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile

from picloud.settings import MEDIA_ROOT, MEDIA_URL
from posts.services.files_manager import FilesManager

from posts.models import Post, UserFile


def compress_all_posts_images():
    manager = FilesManager()
    for post in Post.objects.all():
        if post.ejs_body is None or 'blocks' not in post.ejs_body:
            continue
        images_for_remove = []
        for block in post.ejs_body['blocks']:
            if 'data' in block and 'file' in block['data'] and 'url' in block['data']['file'] and \
                    'type' in block and block['type'] == 'image':
                file_url = block['data']['file']['url']
                file_path = MEDIA_ROOT + '/' + (
                    file_url.replace(MEDIA_URL, '', 1) if file_url.startswith(MEDIA_URL) else file_url
                )

                with open(file_path, 'rb') as f:
                    the_file = SimpleUploadedFile(
                        name=file_path,
                        content=f.read(),
                        content_type=block['data']['file']['content_type'] if 'content_type' in block['data']['file'] else 'image/png',
                    )
                    cmp_content, cmp_extension, cmp_mime, cmp_size = manager.compress_file(the_file)

                    filename = f"{Path(file_path).stem}{cmp_extension}"
                    path = default_storage.save(os.path.join(os.path.dirname(file_path), filename), cmp_content)
                    link = path.replace('/app/data', '') if path.startswith('/app/data') else path

                    block['data']['file'] = {
                        "url": link,
                        "size": cmp_size,
                        "name": filename,
                        "extension": cmp_extension.replace('.', ''),
                        "content_type": cmp_mime,
                    }
                    images_for_remove.append(file_path)
        if len(images_for_remove) > 0:
            post.save()
            for file_path in images_for_remove:
                os.remove(file_path)


def create_file_objects_for_all_ejs_blocks():
    def _define_content_type(filename):
        content_type, _ = mimetypes.guess_type(filename)
        return content_type or 'application/octet-stream'

    for post in Post.objects.all():
        if post.ejs_body is None or 'blocks' not in post.ejs_body:
            continue
        for block in post.ejs_body['blocks']:
            if 'data' in block and 'file' in block['data'] and 'url' in block['data']['file']:
                try:
                    UserFile.objects.create(
                        user=post.author,
                        storage_path=block['data']['file']['url'],
                        filename=block['data']['file']['name'],
                        size=block['data']['file']['size'],
                        content_type=block['data']['file']['content_type'] if 'content_type' in block['data']['file'] \
                            else _define_content_type(block['data']['file']['name']),
                    )
                except Exception as e:
                    print(f'POST ID - {post.id}; ' + str(e))


def get_files_recursive(path='.'):
    files_set = set()
    for entry in os.listdir(path):
        full_path = os.path.join(path, entry)
        if os.path.isdir(full_path):
            files_set |= get_files_recursive(full_path)
        else:
            files_set.add(full_path)
    return files_set

def get_all_media_files_in_posts():
    all_files_in_posts = set()
    for post in Post.objects.all():
        if post.ejs_body is None or 'blocks' not in post.ejs_body:
            continue
        for block in post.ejs_body['blocks']:
            if 'data' in block and 'file' in block['data'] and 'url' in block['data']['file']:
                file_url = block['data']['file']['url']
                file_path = MEDIA_ROOT + '/' + (
                    file_url.replace(MEDIA_URL, '', 1) if file_url.startswith(MEDIA_URL) else file_url
                )
                all_files_in_posts.add(file_path)
    return all_files_in_posts

def clear_unlinked_files():
    all_existing_media = get_files_recursive(MEDIA_ROOT)
    print(f'All media - {len(all_existing_media)}')
    all_files_in_posts = get_all_media_files_in_posts()
    print(f'All media in posts - {len(all_files_in_posts)}')
    print(f'For deletion - {len(all_existing_media - all_files_in_posts)}')
    for filename in all_existing_media - all_files_in_posts:
        try:
            os.remove(filename)
            print(f"Successfully removed - {filename}")
        except OSError:
            print(f"Error: Failed to remove - {filename}")
