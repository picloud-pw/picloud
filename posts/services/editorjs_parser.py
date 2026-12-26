import json
import math
from html import escape as html_escape
from urllib.parse import urlparse, unquote

from bs4 import BeautifulSoup


class EditorJSParser:

    strict = False

    def __init__(self):
        self._block_parsers = {
            "header": self._parse_header,
            "quote": self._parse_quote,
            "paragraph": self._parse_paragraph,
            "delimiter": self._parse_delimiter,
            "list": self._parse_list,
            "linkTool": self._parse_link_tool,
            "image": self._parse_image,
            "code": self._parse_code,
            "checklist": self._parse_checklist,
            "attaches": self._parse_attaches,
        }

        self._allowed_inline_tags = {
            "b", "strong", "i", "em", "u", "s", "mark", "code", "a", "br",
        }
        self._allowed_inline_attrs = {
            "a": {"href", "target", "rel"},
        }

    def parse(self, body: dict) -> str:
        data = self._coerce_to_dict(body)
        blocks = data.get("blocks") or []
        out = []

        for block in blocks:
            if not isinstance(block, dict):
                continue
            block_type = block.get("type")
            block_data = block.get("data") or {}

            parser = self._block_parsers.get(block_type)
            if not parser:
                if self.strict:
                    raise ValueError(f"Unsupported EditorJS block type: {block_type!r}")
                continue

            html = parser(block_data)
            if html:
                out.append(html)

        return "\n".join(out)

    def _coerce_to_dict(self, body) -> dict:
        if body is None:
            return {}
        if isinstance(body, dict):
            return body
        if isinstance(body, str):
            body = body.strip()
            if not body:
                return {}
            return json.loads(body)
        return json.loads(str(body))

    def _sanitize_inline_html(self, fragment: str) -> str:
        if fragment is None:
            return ""
        fragment = str(fragment)

        soup = BeautifulSoup(fragment, "html.parser")

        for tag in list(soup.find_all(True)):
            name = tag.name.lower()

            if name not in self._allowed_inline_tags:
                tag.unwrap()
                continue

            allowed_attrs = self._allowed_inline_attrs.get(name, set())
            # remove attributes not in allowlist
            for attr in list(tag.attrs.keys()):
                if attr not in allowed_attrs:
                    del tag.attrs[attr]

            if name == "a":
                href = (tag.get("href") or "").strip()
                if not href:
                    tag.unwrap()
                    continue
                low = href.lower()
                if low.startswith(("javascript:", "data:", "vbscript:")):
                    tag.unwrap()
                    continue

                # normalize rel/target (safe defaults)
                tag["target"] = "_blank"
                tag["rel"] = "nofollow noindex noreferrer"

        if soup.body:
            return "".join(str(x) for x in soup.body.contents)
        return str(soup)

    def _human_file_size(self, bytes_count: int) -> tuple[str, str]:
        try:
            b = float(bytes_count)
        except (TypeError, ValueError):
            return "0", "B"

        if abs(b) < 1024:
            return str(int(b)), "B"

        units = ("KiB", "MiB", "GiB", "TiB", "PiB", "EiB", "ZiB", "YiB")
        u = min(len(units) - 1, int(math.log(abs(b), 1024)) - 1)
        value = b / (1024 ** (u + 1))
        return f"{value:.1f}", units[u]

    def _parse_paragraph(self, data: dict) -> str:
        text = self._sanitize_inline_html(data.get("text", ""))
        if not text:
            return ""
        return f"<p>{text}</p>"

    def _parse_header(self, data: dict) -> str:
        level = data.get("level", 2)
        try:
            level = int(level)
        except (TypeError, ValueError):
            level = 2
        if level < 1:
            level = 1
        if level > 6:
            level = 6

        text = self._sanitize_inline_html(data.get("text", ""))
        if not text:
            return ""
        return f"<h{level}>{text}</h{level}>"

    def _parse_quote(self, data: dict) -> str:
        text = self._sanitize_inline_html(data.get("text", ""))
        caption = self._sanitize_inline_html(data.get("caption", ""))

        if not text and not caption:
            return ""

        align = (data.get("alignment") or "").strip().lower()
        style = f' style="text-align: {html_escape(align)}"' if align in {"left", "right", "center", "justify"} else ""

        footer = f"<footer>{caption}</footer>" if caption else ""
        return f"<blockquote{style}>{text}{footer}</blockquote>"

    def _parse_delimiter(self, data: dict) -> str:
        return "<hr>"

    def _parse_list(self, data: dict) -> str:
        style = (data.get("style") or "unordered").lower()
        list_tag = "ul" if style == "unordered" else "ol"

        def recursor(items) -> str:
            if not items:
                return f"<{list_tag}></{list_tag}>"

            rendered_items = []
            for item in items:
                # legacy: item is a string
                if isinstance(item, str):
                    rendered_items.append(f"<li>{self._sanitize_inline_html(item)}</li>")
                    continue

                if not isinstance(item, dict):
                    continue

                content = item.get("content")
                nested = item.get("items") or []

                nested_html = recursor(nested) if isinstance(nested, list) and nested else ""
                if content is not None:
                    rendered_items.append(f"<li>{self._sanitize_inline_html(content)}{nested_html}</li>")

            return f"<{list_tag}>{''.join(rendered_items)}</{list_tag}>"

        items = data.get("items") or []
        if not isinstance(items, list):
            return ""
        return recursor(items)

    def _parse_code(self, data: dict) -> str:
        code = data.get("code", "")
        if code is None:
            return ""
        return f"<pre><code>{html_escape(str(code))}</code></pre>"

    def _parse_checklist(self, data: dict) -> str:
        items = data.get("items") or []
        if not isinstance(items, list) or not items:
            return ""

        li_parts = []
        for it in items:
            if not isinstance(it, dict):
                continue
            text = self._sanitize_inline_html(it.get("text", ""))
            checked = bool(it.get("checked"))
            checked_attr = ' data-checked="true"' if checked else ' data-checked="false"'
            li_parts.append(f"<li{checked_attr}>{text}</li>")

        if not li_parts:
            return ""
        return f'<ul class="cdx-checklist">{"".join(li_parts)}</ul>'

    def _parse_image(self, data: dict) -> str:
        file_info = data.get("file") or {}
        url = (file_info.get("url") or "").strip()
        caption = data.get("caption") or ""

        if not url:
            return ""

        safe_url = html_escape(url, quote=True)
        safe_alt = html_escape(str(caption), quote=True)
        safe_caption = self._sanitize_inline_html(caption)
        caption_html = f"<figcaption>{safe_caption}</figcaption>" if safe_caption else ""

        return (
            '<figure class="cdx-image">'
            f'<img class="cdx-image__img" loading="lazy" decoding="async" '
            f'src="{safe_url}" alt="{safe_alt}">'
            f"{caption_html}"
            "</figure>"
        )


    def _parse_link_tool(self, data: dict) -> str:
        link = (data.get("link") or "").strip()
        meta = data.get("meta") or {}
        image = meta.get("image")

        if not link:
            return ""

        title = self._sanitize_inline_html(meta.get("title") or "")
        description = self._sanitize_inline_html(meta.get("description") or "")

        try:
            host = urlparse(link).netloc or ""
        except Exception:
            host = ""

        safe_link = html_escape(link, quote=True)
        image_html = ""
        if image:
            safe_image = html_escape(str(image), quote=True)
            image_html = f'<div class="link-tool__image" style="background-image: url({safe_image});"></div>'

        return (
            '<div class="link-tool">'
            f'<a class="link-tool__content link-tool__content--rendered" target="_blank" '
            f'rel="nofollow noindex noreferrer" href="{safe_link}">'
            f"{image_html}"
            f'<div class="link-tool__title">{title}</div>'
            f'<p class="link-tool__description">{description}</p>'
            f'<span class="link-tool__anchor">{html_escape(host)}</span>'
            "</a>"
            "</div>"
        )

    def _parse_attaches(self, data: dict) -> str:
        file_info = data.get("file") or {}
        url = (file_info.get("url") or "").strip()
        if not url:
            return ""

        size_val = file_info.get("size", 0)
        size_str, units = self._human_file_size(size_val)

        color_map = {
            "pdf": "#ef0202",
            "docx": "#2a7acf",
            "doc": "#2a7acf",
            "ppt": "#d04423",
            "pptx": "#d04423",
            "rar": "#5aa512",
            "zip": "#3e7807",
            "tar": "#93ed3a",
        }

        extension = (file_info.get("extension") or "").strip().lower()
        extension_color = color_map.get(extension, "black")

        title = data.get("title")
        if title:
            title_text = unquote(str(title))
        else:
            title_text = unquote(str(file_info.get("name") or ""))

        safe_url = html_escape(url, quote=True)
        safe_title = html_escape(title_text)
        safe_ext = html_escape(extension or "")
        safe_color = html_escape(extension_color, quote=True)

        return (
            '<div class="cdx-attaches cdx-attaches--with-file" style="margin-top: 14px">'
            f'<div class="cdx-attaches__file-icon" style="width: 50px; text-align: center; '
            f'text-transform: uppercase; font-size: smaller; border-radius: 10px; padding: 6px 0; '
            f'margin-right: 10px; color: white; background-color: {safe_color}">'
            f"<b>{safe_ext}</b>"
            "</div>"
            '<div class="cdx-attaches__file-info">'
            '<div class="cdx-attaches__title" contenteditable="false" data-placeholder="File title" data-empty="false">'
            f"{safe_title}"
            "</div>"
            f'<div class="cdx-attaches__size" data-size="{html_escape(units, quote=True)}">{html_escape(size_str)}</div>'
            "</div>"
            f'<a class="cdx-attaches__download-button" href="{safe_url}" target="_blank" '
            'rel="nofollow noindex noreferrer" data-empty="true">'
            '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24">'
            '<path stroke="currentColor" stroke-linecap="round" stroke-width="2" '
            'd="M7 10L11.8586 14.8586C11.9367 14.9367 12.0633 14.9367 12.1414 14.8586L17 10"></path>'
            "</svg>"
            "</a>"
            "</div>"
        )
