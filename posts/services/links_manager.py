import json
import logging

from urllib.request import Request, urlopen
from urllib.parse import urlencode, quote

from django.core.exceptions import ValidationError
from django.core.validators import URLValidator

from picloud.settings import get_config

OPEN_GRAPH_API_KEY = get_config('OPEN_GRAPH_API_KEY')
LOGGER = logging.getLogger('posts')


class LinksManager:

    def link_tool(self, request):
        url = request.GET.get('url', '')
        return self.get_link_preview(url)

    def get_link_preview(self, url):

        LOGGER.debug('Starting to get meta for: %s', url)

        if not any([url.startswith(s) for s in ('http://', 'https://')]):
            LOGGER.debug('Adding the http protocol to the link: %s', url)
            url = 'http://' + url

        validate = URLValidator(schemes=['http', 'https'])

        try:
            validate(url)
        except ValidationError as e:
            LOGGER.error(e)
            return {'success': 0, 'message': str(e)}

        microlink_preview = self.microlink_link_preview(url)
        if microlink_preview['success'] == 1:
            return microlink_preview
        else:
            return self.opengraph_link_preview(url)

    def microlink_link_preview(self, url):
        try:
            full_url = 'https://api.microlink.io/?' + urlencode({'url': url})
            user_agent = 'Mozilla/5.0 (Windows NT 6.1; Win64; x64)'
            req = Request(full_url, headers={'User-Agent': user_agent})
            res = urlopen(req)
        except Exception as e:
            LOGGER.error('The server couldn\'t fulfill the request.')
            return {'success': 0, 'message': str(e)}

        res_body = res.read()
        res_json = json.loads(res_body.decode("utf-8"))

        if res.status == 200:
            data = res_json.get('data')

            if data:
                LOGGER.debug('Response meta: %s', data)
                meta = {}
                meta['title'] = data.get('title')
                meta['description'] = data.get('description')
                meta['image'] = data.get('image')

                return {
                    'success': 1,
                    'link': data.get('url', url),
                    'meta': meta
                }
        else:
            return {'success': 0, 'message': "Response is not 200."}

    def opengraph_link_preview(self, url):
        try:
            req = Request(
                f'https://opengraph.io/api/1.1/site/{quote(url, safe="")}?' +
                urlencode({'app_id': OPEN_GRAPH_API_KEY, })
            )
            res = urlopen(req)
        except Exception as e:
            LOGGER.error('The server couldn\'t fulfill the request.')
            return {'success': 0, 'message': str(e)}

        res_body = res.read()
        res_json = json.loads(res_body.decode("utf-8"))

        if res.status == 200:
            data = res_json.get('hybridGraph')

            if data:
                LOGGER.debug('Response meta: %s', data)
                meta = {}
                meta['title'] = data.get('title')
                meta['description'] = data.get('description')
                meta['image'] = data.get('image')

                return {
                    'success': 1,
                    'link': data.get('url', url),
                    'meta': meta
                }
        else:
            return {'success': 0, 'message': "Response is not 200."}
