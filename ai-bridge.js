// ========================================================
// LMS QUIZ SOLVER - AI WEB BRIDGE (ai-bridge.js)
// Adapter modular untuk Google Gemini, Anthropic Claude, OpenAI ChatGPT
// ========================================================

if (!window.__LMS_AI_BRIDGE_LOADED__) {
    window.__LMS_AI_BRIDGE_LOADED__ = true;

    let bridgeAborted = false;

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    function detectPlatform() {
        const host = window.location.hostname.toLowerCase();
        if (host.includes('gemini.google.com')) return 'gemini';
        if (host.includes('claude.ai')) return 'claude';
        if (host.includes('chatgpt.com')) return 'chatgpt';
        return 'unknown';
    }

    function isVisible(el) {
        if (!el || !el.isConnected) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    // Deteksi layar login atau tantangan keamanan/CAPTCHA (JANGAN pernah bypass)
    function checkBlockedOrLoginRequired() {
        const url = window.location.href.toLowerCase();
        if (url.includes('accounts.google.com') || url.includes('/login') || url.includes('/auth/')) {
            return 'Halaman AI meminta login terlebih dahulu. Silakan login di tab AI tersebut lalu coba lagi.';
        }
        const cfChallenge = document.querySelector(
            'iframe[src*="challenges.cloudflare"], #challenge-running, #turnstile-wrapper, .cf-turnstile, iframe[title*="recaptcha"], iframe[title*="hcaptcha"]'
        );
        if (cfChallenge && isVisible(cfChallenge)) {
            return 'Halaman AI menampilkan verifikasi keamanan/CAPTCHA. Silakan selesaikan secara manual di tab AI.';
        }
        const pwdInput = document.querySelector('input[type="password"]');
        if (pwdInput && isVisible(pwdInput)) {
            return 'Halaman AI menampilkan form login. Silakan login terlebih dahulu.';
        }
        return null;
    }

    // ========================================================
    // KONFIGURASI SELECTOR PER PLATFORM
    // ========================================================
    const PLATFORM_ADAPTERS = {
        gemini: {
            inputSelectors: [
                'rich-textarea .ql-editor[contenteditable="true"]',
                '.ql-editor[contenteditable="true"]',
                'div[contenteditable="true"][aria-label*="Gemini" i]',
                'div[contenteditable="true"][role="textbox"]'
            ],
            modelPickerSelectors: [
                'button[data-test-id="bard-mode-menu-button"]',
                'bard-mode-switcher button',
                'button[aria-label*="Open mode picker" i]',
                'button[aria-label*="mode" i][aria-haspopup="true"]'
            ],
            sendButtonSelectors: [
                'button.send-button',
                'button[data-test-id="send-button"]',
                'button[aria-label="Send message"]',
                'button[aria-label="Kirim pesan"]',
                'button[aria-label*="Send" i]',
                'button[aria-label*="Kirim" i]',
                'button:has(mat-icon[fonticon="send"])',
                'button:has(mat-icon[data-mat-icon-name="send"])'
            ],
            stopButtonSelectors: [
                'button.stop-button',
                'button[data-test-id="stop-button"]',
                'button[aria-label*="Stop" i]',
                'button[aria-label*="Hentikan" i]',
                'button[aria-label*="Cancel" i]',
                'button:has(mat-icon[fonticon="stop"])',
                'button:has(mat-icon[data-mat-icon-name="stop"])',
                'button:has(mat-icon[fonticon="stop_circle"])',
                'button:has(mat-icon[data-mat-icon-name="stop_circle"])'
            ],
            fileInputSelectors: [
                'images-files-uploader input[type="file"]',
                'uploader input[type="file"][accept*=".pdf"]',
                'input[type="file"][accept*=".pdf"]',
                'input[type="file"]'
            ],
            responseContainerSelectors: [
                'model-response message-content .markdown',
                'model-response .markdown-main-panel',
                'model-response message-content'
            ],
            responseDoneSelectors: [
                '[data-test-id="thumb-up-button"]',
                'button[aria-label="Copy"]',
                'button[aria-label="Salin"]',
                '[data-test-id="regenerate-button"]',
                'button[aria-label="Good response"]'
            ],
            thoughtExcludeSelectors: [
                'model-thoughts',
                'thought-chip',
                '.thoughts-container',
                '.thought-header',
                '[data-test-id="thoughts-container"]',
                '[data-test-id*="thought"]',
                'source-footnote',
                'sources-carousel-inline',
                'citation-chip',
                'sup.citation',
                '.citation-marker'
            ]
        },
        claude: {
            inputSelectors: [
                '[data-testid="chat-input"]',
                'div.ProseMirror[contenteditable="true"]',
                'div[contenteditable="true"][aria-label*="Claude" i]',
                'div[contenteditable="true"][role="textbox"]'
            ],
            modelPickerSelectors: [
                '[data-testid="model-selector-dropdown"]',
                'button[aria-label^="Model:" i]',
                'button[aria-haspopup="menu"][aria-label*="Model" i]'
            ],
            sendButtonSelectors: [
                '[data-testid="chat-input-send"]',
                'button[aria-label="Send message"]',
                'button[aria-label*="Send" i]'
            ],
            stopButtonSelectors: [
                'button[aria-label="Stop response"]',
                'button[aria-label*="Stop" i]'
            ],
            fileInputSelectors: [
                '[data-testid="file-upload"]',
                'input[type="file"][accept*=".pdf"]',
                'input[type="file"]'
            ],
            responseContainerSelectors: [
                '[data-reply-words="true"] .standard-markdown',
                '[data-reply-words="true"] [data-cds="Prose"]',
                '.font-claude-message',
                '[data-testid="assistant-message"]'
            ],
            responseDoneSelectors: [
                'button[aria-label="Copy"]',
                'button[data-testid="action-bar-copy"]',
                'button[aria-label="Retry"]'
            ],
            thoughtExcludeSelectors: [
                '[data-testid="thinking-block"]',
                '.thinking-content',
                'details'
            ]
        },
        chatgpt: {
            inputSelectors: [
                '#prompt-textarea',
                'div.ProseMirror[contenteditable="true"]',
                'div[contenteditable="true"][aria-label*="ChatGPT" i]',
                'textarea[data-id="root"]'
            ],
            modelPickerSelectors: [
                '[data-testid="model-switcher-dropdown-button"]',
                'button[aria-label*="Model selector" i]',
                'button[aria-label*="ChatGPT" i][aria-haspopup="menu"]',
                'header button[aria-haspopup="menu"]'
            ],
            sendButtonSelectors: [
                '[data-testid="send-button"]',
                'button[aria-label="Send prompt"]',
                'button[aria-label*="Send" i]'
            ],
            stopButtonSelectors: [
                '[data-testid="stop-button"]',
                'button[aria-label="Stop streaming"]',
                'button[aria-label*="Stop" i]'
            ],
            fileInputSelectors: [
                'input[type="file"][accept*=".pdf"]',
                'input[type="file"]'
            ],
            responseContainerSelectors: [
                '[data-dil-response]',
                '[data-dil-message-id]',
                '[data-message-author-role="assistant"] .markdown',
                '[data-message-author-role="assistant"]',
                'article[data-testid^="conversation-turn-"] .markdown'
            ],
            responseDoneSelectors: [
                '[data-testid="copy-turn-action-button"]',
                'button[aria-label="Copy"]',
                'button[data-testid="good-response-turn-action-button"]'
            ],
            thoughtExcludeSelectors: [
                '[data-testid="reasoning-block"]',
                'details'
            ]
        }
    };

    function queryFirstVisible(selectors, root = document) {
        for (const sel of selectors) {
            try {
                const list = root.querySelectorAll(sel);
                for (const el of list) {
                    if (isVisible(el)) return el;
                }
            } catch (e) {
                // abaikan selector :has jika tidak didukung
            }
        }
        return null;
    }

    function queryFirstAny(selectors, root = document) {
        for (const sel of selectors) {
            try {
                const el = root.querySelector(sel);
                if (el) return el;
            } catch (e) {}
        }
        return null;
    }

    async function waitForInputReady(adapter, timeoutMs = 14000) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            if (bridgeAborted) throw new Error('Dibatalkan.');
            const blocked = checkBlockedOrLoginRequired();
            if (blocked) {
                const err = new Error(blocked);
                err.blocked = true;
                throw err;
            }
            const input = queryFirstVisible(adapter.inputSelectors);
            if (input) return input;
            await sleep(300);
        }
        throw new Error('Kolom chat AI tidak ditemukan. Pastikan halaman AI sudah terbuka penuh dan kamu sudah login.');
    }

    // ========================================================
    // SURVEY MODEL & EFFORT / THINKING LEVEL (DUKUNG SUBMENU BERTINGKAT)
    // ========================================================
    const SUBMENU_EFFORT_REGEX = /^(thinking\s*level|thinking|reasoning\s*effort|effort|extended\s*thinking)$/i;
    const PURE_EFFORT_REGEX = /^(low|medium|high|max|minimal|none|off|fast|instant|extended|deep|standard|balanced)$/i;
    const GENERIC_SKIP_REGEX = /^(close|cancel|upgrade|learn more|settings|help|more models|legacy models|check|done|arrow_drop_down|keyboard_arrow_down|lock|lock_outline)$/i;

    function parseCurrentPickerLabel(pickerBtn) {
        if (!pickerBtn) return { currentModel: '', currentEffort: '' };
        const primary = pickerBtn.querySelector('.picker-primary-text')?.innerText?.trim();
        const secondary = pickerBtn.querySelector('.picker-secondary-text')?.innerText?.trim();
        if (primary) {
            return { currentModel: primary, currentEffort: secondary || '' };
        }
        const rawLabel = (pickerBtn.getAttribute('aria-label') || pickerBtn.innerText || '')
            .replace(/^Open mode picker,\s*currently\s*/i, '')
            .replace(/^Model:\s*/i, '')
            .replace(/\s+/g, ' ')
            .trim();
        if (!rawLabel) return { currentModel: '', currentEffort: '' };

        const tokens = rawLabel.split(' ');
        if (tokens.length >= 2 && PURE_EFFORT_REGEX.test(tokens[tokens.length - 1])) {
            return {
                currentModel: tokens.slice(0, -1).join(' ').trim(),
                currentEffort: tokens[tokens.length - 1].trim()
            };
        }
        return { currentModel: rawLabel, currentEffort: '' };
    }

    function isMenuItemLockedOrDisabled(el) {
        if (el.disabled || el.getAttribute('aria-disabled') === 'true') return true;
        // Cek ikon gembok (misal "4 Carbon" di Gemini yang terkunci)
        const lockIcon = el.querySelector(
            'mat-icon[fonticon*="lock" i], mat-icon[data-mat-icon-name*="lock" i], gem-icon[fonticonname*="lock" i], [aria-label*="locked" i], [aria-label*="upgrade" i]'
        );
        if (lockIcon) return true;
        const rawIconsText = Array.from(el.querySelectorAll('mat-icon, gem-icon')).map(n => (n.textContent || '').trim().toLowerCase());
        if (rawIconsText.some(t => t === 'lock' || t === 'lock_outline' || t === 'https')) return true;
        return false;
    }

    function isSubmenuTriggerItem(el, titleText) {
        if (SUBMENU_EFFORT_REGEX.test(titleText)) return true;
        if (el.getAttribute('aria-haspopup') === 'menu' && /think|effort|reason/i.test(titleText)) return true;
        const rightArrow = el.querySelector(
            'mat-icon[fonticon*="arrow_right" i], mat-icon[fonticon*="chevron_right" i], mat-icon[data-mat-icon-name*="chevron_right" i], mat-icon[data-mat-icon-name*="arrow_right" i]'
        );
        if (rightArrow && /think|effort|reason/i.test(titleText)) return true;
        return false;
    }

    // Ambil baris teks yang rapi dari item menu tanpa menggabungkan judul & subjudul
    function extractMenuItemLines(el) {
        const lines = [];
        const walk = (node) => {
            if (!node) return;
            if (node.nodeType === Node.ELEMENT_NODE) {
                const tag = node.tagName.toLowerCase();
                if (tag === 'mat-icon' || tag === 'gem-icon' || tag === 'svg' || node.getAttribute('aria-hidden') === 'true' || node.classList?.contains('mat-icon')) {
                    return;
                }
                const style = window.getComputedStyle(node);
                if (style.display === 'none' || style.visibility === 'hidden') return;
                // Jika elemen leaf (tidak punya child element bermakna) dan punya teks
                const hasTextChild = Array.from(node.childNodes).some(c => c.nodeType === Node.TEXT_NODE && c.textContent.trim());
                if (hasTextChild && node.children.length === 0) {
                    const t = node.textContent.replace(/\s+/g, ' ').trim();
                    if (t) lines.push(t);
                    return;
                }
                Array.from(node.childNodes).forEach(walk);
            } else if (node.nodeType === Node.TEXT_NODE) {
                const t = node.textContent.replace(/\s+/g, ' ').trim();
                if (t) lines.push(t);
            }
        };
        walk(el);
        // Dedup berurutan
        return lines.filter((l, i) => l && (i === 0 || l !== lines[i - 1]));
    }

    function collectVisibleMenuItems(excludeEls = null) {
        const menuContainers = document.querySelectorAll(
            '[role="menu"], [role="listbox"], .mat-mdc-menu-panel, .cdk-overlay-pane, [data-radix-popper-content-wrapper], [data-floating-ui-portal]'
        );
        const items = [];
        const seen = new Set();

        menuContainers.forEach((container) => {
            if (!isVisible(container)) return;
            const candidates = container.querySelectorAll(
                '[role="menuitem"], [role="menuitemradio"], [role="option"], button'
            );
            candidates.forEach((el) => {
                if (!isVisible(el)) return;
                if (excludeEls && excludeEls.has(el)) return;
                if (isMenuItemLockedOrDisabled(el)) return;

                const lines = extractMenuItemLines(el);
                if (lines.length === 0) return;

                const title = lines[0];
                const subtitle = lines.length > 1 ? lines[1] : '';
                if (!title || title.length > 55) return;
                if (GENERIC_SKIP_REGEX.test(title)) return;

                const isSubmenu = isSubmenuTriggerItem(el, title);
                // Untuk Gemini: "Deeper analysis" + "4 Neon" -> tampilkan "Deeper analysis (4 Neon)" agar jelas & tidak rancu
                let displayLabel = title;
                if (!isSubmenu && subtitle && subtitle.length <= 28 && !/adapts to|fast and|balanced|extra thorough|best for/i.test(subtitle)) {
                    displayLabel = `${title} (${subtitle})`;
                }

                const key = displayLabel.toLowerCase();
                if (!seen.has(key)) {
                    seen.add(key);
                    items.push({
                        label: displayLabel,
                        title,
                        subtitle,
                        isSubmenu,
                        el
                    });
                }
            });
        });

        return items;
    }

    async function openSubmenuAndCollect(submenuItem, existingEls) {
        if (!submenuItem || !submenuItem.el) return [];
        const target = submenuItem.el;
        target.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        target.focus();
        await sleep(300);

        let subItems = collectVisibleMenuItems(existingEls);
        if (subItems.length === 0) {
            target.click();
            await sleep(400);
            subItems = collectVisibleMenuItems(existingEls);
        }
        return subItems;
    }

    async function closeAnyOpenMenus() {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await sleep(120);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await sleep(120);
    }

    async function handleSurveyModels(platformHint) {
        bridgeAborted = false;
        const platform = platformHint || detectPlatform();
        const adapter = PLATFORM_ADAPTERS[platform];
        if (!adapter) {
            return { ok: false, error: 'Platform AI tidak dikenali.' };
        }

        try {
            await waitForInputReady(adapter, 14000);
            await sleep(500);

            const pickerBtn = queryFirstVisible(adapter.modelPickerSelectors);
            const { currentModel, currentEffort } = parseCurrentPickerLabel(pickerBtn);

            const models = [];
            const efforts = [];
            const seenM = new Set();
            const seenE = new Set();

            const addModel = (m) => {
                const clean = (m || '').trim();
                if (!clean) return;
                const k = clean.toLowerCase();
                if (!seenM.has(k)) {
                    seenM.add(k);
                    models.push(clean);
                }
            };
            const addEffort = (e) => {
                const clean = (e || '').trim();
                if (!clean) return;
                const k = clean.toLowerCase();
                if (!seenE.has(k)) {
                    seenE.add(k);
                    efforts.push(clean);
                }
            };

            if (pickerBtn) {
                pickerBtn.click();
                await sleep(550);
                const mainItems = collectVisibleMenuItems();
                const mainElSet = new Set(mainItems.map(i => i.el));
                const submenuTrigger = mainItems.find(i => i.isSubmenu);

                mainItems.forEach((item) => {
                    if (item.isSubmenu) return; // JANGAN masukkan "Thinking level" ke daftar Model!
                    if (PURE_EFFORT_REGEX.test(item.title)) {
                        addEffort(item.title);
                    } else {
                        addModel(item.label);
                    }
                });

                // Jika ada submenu "Thinking level" / "Effort" (seperti di Gemini), buka submenunya!
                if (submenuTrigger) {
                    const subItems = await openSubmenuAndCollect(submenuTrigger, mainElSet);
                    subItems.forEach((sub) => {
                        if (!sub.isSubmenu) addEffort(sub.title);
                    });
                }

                await closeAnyOpenMenus();
            }

            // Cocokkan currentModel dengan daftar models yang ditemukan agar tidak duplikat (mis. "Neon" vs "Deeper analysis (4 Neon)")
            let resolvedCurrentModel = '';
            if (currentModel) {
                const matchedExisting = models.find(m =>
                    m.toLowerCase() === currentModel.toLowerCase() ||
                    m.toLowerCase().includes(currentModel.toLowerCase())
                );
                if (matchedExisting) {
                    resolvedCurrentModel = matchedExisting;
                } else {
                    addModel(currentModel);
                    resolvedCurrentModel = currentModel;
                }
            }

            let resolvedCurrentEffort = '';
            if (currentEffort) {
                const matchedEff = efforts.find(e => e.toLowerCase() === currentEffort.toLowerCase());
                if (matchedEff) {
                    resolvedCurrentEffort = matchedEff;
                } else {
                    addEffort(currentEffort);
                    resolvedCurrentEffort = currentEffort;
                }
            }

            return {
                ok: true,
                platform,
                models: models.length > 0 ? models : ['Default'],
                efforts: efforts.length > 0 ? efforts : ['Default'],
                currentModel: resolvedCurrentModel || models[0] || 'Default',
                currentEffort: resolvedCurrentEffort || efforts[0] || 'Default'
            };
        } catch (err) {
            return {
                ok: false,
                blocked: Boolean(err.blocked),
                error: err?.message || 'Gagal melakukan survey model.'
            };
        }
    }

    // ========================================================
    // PILIH MODEL & EFFORT (DUKUNG SUBMENU THINKING LEVEL)
    // ========================================================
    function findMatchingMenuItem(items, target) {
        const t = (target || '').trim().toLowerCase();
        if (!t) return null;
        return items.find(i => !i.isSubmenu && i.label.toLowerCase() === t) ||
               items.find(i => !i.isSubmenu && i.title.toLowerCase() === t) ||
               items.find(i => !i.isSubmenu && i.subtitle && i.subtitle.toLowerCase() === t) ||
               items.find(i => !i.isSubmenu && (i.label.toLowerCase().includes(t) || t.includes(i.title.toLowerCase())));
    }

    async function selectModelAndEffort(adapter, targetModel, targetEffort) {
        const pickerBtn = queryFirstVisible(adapter.modelPickerSelectors);
        if (!pickerBtn) return '';

        const current = parseCurrentPickerLabel(pickerBtn);
        const wantModel = (targetModel || '').trim();
        const wantEffort = (targetEffort || '').trim();

        const isModelAlreadySet = !wantModel || wantModel === 'Default' ||
            (current.currentModel && (
                wantModel.toLowerCase() === current.currentModel.toLowerCase() ||
                wantModel.toLowerCase().includes(current.currentModel.toLowerCase())
            ));
        const isEffortAlreadySet = !wantEffort || wantEffort === 'Default' ||
            (current.currentEffort && wantEffort.toLowerCase() === current.currentEffort.toLowerCase());

        if (isModelAlreadySet && isEffortAlreadySet) {
            return `${current.currentModel}${current.currentEffort ? ' ' + current.currentEffort : ''}`.trim();
        }

        // 1. Pilih Model jika berbeda
        if (!isModelAlreadySet && wantModel) {
            pickerBtn.click();
            await sleep(450);
            const items = collectVisibleMenuItems();
            const match = findMatchingMenuItem(items, wantModel);
            if (match && match.el) {
                match.el.click();
                await sleep(450);
            } else {
                await closeAnyOpenMenus();
            }
        }

        // 2. Pilih Effort / Thinking Level jika berbeda (mendukung langsung di menu utama ATAU di submenu "Thinking level")
        const afterModel = parseCurrentPickerLabel(queryFirstVisible(adapter.modelPickerSelectors));
        if (wantEffort && wantEffort !== 'Default' && afterModel.currentEffort.toLowerCase() !== wantEffort.toLowerCase()) {
            const btn2 = queryFirstVisible(adapter.modelPickerSelectors);
            if (btn2) {
                btn2.click();
                await sleep(450);
                const mainItems = collectVisibleMenuItems();
                const mainElSet = new Set(mainItems.map(i => i.el));
                let effMatch = findMatchingMenuItem(mainItems, wantEffort);

                if (!effMatch) {
                    const submenuTrigger = mainItems.find(i => i.isSubmenu);
                    if (submenuTrigger) {
                        const subItems = await openSubmenuAndCollect(submenuTrigger, mainElSet);
                        effMatch = findMatchingMenuItem(subItems, wantEffort);
                    }
                }

                if (effMatch && effMatch.el) {
                    effMatch.el.click();
                    await sleep(400);
                } else {
                    await closeAnyOpenMenus();
                }
            }
        }

        const finalState = parseCurrentPickerLabel(queryFirstVisible(adapter.modelPickerSelectors));
        return `${finalState.currentModel}${finalState.currentEffort ? ' ' + finalState.currentEffort : ''}`.trim();
    }

    // ========================================================
    // ATTACH PDF LANGSUNG KE AI (SEPERTI CTRL+V / FILE UPLOAD)
    // ========================================================
    function base64ToPdfFile(base64Str, fileName) {
        const cleanB64 = base64Str.includes(',') ? base64Str.split(',')[1] : base64Str;
        const binStr = atob(cleanB64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
            bytes[i] = binStr.charCodeAt(i);
        }
        return new File([bytes], fileName || 'Soal_Quiz_LMS.pdf', { type: 'application/pdf' });
    }

    async function attachPdfToAi(adapter, inputEl, pdfBase64, pdfFileName) {
        const pdfFile = base64ToPdfFile(pdfBase64, pdfFileName);
        const dt = new DataTransfer();
        dt.items.add(pdfFile);

        const fileInput = queryFirstAny(adapter.fileInputSelectors);
        if (fileInput) {
            try {
                fileInput.files = dt.files;
                fileInput.dispatchEvent(new Event('input', { bubbles: true }));
                fileInput.dispatchEvent(new Event('change', { bubbles: true }));
                await sleep(1800);
                return true;
            } catch (e) {}
        }

        try {
            inputEl.click();
            inputEl.focus();
            const pasteEvt = new ClipboardEvent('paste', {
                bubbles: true,
                cancelable: true,
                clipboardData: dt
            });
            inputEl.dispatchEvent(pasteEvt);
            await sleep(1600);
            return true;
        } catch (e) {
            try {
                const dropEvt = new DragEvent('drop', {
                    bubbles: true,
                    cancelable: true,
                    dataTransfer: dt
                });
                inputEl.dispatchEvent(dropEvt);
                await sleep(1600);
                return true;
            } catch (err2) {
                return false;
            }
        }
    }

    // ========================================================
    // ISI TEKS PROMPT (RELIABLE UNTUK QUILL / PROSEMIRROR / TEXTAREA)
    // ========================================================
    function placeCaretInsideEditor(inputEl) {
        inputEl.click();
        inputEl.focus();
        const selection = window.getSelection();
        const range = document.createRange();
        const targetNode = inputEl.querySelector('p') || inputEl;
        range.selectNodeContents(targetNode);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
    }

    async function insertPromptText(inputEl, text) {
        inputEl.click();
        inputEl.focus();
        await sleep(150);

        if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
            const proto = inputEl.tagName === 'TEXTAREA'
                ? window.HTMLTextAreaElement.prototype
                : window.HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            if (setter) setter.call(inputEl, text);
            else inputEl.value = text;
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            inputEl.dispatchEvent(new Event('change', { bubbles: true }));
            return;
        }

        // Bersihkan isi lama HANYA jika memang sudah ada teks
        if ((inputEl.innerText || '').trim().length > 0) {
            try {
                const sel = window.getSelection();
                const r = document.createRange();
                r.selectNodeContents(inputEl);
                sel.removeAllRanges();
                sel.addRange(r);
                document.execCommand('delete', false, null);
                await sleep(80);
            } catch (e) {}
        }

        // Langkah 1: Letakkan caret di dalam <p> lalu pakai native execCommand('insertText')
        // Ini memicu Quill (Gemini) & ProseMirror (Claude/ChatGPT) secara native!
        placeCaretInsideEditor(inputEl);
        await sleep(80);
        try {
            document.execCommand('insertText', false, text);
        } catch (e) {}
        await sleep(180);

        // Langkah 2: Jika teks belum masuk penuh, coba tulis langsung ke DOM <p> + hapus ql-blank + trigger input event
        const currentLen = (inputEl.innerText || '').trim().length;
        if (currentLen < Math.min(20, text.trim().length)) {
            inputEl.classList.remove('ql-blank');
            inputEl.innerHTML = '';
            const lines = text.split('\n');
            lines.forEach((line) => {
                const p = document.createElement('p');
                if (line) p.textContent = line;
                else p.appendChild(document.createElement('br'));
                inputEl.appendChild(p);
            });
            inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: text }));
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            await sleep(150);

            // Pancing dirty-state Angular/Quill/ProseMirror dengan 1 native spasi di akhir
            placeCaretInsideEditor(inputEl);
            try {
                document.execCommand('insertText', false, ' ');
            } catch (e) {}
        } else {
            inputEl.classList.remove('ql-blank');
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        }

        inputEl.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }));
        await sleep(250);
    }

    async function clickSendOrEnter(adapter, inputEl) {
        for (let attempt = 0; attempt < 24; attempt++) {
            const sendBtn = queryFirstVisible(adapter.sendButtonSelectors);
            if (sendBtn && !sendBtn.disabled && sendBtn.getAttribute('aria-disabled') !== 'true') {
                sendBtn.click();
                return true;
            }
            await sleep(300);
        }

        inputEl.click();
        inputEl.focus();
        inputEl.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true
        }));
        return true;
    }

    // ========================================================
    // EKSTRAKSI RESPONS AI YANG BERSIH & ANTI-THINKING PREMATURE SCRAPE
    // ========================================================
    function getResponseNodes(adapter) {
        for (const sel of adapter.responseContainerSelectors) {
            const nodes = Array.from(document.querySelectorAll(sel)).filter(isVisible);
            if (nodes.length > 0) return nodes;
        }
        return [];
    }

    function isStillThinkingOrLoading(latestScope) {
        if (!latestScope) return false;
        const spinner = latestScope.querySelector(
            'mat-progress-spinner, mat-spinner, [aria-busy="true"], .loading-indicator, .thinking-spinner, .streaming-indicator'
        );
        if (spinner && isVisible(spinner)) return true;
        return false;
    }

    function extractCleanResponseText(containerEl, adapter) {
        if (!containerEl) return '';
        const clone = containerEl.cloneNode(true);

        // Hapus blok "thinking / thoughts", sitasi, footnote, dan tombol UI internal
        (adapter.thoughtExcludeSelectors || []).forEach((sel) => {
            try {
                clone.querySelectorAll(sel).forEach((el) => el.remove());
            } catch (e) {}
        });
        clone.querySelectorAll('button, [role="button"], .sr-only, .cdk-visually-hidden, mat-icon, gem-icon, svg').forEach((el) => el.remove());

        // Pertahankan nomor urut pada <ol><li> dalam SATU baris utuh (cegah newline sebelum <div>/<p> di ChatGPT & Claude)
        clone.querySelectorAll('ol').forEach((ol) => {
            const startNum = parseInt(ol.getAttribute('start') || '1', 10) || 1;
            const listItems = Array.from(ol.children).filter((ch) => ch.tagName === 'LI');
            const lines = [];
            listItems.forEach((li, idx) => {
                const flatTxt = (li.textContent || '').replace(/\s*\r?\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
                if (!flatTxt) return;
                if (/^\d+[\.\)]\s/.test(flatTxt)) {
                    lines.push(flatTxt);
                } else {
                    lines.push(`${startNum + idx}. ${flatTxt}`);
                }
            });
            const block = document.createElement('div');
            block.textContent = lines.join('\n');
            ol.replaceWith(block);
        });

        const tempHost = document.createElement('div');
        tempHost.style.position = 'fixed';
        tempHost.style.left = '-99999px';
        tempHost.style.top = '0';
        tempHost.style.whiteSpace = 'pre-wrap';
        tempHost.appendChild(clone);
        document.body.appendChild(tempHost);
        let text = (tempHost.innerText || tempHost.textContent || '').trim();
        tempHost.remove();

        // Bersihkan sisa teks "Show thinking" / "Thinking" jika lolos
        text = text.replace(/^(show\s+thinking|hide\s+thinking|thinking\.{0,3}|sedang\s+berpikir\.{0,3})\s*/i, '').trim();
        return text.replace(/\n{3,}/g, '\n\n').trim();
    }

    function looksLikeValidAnswerPayload(text) {
        if (!text || text.length < 4) return false;
        // Harus bukan cuma placeholder thinking/loading
        if (/^(show\s+thinking|thinking|loading|generating|sedang\s+berpikir|mengetik)[\.\s]*$/i.test(text.trim())) {
            return false;
        }
        return true;
    }

    async function waitForAiResponseCompletion(adapter, initialResponseCount, timeoutMs = 180000) {
        const start = Date.now();
        let lastText = '';
        let stableSince = 0;
        let sawNewResponse = false;
        let lastHeartbeatAt = Date.now();

        while (Date.now() - start < timeoutMs) {
            if (bridgeAborted) throw new Error('Dibatalkan oleh Emergency Stop.');

            if (Date.now() - lastHeartbeatAt >= 12000) {
                lastHeartbeatAt = Date.now();
                const elapsedSec = Math.round((Date.now() - start) / 1000);
                chrome.runtime.sendMessage({
                    action: 'AI_BRIDGE_HEARTBEAT',
                    statusText: sawNewResponse
                        ? `AI sedang menyusun jawaban (${elapsedSec} dtk)...`
                        : `Menunggu AI mulai menjawab (${elapsedSec} dtk)...`,
                    percent: Math.min(88, 50 + Math.round(elapsedSec * 0.6))
                }).catch(() => {});
            }

            const blocked = checkBlockedOrLoginRequired();
            if (blocked) {
                const err = new Error(blocked);
                err.blocked = true;
                throw err;
            }

            const nodes = getResponseNodes(adapter);
            const stopBtn = queryFirstVisible(adapter.stopButtonSelectors);

            if (nodes.length > initialResponseCount || (initialResponseCount === 0 && nodes.length > 0)) {
                sawNewResponse = true;
                const latestNode = nodes[nodes.length - 1];
                const latestScope = latestNode.closest('model-response, article, [data-testid^="conversation-turn-"], [data-reply-words="true"]') || latestNode.parentElement || latestNode;
                const currentText = extractCleanResponseText(latestNode, adapter);

                if (looksLikeValidAnswerPayload(currentText)) {
                    if (currentText !== lastText) {
                        lastText = currentText;
                        stableSince = Date.now();
                    } else {
                        const stableMs = Date.now() - stableSince;
                        const doneIndicator = queryFirstVisible(adapter.responseDoneSelectors, latestScope);
                        const stillLoading = isStillThinkingOrLoading(latestScope);
                        // Jika tombol Copy/Thumbs-up sudah muncul di respons terakhir -> pasti selesai!
                        if (!stopBtn && !stillLoading && doneIndicator && stableMs >= 1000) {
                            return currentText;
                        }
                        // Fallback stabil tanpa indikator tombol selesai: tunggu minimal 3.2 detik dan pastikan teks mengandung pola jawaban bernomor atau JSON
                        const looksStructured = /(?:^|\n)\s*\d+[\.\)]\s+/m.test(currentText) || currentText.includes('{');
                        if (!stopBtn && !stillLoading && looksStructured && stableMs >= 3200) {
                            return currentText;
                        }
                    }
                }
            }

            if (!sawNewResponse && !stopBtn && Date.now() - start > 35000) {
                throw new Error('AI tidak merespons setelah prompt dikirim.');
            }

            await sleep(450);
        }

        if (looksLikeValidAnswerPayload(lastText)) return lastText;
        throw new Error('Waktu tunggu respons AI habis (timeout 3 menit).');
    }

    async function handleRunPrompt(request) {
        bridgeAborted = false;
        const platform = request.platform || detectPlatform();
        const adapter = PLATFORM_ADAPTERS[platform];
        if (!adapter) {
            return { ok: false, error: 'Platform AI tidak dikenali.' };
        }

        try {
            const inputEl = await waitForInputReady(adapter, 14000);
            await sleep(400);

            // 1. Pilih model & effort jika dikonfigurasi
            const modelUsed = await selectModelAndEffort(adapter, request.selectedModel, request.selectedEffort);

            // 2. Jika soal bergambar (ada PDF base64), attach PDF langsung ke chat AI
            if (request.pdfBase64) {
                const activeInputForPdf = queryFirstVisible(adapter.inputSelectors) || inputEl;
                await attachPdfToAi(adapter, activeInputForPdf, request.pdfBase64, request.pdfFileName);
            }

            // 3. Catat jumlah respons sebelum mengirim
            const initialResponseCount = getResponseNodes(adapter).length;

            // 4. Tempel prompt ke kotak chat & kirim
            const activeInput = queryFirstVisible(adapter.inputSelectors) || inputEl;
            await insertPromptText(activeInput, request.promptText || '');
            await clickSendOrEnter(adapter, activeInput);

            // 5. Tunggu AI selesai menjawab & scrape teks bersih
            const answerText = await waitForAiResponseCompletion(adapter, initialResponseCount, 180000);

            return {
                ok: true,
                answerText,
                modelUsed
            };
        } catch (err) {
            return {
                ok: false,
                blocked: Boolean(err.blocked),
                error: err?.message || 'Gagal menjalankan Auto-AI di halaman ini.'
            };
        }
    }

    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (!request || !request.action) return false;

        if (request.action === 'AI_BRIDGE_SURVEY_MODELS') {
            handleSurveyModels(request.platform).then(sendResponse);
            return true;
        }

        if (request.action === 'AI_BRIDGE_RUN_PROMPT') {
            sendResponse({ ok: true, started: true });
            handleRunPrompt(request).then((result) => {
                chrome.runtime.sendMessage({
                    action: 'AI_BRIDGE_RESULT',
                    ...result
                }).catch(() => {});
            });
            return false;
        }

        if (request.action === 'AI_BRIDGE_ABORT') {
            bridgeAborted = true;
            sendResponse({ ok: true });
            return false;
        }

        return false;
    });
}
