import logging
import mimetypes
import os
import unicodedata
from pathlib import Path
from urllib.parse import unquote, urlsplit

from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import DatabaseError

from picloud.settings import MEDIA_ROOT, MEDIA_URL
from posts.services.files_manager import FilesManager

from posts.models import Post, UserFile

LOGGER = logging.getLogger('posts')


def _storage_name_from_url(file_url):
    if not isinstance(file_url, str) or not file_url:
        return None

    parsed_url = urlsplit(file_url)
    path = unquote(parsed_url.path if parsed_url.scheme or parsed_url.netloc else file_url.split('?', 1)[0].split('#', 1)[0])
    media_path = urlsplit(MEDIA_URL or '').path.rstrip('/')
    if media_path and not media_path.startswith('/'):
        media_path = '/' + media_path

    if media_path and (path == media_path or path.startswith(media_path + '/')):
        path = path[len(media_path):].lstrip('/')
    elif parsed_url.scheme or parsed_url.netloc:
        return None
    elif path.startswith('/'):
        media_root = os.path.abspath(MEDIA_ROOT)
        absolute_path = os.path.abspath(path)
        try:
            if os.path.commonpath((media_root, absolute_path)) != media_root:
                return None
        except ValueError:
            return None
        path = os.path.relpath(absolute_path, media_root)

    storage_name = os.path.normpath(path).replace(os.sep, '/')
    if storage_name in ('', '.', '..') or storage_name.startswith('../') or storage_name.startswith('/'):
        return None
    return storage_name


def compress_all_posts_images():
    manager = FilesManager()
    compressed_files = {}
    images_for_remove = set()
    for post in Post.objects.all():
        if post.ejs_body is None or 'blocks' not in post.ejs_body:
            continue
        post_has_compressed_images = False
        for block in post.ejs_body['blocks']:
            if 'data' in block and 'file' in block['data'] and 'url' in block['data']['file'] and \
                    'type' in block and block['type'] == 'image':
                file_url = block['data']['file']['url']
                storage_path = unquote(
                    file_url.replace(MEDIA_URL, '', 1) if file_url.startswith(MEDIA_URL) else file_url
                )

                if storage_path not in compressed_files:
                    try:
                        with default_storage.open(storage_path, 'rb') as f:
                            the_file = SimpleUploadedFile(
                                name=storage_path,
                                content=f.read(),
                                content_type=block['data']['file'].get('content_type') or 'image/png',
                            )
                            cmp_content, cmp_extension, cmp_mime, cmp_size = manager.compress_file(the_file)
                    except FileNotFoundError:
                        LOGGER.warning(
                            'Skipping missing image for post %s: %s', post.id, storage_path
                        )
                        continue

                    filename = f"{Path(storage_path).stem}{cmp_extension}"
                    path = default_storage.save(
                        os.path.join(os.path.dirname(storage_path), filename), cmp_content
                    )
                    compressed_files[storage_path] = {
                        "url": default_storage.url(path),
                        "size": cmp_size,
                        "name": filename,
                        "extension": cmp_extension.replace('.', ''),
                        "content_type": cmp_mime,
                    }

                block['data']['file'] = compressed_files[storage_path].copy()
                images_for_remove.add(storage_path)
                post_has_compressed_images = True
        if post_has_compressed_images:
            post.save()

    for storage_path in images_for_remove:
        default_storage.delete(storage_path)


def create_file_objects_for_all_ejs_blocks():
    results = {'created': 0, 'existing': 0, 'skipped': 0, 'errors': 0}
    for post in Post.objects.all():
        if not isinstance(post.ejs_body, dict) or not isinstance(post.ejs_body.get('blocks'), list):
            continue
        for block in post.ejs_body['blocks']:
            if not isinstance(block, dict) or not isinstance(block.get('data'), dict):
                continue
            file_data = block['data'].get('file')
            if not isinstance(file_data, dict):
                continue

            file_url = file_data.get('url')
            storage_name = _storage_name_from_url(file_url)
            if storage_name is None:
                results['skipped'] += 1
                LOGGER.warning('Skipping invalid file URL in post %s: %r', post.id, file_url)
                continue

            filename = file_data.get('name')
            if not isinstance(filename, str) or not filename:
                filename = os.path.basename(storage_name)

            size = file_data.get('size')
            if not isinstance(size, int) or size < 0:
                try:
                    size = default_storage.size(storage_name)
                except (OSError, NotImplementedError):
                    results['skipped'] += 1
                    LOGGER.warning('Skipping file with unknown size in post %s: %s', post.id, storage_name)
                    continue

            content_type = file_data.get('content_type')
            if not isinstance(content_type, str) or not content_type:
                content_type = mimetypes.guess_type(filename)[0] or 'application/octet-stream'

            try:
                _, created = UserFile.objects.get_or_create(
                    storage_path=file_url,
                    defaults={
                        'user': post.author,
                        'filename': filename,
                        'size': size,
                        'content_type': content_type,
                    },
                )
                results['created' if created else 'existing'] += 1
            except DatabaseError:
                results['errors'] += 1
                LOGGER.exception('Failed to create UserFile for post %s and URL %r', post.id, file_url)

    LOGGER.info('UserFile migration completed: %s', results)
    return results


def get_files_recursive(path=''):
    files_set = set()
    if path and os.path.isabs(path):
        media_root = os.path.abspath(MEDIA_ROOT)
        absolute_path = os.path.abspath(path)
        if os.path.commonpath((media_root, absolute_path)) != media_root:
            raise ValueError('Path must be inside MEDIA_ROOT')
        path = os.path.relpath(absolute_path, media_root)

    location = os.path.normpath(path).replace(os.sep, '/') if path else ''
    if location == '.':
        location = ''
    if location == '..' or location.startswith('../') or location.startswith('/'):
        raise ValueError('Path must be relative to the storage root')

    try:
        directories, filenames = default_storage.listdir(location)
    except FileNotFoundError:
        return files_set

    for filename in filenames:
        files_set.add(os.path.join(location, filename).replace(os.sep, '/') if location else filename)
    for directory in directories:
        child_path = os.path.join(location, directory).replace(os.sep, '/') if location else directory
        files_set.update(get_files_recursive(child_path))
    return files_set


def get_all_media_files_in_posts():
    all_files_in_posts = set()
    for post in Post.objects.all().iterator():
        if post.ejs_body is None:
            continue
        if not isinstance(post.ejs_body, dict):
            raise ValueError(f'Invalid ejs_body structure for post {post.id}')
        blocks = post.ejs_body.get('blocks', [])
        if not isinstance(blocks, list):
            raise ValueError(f'Invalid blocks structure for post {post.id}')

        valid_blocks = []
        removed_blocks = []
        for block_index, block in enumerate(blocks):
            invalid_reason = None
            if not isinstance(block, dict):
                invalid_reason = 'invalid block structure'
            else:
                data = block.get('data')
                if data is not None and not isinstance(data, dict):
                    invalid_reason = 'invalid block data'
                elif isinstance(data, dict) and data.get('file') is not None:
                    file_data = data['file']
                    if not isinstance(file_data, dict) or 'url' not in file_data:
                        invalid_reason = 'invalid file data'
                    else:
                        file_url = file_data['url']
                        if not isinstance(file_url, str) or not file_url:
                            invalid_reason = 'invalid file URL'
                        else:
                            try:
                                parsed_url = urlsplit(file_url)
                                storage_name = _storage_name_from_url(file_url)
                            except ValueError:
                                invalid_reason = 'invalid file URL'
                            else:
                                if storage_name:
                                    all_files_in_posts.add(storage_name)
                                elif not parsed_url.scheme and not parsed_url.netloc:
                                    invalid_reason = 'unresolvable local file URL'

            if invalid_reason:
                removed_blocks.append((block_index, invalid_reason))
            else:
                valid_blocks.append(block)

        if removed_blocks:
            post.ejs_body['blocks'] = valid_blocks
            post.save(update_fields=['ejs_body'])
            for block_index, reason in removed_blocks:
                LOGGER.warning(
                    'Removed invalid Editor.js block from post %s at index %s: %s',
                    post.id, block_index, reason,
                )
    return all_files_in_posts


def clear_unlinked_files(dry_run=True):
    managed_path = FilesManager.FILE_UPLOAD_PATH.rstrip('/')
    all_existing_media = get_files_recursive(managed_path)
    all_files_in_posts = get_all_media_files_in_posts()
    referenced_names = {unicodedata.normalize('NFC', name) for name in all_files_in_posts}
    files_for_deletion: list[str] = sorted(
        filename for filename in all_existing_media
        if unicodedata.normalize('NFC', filename) not in referenced_names
    )
    LOGGER.info(
        'Media cleanup scan: existing=%s referenced=%s candidates=%s dry_run=%s',
        len(all_existing_media), len(all_files_in_posts), len(files_for_deletion), dry_run,
    )
    for filename in files_for_deletion:
        if dry_run:
            LOGGER.info('Would remove unlinked media file: %s', filename)
            continue
        try:
            default_storage.delete(filename)
            LOGGER.info('Removed unlinked media file: %s', filename)
        except OSError:
            LOGGER.exception('Failed to remove unlinked media file: %s', filename)
    return files_for_deletion
