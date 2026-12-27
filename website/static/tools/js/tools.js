class ToolsApp {
    constructor(workspace) {
        this.workspace = workspace;
        this.wordPattern = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
        this.punctuationPattern = /\p{P}/gu;
        this.hiddenPattern = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/gu;
        this.initialize();
    }

    countMatches(value, pattern) {
        return (value.match(pattern) || []).length;
    }

    analyzeText(value) {
        const words = value.match(this.wordPattern) || [];
        const characters = Array.from(value);
        const lines = value ? value.split(/\r\n|\r|\n/) : [];
        const paragraphs = value.split(/(?:\r\n|\r|\n)[\t ]*(?:\r\n|\r|\n)+/).filter(part => part.trim());
        const sentenceEnds = this.countMatches(value, /[.!?…]+(?=\s|$)/gu);
        const sentenceCount = sentenceEnds + (value.trim() && !/[.!?…]\s*$/u.test(value.trim()) ? 1 : 0);
        const normalizedWords = words.map(word => word.toLocaleLowerCase());
        const uniqueWords = new Set(normalizedWords).size;
        const wordLengths = words.map(word => Array.from(word).length);
        const averageWordLength = words.length ? (wordLengths.reduce((sum, length) => sum + length, 0) / words.length).toFixed(1) : '0';
        const longestWord = words.reduce((longest, word) => Array.from(word).length > Array.from(longest).length ? word : longest, '');
        const breaks = this.countMatches(value, /\r\n|\r|\n/g);
        const whitespace = this.countMatches(value, /\s/gu);
        const letters = this.countMatches(value, /\p{L}/gu);
        const digits = this.countMatches(value, /\p{N}/gu);
        const symbols = this.countMatches(value, /[\p{S}\p{M}]/gu);
        const punctuation = this.countMatches(value, this.punctuationPattern);

        return [
            ['Characters', characters.length], ['Characters (no whitespace)', characters.length - whitespace],
            ['Words', words.length], ['Unique words', uniqueWords], ['Lines', lines.length],
            ['Paragraphs', paragraphs.length], ['Sentences', sentenceCount], ['Punctuation marks', punctuation],
            ['Commas', this.countMatches(value, /,/g)], ['Question marks', this.countMatches(value, /\?/g)],
            ['Exclamation marks', this.countMatches(value, /!/g)], ['Line breaks', breaks],
            ['Whitespace characters', whitespace], ['Hidden characters', this.countMatches(value, this.hiddenPattern)],
            ['Letters', letters], ['Digits', digits], ['Symbols / marks', symbols],
            ['Uppercase letters', this.countMatches(value, /\p{Lu}/gu)], ['Lowercase letters', this.countMatches(value, /\p{Ll}/gu)],
            ['Average word length', averageWordLength], ['Longest word', longestWord || '—'],
            ['Reading time', words.length ? `${Math.max(1, Math.ceil(words.length / 200))} min` : '0 min'],
        ];
    }

    renderStats(target, stats) {
        if (!target) return;
        target.replaceChildren();
        stats.forEach(([label, value]) => {
            const card = document.createElement('div');
            card.className = 'stat-card';
            const number = document.createElement('span');
            number.className = 'stat-value';
            number.textContent = value;
            const caption = document.createElement('span');
            caption.className = 'stat-label';
            caption.textContent = label;
            card.append(number, caption);
            target.append(card);
        });
    }

    initialize() {
        const workspace = this.workspace;
        const analyzeText = this.analyzeText.bind(this);
        const renderStats = this.renderStats.bind(this);

        function initializeCustomSelects(root) {
            root.querySelectorAll('[data-custom-select]').forEach(select => {
                if (select.dataset.initialized) return;
                const trigger = select.querySelector('.custom-select-trigger');
                const menu = select.querySelector('.custom-select-menu');
                const options = Array.from(select.querySelectorAll('.custom-select-option'));
                if (!trigger || !menu || !options.length) return;

                const close = () => {
                    menu.hidden = true;
                    trigger.setAttribute('aria-expanded', 'false');
                };
                const open = focusSelected => {
                    menu.hidden = false;
                    trigger.setAttribute('aria-expanded', 'true');
                    if (focusSelected) {
                        (options.find(option => option.dataset.value === trigger.dataset.value) || options[0]).focus();
                    }
                };

                trigger.addEventListener('click', () => {
                    if (menu.hidden) open(false);
                    else close();
                });
                trigger.addEventListener('keydown', event => {
                    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                    event.preventDefault();
                    open(true);
                });
                menu.addEventListener('click', event => {
                    const option = event.target.closest('.custom-select-option');
                    if (!option) return;
                    trigger.dataset.value = option.dataset.value;
                    trigger.querySelector('span').textContent = option.textContent;
                    options.forEach(item => item.setAttribute('aria-selected', String(item === option)));
                    close();
                    trigger.focus();
                    trigger.dispatchEvent(new Event('change', {bubbles: true}));
                });
                menu.addEventListener('keydown', event => {
                    const currentIndex = options.indexOf(document.activeElement);
                    let nextIndex;
                    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % options.length;
                    else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + options.length) % options.length;
                    else if (event.key === 'Home') nextIndex = 0;
                    else if (event.key === 'End') nextIndex = options.length - 1;
                    else if (event.key === 'Escape') {
                        event.preventDefault();
                        close();
                        trigger.focus();
                        return;
                    } else return;
                    event.preventDefault();
                    options[nextIndex].focus();
                });
                select.dataset.initialized = 'true';
            });
        }

        document.addEventListener('click', event => {
            document.querySelectorAll('[data-custom-select]').forEach(select => {
                if (!select.contains(event.target)) {
                    const menu = select.querySelector('.custom-select-menu');
                    const trigger = select.querySelector('.custom-select-trigger');
                    if (menu && trigger) {
                        menu.hidden = true;
                        trigger.setAttribute('aria-expanded', 'false');
                    }
                }
            });
        });

        function setupStatisticsModal() {
            const modal = document.getElementById('statistics-modal');
            const title = document.getElementById('statistics-modal-title');
            const content = document.getElementById('statistics-modal-content');
            if (!modal) return;
            let returnFocus = null;

            function closeModal() {
                modal.hidden = true;
                modal.setAttribute('aria-hidden', 'true');
                returnFocus?.focus();
            }

            document.querySelectorAll('[data-statistics-target]').forEach(button => {
                button.addEventListener('click', () => {
                    const text = document.getElementById(button.dataset.statisticsTarget);
                    if (!text) return;
                    returnFocus = button;
                    title.textContent = button.dataset.statisticsLabel || 'Text statistics';
                    renderStats(content, analyzeText(text.value));
                    modal.hidden = false;
                    modal.setAttribute('aria-hidden', 'false');
                    modal.querySelector('[data-close-statistics]').focus();
                });
            });

            modal.querySelector('[data-close-statistics]').addEventListener('click', closeModal);
            modal.addEventListener('click', event => {
                if (event.target === modal) closeModal();
            });
            document.addEventListener('keydown', event => {
                if (event.key === 'Escape' && !modal.hidden) closeModal();
            });
        }

        function attachFileInputs() {
            document.querySelectorAll('[data-file-button]').forEach(button => {
                button.addEventListener('click', () => document.getElementById(button.dataset.fileButton)?.click());
            });

            document.querySelectorAll('[data-file-input]').forEach(input => {
                input.addEventListener('change', async () => {
                    const file = input.files && input.files[0];
                    const target = document.getElementById(input.dataset.fileInput);
                    if (!file || !target) return;
                    try {
                        target.value = await file.text();
                        target.dispatchEvent(new Event('input', {bubbles: true}));
                    } catch (error) {
                        window.alert('This file could not be read as text.');
                    }
                    input.value = '';
                });
            });

            document.querySelectorAll('[data-drop-zone]').forEach(zone => {
                zone.addEventListener('dragover', event => {
                    event.preventDefault();
                    zone.classList.add('drag-over');
                });
                zone.addEventListener('dragleave', event => {
                    if (!zone.contains(event.relatedTarget)) zone.classList.remove('drag-over');
                });
                zone.addEventListener('drop', async event => {
                    event.preventDefault();
                    zone.classList.remove('drag-over');
                    const file = event.dataTransfer?.files?.[0];
                    const target = document.getElementById(zone.dataset.target);
                    if (!file || !target) return;
                    try {
                        target.value = await file.text();
                        target.dispatchEvent(new Event('input', {bubbles: true}));
                    } catch (error) {
                        window.alert('This file could not be read as text.');
                    }
                });
            });

            document.querySelectorAll('[data-clear]').forEach(button => {
                button.addEventListener('click', () => {
                    const target = document.getElementById(button.dataset.clear);
                    if (!target) return;
                    target.value = '';
                    target.dispatchEvent(new Event('input', {bubbles: true}));
                    target.focus();
                });
            });
        }

        attachFileInputs();
        initializeCustomSelects(workspace);
        setupStatisticsModal();

        if (workspace.dataset.tool === 'text-analyzer') {
            const input = document.getElementById('analyzer-text');
            input.addEventListener('input', () => renderStats(document.getElementById('analysis-stats'), analyzeText(input.value)));
            renderStats(document.getElementById('analysis-stats'), analyzeText(''));
        }

        if (workspace.dataset.tool === 'text-comparator') {
            const first = document.getElementById('compare-text-1');
            const second = document.getElementById('compare-text-2');
            const summary = document.getElementById('compare-summary');

            function appendDiffPart(target, text, type) {
                if (!text) return;
                if (type === 'equal') {
                    target.append(document.createTextNode(text));
                    return;
                }
                const mark = document.createElement('mark');
                mark.className = type === 'removed' ? 'diff-removed' : 'diff-added';
                mark.textContent = text;
                target.append(mark);
            }

            function renderDifference(left, right) {
                const leftOutput = document.getElementById('diff-output-1');
                const rightOutput = document.getElementById('diff-output-2');
                leftOutput.replaceChildren();
                rightOutput.replaceChildren();
                if (!left && !right) {
                    summary.textContent = 'Enter text in both fields to compare.';
                    return;
                }
                if (left === right) {
                    leftOutput.textContent = left;
                    rightOutput.textContent = right;
                    summary.textContent = 'Texts are identical.';
                    return;
                }

                const leftTokens = left.match(/\s+|\S+/gu) || [];
                const rightTokens = right.match(/\s+|\S+/gu) || [];
                const cols = rightTokens.length + 1;
                const canUseLcs = (leftTokens.length + 1) * cols <= 350000;
                if (!canUseLcs) {
                    let prefix = 0;
                    while (prefix < leftTokens.length && prefix < rightTokens.length && leftTokens[prefix] === rightTokens[prefix]) prefix++;
                    let leftEnd = leftTokens.length;
                    let rightEnd = rightTokens.length;
                    while (leftEnd > prefix && rightEnd > prefix && leftTokens[leftEnd - 1] === rightTokens[rightEnd - 1]) {
                        leftEnd--;
                        rightEnd--;
                    }
                    appendDiffPart(leftOutput, leftTokens.slice(0, prefix).join(''), 'equal');
                    appendDiffPart(rightOutput, rightTokens.slice(0, prefix).join(''), 'equal');
                    appendDiffPart(leftOutput, leftTokens.slice(prefix, leftEnd).join(''), 'removed');
                    appendDiffPart(rightOutput, rightTokens.slice(prefix, rightEnd).join(''), 'added');
                    appendDiffPart(leftOutput, leftTokens.slice(leftEnd).join(''), 'equal');
                    appendDiffPart(rightOutput, rightTokens.slice(rightEnd).join(''), 'equal');
                    summary.textContent = 'Differences are highlighted (large text uses a fast single-change comparison).';
                    return;
                }

                const rows = leftTokens.length + 1;
                const table = new Uint32Array(rows * cols);
                for (let i = leftTokens.length - 1; i >= 0; i--) {
                    const row = i * cols;
                    const nextRow = (i + 1) * cols;
                    for (let j = rightTokens.length - 1; j >= 0; j--) {
                        table[row + j] = leftTokens[i] === rightTokens[j]
                            ? table[nextRow + j + 1] + 1
                            : Math.max(table[nextRow + j], table[row + j + 1]);
                    }
                }

                let i = 0;
                let j = 0;
                let changed = false;
                while (i < leftTokens.length || j < rightTokens.length) {
                    if (i < leftTokens.length && j < rightTokens.length && leftTokens[i] === rightTokens[j]) {
                        appendDiffPart(leftOutput, leftTokens[i], 'equal');
                        appendDiffPart(rightOutput, rightTokens[j], 'equal');
                        i++;
                        j++;
                    } else if (j < rightTokens.length && (i === leftTokens.length || table[i * cols + j + 1] >= table[(i + 1) * cols + j])) {
                        appendDiffPart(rightOutput, rightTokens[j++], 'added');
                        changed = true;
                    } else {
                        appendDiffPart(leftOutput, leftTokens[i++], 'removed');
                        changed = true;
                    }
                }
                summary.textContent = changed ? 'Different sections are highlighted.' : 'Texts are identical.';
            }

            function updateComparison() {
                renderDifference(first.value, second.value);
            }

            first.addEventListener('input', updateComparison);
            second.addEventListener('input', updateComparison);
            updateComparison();
        }

        if (workspace.dataset.tool === 'text-cleaner') {
            const input = document.getElementById('cleaner-input');
            const output = document.getElementById('cleaner-output');
            const mode = document.getElementById('cleaner-mode');

            function cleanText(value) {
                if (mode.dataset.value === 'extra-spaces') return value.replace(/[\t ]{2,}/g, ' ').replace(/[\t ]+$/gm, '');
                if (mode.dataset.value === 'duplicate-lines') {
                    const seen = new Set();
                    return value.split(/\r\n|\r|\n/).filter(line => {
                        const key = line.trim();
                        if (seen.has(key)) return false;
                        seen.add(key);
                        return true;
                    }).join('\n');
                }
                if (mode.dataset.value === 'trim-lines') return value.split(/\r\n|\r|\n/).map(line => line.trim()).join('\n');
                return value.replace(/[\u{1F300}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]/gu, '');
            }

            function updateCleanedText() {
                output.value = cleanText(input.value);
            }

            input.addEventListener('input', updateCleanedText);
            mode.addEventListener('change', updateCleanedText);
        }

        if (workspace.dataset.tool === 'case-converters') {
            const input = document.getElementById('case-input');
            const output = document.getElementById('case-output');
            const mode = document.getElementById('case-mode');

            function convertCase(value) {
                const words = value.match(/[\p{L}\p{N}]+/gu) || [];
                const lower = words.map(word => word.toLocaleLowerCase());
                const capitalize = word => word ? word[0].toLocaleUpperCase() + word.slice(1) : '';
                if (mode.dataset.value === 'title') return words.map(capitalize).join(' ');
                if (mode.dataset.value === 'sentence') return value.toLocaleLowerCase().replace(/(^|[.!?…]\s+)(\p{L})/gu, (match, start, letter) => start + letter.toLocaleUpperCase());
                if (mode.dataset.value === 'snake') return lower.join('_');
                if (mode.dataset.value === 'kebab') return lower.join('-');
                if (mode.dataset.value === 'pascal') return lower.map(capitalize).join('');
                return lower.map((word, index) => index ? capitalize(word) : word).join('');
            }

            function updateCase() {
                output.value = convertCase(input.value);
            }

            input.addEventListener('input', updateCase);
            mode.addEventListener('change', updateCase);
        }

        if (workspace.dataset.tool === 'random-generator') {
            const type = document.getElementById('random-type');
            const controls = document.getElementById('random-controls');
            const output = document.getElementById('random-output');
            const feedback = document.getElementById('random-feedback');
            const wordBank = 'amber apple autumn beach blossom breeze bright calm candle canyon cedar cheerful cinnamon cloud copper courage crystal daisy dawn delight dragon dream drift eagle earth echo elegant ember emerald energy evening explore family feather field firefly flower forest freedom fresh friend galaxy garden gentle golden graceful green harmony harvest haven heart hello hidden horizon humble imagine island ivory journey joyful kindness kitten lantern laugh lavender legacy lemon light lilac little lotus magic maple meadow melody memory midnight mindful mineral miracle mist moon mountain music mystery nature nectar ocean olive orange orchid origin paper paradise peace pebble people pepper petal phoenix pillow planet playful poetry pond precious prism promise pumpkin purple quiet rabbit radiant rainbow real reason river robin rocket rose ruby saffron sail silver simple sky smile snow solar solitude sparkle spirit spring star story summer sunshine sweet swift temple tender thunder tiger tiny together travel tulip universe velvet violet wander warm water whisper wild willow window wisdom wonder yellow zephyr'.split(' ');

            function controlMarkup(generator) {
                if (generator === 'string') return '<label class="random-control">Length<input type="number" id="random-length" min="1" max="1000" value="24"></label><div class="random-control"><span>Characters</span><div class="custom-select" data-custom-select><button id="random-charset" class="custom-select-trigger" type="button" data-value="letters-numbers" aria-label="Characters" aria-haspopup="listbox" aria-expanded="false" aria-controls="random-charset-options"><span>Letters and numbers</span><i class="chevron down icon" aria-hidden="true"></i></button><div id="random-charset-options" class="custom-select-menu" role="listbox" aria-label="Characters" hidden><button class="custom-select-option" type="button" role="option" data-value="letters-numbers" aria-selected="true">Letters and numbers</button><button class="custom-select-option" type="button" role="option" data-value="letters" aria-selected="false">Letters only</button><button class="custom-select-option" type="button" role="option" data-value="numbers" aria-selected="false">Numbers only</button><button class="custom-select-option" type="button" role="option" data-value="all" aria-selected="false">Letters, numbers, symbols</button></div></div></div>';
                if (generator === 'word') return '<label class="random-control">Number of words<input type="number" id="random-count" min="1" max="100" value="5"></label>';
                if (generator === 'number') return '<label class="random-control">Minimum<input type="number" id="random-min" value="1"></label><label class="random-control">Maximum<input type="number" id="random-max" value="100"></label><div class="random-control"><span>Format</span><div class="custom-select" data-custom-select><button id="random-integer" class="custom-select-trigger" type="button" data-value="yes" aria-label="Format" aria-haspopup="listbox" aria-expanded="false" aria-controls="random-integer-options"><span>Whole numbers</span><i class="chevron down icon" aria-hidden="true"></i></button><div id="random-integer-options" class="custom-select-menu" role="listbox" aria-label="Format" hidden><button class="custom-select-option" type="button" role="option" data-value="yes" aria-selected="true">Whole numbers</button><button class="custom-select-option" type="button" role="option" data-value="no" aria-selected="false">Decimals (2 places)</button></div></div></div>';
                return '<label class="random-control">Paragraphs<input type="number" id="random-paragraphs" min="1" max="20" value="2"></label><label class="random-control">Words per paragraph<input type="number" id="random-paragraph-words" min="10" max="300" value="50"></label>';
            }

            function refreshControls() {
                controls.innerHTML = controlMarkup(type.dataset.value);
                initializeCustomSelects(controls);
                output.value = '';
                feedback.textContent = '';
            }

            function secureRandomIndex(max) {
                if (!window.crypto?.getRandomValues || max <= 0 || max > 0x100000000) return null;
                const range = 0x100000000;
                const limit = range - (range % max);
                const value = new Uint32Array(1);
                do {
                    window.crypto.getRandomValues(value);
                } while (value[0] >= limit);
                return value[0] % max;
            }

            function randomIndex(max) {
                return secureRandomIndex(max) ?? Math.floor(Math.random() * max);
            }

            function boundedInt(id, fallback, min, max) {
                const value = Number.parseInt(document.getElementById(id)?.value, 10);
                return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
            }

            function generate() {
                feedback.textContent = '';
                if (type.dataset.value === 'string') {
                    if (!window.crypto?.getRandomValues) {
                        feedback.textContent = 'Secure random generation is not available in this browser.';
                        return;
                    }
                    const sets = {
                        'letters-numbers': 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
                        letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
                        numbers: '0123456789',
                        all: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+[]{}',
                    };
                    const chars = Array.from(sets[document.getElementById('random-charset').dataset.value]);
                    const length = boundedInt('random-length', 24, 1, 1000);
                    output.value = Array.from({length}, () => chars[secureRandomIndex(chars.length)]).join('');
                    return;
                }
                if (type.dataset.value === 'word') {
                    const count = boundedInt('random-count', 5, 1, 100);
                    output.value = Array.from({length: count}, () => wordBank[randomIndex(wordBank.length)]).join(' ');
                    return;
                }
                if (type.dataset.value === 'number') {
                    const minInput = Number(document.getElementById('random-min').value);
                    const maxInput = Number(document.getElementById('random-max').value);
                    if (!Number.isFinite(minInput) || !Number.isFinite(maxInput) || !Number.isFinite(maxInput - minInput) || minInput > maxInput) {
                        feedback.textContent = 'Enter a valid range where minimum is no greater than maximum.';
                        return;
                    }
                    const integer = document.getElementById('random-integer').dataset.value === 'yes';
                    const low = integer ? Math.ceil(minInput) : minInput;
                    const high = integer ? Math.floor(maxInput) : maxInput;
                    if (low > high || (integer && (!Number.isSafeInteger(low) || !Number.isSafeInteger(high)))) {
                        feedback.textContent = 'This range contains no whole numbers.';
                        return;
                    }
                    output.value = integer
                        ? String(low + randomIndex(Math.floor(high - low + 1)))
                        : (low + Math.random() * (high - low)).toFixed(2);
                    return;
                }
                const paragraphCount = boundedInt('random-paragraphs', 2, 1, 20);
                const wordCount = boundedInt('random-paragraph-words', 50, 10, 300);
                const paragraphs = Array.from({length: paragraphCount}, () => {
                    const words = Array.from({length: wordCount}, () => wordBank[randomIndex(wordBank.length)]);
                    words[0] = words[0][0].toLocaleUpperCase() + words[0].slice(1);
                    return words.join(' ') + '.';
                });
                output.value = paragraphs.join('\n\n');
            }

            type.addEventListener('change', refreshControls);
            document.getElementById('generate-button').addEventListener('click', generate);
            document.getElementById('copy-random-button').addEventListener('click', async () => {
                if (!output.value) return;
                try {
                    await navigator.clipboard.writeText(output.value);
                    feedback.textContent = 'Copied to clipboard.';
                } catch (error) {
                    output.focus();
                    output.select();
                    feedback.textContent = 'Select and copy the generated text.';
                }
            });
            refreshControls();
        }

        if (workspace.dataset.tool === 'markdown-previewer') {
            const input = document.getElementById('markdown-input');
            const preview = document.getElementById('markdown-preview');
            const inlinePattern = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/gu;

            function appendText(parent, value) {
                if (value) parent.append(document.createTextNode(value));
            }

            function appendInline(parent, value) {
                let lastIndex = 0;
                for (const match of value.matchAll(inlinePattern)) {
                    appendText(parent, value.slice(lastIndex, match.index));
                    const token = match[0];
                    let element;
                    if (token.startsWith('`')) {
                        element = document.createElement('code');
                        element.textContent = token.slice(1, -1);
                    } else if (token.startsWith('**') || token.startsWith('__')) {
                        element = document.createElement('strong');
                        element.textContent = token.slice(2, -2);
                    } else if (token.startsWith('~~')) {
                        element = document.createElement('del');
                        element.textContent = token.slice(2, -2);
                    } else if (token.startsWith('[')) {
                        const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/u);
                        let url;
                        try {
                            const parsedUrl = new URL(link[2], window.location.href);
                            if (['http:', 'https:', 'mailto:'].includes(parsedUrl.protocol)) url = parsedUrl.href;
                        } catch (error) {
                            url = null;
                        }
                        if (url) {
                            element = document.createElement('a');
                            element.href = url;
                            element.rel = 'noopener noreferrer';
                            element.textContent = link[1];
                        } else {
                            element = document.createTextNode(link[1]);
                        }
                    } else {
                        element = document.createElement('em');
                        element.textContent = token.slice(1, -1);
                    }
                    parent.append(element);
                    lastIndex = match.index + token.length;
                }
                appendText(parent, value.slice(lastIndex));
            }

            function isBlockStart(line) {
                return /^ {0,3}(?:#{1,6}\s|`{3,}|>|[-*+]\s|\d+\.\s)/u.test(line) || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/u.test(line);
            }

            function renderPreview() {
                preview.replaceChildren();
                const lines = input.value.replace(/\r\n?/gu, '\n').split('\n');
                if (!input.value) {
                    const placeholder = document.createElement('p');
                    placeholder.className = 'markdown-placeholder';
                    placeholder.textContent = 'Your formatted preview will appear here.';
                    preview.append(placeholder);
                    return;
                }

                let index = 0;
                while (index < lines.length) {
                    const line = lines[index];
                    if (!line.trim()) {
                        index += 1;
                        continue;
                    }

                    if (/^ {0,3}`{3,}/u.test(line)) {
                        index += 1;
                        const codeLines = [];
                        while (index < lines.length && !/^ {0,3}`{3,}/u.test(lines[index])) {
                            codeLines.push(lines[index]);
                            index += 1;
                        }
                        if (index < lines.length) index += 1;
                        const pre = document.createElement('pre');
                        const code = document.createElement('code');
                        code.textContent = codeLines.join('\n');
                        pre.append(code);
                        preview.append(pre);
                        continue;
                    }

                    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/u);
                    if (heading) {
                        const element = document.createElement(`h${heading[1].length}`);
                        appendInline(element, heading[2]);
                        preview.append(element);
                        index += 1;
                        continue;
                    }

                    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/u.test(line)) {
                        preview.append(document.createElement('hr'));
                        index += 1;
                        continue;
                    }

                    if (/^ {0,3}>/u.test(line)) {
                        const quote = document.createElement('blockquote');
                        const quoteLines = [];
                        while (index < lines.length && /^ {0,3}>/u.test(lines[index])) {
                            quoteLines.push(lines[index].replace(/^ {0,3}>\s?/u, ''));
                            index += 1;
                        }
                        appendInline(quote, quoteLines.join(' '));
                        preview.append(quote);
                        continue;
                    }

                    const listMatch = line.match(/^\s*([-*+])\s+(.*)$/u) || line.match(/^\s*(\d+)\.\s+(.*)$/u);
                    if (listMatch) {
                        const ordered = /^\d+$/u.test(listMatch[1]);
                        const list = document.createElement(ordered ? 'ol' : 'ul');
                        while (index < lines.length) {
                            const item = ordered ? lines[index].match(/^\s*\d+\.\s+(.*)$/u) : lines[index].match(/^\s*[-*+]\s+(.*)$/u);
                            if (!item) break;
                            const listItem = document.createElement('li');
                            appendInline(listItem, item[1]);
                            list.append(listItem);
                            index += 1;
                        }
                        preview.append(list);
                        continue;
                    }

                    const paragraphLines = [];
                    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) {
                        paragraphLines.push(lines[index]);
                        index += 1;
                    }
                    if (!paragraphLines.length) {
                        paragraphLines.push(lines[index]);
                        index += 1;
                    }
                    const paragraph = document.createElement('p');
                    appendInline(paragraph, paragraphLines.join(' '));
                    preview.append(paragraph);
                }
            }

            input.addEventListener('input', renderPreview);
            document.getElementById('markdown-sample-button').addEventListener('click', () => {
                input.value = '# Markdown preview\n\nWrite **bold**, *italic*, or `inline code`.\n\n- Preview headings and lists\n- Keep raw HTML as plain text\n\n> Everything is rendered locally.\n\n[Learn more](https://example.com)';
                renderPreview();
                input.focus();
            });
        }

        if (['json-formatter', 'url-encoder-decoder', 'base64-converter', 'html-entity-converter', 'uuid-generator', 'hash-generator'].includes(workspace.dataset.tool)) {
            const tool = workspace.dataset.tool;
            const input = document.getElementById('utility-input');
            const output = document.getElementById('utility-output');
            const feedback = document.getElementById('utility-feedback');

            function setFeedback(message, isError = false) {
                feedback.textContent = message;
                feedback.dataset.error = String(isError);
            }

            function sortJsonKeys(value) {
                if (Array.isArray(value)) return value.map(sortJsonKeys);
                if (value && typeof value === 'object') {
                    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortJsonKeys(value[key])]));
                }
                return value;
            }

            function encodeBase64(value) {
                const bytes = new TextEncoder().encode(value);
                let binary = '';
                for (let offset = 0; offset < bytes.length; offset += 0x8000) {
                    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
                }
                return btoa(binary);
            }

            function decodeBase64(value) {
                const binary = atob(value.replace(/\s+/gu, '').replace(/-/gu, '+').replace(/_/gu, '/'));
                const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
                return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
            }

            function transformValue(value) {
                const action = document.getElementById('utility-action')?.dataset.value;
                if (tool === 'json-formatter') {
                    const parsed = JSON.parse(value);
                    if (action === 'sort') return JSON.stringify(sortJsonKeys(parsed), null, 2);
                    return JSON.stringify(parsed, null, action === 'pretty' ? 2 : 0);
                }
                if (tool === 'url-encoder-decoder') {
                    return action === 'decode' ? decodeURIComponent(value) : encodeURIComponent(value);
                }
                if (tool === 'base64-converter') {
                    return action === 'decode' ? decodeBase64(value) : encodeBase64(value);
                }
                if (tool === 'html-entity-converter') {
                    if (action === 'decode') {
                        const decoder = document.createElement('textarea');
                        decoder.innerHTML = value;
                        return decoder.value;
                    }
                    return value.replace(/[&<>"']/gu, character => ({
                        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
                    })[character]);
                }
                return '';
            }

            if (input) {
                const transform = () => {
                    if (!input.value) {
                        output.value = '';
                        setFeedback('');
                        return;
                    }
                    try {
                        output.value = transformValue(input.value);
                        setFeedback(tool === 'json-formatter' ? 'Valid JSON.' : 'Transformation complete.');
                    } catch (error) {
                        output.value = '';
                        setFeedback(tool === 'json-formatter' ? `Invalid JSON: ${error.message}` : 'Could not process this input. Check its format and try again.', true);
                    }
                };
                input.addEventListener('input', transform);
                document.getElementById('utility-action')?.addEventListener('change', transform);
                document.getElementById('utility-transform-button')?.addEventListener('click', transform);
            }

            document.getElementById('utility-generate-button')?.addEventListener('click', () => {
                const count = Number(document.getElementById('uuid-count').value);
                if (!Number.isInteger(count) || count < 1 || count > 100) {
                    setFeedback('Enter a number from 1 to 100.', true);
                    return;
                }
                if (!window.crypto?.getRandomValues) {
                    setFeedback('Secure random generation is not available in this browser.', true);
                    return;
                }
                const createUuid = () => {
                    const bytes = window.crypto.getRandomValues(new Uint8Array(16));
                    bytes[6] = (bytes[6] & 0x0f) | 0x40;
                    bytes[8] = (bytes[8] & 0x3f) | 0x80;
                    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
                    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
                };
                output.value = Array.from({length: count}, createUuid).join('\n');
                setFeedback(`${count} UUID${count === 1 ? '' : 's'} generated.`);
            });

            document.getElementById('utility-hash-button')?.addEventListener('click', async () => {
                if (!input.value) {
                    output.value = '';
                    setFeedback('Enter text to hash.', true);
                    return;
                }
                if (!window.crypto?.subtle) {
                    setFeedback('Hashing requires a secure browser context with Web Crypto support.', true);
                    return;
                }
                try {
                    const algorithm = document.getElementById('hash-algorithm').dataset.value;
                    const digest = await window.crypto.subtle.digest(algorithm, new TextEncoder().encode(input.value));
                    output.value = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
                    setFeedback(`${algorithm} hash generated.`);
                } catch (error) {
                    setFeedback('Could not generate the hash in this browser.', true);
                }
            });

            document.getElementById('utility-copy-button').addEventListener('click', async () => {
                if (!output.value) return;
                try {
                    await navigator.clipboard.writeText(output.value);
                    setFeedback('Copied to clipboard.');
                } catch (error) {
                    output.focus();
                    output.select();
                    setFeedback('Select and copy the result.');
                }
            });
        }
    }

}

const workspace = document.getElementById('tool-workspace');
if (workspace) new ToolsApp(workspace);
