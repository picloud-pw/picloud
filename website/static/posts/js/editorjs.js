import "https://cdn.jsdelivr.net/npm/@editorjs/editorjs@2.31.6";
import "https://cdn.jsdelivr.net/npm/editorjs-drag-drop@1.1.16";

import "https://cdn.jsdelivr.net/npm/@editorjs/header@2.8.9";
import "https://cdn.jsdelivr.net/npm/@editorjs/quote@2.7.6";
import "https://cdn.jsdelivr.net/npm/@editorjs/paragraph@2.11.7";
import "https://cdn.jsdelivr.net/npm/@editorjs/delimiter@1.4.2";
import "https://cdn.jsdelivr.net/npm/@editorjs/list@2.0.9";
import "https://cdn.jsdelivr.net/npm/@editorjs/marker@1.4.0";
import "https://cdn.jsdelivr.net/npm/@editorjs/link@2.6.2";
import "https://cdn.jsdelivr.net/npm/@editorjs/image@2.10.3";
import "https://cdn.jsdelivr.net/npm/@editorjs/code@2.9.4";
import "https://cdn.jsdelivr.net/npm/@editorjs/inline-code@1.5.2";
import "https://cdn.jsdelivr.net/npm/@editorjs/attaches@1.3.2";

export class PostBodyEditor {

    tools = {
        header: {
            class: Header,
            inlineToolbar: true,
            placeholder: 'Enter a header',
            levels: [2, 3, 4],
        },
        paragraph: {
            class: Paragraph,
            inlineToolbar: true,
        },
        quote: {
            class: Quote,
            inlineToolbar: true,
        },
        delimiter: Delimiter,
        list: {
            class: EditorjsList,
            inlineToolbar: true,
        },
        code: CodeTool,
        inlineCode: InlineCode,
        Marker: {
            class: Marker,
        },
        linkTool: {
          class: LinkTool,
          config: {
            endpoint: '/posts/editorjs/link_tool/',
          }
        },
        image: {
            class: ImageTool,
            config: {
                endpoints: {
                    byFile: '/posts/editorjs/file_upload/',
                    byUrl: '/posts/editorjs/image_by_url/',
                }
            }
        },
        attaches: {
            class: AttachesTool,
            config: {
                endpoint: '/posts/editorjs/file_upload/'
            }
        }
    }

    config = {
        tools: Object.assign({}, this.tools),
        readOnly: false,
        placeholder: 'Let`s write something awesome!',
        logLevel: 'ERROR',
    }

    editor = null;

    constructor(container, settings = {}) {
        this.container = container;
        this.editor = this.init_editor(settings['data']);
        this.on_change = settings['on_change'] ? settings['on_change'] : () => {
        };
    }

    init_editor(data) {
        let editor = new EditorJS(Object.assign({}, {
            holder: this.container.id,
            data: data,
            minHeight: 300,
            onChange: (api, event) => {
                this.on_change()
            },
            onReady: () => {
                new DragDrop(editor);
            },
        }, this.config));
        return editor;
    }

    save() {
        return this.editor.save();
    }

}
