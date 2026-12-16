// ========================================================
// LMS QUIZ SOLVER - BACKGROUND SERVICE WORKER (MV3)
// Koordinator Lintas Tab: Survey Model AI & Auto-AI Solve
// Menggunakan pola Fire-and-Forget + Heartbeat agar kebal timeout 30s MV3
// ========================================================

const SUPPORTED_AI_PATTERNS = [
    { id: 'gemini', name: 'Google Gemini', hostMatch: 'gemini.google.com', defaultUrl: 'https://gemini.google.com/app' },
    { id: 'claude', name: 'Anthropic Claude', hostMatch: 'claude.ai', defaultUrl: 'https://claude.ai/new' },
    { id: 'chatgpt', name: 'OpenAI ChatGPT', hostMatch: 'chatgpt.com', defaultUrl: 'https://chatgpt.com/' }
];

let activeAutomation = {
    aborted: false,
    aiTabId: null,
    quizTabId: null,
    mode: null // 'survey' | 'solve'
};

function detectAiPlatformFromUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    try {
        const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
        const parsed = new URL(normalized);
        const host = parsed.hostname.toLowerCase();
        for (const p of SUPPORTED_AI_PATTERNS) {
            if (host === p.hostMatch || host.endsWith('.' + p.hostMatch)) {
                return { ...p, normalizedUrl: parsed.href };
            }
        }
    } catch (e) {
        return null;
    }
    return null;
}

function waitForTabComplete(tabId, timeoutMs = 25000) {
    return new Promise((resolve, reject) => {
        let done = false;
        const timer = setTimeout(() => {
            if (done) return;
            done = true;
            chrome.tabs.onUpdated.removeListener(onUpdated);
            resolve();
        }, timeoutMs);

        const onUpdated = (updatedTabId, info) => {
            if (updatedTabId === tabId && info.status === 'complete') {
                if (done) return;
                done = true;
                clearTimeout(timer);
                chrome.tabs.onUpdated.removeListener(onUpdated);
                resolve();
            }
        };

        chrome.tabs.onUpdated.addListener(onUpdated);
        chrome.tabs.get(tabId, (tab) => {
            if (chrome.runtime.lastError) {
                if (!done) {
                    done = true;
                    clearTimeout(timer);
                    chrome.tabs.onUpdated.removeListener(onUpdated);
                    reject(new Error('Tab AI ditutup sebelum selesai dimuat.'));
                }
                return;
            }
            if (tab && tab.status === 'complete' && !done) {
                done = true;
                clearTimeout(timer);
                chrome.tabs.onUpdated.removeListener(onUpdated);
                resolve();
            }
        });
    });
}

function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function ensureAiBridgeAndSend(tabId, payload, retries = 8) {
    for (let i = 0; i < retries; i++) {
        if (activeAutomation.aborted) {
            throw new Error('Dibatalkan oleh Emergency Stop.');
        }
        try {
            const res = await chrome.tabs.sendMessage(tabId, payload);
            return res;
        } catch (err) {
            if (i === 1) {
                try {
                    await chrome.scripting.executeScript({
                        target: { tabId },
                        files: ['ai-bridge.js']
                    });
                } catch (injectErr) {
                    // abaikan jika sudah terinjeksi
                }
            }
            await delay(500);
        }
    }
    throw new Error('Gagal terhubung ke halaman AI. Pastikan URL benar dan kamu sudah login.');
}

async function safeCloseTab(tabId) {
    if (!tabId) return;
    try {
        await chrome.tabs.remove(tabId);
    } catch (e) {}
}

async function safeFocusTab(tabId) {
    if (!tabId) return;
    try {
        const tab = await chrome.tabs.get(tabId);
        if (tab && tab.windowId) {
            await chrome.windows.update(tab.windowId, { focused: true });
        }
        await chrome.tabs.update(tabId, { active: true });
    } catch (e) {}
}

function notifyQuizTab(quizTabId, payload) {
    if (!quizTabId) return;
    chrome.tabs.sendMessage(quizTabId, payload).catch(() => {});
}

// ========================================================
// 1. LIVE SURVEY MODEL & EFFORT
// ========================================================
async function handleSurveyAiCapabilities(request, sender) {
    const detected = detectAiPlatformFromUrl(request.aiUrl);
    if (!detected) {
        return {
            ok: false,
            error: 'URL AI belum didukung. Gunakan link Gemini (gemini.google.com), Claude (claude.ai), atau ChatGPT (chatgpt.com).'
        };
    }

    const originTabId = sender?.tab?.id || request.originTabId || null;
    // Jika dipanggil dari Popup Extension, buka tab dengan active:false agar Popup TIDAK otomatis tertutup!
    const openActive = !request.fromPopup;
    activeAutomation = { aborted: false, aiTabId: null, quizTabId: originTabId, mode: 'survey' };

    let aiTab = null;
    try {
        aiTab = await chrome.tabs.create({ url: detected.normalizedUrl, active: openActive });
        activeAutomation.aiTabId = aiTab.id;

        await waitForTabComplete(aiTab.id, 25000);
        await delay(1400);

        if (activeAutomation.aborted) {
            await safeCloseTab(aiTab.id);
            return { ok: false, error: 'Survey dibatalkan.' };
        }

        const surveyRes = await ensureAiBridgeAndSend(aiTab.id, {
            action: 'AI_BRIDGE_SURVEY_MODELS',
            platform: detected.id
        });

        if (!surveyRes || !surveyRes.ok) {
            if (surveyRes && surveyRes.blocked) {
                // Fokuskan tab AI agar user bisa login / selesaikan verifikasi keamanan
                await safeFocusTab(aiTab.id);
                return {
                    ok: false,
                    blocked: true,
                    error: surveyRes.error || 'Perlu login atau verifikasi di tab AI. Silakan selesaikan di tab yang baru dibuka lalu klik Survey lagi.'
                };
            }
            await safeCloseTab(aiTab.id);
            if (openActive && originTabId) await safeFocusTab(originTabId);
            return {
                ok: false,
                error: (surveyRes && surveyRes.error) || 'Gagal membaca daftar model dari halaman AI.'
            };
        }

        await safeCloseTab(aiTab.id);
        activeAutomation.aiTabId = null;
        if (openActive && originTabId) await safeFocusTab(originTabId);

        const stored = await chrome.storage.local.get(['fullAutoConfig']);
        const prevCfg = stored.fullAutoConfig || {};
        const nextCfg = {
            ...prevCfg,
            aiUrl: detected.normalizedUrl,
            aiPlatform: detected.id,
            aiPlatformName: detected.name,
            surveyedModels: surveyRes.models || [],
            surveyedEfforts: surveyRes.efforts || [],
            selectedModel: (surveyRes.models && surveyRes.models.includes(prevCfg.selectedModel))
                ? prevCfg.selectedModel
                : (surveyRes.currentModel || (surveyRes.models && surveyRes.models[0]) || ''),
            selectedEffort: (surveyRes.efforts && surveyRes.efforts.includes(prevCfg.selectedEffort))
                ? prevCfg.selectedEffort
                : (surveyRes.currentEffort || (surveyRes.efforts && surveyRes.efforts[0]) || ''),
            lastSurveyAt: Date.now()
        };
        await chrome.storage.local.set({ fullAutoConfig: nextCfg });

        return {
            ok: true,
            config: nextCfg,
            survey: surveyRes
        };
    } catch (err) {
        if (aiTab && aiTab.id) await safeCloseTab(aiTab.id);
        if (openActive && originTabId) await safeFocusTab(originTabId);
        return { ok: false, error: err?.message || 'Terjadi kesalahan saat survey model AI.' };
    } finally {
        activeAutomation.mode = null;
        activeAutomation.aiTabId = null;
    }
}

// ========================================================
// 2. AUTO-AI SOLVE (FIRE-AND-FORGET + HEARTBEAT MV3-SAFE)
// ========================================================
async function handleRunAutoAiSolve(request, sender) {
    const quizTabId = sender?.tab?.id || request.quizTabId || null;
    const stored = await chrome.storage.local.get(['fullAutoConfig', 'pendingAutoAiPdf']);
    const cfg = stored.fullAutoConfig || {};
    const targetUrl = request.aiUrl || cfg.aiUrl;
    const detected = detectAiPlatformFromUrl(targetUrl);

    if (!detected) {
        return {
            ok: false,
            error: 'URL AI belum dikonfigurasi. Buka Pengaturan Full Auto dan isi link Gemini, Claude, atau ChatGPT.'
        };
    }

    activeAutomation = { aborted: false, aiTabId: null, quizTabId, mode: 'solve' };

    let aiTab = null;
    try {
        notifyQuizTab(quizTabId, {
            action: 'AUTO_AI_STATUS_UPDATE',
            statusText: `Membuka ${detected.name}...`,
            percent: 20
        });

        aiTab = await chrome.tabs.create({ url: detected.normalizedUrl, active: true });
        activeAutomation.aiTabId = aiTab.id;

        // Simpan state job ke storage agar tetap utuh walau Service Worker MV3 restart
        await chrome.storage.local.set({
            activeAutoAiJob: {
                aiTabId: aiTab.id,
                quizTabId,
                platformId: detected.id,
                platformName: detected.name,
                startedAt: Date.now()
            }
        });

        await waitForTabComplete(aiTab.id, 25000);
        await delay(1500);

        if (activeAutomation.aborted) {
            await safeCloseTab(aiTab.id);
            await chrome.storage.local.remove(['activeAutoAiJob']);
            return { ok: false, error: 'Dibatalkan oleh Emergency Stop.' };
        }

        notifyQuizTab(quizTabId, {
            action: 'AUTO_AI_STATUS_UPDATE',
            statusText: `Mengirim soal ke ${detected.name}${cfg.selectedModel ? ' (' + cfg.selectedModel + ')' : ''}...`,
            percent: 45
        });

        // Fire-and-forget: ai-bridge.js langsung balas { ok: true, started: true }
        // lalu kirim AI_BRIDGE_HEARTBEAT & AI_BRIDGE_RESULT saat selesai
        const startRes = await ensureAiBridgeAndSend(aiTab.id, {
            action: 'AI_BRIDGE_RUN_PROMPT',
            platform: detected.id,
            promptText: request.promptText || '',
            pdfBase64: request.pdfBase64 || stored.pendingAutoAiPdf || null,
            pdfFileName: request.pdfFileName || 'Soal_Quiz_LMS.pdf',
            selectedModel: cfg.selectedModel || '',
            selectedEffort: cfg.selectedEffort || ''
        });

        if (stored.pendingAutoAiPdf) {
            chrome.storage.local.remove(['pendingAutoAiPdf']);
        }

        if (!startRes || !startRes.ok) {
            await safeCloseTab(aiTab.id);
            await chrome.storage.local.remove(['activeAutoAiJob']);
            if (quizTabId) await safeFocusTab(quizTabId);
            const errMsg = (startRes && startRes.error) || 'Gagal memulai eksekusi di tab AI.';
            notifyQuizTab(quizTabId, { action: 'AUTO_AI_FAILED', error: errMsg });
            return { ok: false, error: errMsg };
        }

        return { ok: true, started: true };
    } catch (err) {
        if (aiTab && aiTab.id) await safeCloseTab(aiTab.id);
        await chrome.storage.local.remove(['activeAutoAiJob']);
        if (quizTabId) await safeFocusTab(quizTabId);
        const errMsg = err?.message || 'Terjadi kesalahan pada proses Auto-AI.';
        notifyQuizTab(quizTabId, { action: 'AUTO_AI_FAILED', error: errMsg });
        return { ok: false, error: errMsg };
    }
}

async function handleAiBridgeResult(request, sender) {
    const stored = await chrome.storage.local.get(['activeAutoAiJob']);
    const job = stored.activeAutoAiJob || {};
    const aiTabId = sender?.tab?.id || job.aiTabId || activeAutomation.aiTabId;
    const quizTabId = job.quizTabId || activeAutomation.quizTabId;
    const platformName = job.platformName || 'AI';

    await chrome.storage.local.remove(['activeAutoAiJob']);
    activeAutomation.mode = null;
    activeAutomation.aiTabId = null;

    if (activeAutomation.aborted) {
        await safeCloseTab(aiTabId);
        return { ok: false };
    }

    if (!request.ok) {
        if (request.blocked) {
            // Biarkan tab AI tetap terbuka agar user dapat login / selesaikan verifikasi keamanan
            notifyQuizTab(quizTabId, {
                action: 'AUTO_AI_FAILED',
                blocked: true,
                error: request.error || 'Tab AI memerlukan login atau verifikasi manual.'
            });
            return { ok: false };
        }
        await safeCloseTab(aiTabId);
        if (quizTabId) await safeFocusTab(quizTabId);
        notifyQuizTab(quizTabId, {
            action: 'AUTO_AI_FAILED',
            error: request.error || 'Gagal mendapatkan jawaban dari AI.'
        });
        return { ok: false };
    }

    const aiAnswerText = (request.answerText || '').trim();
    if (!aiAnswerText) {
        await safeCloseTab(aiTabId);
        if (quizTabId) await safeFocusTab(quizTabId);
        notifyQuizTab(quizTabId, {
            action: 'AUTO_AI_FAILED',
            error: 'Respons AI kosong. Coba jalankan ulang atau paste manual.'
        });
        return { ok: false };
    }

    // Sukses: simpan jawaban, tutup tab AI, fokus balik ke tab kuis, kirim jawaban ke Tahap 2B
    await chrome.storage.local.set({ savedAnswers: aiAnswerText });
    await safeCloseTab(aiTabId);

    if (quizTabId) {
        await safeFocusTab(quizTabId);
        await delay(250);
        notifyQuizTab(quizTabId, {
            action: 'AUTO_AI_ANSWERS_READY',
            answersText: aiAnswerText,
            platformName,
            modelUsed: request.modelUsed || ''
        });
    }
    return { ok: true };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || !request.action) return false;

    if (request.action === 'SURVEY_AI_CAPABILITIES') {
        handleSurveyAiCapabilities(request, sender).then(sendResponse);
        return true;
    }

    if (request.action === 'RUN_AUTO_AI_SOLVE') {
        handleRunAutoAiSolve(request, sender).then(sendResponse);
        return true;
    }

    if (request.action === 'AI_BRIDGE_HEARTBEAT') {
        // Menjaga Service Worker MV3 tetap aktif selama AI sedang berpikir/mengetik
        chrome.storage.local.get(['activeAutoAiJob'], (d) => {
            const quizTabId = d.activeAutoAiJob?.quizTabId || activeAutomation.quizTabId;
            if (quizTabId && request.statusText) {
                notifyQuizTab(quizTabId, {
                    action: 'AUTO_AI_STATUS_UPDATE',
                    statusText: request.statusText,
                    percent: request.percent || 65
                });
            }
        });
        sendResponse({ ok: true });
        return false;
    }

    if (request.action === 'AI_BRIDGE_RESULT') {
        handleAiBridgeResult(request, sender).then(sendResponse);
        return true;
    }

    if (request.action === 'EMERGENCY_STOP_ALL') {
        activeAutomation.aborted = true;
        chrome.storage.local.get(['activeAutoAiJob'], (d) => {
            const targetAiTab = d.activeAutoAiJob?.aiTabId || activeAutomation.aiTabId;
            if (targetAiTab) {
                chrome.tabs.sendMessage(targetAiTab, { action: 'AI_BRIDGE_ABORT' }).catch(() => {});
                safeCloseTab(targetAiTab);
            }
            activeAutomation.aiTabId = null;
            activeAutomation.mode = null;
            chrome.storage.local.remove(['activeAutoAiJob', 'autoFinishPending', 'autoReviewCheckPending', 'pendingAutoAiPdf']);
        });
        sendResponse({ ok: true });
        return false;
    }

    return false;
});
