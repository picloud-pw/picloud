class ToolsService:
    TOOLS = {
        'text-analyzer': {
            'name': 'Text Analyzer',
            'description': 'Explore word, character, paragraph, punctuation, whitespace, and readability statistics for any text.',
            'intro': 'Paste text or drop a text file to see a detailed breakdown instantly. Your text stays in this browser and is never uploaded.',
            'icon': 'chart bar',
        },
        'text-comparator': {
            'name': 'Text Comparator',
            'description': 'Compare two texts side by side, inspect their statistics, and highlight the parts that changed.',
            'intro': 'Add or drop two texts to compare their content and statistics. Differences are highlighted locally in your browser.',
            'icon': 'columns',
        },
        'text-cleaner': {
            'name': 'Text Cleaner',
            'description': 'Clean up extra spaces, duplicate lines, emojis, or line formatting with a live text preview.',
            'intro': 'Choose a cleanup operation and see the result as you type. The original text is not changed.',
            'icon': 'eraser',
        },
        'random-generator': {
            'name': 'Random Generator',
            'description': 'Generate random strings, words, numbers, and filler text with adjustable options.',
            'intro': 'Create useful random values right in your browser: strings, words, numbers, and placeholder text.',
            'icon': 'random',
        },
        'case-converters': {
            'name': 'Case Converters',
            'description': 'Convert text to title, sentence, snake, camel, Pascal, and kebab case instantly.',
            'intro': 'Type or paste text and choose a common capitalization or programming identifier style.',
            'icon': 'font',
        },
        'json-formatter': {
            'name': 'JSON Formatter & Validator',
            'description': 'Format, minify, sort, and validate JSON data instantly in your browser.',
            'intro': 'Paste JSON to validate it, format it for readability, minify it, or sort object keys. Nothing leaves your browser.',
            'icon': 'code',
        },
        'url-encoder-decoder': {
            'name': 'URL Encoder / Decoder',
            'description': 'Encode or decode URL components safely without sending data to a server.',
            'intro': 'Convert text to URL-safe encoding or decode percent-encoded content locally in your browser.',
            'icon': 'linkify',
        },
        'base64-converter': {
            'name': 'Base64 Converter',
            'description': 'Encode or decode Base64 text with full Unicode support in your browser.',
            'intro': 'Convert plain text to Base64 or decode Base64 back to Unicode text without uploading your data.',
            'icon': 'exchange',
        },
        'html-entity-converter': {
            'name': 'HTML Entity Converter',
            'description': 'Encode special characters as HTML entities or decode entities back to readable text.',
            'intro': 'Convert reserved HTML characters to entities or decode entity strings safely on your device.',
            'icon': 'code',
        },
        'uuid-generator': {
            'name': 'UUID Generator',
            'description': 'Generate secure random UUID v4 identifiers directly in your browser.',
            'intro': 'Create one or many UUID v4 identifiers using your browser’s cryptographic random number generator.',
            'icon': 'fingerprint',
        },
        'hash-generator': {
            'name': 'Hash Generator',
            'description': 'Create SHA-256, SHA-384, or SHA-512 hashes for text locally in your browser.',
            'intro': 'Generate a SHA-2 digest from text using the browser Web Crypto API. Your input is never uploaded.',
            'icon': 'lock',
        },
        'markdown-previewer': {
            'name': 'Markdown Previewer',
            'description': 'Preview Markdown headings, lists, links, code, and text formatting live in your browser.',
            'intro': 'Type or drop Markdown to see a safe live preview. Raw HTML is displayed as text and is never executed.',
            'icon': 'file text',
        },
    }

    @classmethod
    def get_tools(cls):
        return [dict(tool, slug=slug) for slug, tool in cls.TOOLS.items()]

    @classmethod
    def get_tool(cls, slug):
        tool = cls.TOOLS.get(slug)
        return dict(tool, slug=slug) if tool else None
