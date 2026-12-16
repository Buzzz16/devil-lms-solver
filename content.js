// ========================================================
// LMS AUTO SOLVER - CONTENT SCRIPT & IN-PAGE ANIMATION ENGINE
// Telkom University Moodle REMUI Compatible
// ========================================================

// ========================================================
// 1. TIMER & OPERATION ABORT CONTROLLER
// ========================================================
window.__activeOperationTimers = window.__activeOperationTimers || [];
window.__currentActiveNextBtn = window.__currentActiveNextBtn || null;

function registerTimer(fn, delay) {
    let id = setTimeout(() => {
        window.__activeOperationTimers = window.__activeOperationTimers.filter(t => t !== id);
        fn();
    }, delay);
    window.__activeOperationTimers.push(id);
    return id;
}

function clearAllOperationTimers() {
    window.__activeOperationTimers.forEach(id => clearTimeout(id));
    window.__activeOperationTimers = [];
}

// Helper: Deteksi tombol Next page bawah form kuis (kompatibel Moodle EN & ID, hindari Finish/Selesai & sidebar)
function findNextPageButton() {
    const scope = document.querySelector('form#responseform') || document;
    const candidates = Array.from(scope.querySelectorAll('input[name="next"], button[name="next"], .mod_quiz-next-nav'));
    for (const btn of candidates) {
        if (btn.closest('#mod_quiz_navblock, .qn_buttons, [data-region="blocks-column"]')) continue;
        const label = ((btn.value || '') + ' ' + (btn.innerText || '')).trim().toLowerCase();
        if (label.includes('finish') || label.includes('selesai') || label.includes('kirim') || label.includes('submit') || label.includes('review')) {
            continue;
        }
        return btn;
    }
    return null;
}

// Helper: Deteksi tombol Finish attempt / Selesai HANYA pada navigasi bawah form kuis (bukan sidebar .qnbutton)
function findFinishAttemptButton() {
    const scope = document.querySelector('form#responseform') || document;
    const candidates = Array.from(scope.querySelectorAll('input[name="next"], button[name="next"], .mod_quiz-next-nav'));
    for (const btn of candidates) {
        if (btn.closest('#mod_quiz_navblock, .qn_buttons, [data-region="blocks-column"]')) continue;
        const label = ((btn.value || '') + ' ' + (btn.innerText || '')).trim().toLowerCase();
        if (label.includes('review')) continue;
        if (label.includes('finish') || label.includes('selesai') || label.includes('kirim') || label.includes('submit')) {
            return btn;
        }
    }
    return null;
}

// Master Abort / Batalkan Operasi Function
function abortCurrentOperation() {
    // 1. Hentikan semua timer aktif (soal & next page)
    clearAllOperationTimers();

    // 2. Bersihkan highlight pratinjau sementara & warna navigasi jika ada
    if (typeof clearVerificationPreviewHighlights === 'function') {
        clearVerificationPreviewHighlights();
    }
    if (typeof clearQuizNavColors === 'function') {
        clearQuizNavColors();
    }

    // 3. Bersihkan flags di storage agar tidak lanjut setelah reload/pindah halaman
    chrome.storage.local.set({ isAutoScraping: false, isAutoFilling: false });
    chrome.storage.local.remove(['savedAnswers', 'isAutoScraping', 'isAutoFilling', 'scrapedQuestions', 'scrapedQuestionsData', 'consumedEntryIndexes', 'injectAuditLog', 'injectSessionStats', 'verificationDecisions', 'autoFinishPending', 'autoReviewCheckPending', 'pendingAutoAiPdf']);
    try { chrome.runtime.sendMessage({ action: 'EMERGENCY_STOP_ALL' }).catch(() => {}); } catch (e) {}

    // 4. Bersihkan efek visual pada tombol Next jika sedang countdown
    if (window.__currentActiveNextBtn) {
        window.__currentActiveNextBtn.classList.remove('lms-solver-btn-next-active', 'lms-solver-btn-pressed');
        window.__currentActiveNextBtn = null;
    }
    document.querySelectorAll('.lms-solver-btn-next-active, .lms-solver-btn-pressed, .lms-solver-finish-highlight').forEach(btn => {
        btn.classList.remove('lms-solver-btn-next-active', 'lms-solver-btn-pressed', 'lms-solver-finish-highlight');
    });
    document.querySelectorAll('.lms-solver-next-countdown').forEach(el => el.remove());

    // 5. Update HUD di halaman LMS bahwa proses dibatalkan
    showLmsHud("OPERASI DIBATALKAN", "Proses telah dihentikan oleh pengguna.", 0, "BATAL");
    setLmsHudExtraActions(null);
    removeLmsHud(3500);

    return { success: true, message: "Operasi berhasil dibatalkan" };
}


// ========================================================
// 2. IN-PAGE NEO-BRUTALIST STYLES & VISUAL FX
// ========================================================
function ensureInjectedStyles() {
    if (!document.getElementById('lms-solver-google-fonts') && document.head) {
        const fontPre1 = document.createElement('link');
        fontPre1.rel = 'preconnect';
        fontPre1.href = 'https://fonts.googleapis.com';
        const fontPre2 = document.createElement('link');
        fontPre2.rel = 'preconnect';
        fontPre2.href = 'https://fonts.gstatic.com';
        fontPre2.crossOrigin = 'anonymous';
        const fontLink = document.createElement('link');
        fontLink.id = 'lms-solver-google-fonts';
        fontLink.rel = 'stylesheet';
        fontLink.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800;900&family=JetBrains+Mono:wght@600;700&display=swap';
        document.head.appendChild(fontPre1);
        document.head.appendChild(fontPre2);
        document.head.appendChild(fontLink);
    }

    if (document.getElementById('lms-solver-injected-styles')) return;

    const style = document.createElement('style');
    style.id = 'lms-solver-injected-styles';
    style.textContent = `
        /* --- IN-PAGE LMS AUTO-SOLVER ANIMATIONS --- */
        @keyframes lmsSolverPulse {
            0%, 100% { transform: scale(1); box-shadow: 4px 4px 0px #000; }
            50% { transform: scale(1.02); box-shadow: 6px 6px 0px #000; }
        }

        @keyframes lmsSolverRipple {
            0% { transform: scale(0.2); opacity: 0.9; }
            100% { transform: scale(3.5); opacity: 0; }
        }

        @keyframes lmsSolverBadgePop {
            0% { transform: scale(0.4) translateY(8px); opacity: 0; }
            70% { transform: scale(1.15) translateY(-2px); opacity: 1; }
            100% { transform: scale(1) translateY(0); opacity: 1; }
        }

        @keyframes lmsSolverScanner {
            0% { border-color: #000; box-shadow: 2px 2px 0px #000; }
            50% { border-color: #22C55E; box-shadow: 0 0 16px rgba(34, 197, 94, 0.6), 4px 4px 0px #000; }
            100% { border-color: #000; box-shadow: 2px 2px 0px #000; }
        }

        @keyframes lmsSolverCountdownPulse {
            0%, 100% { transform: translateX(-50%) scale(1); }
            50% { transform: translateX(-50%) scale(1.08); }
        }

        /* Highlighted Option when Auto-Selected */
        .lms-solver-highlight-selected {
            background-color: #DCFCE7 !important; /* Soft Lime/Emerald */
            border: 2.5px solid #000000 !important;
            border-radius: 8px !important;
            box-shadow: 4px 4px 0px #000000 !important;
            transform: translate(-2px, -2px) scale(1.01) !important;
            transition: all 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
            position: relative !important;
            z-index: 5 !important;
        }

        /* Auto-Filled Badge Tag */
        .lms-solver-auto-badge {
            display: inline-flex !important;
            align-items: center !important;
            gap: 4px !important;
            background: #22C55E !important;
            color: #000000 !important;
            font-size: 10px !important;
            font-weight: 900 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
            padding: 3px 8px !important;
            border: 1.5px solid #000000 !important;
            border-radius: 6px !important;
            box-shadow: 2px 2px 0px #000000 !important;
            margin-left: 8px !important;
            animation: lmsSolverBadgePop 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards !important;
            vertical-align: middle !important;
            z-index: 10 !important;
        }

        /* Review Needed (Score < 75%) Option Highlight */
        .lms-solver-highlight-review {
            background-color: #FEF3C7 !important; /* Soft Amber */
            border: 2.5px solid #000000 !important;
            border-radius: 8px !important;
            box-shadow: 4px 4px 0px #000000 !important;
            transform: translate(-2px, -2px) scale(1.01) !important;
            transition: all 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
            position: relative !important;
            z-index: 5 !important;
        }

        /* Review Badge Tag */
        .lms-solver-review-badge {
            display: inline-flex !important;
            align-items: center !important;
            gap: 4px !important;
            background: #FFDE59 !important;
            color: #000000 !important;
            font-size: 10px !important;
            font-weight: 900 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
            padding: 3px 8px !important;
            border: 1.5px solid #000000 !important;
            border-radius: 6px !important;
            box-shadow: 2px 2px 0px #000000 !important;
            margin-left: 8px !important;
            animation: lmsSolverBadgePop 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards !important;
            vertical-align: middle !important;
            z-index: 10 !important;
        }

        /* Click Ripple Shockwave on LMS Page */
        .lms-solver-click-ripple {
            position: absolute !important;
            width: 32px !important;
            height: 32px !important;
            border-radius: 50% !important;
            background: rgba(34, 197, 94, 0.45) !important;
            border: 2px solid #000000 !important;
            pointer-events: none !important;
            z-index: 999999 !important;
            transform-origin: center center !important;
            animation: lmsSolverRipple 0.5s ease-out forwards !important;
        }

        /* Next Button Highlight */
        .lms-solver-btn-next-active {
            background-color: #FFDE59 !important;
            color: #000000 !important;
            border: 3px solid #000000 !important;
            border-radius: 10px !important;
            box-shadow: 6px 6px 0px #000000, 0 0 20px rgba(255, 222, 89, 0.85) !important;
            transform: translate(-3px, -3px) scale(1.05) !important;
            transition: all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
            cursor: pointer !important;
            position: relative !important;
            font-weight: 900 !important;
            outline: none !important;
        }

        .lms-solver-btn-pressed {
            transform: translate(3px, 3px) scale(0.96) !important;
            box-shadow: 1px 1px 0px #000000 !important;
            transition: all 0.08s ease !important;
        }

        /* Next Button Floating Tag Countdown */
        .lms-solver-next-countdown {
            position: absolute !important;
            bottom: calc(100% + 10px) !important;
            left: 50% !important;
            transform: translateX(-50%) !important;
            background: #000000 !important;
            color: #FFDE59 !important;
            font-size: 11px !important;
            font-weight: 900 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
            padding: 5px 12px !important;
            border: 2px solid #FFDE59 !important;
            border-radius: 20px !important;
            box-shadow: 3px 3px 0px rgba(0,0,0,0.4) !important;
            white-space: nowrap !important;
            pointer-events: none !important;
            animation: lmsSolverBadgePop 0.25s ease-out forwards, lmsSolverCountdownPulse 1s infinite alternate !important;
            z-index: 999999 !important;
        }

        /* Floating HUD Widget on LMS Webpage */
        #lms-solver-hud {
            position: fixed !important;
            top: 20px !important;
            right: 20px !important;
            width: 310px !important;
            background: #FAF7F2 !important;
            border: 2.5px solid #000000 !important;
            border-radius: 14px !important;
            box-shadow: 5px 5px 0px #000000 !important;
            padding: 12px 14px !important;
            z-index: 9999999 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
            color: #111111 !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
            animation: lmsSolverBadgePop 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards !important;
            pointer-events: auto !important;
            user-select: none !important;
        }

        #lms-solver-hud .hud-header {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            font-size: 11px !important;
            font-weight: 900 !important;
            border-bottom: 2px solid #000000 !important;
            padding-bottom: 6px !important;
            letter-spacing: -0.2px !important;
        }

        #lms-solver-hud .hud-actions {
            display: flex !important;
            align-items: center !important;
            gap: 5px !important;
        }

        #lms-solver-hud .hud-badge {
            background: #FFDE59 !important;
            color: #000000 !important;
            border: 1.5px solid #000000 !important;
            padding: 2px 7px !important;
            border-radius: 6px !important;
            font-size: 9.5px !important;
            font-weight: 900 !important;
            box-shadow: 1px 1px 0px #000 !important;
        }

        #lms-solver-hud .hud-badge.batal {
            background: #FF4757 !important;
            color: #FFFFFF !important;
        }

        #lms-solver-hud .hud-cancel-btn {
            background: #FF4757 !important;
            color: #FFFFFF !important;
            border: 1.5px solid #000000 !important;
            border-radius: 6px !important;
            font-size: 9px !important;
            font-weight: 900 !important;
            padding: 2px 7px !important;
            cursor: pointer !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 4px !important;
            transition: all 0.1s ease !important;
        }

        #lms-solver-hud .hud-cancel-btn:hover {
            transform: translate(-1px, -1px) !important;
            box-shadow: 2.5px 2.5px 0px #000 !important;
        }

        #lms-solver-hud .hud-cancel-btn:active {
            transform: translate(1px, 1px) !important;
            box-shadow: 0px 0px 0px #000 !important;
        }

        #lms-solver-hud .hud-message {
            font-size: 11.5px !important;
            font-weight: 700 !important;
            line-height: 1.4 !important;
            color: #111827 !important;
        }

        #lms-solver-hud .hud-progress-bar {
            width: 100% !important;
            height: 7px !important;
            background: #E5E7EB !important;
            border: 1.5px solid #000000 !important;
            border-radius: 4px !important;
            overflow: hidden !important;
            margin-top: 2px !important;
        }

        #lms-solver-hud .hud-progress-fill {
            height: 100% !important;
            background: #22C55E !important;
            width: 0% !important;
            transition: width 0.3s ease !important;
        }

        /* --- IN-PAGE TUCKII NEO-BRUTALISM OVERLAY & POPUP SYSTEM --- */
        #lms-solver-hud,
        #lms-solver-hud *,
        #lms-solver-modal-overlay,
        #lms-solver-modal-overlay *,
        #lms-solver-floating-pill,
        #lms-solver-floating-pill *,
        #lms-solver-floating-menu,
        #lms-solver-floating-menu *,
        #lms-inpage-toast,
        #lms-inpage-toast * {
            box-sizing: border-box !important;
            font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
        }

        #lms-solver-modal-overlay .lms-mono,
        #lms-solver-modal-overlay .lms-neo-textarea,
        #lms-solver-modal-overlay .lms-preview-content,
        #lms-solver-modal-overlay .lms-report-pre,
        #lms-solver-modal-overlay .lms-verif-score,
        #lms-solver-modal-overlay .lms-kpi-ratio,
        #lms-solver-modal-overlay .lms-stat-num,
        #lms-solver-modal-overlay .lms-tech-val,
        #lms-solver-modal-overlay .lms-skip-chip,
        #lms-solver-modal-overlay code {
            font-family: 'JetBrains Mono', Consolas, Monaco, monospace !important;
        }

        .lms-neo-svg {
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            flex-shrink: 0 !important;
            vertical-align: middle !important;
        }

        #lms-solver-modal-overlay {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            background: rgba(0, 0, 0, 0.62) !important;
            backdrop-filter: blur(4px) !important;
            z-index: 99999999 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            padding: 16px !important;
            animation: lmsSolverFadeIn 0.18s ease-out forwards !important;
        }

        @keyframes lmsSolverFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }

        @keyframes lmsSolverModalPop {
            0% { transform: scale(0.92) translateY(10px); opacity: 0; }
            75% { transform: scale(1.015) translateY(-2px); opacity: 1; }
            100% { transform: scale(1) translateY(0); opacity: 1; }
        }

        /* Custom Neo-Brutalist Scrollbar inside Modal */
        .lms-modal-body::-webkit-scrollbar,
        .lms-preview-content::-webkit-scrollbar,
        .lms-report-pre::-webkit-scrollbar,
        .lms-detail-scroll::-webkit-scrollbar {
            width: 7px !important;
        }
        .lms-modal-body::-webkit-scrollbar-track,
        .lms-preview-content::-webkit-scrollbar-track,
        .lms-report-pre::-webkit-scrollbar-track,
        .lms-detail-scroll::-webkit-scrollbar-track {
            background: #FAF7F2 !important;
            border-left: 2px solid #000000 !important;
        }
        .lms-modal-body::-webkit-scrollbar-thumb,
        .lms-preview-content::-webkit-scrollbar-thumb,
        .lms-report-pre::-webkit-scrollbar-thumb,
        .lms-detail-scroll::-webkit-scrollbar-thumb {
            background: #FFDE59 !important;
            border: 2px solid #000000 !important;
            border-radius: 4px !important;
        }

        .lms-neo-modal {
            background: #FAF7F2 !important;
            border: 2.5px solid #000000 !important;
            border-radius: 14px !important;
            box-shadow: 6px 6px 0px #000000 !important;
            width: 100% !important;
            max-width: 440px !important;
            max-height: 88vh !important;
            display: flex !important;
            flex-direction: column !important;
            color: #111827 !important;
            overflow: hidden !important;
            animation: lmsSolverModalPop 0.24s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards !important;
            position: relative !important;
        }

        /* Top Hero Bar (matches popup.html) */
        .lms-modal-topbar {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            padding: 12px 14px 10px 14px !important;
            background: #FAF7F2 !important;
            border-bottom: 2.5px solid #000000 !important;
        }

        .lms-hero-brand {
            display: flex !important;
            align-items: center !important;
            gap: 10px !important;
        }

        .lms-hero-logo-box {
            width: 38px !important;
            height: 38px !important;
            background: #FFDE59 !important;
            border: 2.5px solid #000000 !important;
            border-radius: 10px !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            flex-shrink: 0 !important;
        }

        .lms-hero-title-wrap {
            display: flex !important;
            flex-direction: column !important;
            gap: 2px !important;
        }

        .lms-hero-title {
            font-size: 17px !important;
            font-weight: 900 !important;
            line-height: 1.05 !important;
            letter-spacing: -0.5px !important;
            color: #000000 !important;
            margin: 0 !important;
        }

        .lms-hero-sub {
            display: inline-flex !important;
            align-items: center !important;
            gap: 5px !important;
            font-size: 10px !important;
            font-weight: 800 !important;
            color: #374151 !important;
        }

        .lms-status-dot {
            width: 8px !important;
            height: 8px !important;
            border-radius: 50% !important;
            border: 1.5px solid #000000 !important;
            background: #4ADE80 !important;
            display: inline-block !important;
        }
        .lms-status-dot.pink { background: #FF6B8B !important; }
        .lms-status-dot.yellow { background: #FFDE59 !important; }

        .lms-icon-btn {
            width: 34px !important;
            height: 34px !important;
            background: #FFFFFF !important;
            border: 2.5px solid #000000 !important;
            border-radius: 10px !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            cursor: pointer !important;
            color: #000000 !important;
            padding: 0 !important;
            transition: all 0.12s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
        }
        .lms-icon-btn:hover {
            background: #FF4757 !important;
            color: #FFFFFF !important;
            transform: translate(-1.5px, -1.5px) !important;
            box-shadow: 4px 4px 0px #000000 !important;
        }
        .lms-icon-btn:active {
            transform: translate(2px, 2px) !important;
            box-shadow: 1px 1px 0px #000000 !important;
        }

        /* 3-Feature Mode Switcher Bar (Tuckii Tabs) */
        .lms-mode-nav {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr) !important;
            gap: 6px !important;
            padding: 8px 14px !important;
            background: #FFFFFF !important;
            border-bottom: 2.5px solid #000000 !important;
        }

        .lms-mode-tab {
            padding: 6px 6px !important;
            border: 2px solid #000000 !important;
            border-radius: 8px !important;
            background: #FAF7F2 !important;
            color: #111827 !important;
            font-size: 10px !important;
            font-weight: 900 !important;
            letter-spacing: 0.2px !important;
            cursor: pointer !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 5px !important;
            box-shadow: 2px 2px 0px #000000 !important;
            transition: all 0.12s ease !important;
            white-space: nowrap !important;
        }
        .lms-mode-tab:hover {
            transform: translate(-1px, -1px) !important;
            box-shadow: 3px 3px 0px #000000 !important;
        }
        .lms-mode-tab.active-attempt { background: #4ADE80 !important; color: #000000 !important; }
        .lms-mode-tab.active-inject { background: #818CF8 !important; color: #000000 !important; }
        .lms-mode-tab.active-review { background: #FF6B8B !important; color: #000000 !important; }

        .lms-modal-body {
            padding: 22px 14px 14px 14px !important;
            overflow-y: auto !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 12px !important;
        }

        /* Tuckii Folder Card (1:1 match with popup.html) */
        .lms-folder-card {
            position: relative !important;
            margin-top: 6px !important;
        }

        .lms-folder-tab {
            position: absolute !important;
            top: -15px !important;
            left: 10px !important;
            height: 18px !important;
            padding: 0 10px !important;
            border: 2.5px solid #000000 !important;
            border-bottom: none !important;
            border-radius: 7px 7px 0 0 !important;
            font-size: 9px !important;
            font-weight: 900 !important;
            text-transform: uppercase !important;
            letter-spacing: 0.5px !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 4px !important;
            z-index: 1 !important;
            color: #000000 !important;
        }
        .lms-folder-card.card-attempt .lms-folder-tab { background: #4ADE80 !important; }
        .lms-folder-card.card-inject .lms-folder-tab { background: #818CF8 !important; }
        .lms-folder-card.card-review .lms-folder-tab { background: #FF6B8B !important; }

        .lms-folder-card-body {
            position: relative !important;
            background: #FFFFFF !important;
            border: 2.5px solid #000000 !important;
            border-radius: 12px !important;
            box-shadow: 4px 4px 0px #000000 !important;
            padding: 13px !important;
            z-index: 2 !important;
        }

        .lms-card-header-row {
            display: flex !important;
            justify-content: space-between !important;
            align-items: flex-start !important;
            margin-bottom: 8px !important;
        }

        .lms-card-icon-box {
            width: 38px !important;
            height: 38px !important;
            border: 2.5px solid #000000 !important;
            border-radius: 9px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            color: #000000 !important;
        }
        .card-attempt .lms-card-icon-box { background: #4ADE80 !important; }
        .card-inject .lms-card-icon-box { background: #818CF8 !important; }
        .card-review .lms-card-icon-box { background: #FF6B8B !important; }

        .lms-card-meta-pill {
            display: inline-flex !important;
            align-items: center !important;
            gap: 5px !important;
            font-size: 10.5px !important;
            font-weight: 800 !important;
            color: #374151 !important;
        }

        .lms-badge-pill {
            background: #FFDE59 !important;
            color: #000000 !important;
            border: 1.5px solid #000000 !important;
            padding: 1.5px 6px !important;
            border-radius: 5px !important;
            font-size: 9px !important;
            font-weight: 900 !important;
            letter-spacing: 0.4px !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
        }
        .lms-badge-pill.pink { background: #FF6B8B !important; }
        .lms-badge-pill.green { background: #4ADE80 !important; }

        .lms-card-title {
            font-size: 15px !important;
            font-weight: 900 !important;
            letter-spacing: -0.3px !important;
            margin: 0 0 3px 0 !important;
            color: #000000 !important;
        }

        .lms-card-desc {
            font-size: 11px !important;
            font-weight: 600 !important;
            color: #4B5563 !important;
            line-height: 1.4 !important;
            margin: 0 0 10px 0 !important;
        }

        /* Scrape Status Alert (matches .scrape-image-alert in popup.html) */
        .lms-scrape-alert {
            display: flex !important;
            align-items: center !important;
            gap: 8px !important;
            background: #FFF0A8 !important;
            border: 2px solid #000000 !important;
            border-radius: 8px !important;
            padding: 8px 10px !important;
            margin-bottom: 10px !important;
            font-size: 11px !important;
            font-weight: 800 !important;
            line-height: 1.35 !important;
            box-shadow: 2px 2px 0px #000000 !important;
            color: #000000 !important;
        }
        .lms-scrape-alert.green {
            background: #BBF7D0 !important;
        }
        .lms-scrape-alert.pink {
            background: #FECDD3 !important;
        }

        /* Neo-Brutalist Buttons (matches .neo-btn in popup.html) */
        .lms-neo-btn {
            width: 100% !important;
            padding: 10px 12px !important;
            border: 2.5px solid #000000 !important;
            border-radius: 9px !important;
            box-shadow: 4px 4px 0px #000000 !important;
            font-size: 12px !important;
            font-weight: 900 !important;
            letter-spacing: -0.2px !important;
            cursor: pointer !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 7px !important;
            transition: all 0.12s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
            text-decoration: none !important;
            user-select: none !important;
            color: #000000 !important;
            background: #FFFFFF !important;
        }
        .lms-neo-btn:hover:not(:disabled) {
            transform: translate(-1.5px, -1.5px) !important;
            box-shadow: 5px 5px 0px #000000 !important;
        }
        .lms-neo-btn:active:not(:disabled) {
            transform: translate(2px, 2px) !important;
            box-shadow: 1px 1px 0px #000000 !important;
        }
        .lms-neo-btn:disabled {
            opacity: 0.65 !important;
            cursor: not-allowed !important;
        }
        .lms-neo-btn.btn-green { background: #4ADE80 !important; color: #000000 !important; }
        .lms-neo-btn.btn-yellow { background: #FFDE59 !important; color: #000000 !important; }
        .lms-neo-btn.btn-purple { background: #818CF8 !important; color: #000000 !important; }
        .lms-neo-btn.btn-pink { background: #FF6B8B !important; color: #000000 !important; }
        .lms-neo-btn.btn-white { background: #FFFFFF !important; color: #000000 !important; }

        .lms-btn-group-row {
            display: flex !important;
            gap: 8px !important;
            width: 100% !important;
            margin-top: 8px !important;
        }
        .lms-btn-group-row .lms-neo-btn {
            flex: 1 !important;
            padding: 9px 8px !important;
            font-size: 11.5px !important;
        }

        /* Quick Chips & Textarea (matches Card 2 in popup.html) */
        .lms-textarea-quick-bar {
            display: flex !important;
            flex-wrap: wrap !important;
            gap: 6px !important;
            margin-bottom: 8px !important;
        }

        .lms-quick-chip {
            padding: 4px 9px !important;
            border: 1.5px solid #000000 !important;
            border-radius: 6px !important;
            background: #FFFFFF !important;
            font-size: 10px !important;
            font-weight: 800 !important;
            cursor: pointer !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
            transition: all 0.1s ease !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 4px !important;
            color: #000000 !important;
        }
        .lms-quick-chip:hover {
            transform: translate(-1px, -1px) !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            background: #FFF0A8 !important;
        }
        .lms-quick-chip:active {
            transform: translate(1px, 1px) !important;
            box-shadow: 0px 0px 0px #000000 !important;
        }

        .lms-neo-textarea {
            width: 100% !important;
            height: 135px !important;
            background: #FFFDF9 !important;
            border: 2.5px solid #000000 !important;
            border-radius: 9px !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            padding: 9px 10px !important;
            font-size: 11px !important;
            font-weight: 600 !important;
            line-height: 1.45 !important;
            resize: vertical !important;
            outline: none !important;
            color: #111827 !important;
            margin-bottom: 8px !important;
        }
        .lms-neo-textarea:focus {
            box-shadow: 4px 4px 0px #000000 !important;
            background: #FFFFFF !important;
        }

        .lms-cheatsheet-box {
            background: #FFFBEB !important;
            border: 1.5px solid #000000 !important;
            border-radius: 8px !important;
            padding: 8px 10px !important;
            font-size: 10.5px !important;
            font-weight: 600 !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
            margin-bottom: 8px !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
        }
        .lms-cheatsheet-item {
            display: flex !important;
            flex-wrap: wrap !important;
            align-items: center !important;
            gap: 4px 6px !important;
            line-height: 1.4 !important;
            color: #111827 !important;
        }
        .lms-cheatsheet-item code {
            background: #FFFFFF !important;
            color: #111827 !important;
            border: 1px solid #000000 !important;
            border-radius: 5px !important;
            padding: 2px 6px !important;
            font-size: 10px !important;
            font-weight: 700 !important;
            display: inline-block !important;
            max-width: 100% !important;
            white-space: normal !important;
            word-break: break-word !important;
            overflow-wrap: anywhere !important;
        }

        /* Preview Snippet & Report Pre Box */
        .lms-preview-box {
            background: #FFFDF9 !important;
            border: 2px solid #000000 !important;
            border-radius: 8px !important;
            padding: 8px 10px !important;
            margin-top: 10px !important;
            box-shadow: 2px 2px 0px #000000 !important;
        }
        .lms-preview-header {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            font-size: 10px !important;
            font-weight: 800 !important;
            color: #4B5563 !important;
            margin-bottom: 4px !important;
        }
        .lms-preview-content {
            font-size: 10px !important;
            font-weight: 600 !important;
            color: #374151 !important;
            max-height: 64px !important;
            overflow-y: auto !important;
            margin: 0 !important;
            white-space: pre-wrap !important;
            word-break: break-word !important;
        }

        /* Review Results Box (matches #reviewResultContainer in popup.html) */
        .lms-review-box {
            margin-top: 10px !important;
            background: #FFFBEB !important;
            border: 2.5px solid #000000 !important;
            border-radius: 10px !important;
            padding: 10px !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
        }

        .lms-stats-grid {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr) !important;
            gap: 6px !important;
            margin-bottom: 10px !important;
        }

        .lms-stat-item {
            background: #FFFFFF !important;
            border: 1.5px solid #000000 !important;
            border-radius: 7px !important;
            padding: 6px 4px !important;
            text-align: center !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
        }
        .lms-stat-item.grade-stat { background: #FFDE59 !important; }

        .lms-stat-label {
            font-size: 8.5px !important;
            font-weight: 800 !important;
            color: #6B7280 !important;
            text-transform: uppercase !important;
        }

        .lms-stat-value {
            font-size: 13px !important;
            font-weight: 900 !important;
            color: #000000 !important;
        }

        .lms-action-row-mini {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            gap: 6px !important;
            margin-bottom: 6px !important;
        }

        .lms-btn-mini {
            padding: 7px 6px !important;
            font-size: 10.5px !important;
            font-weight: 800 !important;
            border: 1.5px solid #000000 !important;
            border-radius: 7px !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
            cursor: pointer !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 5px !important;
            transition: all 0.1s ease !important;
            color: #000000 !important;
            background: #FFFFFF !important;
        }
        .lms-btn-mini:hover:not(:disabled) {
            transform: translate(-1px, -1px) !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
        }
        .lms-btn-mini:active:not(:disabled) {
            transform: translate(1px, 1px) !important;
            box-shadow: 0.5px 0.5px 0px #000000 !important;
        }
        .lms-btn-mini.btn-yellow { background: #FFDE59 !important; }
        .lms-btn-mini.btn-green { background: #4ADE80 !important; }
        .lms-btn-mini.btn-purple { background: #818CF8 !important; }
        .lms-btn-mini.btn-pink { background: #FF6B8B !important; }
        .lms-btn-mini.btn-white { background: #FFFFFF !important; }

        .lms-report-pre {
            background: #FFFFFF !important;
            border: 2px solid #000000 !important;
            border-radius: 8px !important;
            padding: 10px !important;
            font-size: 10px !important;
            font-weight: 600 !important;
            color: #111827 !important;
            max-height: 210px !important;
            overflow-y: auto !important;
            white-space: pre-wrap !important;
            word-break: break-word !important;
            margin: 8px 0 !important;
            line-height: 1.45 !important;
            box-shadow: 2px 2px 0px #000000 !important;
        }

        .lms-detail-scroll {
            max-height: 210px !important;
            overflow-y: auto !important;
            margin-top: 8px !important;
            padding-right: 2px !important;
        }

        .lms-q-card {
            background: #FFFFFF !important;
            border: 1.5px solid #000000 !important;
            border-radius: 8px !important;
            padding: 8px !important;
            margin-bottom: 7px !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
        }
        .lms-q-card-head {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            font-weight: 800 !important;
            font-size: 10.5px !important;
            margin-bottom: 4px !important;
        }
        .lms-q-card-text {
            font-size: 10.5px !important;
            font-weight: 600 !important;
            color: #1F2937 !important;
            margin-bottom: 6px !important;
            line-height: 1.35 !important;
        }
        .lms-q-card-key {
            background: #BBF7D0 !important;
            border: 1px solid #000000 !important;
            border-radius: 5px !important;
            padding: 4px 7px !important;
            font-size: 10px !important;
            font-weight: 800 !important;
            color: #065F46 !important;
        }

        .lms-modal-footer {
            padding: 10px 14px !important;
            border-top: 2.5px solid #000000 !important;
            background: #FFFFFF !important;
            display: flex !important;
            gap: 8px !important;
            justify-content: space-between !important;
            align-items: center !important;
        }

        /* Floating Quick Launcher Pill (Tuckii Neo-Brutalist) */
        #lms-solver-floating-pill {
            position: fixed !important;
            bottom: 22px !important;
            right: 22px !important;
            background: #FFDE59 !important;
            border: 2.5px solid #000000 !important;
            border-radius: 12px !important;
            padding: 6px 10px 6px 7px !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 8px !important;
            box-shadow: 4px 4px 0px #000000 !important;
            cursor: pointer !important;
            z-index: 9999998 !important;
            font-size: 12px !important;
            font-weight: 900 !important;
            letter-spacing: -0.2px !important;
            color: #000000 !important;
            user-select: none !important;
            transition: all 0.14s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
        }
        #lms-solver-floating-pill:hover {
            transform: translate(-1.5px, -1.5px) !important;
            box-shadow: 5.5px 5.5px 0px #000000 !important;
        }
        #lms-solver-floating-pill:active {
            transform: translate(2px, 2px) !important;
            box-shadow: 1px 1px 0px #000000 !important;
        }
        .lms-pill-logo {
            width: 24px !important;
            height: 24px !important;
            background: #FFFFFF !important;
            border: 1.8px solid #000000 !important;
            border-radius: 7px !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
        }
        .lms-pill-badge {
            background: #000000 !important;
            color: #FFDE59 !important;
            border: 1.5px solid #000000 !important;
            font-size: 9.5px !important;
            font-weight: 900 !important;
            padding: 2px 7px !important;
            border-radius: 7px !important;
            letter-spacing: 0.3px !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 4px !important;
        }
        .lms-pill-badge.ready {
            background: #4ADE80 !important;
            color: #000000 !important;
        }

        #lms-solver-floating-menu {
            position: fixed !important;
            bottom: 68px !important;
            right: 22px !important;
            background: #FAF7F2 !important;
            border: 2.5px solid #000000 !important;
            border-radius: 12px !important;
            box-shadow: 5px 5px 0px #000000 !important;
            padding: 10px !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
            z-index: 9999998 !important;
            width: 248px !important;
            animation: lmsSolverModalPop 0.2s ease-out forwards !important;
        }
        .lms-fmenu-heading {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            font-size: 11px !important;
            font-weight: 900 !important;
            color: #000000 !important;
            padding: 0 2px 4px 2px !important;
            border-bottom: 2px solid #000000 !important;
            margin-bottom: 2px !important;
        }
        .lms-fmenu-badge {
            font-size: 8.5px !important;
            font-weight: 900 !important;
            background: #000000 !important;
            color: #FFFFFF !important;
            padding: 2px 6px !important;
            border-radius: 5px !important;
        }
        .lms-floating-menu-item {
            background: #FFFFFF !important;
            border: 2px solid #000000 !important;
            border-radius: 9px !important;
            padding: 7px 9px !important;
            font-size: 11.5px !important;
            font-weight: 800 !important;
            cursor: pointer !important;
            display: flex !important;
            align-items: center !important;
            gap: 8px !important;
            color: #000000 !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            transition: all 0.1s ease !important;
            text-align: left !important;
            width: 100% !important;
        }
        .lms-floating-menu-item:hover {
            background: #FFF0A8 !important;
            transform: translate(-1.5px, -1.5px) !important;
            box-shadow: 3.5px 3.5px 0px #000000 !important;
        }
        .lms-floating-menu-item:active {
            transform: translate(1.5px, 1.5px) !important;
            box-shadow: 1px 1px 0px #000000 !important;
        }
        .lms-fmenu-icon {
            width: 24px !important;
            height: 24px !important;
            border: 1.5px solid #000000 !important;
            border-radius: 6px !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            flex-shrink: 0 !important;
            color: #000000 !important;
        }
        .lms-fmenu-icon.green { background: #4ADE80 !important; }
        .lms-fmenu-icon.yellow { background: #FFDE59 !important; }
        .lms-fmenu-icon.purple { background: #818CF8 !important; }
        .lms-fmenu-icon.pink { background: #FF6B8B !important; }
        .lms-fmenu-icon.dark { background: #111111 !important; color: #FFDE59 !important; }

        /* Full Auto Settings & Retry Modal Styles */
        .lms-fa-section {
            background: #FFFFFF !important;
            border: 2px solid #000000 !important;
            border-radius: 10px !important;
            padding: 12px 14px !important;
            margin-bottom: 10px !important;
            box-shadow: 3px 3px 0px #000000 !important;
        }
        .lms-fa-toggle-row {
            display: flex !important;
            align-items: flex-start !important;
            gap: 10px !important;
            cursor: pointer !important;
        }
        .lms-fa-toggle-row input[type="checkbox"] {
            width: 18px !important;
            height: 18px !important;
            margin-top: 2px !important;
            accent-color: #111111 !important;
            cursor: pointer !important;
            flex-shrink: 0 !important;
        }
        .lms-fa-toggle-title {
            font-size: 13px !important;
            font-weight: 800 !important;
            color: #111111 !important;
            line-height: 1.3 !important;
        }
        .lms-fa-toggle-desc {
            font-size: 11px !important;
            color: #555555 !important;
            margin-top: 3px !important;
            line-height: 1.4 !important;
        }
        .lms-fa-ai-box {
            margin-top: 10px !important;
            padding-top: 10px !important;
            border-top: 1.5px dashed #CCCCCC !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 8px !important;
        }
        .lms-fa-url-row {
            display: flex !important;
            gap: 8px !important;
            align-items: stretch !important;
        }
        .lms-fa-input, .lms-fa-select {
            width: 100% !important;
            padding: 8px 10px !important;
            font-family: 'JetBrains Mono', monospace !important;
            font-size: 11.5px !important;
            border: 2px solid #000000 !important;
            border-radius: 8px !important;
            background: #FAF7F2 !important;
            color: #111111 !important;
            outline: none !important;
            box-sizing: border-box !important;
        }
        .lms-fa-input:focus, .lms-fa-select:focus {
            background: #FFFFFF !important;
            box-shadow: 2px 2px 0px #000000 !important;
        }
        .lms-fa-survey-btn {
            padding: 8px 12px !important;
            background: #FFDE59 !important;
            color: #111111 !important;
            border: 2px solid #000000 !important;
            border-radius: 8px !important;
            font-weight: 800 !important;
            font-size: 11.5px !important;
            font-family: 'Plus Jakarta Sans', sans-serif !important;
            cursor: pointer !important;
            white-space: nowrap !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 5px !important;
            box-shadow: 2px 2px 0px #000000 !important;
        }
        .lms-fa-survey-btn:disabled {
            opacity: 0.65 !important;
            cursor: wait !important;
        }
        .lms-fa-grid-2 {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            gap: 8px !important;
        }
        .lms-fa-field-label {
            font-size: 10.5px !important;
            font-weight: 800 !important;
            color: #333333 !important;
            margin-bottom: 4px !important;
            display: block !important;
            text-transform: uppercase !important;
            letter-spacing: 0.3px !important;
        }
        .lms-fa-status-line {
            font-size: 11px !important;
            font-family: 'JetBrains Mono', monospace !important;
            color: #333333 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 6px !important;
        }

        /* In-Page Toast Banner (matches #toastBanner in popup.html) */
        #lms-inpage-toast {
            position: fixed !important;
            top: 18px !important;
            left: 50% !important;
            transform: translateX(-50%) !important;
            background: #000000 !important;
            color: #FFFFFF !important;
            border: 2px solid #FFDE59 !important;
            border-radius: 20px !important;
            padding: 8px 15px !important;
            font-size: 11.5px !important;
            font-weight: 800 !important;
            box-shadow: 4px 4px 0px rgba(0, 0, 0, 0.45) !important;
            z-index: 999999999 !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 7px !important;
            pointer-events: none !important;
            animation: lmsSolverFadeIn 0.2s ease-out forwards !important;
        }

        /* --- DRY-RUN TEMPORARY PREVIEW HIGHLIGHTS ON LMS DOM --- */
        .lms-solver-preview-valid {
            outline: 2.5px dashed #16A34A !important;
            outline-offset: 2px !important;
            background-color: rgba(74, 222, 128, 0.14) !important;
            border-radius: 8px !important;
        }
        .lms-solver-preview-review {
            outline: 2.5px dashed #D97706 !important;
            outline-offset: 2px !important;
            background-color: rgba(255, 222, 89, 0.22) !important;
            border-radius: 8px !important;
        }
        .lms-solver-preview-focus {
            outline: 3px solid #818CF8 !important;
            outline-offset: 3px !important;
            box-shadow: 0 0 0 4px rgba(129, 140, 248, 0.35), 5px 5px 0px #000000 !important;
            transition: all 0.25s ease !important;
        }
        .lms-solver-finish-highlight {
            outline: 3px solid #000000 !important;
            outline-offset: 2px !important;
            box-shadow: 0 0 0 5px #4ADE80, 5px 5px 0px #000000 !important;
            animation: lmsSolverPulse 1.1s infinite ease-in-out !important;
        }

        /* --- HUD EXTRA ACTION ROW (PAUSE ON SKIPPED QUESTIONS) --- */
        .hud-extra-actions {
            display: flex !important;
            gap: 6px !important;
            margin-top: 8px !important;
        }
        .hud-action-btn {
            flex: 1 !important;
            padding: 5px 8px !important;
            border: 1.8px solid #000000 !important;
            border-radius: 6px !important;
            font-size: 10.5px !important;
            font-weight: 900 !important;
            cursor: pointer !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 4px !important;
            box-shadow: 2px 2px 0px #000000 !important;
            color: #000000 !important;
            background: #FFFFFF !important;
            transition: all 0.1s ease !important;
        }
        .hud-action-btn.yellow { background: #FFDE59 !important; }
        .hud-action-btn.green { background: #4ADE80 !important; }
        .hud-action-btn:hover {
            transform: translate(-1px, -1px) !important;
            box-shadow: 3px 3px 0px #000000 !important;
        }

        /* --- STEP 2B: VERIFICATION COMPACT GRID (2-5 KOLOM) & CLICK-TO-EDIT DRAWER --- */
        .lms-neo-modal.wide-modal {
            max-width: 500px !important;
        }
        .lms-neo-modal.cols-2 {
            max-width: min(94vw, 540px) !important;
        }
        .lms-neo-modal.cols-3 {
            max-width: min(94vw, 700px) !important;
        }
        .lms-neo-modal.cols-4 {
            max-width: min(94vw, 840px) !important;
        }
        .lms-neo-modal.cols-5 {
            max-width: min(95vw, 980px) !important;
        }
        .lms-badge-pill.purple { background: #C7D2FE !important; color: #000000 !important; }
        .lms-badge-pill.gray { background: #E5E7EB !important; color: #111827 !important; }

        .lms-verif-grid {
            display: grid !important;
            gap: 7px !important;
            max-height: 44vh !important;
            overflow-y: auto !important;
            padding: 2px 3px 4px 1px !important;
        }
        .lms-verif-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
        .lms-verif-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
        .lms-verif-grid.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
        .lms-verif-grid.cols-5 { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
        .lms-verif-grid::-webkit-scrollbar { width: 6px !important; }
        .lms-verif-grid::-webkit-scrollbar-track { background: #FAF7F2 !important; border-left: 1.5px solid #000000 !important; }
        .lms-verif-grid::-webkit-scrollbar-thumb { background: #FFDE59 !important; border: 1.5px solid #000000 !important; border-radius: 4px !important; }

        .lms-verif-card-mini {
            border: 2px solid #000000 !important;
            border-radius: 8px !important;
            padding: 7px 8px !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            display: flex !important;
            align-items: flex-start !important;
            gap: 6px !important;
            cursor: pointer !important;
            transition: transform 0.1s ease, box-shadow 0.1s ease !important;
            min-width: 0 !important;
            background: #FFFFFF !important;
            color: #000000 !important;
        }
        .lms-verif-card-mini:hover {
            transform: translate(-1px, -1px) !important;
            box-shadow: 3.5px 3.5px 0px #000000 !important;
        }
        .lms-verif-card-mini.status-valid {
            background: #BBF7D0 !important;
        }
        .lms-verif-card-mini.status-manual {
            background: #C7D2FE !important;
        }
        .lms-verif-card-mini.status-review {
            background: #FFDE59 !important;
        }
        .lms-verif-card-mini.status-failed {
            background: #FECDD3 !important;
        }
        .lms-verif-card-mini.is-selected {
            outline: 2.5px solid #000000 !important;
            outline-offset: 1px !important;
            box-shadow: 4px 4px 0px #000000 !important;
        }
        .lms-verif-mini-body {
            flex: 1 !important;
            min-width: 0 !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 2px !important;
        }
        .lms-verif-mini-top {
            display: flex !important;
            align-items: baseline !important;
            gap: 4px !important;
            font-size: 11px !important;
            font-weight: 900 !important;
            color: #000000 !important;
            line-height: 1.25 !important;
        }
        .lms-verif-mini-num {
            font-family: 'JetBrains Mono', Consolas, monospace !important;
            font-weight: 900 !important;
            flex-shrink: 0 !important;
        }
        .lms-verif-mini-letter {
            font-family: 'JetBrains Mono', Consolas, monospace !important;
            background: #FFFFFF !important;
            border: 1.5px solid #000000 !important;
            border-radius: 4px !important;
            padding: 0 4px !important;
            font-size: 10px !important;
            font-weight: 900 !important;
            flex-shrink: 0 !important;
        }
        .lms-verif-mini-snippet {
            font-size: 10.5px !important;
            font-weight: 700 !important;
            color: #111827 !important;
            line-height: 1.3 !important;
            display: -webkit-box !important;
            -webkit-line-clamp: 2 !important;
            -webkit-box-orient: vertical !important;
            overflow: hidden !important;
            word-break: break-word !important;
        }

        /* Click-to-Edit Inline Drawer below Grid */
        .lms-verif-editor-drawer {
            margin-top: 9px !important;
            background: #FFFDF9 !important;
            border: 2px solid #000000 !important;
            border-radius: 9px !important;
            padding: 9px 10px !important;
            box-shadow: 3px 3px 0px #000000 !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 7px !important;
        }
        .lms-verif-editor-head {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            gap: 8px !important;
            padding-bottom: 5px !important;
            border-bottom: 1.5px dashed #000000 !important;
        }
        .lms-verif-editor-title {
            font-size: 11.5px !important;
            font-weight: 900 !important;
            color: #000000 !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 6px !important;
        }

        /* --- SIDEBAR MOODLE QUIZ NAVIGATION (.qnbutton) COLORING --- */
        #mod_quiz_navblock .qn_buttons a.qnbutton.lms-qn-valid,
        .qn_buttons a.qnbutton.lms-qn-valid {
            background: #4ADE80 !important;
            background-color: #4ADE80 !important;
            color: #000000 !important;
            border: 2px solid #000000 !important;
            font-weight: 900 !important;
            box-shadow: 2px 2px 0px #000000 !important;
        }
        #mod_quiz_navblock .qn_buttons a.qnbutton.lms-qn-review,
        .qn_buttons a.qnbutton.lms-qn-review {
            background: #FFDE59 !important;
            background-color: #FFDE59 !important;
            color: #000000 !important;
            border: 2px solid #000000 !important;
            font-weight: 900 !important;
            box-shadow: 2px 2px 0px #000000 !important;
        }
        #mod_quiz_navblock .qn_buttons a.qnbutton.lms-qn-failed,
        .qn_buttons a.qnbutton.lms-qn-failed {
            background: #FF4757 !important;
            background-color: #FF4757 !important;
            color: #FFFFFF !important;
            border: 2px solid #000000 !important;
            font-weight: 900 !important;
            box-shadow: 2px 2px 0px #000000 !important;
        }
        #mod_quiz_navblock .qn_buttons a.qnbutton.lms-qn-valid .trafficlight,
        #mod_quiz_navblock .qn_buttons a.qnbutton.lms-qn-review .trafficlight,
        #mod_quiz_navblock .qn_buttons a.qnbutton.lms-qn-failed .trafficlight,
        .qn_buttons a.qnbutton.lms-qn-valid .trafficlight,
        .qn_buttons a.qnbutton.lms-qn-review .trafficlight,
        .qn_buttons a.qnbutton.lms-qn-failed .trafficlight {
            background: transparent !important;
            background-color: transparent !important;
            border: none !important;
        }

        .lms-verif-topbar {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            gap: 8px !important;
            margin-bottom: 8px !important;
        }
        .lms-btn-back-edit {
            padding: 5px 9px !important;
            background: #FFFFFF !important;
            border: 2px solid #000000 !important;
            border-radius: 7px !important;
            font-size: 10.5px !important;
            font-weight: 800 !important;
            color: #000000 !important;
            box-shadow: 2px 2px 0px #000000 !important;
            cursor: pointer !important;
            display: inline-flex !important;
            align-items: center !important;
            gap: 5px !important;
            transition: all 0.1s ease !important;
        }
        .lms-btn-back-edit:hover {
            background: #FFF0A8 !important;
            transform: translate(-1px, -1px) !important;
            box-shadow: 3px 3px 0px #000000 !important;
        }

        .lms-filter-tabs {
            display: grid !important;
            grid-template-columns: repeat(4, 1fr) !important;
            gap: 5px !important;
            margin-bottom: 9px !important;
        }
        .lms-filter-tab {
            padding: 5px 4px !important;
            border: 1.8px solid #000000 !important;
            border-radius: 7px !important;
            background: #FAF7F2 !important;
            color: #111827 !important;
            font-size: 9.5px !important;
            font-weight: 800 !important;
            cursor: pointer !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 3px !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
            white-space: nowrap !important;
        }
        .lms-filter-tab.active-all { background: #111827 !important; color: #FFFFFF !important; }
        .lms-filter-tab.active-valid { background: #4ADE80 !important; color: #000000 !important; }
        .lms-filter-tab.active-review { background: #FFDE59 !important; color: #000000 !important; }
        .lms-filter-tab.active-failed { background: #FF6B8B !important; color: #000000 !important; }

        .lms-verif-list {
            display: flex !important;
            flex-direction: column !important;
            gap: 8px !important;
            max-height: 41vh !important;
            overflow-y: auto !important;
            padding-right: 3px !important;
        }
        .lms-verif-list::-webkit-scrollbar { width: 6px !important; }
        .lms-verif-list::-webkit-scrollbar-track { background: #FAF7F2 !important; border-left: 1.5px solid #000000 !important; }
        .lms-verif-list::-webkit-scrollbar-thumb { background: #FFDE59 !important; border: 1.5px solid #000000 !important; border-radius: 4px !important; }

        .lms-verif-card {
            background: #FFFFFF !important;
            border: 2px solid #000000 !important;
            border-left-width: 6px !important;
            border-radius: 9px !important;
            padding: 8px 9px !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
        }
        .lms-verif-card.status-valid { border-left-color: #22C55E !important; }
        .lms-verif-card.status-manual { border-left-color: #818CF8 !important; background: #F8FAFF !important; }
        .lms-verif-card.status-review { border-left-color: #F59E0B !important; background: #FFFDF4 !important; }
        .lms-verif-card.status-failed { border-left-color: #EF4444 !important; background: #FFF5F6 !important; }

        .lms-verif-head {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            gap: 6px !important;
        }
        .lms-verif-head-left {
            display: flex !important;
            align-items: center !important;
            gap: 6px !important;
            flex-wrap: wrap !important;
        }
        .lms-verif-checkbox {
            width: 16px !important;
            height: 16px !important;
            accent-color: #000000 !important;
            cursor: pointer !important;
            margin: 0 !important;
            flex-shrink: 0 !important;
        }
        .lms-verif-qbtn {
            background: #FAF7F2 !important;
            border: 1.5px solid #000000 !important;
            border-radius: 5px !important;
            padding: 2px 7px !important;
            font-size: 10.5px !important;
            font-weight: 900 !important;
            color: #000000 !important;
            cursor: pointer !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
        }
        .lms-verif-qbtn:hover {
            background: #FFDE59 !important;
        }
        .lms-verif-type-tag {
            font-size: 9px !important;
            font-weight: 800 !important;
            color: #4B5563 !important;
            text-transform: uppercase !important;
        }
        .lms-verif-score {
            font-size: 9.5px !important;
            font-weight: 800 !important;
        }

        .lms-verif-target-box {
            font-size: 11px !important;
            font-weight: 700 !important;
            color: #111827 !important;
            background: #FAF7F2 !important;
            border: 1.5px solid #000000 !important;
            border-radius: 6px !important;
            padding: 5px 8px !important;
            line-height: 1.35 !important;
            word-break: break-word !important;
        }
        .lms-verif-ai-note {
            font-size: 10px !important;
            font-weight: 700 !important;
            color: #7C2D12 !important;
            background: #FEF3C7 !important;
            border: 1px dashed #92400E !important;
            border-radius: 6px !important;
            padding: 4px 7px !important;
            line-height: 1.35 !important;
        }
        .lms-verif-card.status-failed .lms-verif-ai-note {
            background: #FFE4E6 !important;
            color: #881337 !important;
            border-color: #BE123C !important;
        }

        .lms-override-select,
        .lms-essay-mini-input {
            width: 100% !important;
            background: #FFFFFF !important;
            border: 1.8px solid #000000 !important;
            border-radius: 6px !important;
            padding: 5px 7px !important;
            font-size: 10.5px !important;
            font-weight: 700 !important;
            color: #111827 !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
            outline: none !important;
        }
        .lms-override-select:focus,
        .lms-essay-mini-input:focus {
            background: #FFFDF9 !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
        }

        .lms-multi-opt-list {
            display: flex !important;
            flex-direction: column !important;
            gap: 4px !important;
            margin-top: 2px !important;
        }
        .lms-multi-opt-row {
            display: flex !important;
            align-items: flex-start !important;
            gap: 6px !important;
            font-size: 10.5px !important;
            font-weight: 700 !important;
            color: #111827 !important;
            background: #FAF7F2 !important;
            border: 1px solid #000000 !important;
            border-radius: 5px !important;
            padding: 4px 6px !important;
            cursor: pointer !important;
        }

        .lms-subitem-list {
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
        }
        .lms-subitem-row {
            background: #FAF7F2 !important;
            border: 1.5px solid #000000 !important;
            border-radius: 7px !important;
            padding: 6px 7px !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 4px !important;
        }
        .lms-subitem-top {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            gap: 6px !important;
        }
        .lms-subitem-label {
            font-size: 10.5px !important;
            font-weight: 800 !important;
            color: #111827 !important;
            line-height: 1.3 !important;
        }

        .lms-verif-footer-col {
            display: flex !important;
            flex-direction: column !important;
            gap: 8px !important;
            width: 100% !important;
        }
        .lms-skip-toggle-row {
            display: flex !important;
            align-items: center !important;
            gap: 7px !important;
            font-size: 11px !important;
            font-weight: 800 !important;
            color: #111827 !important;
            cursor: pointer !important;
            user-select: none !important;
        }

        /* --- STEP 2C: STATISTICS & SUMMARY UI --- */
        .lms-kpi-banner {
            background: #FFFBEB !important;
            border: 2.5px solid #000000 !important;
            border-radius: 10px !important;
            padding: 10px 12px !important;
            box-shadow: 3px 3px 0px #000000 !important;
            margin-bottom: 10px !important;
        }
        .lms-kpi-top {
            display: flex !important;
            justify-content: space-between !important;
            align-items: baseline !important;
            margin-bottom: 6px !important;
            gap: 6px !important;
        }
        .lms-kpi-ratio {
            font-size: 14px !important;
            font-weight: 900 !important;
            color: #000000 !important;
        }
        .lms-kpi-pct {
            font-size: 12px !important;
            font-weight: 900 !important;
            background: #FFDE59 !important;
            border: 1.5px solid #000000 !important;
            border-radius: 6px !important;
            padding: 1px 7px !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
        }
        .lms-kpi-bar-track {
            width: 100% !important;
            height: 12px !important;
            background: #FFFFFF !important;
            border: 2px solid #000000 !important;
            border-radius: 999px !important;
            overflow: hidden !important;
        }
        .lms-kpi-bar-fill {
            height: 100% !important;
            background: #4ADE80 !important;
            border-right: 2px solid #000000 !important;
            transition: width 0.35s ease !important;
        }

        .lms-stat-grid-4 {
            display: grid !important;
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 7px !important;
            margin-bottom: 10px !important;
        }
        .lms-stat-box4 {
            border: 2px solid #000000 !important;
            border-radius: 8px !important;
            padding: 7px 9px !important;
            box-shadow: 2px 2px 0px #000000 !important;
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            gap: 6px !important;
        }
        .lms-stat-box4.valid { background: #BBF7D0 !important; }
        .lms-stat-box4.manual { background: #E0E7FF !important; }
        .lms-stat-box4.skipped { background: #FECDD3 !important; }
        .lms-stat-box4.already { background: #F3F4F6 !important; }
        .lms-stat-box4-lbl {
            font-size: 10px !important;
            font-weight: 800 !important;
            color: #111827 !important;
            line-height: 1.25 !important;
        }
        .lms-stat-num {
            font-size: 15px !important;
            font-weight: 900 !important;
            color: #000000 !important;
        }

        .lms-tech-box {
            background: #FFFFFF !important;
            border: 2px solid #000000 !important;
            border-radius: 9px !important;
            padding: 9px 10px !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
            margin-bottom: 10px !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 5px !important;
        }
        .lms-tech-row {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            font-size: 10.5px !important;
            font-weight: 700 !important;
            color: #374151 !important;
            gap: 8px !important;
        }
        .lms-tech-val {
            font-size: 10.5px !important;
            font-weight: 800 !important;
            color: #000000 !important;
            text-align: right !important;
        }

        .lms-skip-panel {
            background: #FFF5F6 !important;
            border: 2px solid #000000 !important;
            border-radius: 9px !important;
            padding: 9px 10px !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
        }
        .lms-skip-chips {
            display: flex !important;
            flex-wrap: wrap !important;
            gap: 6px !important;
            margin: 8px 0 !important;
        }
        .lms-skip-chip {
            padding: 4px 8px !important;
            background: #FFFFFF !important;
            border: 1.8px solid #000000 !important;
            border-radius: 6px !important;
            font-size: 10px !important;
            font-weight: 900 !important;
            color: #000000 !important;
            cursor: pointer !important;
            box-shadow: 1.5px 1.5px 0px #000000 !important;
            transition: all 0.1s ease !important;
        }
        .lms-skip-chip:hover {
            background: #FFDE59 !important;
            transform: translate(-1px, -1px) !important;
            box-shadow: 2.5px 2.5px 0px #000000 !important;
        }
    `;
    document.head.appendChild(style);
}

// In-Page HUD Controller dengan tombol Batal langsung di layar LMS
function showLmsHud(title, message, progressPercent = null, badgeText = "AUTO-RUN") {
    ensureInjectedStyles();
    let hud = document.getElementById('lms-solver-hud');
    if (!hud) {
        hud = document.createElement('div');
        hud.id = 'lms-solver-hud';
        hud.innerHTML = `
            <div class="hud-header">
                <span id="lms-hud-title" style="display:flex;align-items:center;gap:6px;">
                    <img src="${chrome.runtime.getURL('asset/devil-svgrepo-com.svg')}" style="width:16px;height:16px;vertical-align:middle;flex-shrink:0;" alt="icon">
                    <span id="lms-hud-title-text">LMS QUIZ SOLVER</span>
                </span>
                <div class="hud-actions">
                    <span class="hud-badge" id="lms-hud-status">ACTIVE</span>
                    <button class="hud-cancel-btn" id="lms-hud-abort" title="Hentikan Proses Kuis">Batal</button>
                </div>
            </div>
            <div class="hud-message" id="lms-hud-msg">Memulai...</div>
            <div class="hud-progress-bar">
                <div class="hud-progress-fill" id="lms-hud-fill"></div>
            </div>
        `;
        document.body.appendChild(hud);

        // Pasang event listener langsung ke tombol batal pada HUD
        let abortBtn = hud.querySelector('#lms-hud-abort');
        if (abortBtn) {
            abortBtn.onclick = (e) => {
                e.stopPropagation();
                abortCurrentOperation();
            };
        }
    }

    if (title) {
        let titleEl = document.getElementById('lms-hud-title-text') || document.getElementById('lms-hud-title');
        if (titleEl) titleEl.innerText = title;
    }
    if (message) {
        let msgEl = document.getElementById('lms-hud-msg');
        if (msgEl) msgEl.innerText = message;
    }

    let badge = document.getElementById('lms-hud-status');
    if (badge && badgeText) {
        badge.innerText = badgeText;
        if (badgeText === "BATAL" || badgeText === "DIBATALKAN") {
            badge.className = "hud-badge batal";
        } else {
            badge.className = "hud-badge";
        }
    }

    if (progressPercent !== null) {
        let fillEl = document.getElementById('lms-hud-fill');
        if (fillEl) fillEl.style.width = `${Math.min(100, Math.max(0, progressPercent))}%`;
    }
}

function setLmsHudExtraActions(actions) {
    const hud = document.getElementById('lms-solver-hud');
    if (!hud) return;
    let oldWrap = hud.querySelector('.hud-extra-actions');
    if (oldWrap) oldWrap.remove();
    if (!Array.isArray(actions) || actions.length === 0) return;

    const wrap = document.createElement('div');
    wrap.className = 'hud-extra-actions';
    actions.forEach(act => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hud-action-btn ${act.variant || ''}`;
        btn.innerHTML = `${act.iconSvg || ''}<span>${escapeHtml(act.label || '')}</span>`;
        btn.onclick = (e) => {
            e.stopPropagation();
            if (typeof act.onClick === 'function') act.onClick();
        };
        wrap.appendChild(btn);
    });
    hud.appendChild(wrap);
}

function removeLmsHud(delay = 2000) {
    registerTimer(() => {
        let hud = document.getElementById('lms-solver-hud');
        if (hud) {
            hud.style.opacity = '0';
            hud.style.transform = 'translateY(-20px)';
            hud.style.transition = 'all 0.4s ease';
            setTimeout(() => hud.remove(), 400);
        }
    }, delay);
}

// In-Page Click Visual FX (Ripples + Particles)
function triggerClickFx(element, color = '#22C55E') {
    if (!element) return;
    let rect = element.getBoundingClientRect();
    let centerX = rect.left + rect.width / 2 + window.scrollX;
    let centerY = rect.top + rect.height / 2 + window.scrollY;

    // 1. Ripple Ring
    let ripple = document.createElement('div');
    ripple.className = 'lms-solver-click-ripple';
    ripple.style.left = `${centerX - 16}px`;
    ripple.style.top = `${centerY - 16}px`;
    ripple.style.backgroundColor = color;
    document.body.appendChild(ripple);
    setTimeout(() => ripple.remove(), 550);

    // 2. Geometric Particle Sparkles on LMS page
    const colors = ['#FFDE59', '#FF6B8B', '#4ADE80', '#818CF8', '#000000'];
    for (let i = 0; i < 8; i++) {
        let p = document.createElement('div');
        p.style.position = 'absolute';
        p.style.width = '7px';
        p.style.height = '7px';
        p.style.border = '1.5px solid #000000';
        p.style.backgroundColor = colors[i % colors.length];
        p.style.borderRadius = i % 2 === 0 ? '50%' : '2px';
        p.style.left = `${centerX}px`;
        p.style.top = `${centerY}px`;
        p.style.zIndex = '999999';
        p.style.pointerEvents = 'none';
        p.style.transition = 'all 0.45s cubic-bezier(0.25, 1, 0.5, 1)';
        document.body.appendChild(p);

        let angle = (i / 8) * Math.PI * 2;
        let dist = 30 + Math.random() * 20;
        let destX = Math.cos(angle) * dist;
        let destY = Math.sin(angle) * dist;

        requestAnimationFrame(() => {
            p.style.transform = `translate(${destX}px, ${destY}px) scale(0)`;
            p.style.opacity = '0';
        });

        setTimeout(() => p.remove(), 500);
    }
}


// ========================================================
// 2B. IN-PAGE OVERLAY MODALS & QUICK CONTROLLERS (Tuckii UI)
// ========================================================
const LMS_ICONS = {
    bolt: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    cpu: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></svg>`,
    award: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>`,
    fileDown: (s = 18) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><polyline points="9 15 12 18 15 15"/></svg>`,
    target: (s = 18) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>`,
    fileText: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>`,
    fileWord: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 13l2 4 2-4"/><line x1="15" y1="13" x2="15" y2="17"/></svg>`,
    image: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
    play: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>`,
    copy: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    clipboard: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>`,
    trash: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    checkCircle: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
    check: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    alertTriangle: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    eye: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
    arrowUpRight: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>`,
    arrowRight: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
    download: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    info: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    close: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    layers: (s = 12) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
    clock: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
    barChart: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
    checkSquare: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
    filter: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>`,
    arrowLeft: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
    skipForward: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`,
    edit: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
    refresh: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`,
    shieldCheck: (s = 15) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>`,
    rotateCcw: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
    settings: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    search: (s = 13) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    flag: (s = 14) => `<svg class="lms-neo-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`
};

function escapeHtml(text) {
    if (!text) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function showInPageToast(message, type = "success") {
    ensureInjectedStyles();
    let oldToast = document.getElementById('lms-inpage-toast');
    if (oldToast) oldToast.remove();

    const toast = document.createElement('div');
    toast.id = 'lms-inpage-toast';
    toast.style.borderColor = type === "success" ? "#FFDE59" : (type === "warning" ? "#FFDE59" : "#FF4757");
    const iconSvg = type === "success" ? LMS_ICONS.check(14) : LMS_ICONS.alertTriangle(14);
    toast.innerHTML = `${iconSvg}<span>${escapeHtml(message)}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
        if (toast.parentElement) toast.remove();
    }, 2800);
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

function getImageFormatFromDataUrl(dataUrl) {
    const match = (dataUrl || '').match(/^data:image\/([^;]+);base64,/i);
    if (!match) return 'PNG';
    const raw = match[1].toLowerCase();
    if (raw === 'jpeg' || raw === 'jpg') return 'JPEG';
    if (raw === 'png') return 'PNG';
    return raw.toUpperCase();
}

async function ensureCompatibleImageDataUrl(dataUrl) {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
    const fmt = getImageFormatFromDataUrl(dataUrl);
    if (fmt === 'PNG' || fmt === 'JPEG') {
        return { dataUrl, format: fmt };
    }
    return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            try {
                const c = document.createElement('canvas');
                c.width = img.naturalWidth || 450;
                c.height = img.naturalHeight || 260;
                const cctx = c.getContext('2d');
                cctx.drawImage(img, 0, 0);
                resolve({ dataUrl: c.toDataURL('image/png'), format: 'PNG' });
            } catch (e) {
                resolve({ dataUrl, format: 'PNG' });
            }
        };
        img.onerror = () => resolve(null);
        img.src = dataUrl;
    });
}

function base64ToUint8Array(dataUrl) {
    const base64 = dataUrl.replace(/^data:image\/[^;]+;base64,/, '');
    const binaryStr = atob(base64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
}

async function generatePdfDocument(structuredData, options = {}) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        showInPageToast("Pustaka PDF belum termuat!", "error");
        return false;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
    });

    const pageWidth = 210;
    const pageHeight = 297;
    const margin = 14;
    const contentWidth = pageWidth - (margin * 2);
    let y = margin;

    function checkPageBreak(neededHeight) {
        if (y + neededHeight > pageHeight - margin) {
            doc.addPage();
            y = margin;
            return true;
        }
        return false;
    }

    // Title Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(17, 24, 39);
    doc.text("LMS QUIZ - SOAL & PROMPT AI", margin, y);
    y += 6.5;

    // Rules / Prompt instructions
    const promptHeader = structuredData.promptHeader || "Tolong jawab kuis ini. Berikan jawaban akhirnya saja tanpa penjelasan.\nFormat: Jika opsi ada huruf (a/b/c/d), tulis `1. a. Jawaban`. Jika tanpa huruf opsi (misal True/False), tulis langsung `1. False`.";
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 99);
    const ruleLines = doc.splitTextToSize(promptHeader.trim(), contentWidth);
    ruleLines.forEach(line => {
        checkPageBreak(4.5);
        doc.text(line, margin, y);
        y += 4.2;
    });
    y += 3;

    // Separator line
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.4);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    // Questions
    const questions = structuredData.questions || [];
    for (const q of questions) {
        checkPageBreak(18);

        // Nomor Soal
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(0, 0, 0);
        const qHeader = q.isMatch ? `Soal ${q.num} (Tipe Menjodohkan / Sub-soal):` : (q.isShortAnswer ? `Soal ${q.num} (Tipe Isian Singkat):` : `Soal ${q.num}:`);
        doc.text(qHeader, margin, y);
        y += 5;

        // Teks Soal
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(17, 24, 39);
        const qLines = doc.splitTextToSize(q.text || "", contentWidth);
        qLines.forEach(line => {
            checkPageBreak(4.8);
            doc.text(line, margin, y);
            y += 4.5;
        });
        y += 2;

        // Gambar Soal
        if (q.images && q.images.length > 0) {
            for (const img of q.images) {
                if (img.base64) {
                    const compat = await ensureCompatibleImageDataUrl(img.base64);
                    const maxImgW = contentWidth;
                    const maxImgH = 80;
                    let imgW = maxImgW;
                    let imgH = maxImgH;

                    if (img.width && img.height) {
                        const ratio = img.width / img.height;
                        imgW = Math.min(maxImgW, img.width * 0.264583);
                        imgH = imgW / ratio;
                        if (imgH > maxImgH) {
                            imgH = maxImgH;
                            imgW = imgH * ratio;
                        }
                    }

                    checkPageBreak(imgH + 6);
                    try {
                        if (!compat) throw new Error("Format gambar tidak didukung");
                        const imgX = margin + (contentWidth - imgW) / 2;
                        doc.addImage(compat.dataUrl, compat.format, imgX, y, imgW, imgH);
                        y += imgH + 4;
                    } catch (err) {
                        doc.setFontSize(8.5);
                        doc.setTextColor(220, 38, 38);
                        doc.text(`[Gambar Soal ${q.num} tidak dapat ditampilkan di PDF: ${img.alt || 'Error'}]`, margin, y);
                        y += 5;
                        doc.setTextColor(17, 24, 39);
                    }
                } else {
                    doc.setFontSize(8.5);
                    doc.setTextColor(220, 38, 38);
                    doc.text(`[Gambar Soal ${q.num} gagal dimuat dari LMS: ${img.alt || ''}]`, margin, y);
                    y += 5;
                    doc.setTextColor(17, 24, 39);
                }
            }
        }

        // Opsi Jawaban
        if (q.options && q.options.length > 0) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.setTextColor(55, 65, 81);
            q.options.forEach((opt) => {
                const optLines = doc.splitTextToSize(`- ${opt}`, contentWidth - 4);
                optLines.forEach((line, lIdx) => {
                    checkPageBreak(4.5);
                    doc.text(lIdx === 0 ? line : `   ${line}`, margin + 2, y);
                    y += 4.2;
                });
            });
        }

        y += 4;
        checkPageBreak(6);
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.25);
        doc.line(margin, y, pageWidth - margin, y);
        y += 5;
    }

    // Page numbers
    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(156, 163, 175);
        doc.text(`Halaman ${p} dari ${totalPages}  |  LMS QUIZ Solver`, margin, pageHeight - 8);
    }

    if (options && options.returnBase64) {
        return doc.output('datauristring');
    }

    doc.save('Soal_Kuis_LMS.pdf');
    return true;
}

async function generateDocxDocument(structuredData) {
    if (!window.docx) {
        showInPageToast("Pustaka DOCX belum termuat!", "error");
        return false;
    }

    const { Document, Paragraph, TextRun, ImageRun, Packer, AlignmentType, BorderStyle } = window.docx;
    const docChildren = [];

    // Header Judul Dokumen
    docChildren.push(
        new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 100, after: 180 },
            children: [
                new TextRun({
                    text: "LMS QUIZ - SOAL & PROMPT AI",
                    bold: true,
                    size: 32,
                    font: "Calibri",
                    color: "111827"
                })
            ]
        })
    );

    // Aturan & Petunjuk Jawaban untuk AI
    const promptHeader = structuredData.promptHeader || "Tolong jawab kuis ini. Berikan jawaban akhirnya saja tanpa penjelasan.\nFormat: Jika opsi ada huruf (a/b/c/d), tulis `1. a. Jawaban`. Jika tanpa huruf opsi (misal True/False), tulis langsung `1. False`.";
    promptHeader.split('\n').forEach(line => {
        if (line.trim()) {
            docChildren.push(
                new Paragraph({
                    spacing: { after: 60 },
                    children: [
                        new TextRun({
                            text: line,
                            italics: true,
                            size: 20,
                            font: "Calibri",
                            color: "4B5563"
                        })
                    ]
                })
            );
        }
    });

    // Garis Pembatas Header
    docChildren.push(
        new Paragraph({
            border: {
                bottom: {
                    color: "CCCCCC",
                    space: 6,
                    style: BorderStyle.SINGLE,
                    size: 6
                }
            },
            spacing: { after: 200 }
        })
    );

    const questions = structuredData.questions || [];
    for (const q of questions) {
        const qTitle = q.isMatch ? `Soal ${q.num} (Tipe Menjodohkan / Sub-soal):` : (q.isShortAnswer ? `Soal ${q.num} (Tipe Isian Singkat):` : `Soal ${q.num}:`);
        docChildren.push(
            new Paragraph({
                spacing: { before: 160, after: 80 },
                children: [
                    new TextRun({
                        text: qTitle,
                        bold: true,
                        size: 24,
                        font: "Calibri",
                        color: "111827"
                    })
                ]
            })
        );

        if (q.text) {
            q.text.split('\n').forEach(line => {
                if (line.trim()) {
                    docChildren.push(
                        new Paragraph({
                            spacing: { after: 80 },
                            children: [
                                new TextRun({
                                    text: line,
                                    size: 22,
                                    font: "Calibri",
                                    color: "1F2937"
                                })
                            ]
                        })
                    );
                }
            });
        }

        if (q.images && q.images.length > 0) {
            for (const img of q.images) {
                if (img.base64) {
                    try {
                        const compat = await ensureCompatibleImageDataUrl(img.base64);
                        if (!compat) throw new Error("Format gambar tidak didukung");
                        const imgBytes = base64ToUint8Array(compat.dataUrl);

                        let w = img.width || 450;
                        let h = img.height || 260;
                        const maxWidth = 480;
                        const maxHeight = 320;

                        if (w > maxWidth) {
                            h = Math.round(h * (maxWidth / w));
                            w = maxWidth;
                        }
                        if (h > maxHeight) {
                            h = Math.round(h * (maxHeight / h));
                            h = maxHeight;
                        }

                        docChildren.push(
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                spacing: { before: 100, after: 140 },
                                children: [
                                    new ImageRun({
                                        data: imgBytes,
                                        transformation: {
                                            width: Math.max(50, Math.round(w)),
                                            height: Math.max(30, Math.round(h))
                                        }
                                    })
                                ]
                            })
                        );
                    } catch (imgErr) {
                        docChildren.push(
                            new Paragraph({
                                spacing: { after: 80 },
                                children: [
                                    new TextRun({
                                        text: `[Gagal memproses gambar: ${img.alt || 'Error'}]`,
                                        italics: true,
                                        color: "DC2626",
                                        size: 20
                                    })
                                ]
                            })
                        );
                    }
                } else {
                    docChildren.push(
                        new Paragraph({
                            spacing: { after: 80 },
                            children: [
                                new TextRun({
                                    text: `[Gambar Soal ${q.num} gagal dimuat dari LMS: ${img.alt || ''}]`,
                                    italics: true,
                                    color: "DC2626",
                                    size: 20
                                })
                            ]
                        })
                    );
                }
            }
        }

        if (q.options && q.options.length > 0) {
            q.options.forEach(opt => {
                docChildren.push(
                    new Paragraph({
                        spacing: { after: 50 },
                        indent: { left: 360 },
                        children: [
                            new TextRun({
                                text: `- ${opt}`,
                                size: 21,
                                font: "Calibri",
                                color: "374151"
                            })
                        ]
                    })
                );
            });
        }

        docChildren.push(
            new Paragraph({
                border: {
                    bottom: {
                        color: "E5E7EB",
                        space: 4,
                        style: BorderStyle.SINGLE,
                        size: 4
                    }
                },
                spacing: { after: 160 }
            })
        );
    }

    const doc = new Document({
        sections: [
            {
                properties: {
                    page: {
                        margin: {
                            top: 1440,
                            right: 1440,
                            bottom: 1440,
                            left: 1440
                        }
                    }
                },
                children: docChildren
            }
        ]
    });

    const docxBlob = await Packer.toBlob(doc);
    downloadBlob(docxBlob, 'Soal_Kuis_LMS.docx');
    return true;
}

async function downloadQuizImages(structuredData) {
    const questions = structuredData.questions || [];
    const allImages = [];
    questions.forEach(q => {
        if (q.images && q.images.length > 0) {
            q.images.forEach(img => {
                if (img.base64) allImages.push(img);
            });
        }
    });

    if (allImages.length === 0) {
        showInPageToast("Tidak ada gambar pada soal untuk diunduh!", "warning");
        return;
    }

    if (!window.JSZip) {
        allImages.forEach((img, idx) => {
            setTimeout(() => {
                downloadDataUrl(img.base64, img.name || `Soal_Gambar_${idx + 1}.png`);
            }, idx * 250);
        });
        showInPageToast(`${allImages.length} gambar diunduh.`);
        return;
    }

    const zip = new window.JSZip();
    const usedNames = new Set();
    allImages.forEach((img, idx) => {
        let fileName = img.name || `Gambar_Soal_${idx + 1}.png`;
        let count = 1;
        while (usedNames.has(fileName)) {
            fileName = fileName.replace(/(\.png|\.jpg|\.jpeg)?$/i, `_${count}$1`);
            count++;
        }
        usedNames.add(fileName);
        const base64Data = img.base64.replace(/^data:image\/[^;]+;base64,/, '');
        zip.file(fileName, base64Data, { base64: true });
    });

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zipBlob, 'Koleksi_Gambar_Soal_LMS.zip');
    showInPageToast(`${allImages.length} gambar berhasil diunduh (.ZIP)!`);
}

async function copyToClipboard(text) {
    if (!text) return false;
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (e) {
        console.warn("LMS Solver: navigator.clipboard.writeText failed:", e);
    }
    try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        ta.style.top = "-9999px";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const success = document.execCommand("copy");
        document.body.removeChild(ta);
        return success;
    } catch (err) {
        console.error("LMS Solver: execCommand copy fallback failed:", err);
        return false;
    }
}

async function readFromClipboard() {
    try {
        if (navigator.clipboard && navigator.clipboard.readText) {
            return await navigator.clipboard.readText();
        }
    } catch (e) {
        console.warn("LMS Solver: readText failed or permission denied:", e);
    }
    return null;
}

function closeInPageModals() {
    if (typeof clearVerificationPreviewHighlights === 'function') {
        clearVerificationPreviewHighlights();
    }
    const overlay = document.getElementById('lms-solver-modal-overlay');
    if (overlay) overlay.remove();
}

// Generator PDF & DOCX khusus untuk Laporan Hasil Review Kuis
async function generateReviewPdfDocument(reviewData) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        showInPageToast("Pustaka PDF belum termuat!", "error");
        return false;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = 210;
    const pageHeight = 297;
    const margin = 14;
    const contentWidth = pageWidth - (margin * 2);
    let y = margin;

    function checkPageBreak(neededHeight) {
        if (y + neededHeight > pageHeight - margin) {
            doc.addPage();
            y = margin;
            return true;
        }
        return false;
    }

    // Header Judul
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(17, 24, 39);
    doc.text("LAPORAN HASIL & KUNCI JAWABAN KUIS LMS", margin, y);
    y += 6.5;

    // Box Ringkasan Nilai
    const sum = reviewData.summary || {};
    const metaLines = [];
    if (sum.grade) metaLines.push(`Nilai Akhir: ${sum.grade}`);
    if (sum.marks) metaLines.push(`Total Poin: ${sum.marks}`);
    if (sum.status) metaLines.push(`Status: ${sum.status}`);
    if (sum.duration) metaLines.push(`Durasi: ${sum.duration}`);
    if (sum.completed) metaLines.push(`Selesai: ${sum.completed}`);
    metaLines.push(`Statistik: ${reviewData.totalQuestions || 0} Soal (${reviewData.correctCount || 0} Benar, ${reviewData.incorrectCount || 0} Salah)`);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(55, 65, 81);
    metaLines.forEach(line => {
        checkPageBreak(4.5);
        doc.text(line, margin, y);
        y += 4.3;
    });
    y += 2;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    const questions = reviewData.questions || [];
    for (const q of questions) {
        checkPageBreak(20);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        if (q.isCorrect) doc.setTextColor(22, 101, 52);
        else doc.setTextColor(185, 28, 28);
        const statusTag = q.isCorrect ? "[BENAR]" : "[SALAH]";
        doc.text(`Soal No. ${q.number} ${statusTag} ${q.grade ? `(${q.grade})` : ""}`, margin, y);
        y += 5;

        // Teks Pertanyaan
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(17, 24, 39);
        const qLines = doc.splitTextToSize(q.text || "", contentWidth);
        qLines.forEach(line => {
            checkPageBreak(4.6);
            doc.text(line, margin, y);
            y += 4.4;
        });
        y += 2;

        // Gambar Soal jika ada
        if (q.images && q.images.length > 0) {
            for (const img of q.images) {
                if (img.base64) {
                    const compat = await ensureCompatibleImageDataUrl(img.base64);
                    if (compat) {
                        const maxImgW = contentWidth;
                        const maxImgH = 75;
                        let imgW = maxImgW;
                        let imgH = maxImgH;
                        if (img.width && img.height) {
                            const ratio = img.width / img.height;
                            imgW = Math.min(maxImgW, img.width * 0.264583);
                            imgH = imgW / ratio;
                            if (imgH > maxImgH) {
                                imgH = maxImgH;
                                imgW = imgH * ratio;
                            }
                        }
                        checkPageBreak(imgH + 5);
                        try {
                            const imgX = margin + (contentWidth - imgW) / 2;
                            doc.addImage(compat.dataUrl, compat.format, imgX, y, imgW, imgH);
                            y += imgH + 4;
                        } catch (e) { }
                    }
                }
            }
        }

        // Opsi atau Pasangan Menjodohkan
        if (q.isMatch && q.matchDetails && q.matchDetails.length > 0) {
            doc.setFontSize(9);
            q.matchDetails.forEach(m => {
                const tag = m.isRowCorrect ? "[BENAR]" : "[SALAH]";
                const rowStr = m.isRowCorrect
                    ? `${tag} ${m.letter}. ${m.sub} -> ${m.correct}`
                    : `${tag} ${m.letter}. ${m.sub} -> ${m.chosen || '(Kosong)'} (Kunci: ${m.correct})`;
                doc.setTextColor(m.isRowCorrect ? 22 : 185, m.isRowCorrect ? 101 : 28, m.isRowCorrect ? 52 : 28);
                const rLines = doc.splitTextToSize(rowStr, contentWidth - 4);
                rLines.forEach(rl => {
                    checkPageBreak(4.4);
                    doc.text(rl, margin + 2, y);
                    y += 4.2;
                });
            });
            y += 1.5;
        } else if (q.options && q.options.length > 0) {
            doc.setFontSize(9);
            q.options.forEach(opt => {
                let prefix = "   ";
                if (opt.isCorrect && opt.isSelected) {
                    prefix = "[BENAR - DIPILIH] ";
                    doc.setFont('helvetica', 'bold');
                    doc.setTextColor(22, 101, 52);
                } else if (opt.isCorrect) {
                    prefix = "[KUNCI BENAR] ";
                    doc.setFont('helvetica', 'bold');
                    doc.setTextColor(22, 101, 52);
                } else if (opt.isSelected) {
                    prefix = "[SALAH - DIPILIH] ";
                    doc.setFont('helvetica', 'normal');
                    doc.setTextColor(185, 28, 28);
                } else {
                    doc.setFont('helvetica', 'normal');
                    doc.setTextColor(75, 85, 99);
                }
                const optLabel = opt.letter ? `${opt.letter}. ` : "- ";
                const optLines = doc.splitTextToSize(`${prefix}${optLabel}${opt.text}`, contentWidth - 4);
                optLines.forEach(ol => {
                    checkPageBreak(4.3);
                    doc.text(ol, margin + 2, y);
                    y += 4.1;
                });
            });
            y += 1.5;
        }

        // Kunci Jawaban Baris Ringkas
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(6, 95, 70);
        const keyStr = `Kunci Jawaban: ${q.reportKey || q.correctAnswer || '(Belum terdeteksi)'}`;
        const keyLines = doc.splitTextToSize(keyStr, contentWidth);
        keyLines.forEach(kl => {
            checkPageBreak(4.5);
            doc.text(kl, margin, y);
            y += 4.3;
        });

        if (!q.isCorrect && q.studentAnswer) {
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(185, 28, 28);
            const stuStr = `Jawaban Anda: ${q.studentLetter ? q.studentLetter + '. ' : ''}${q.studentAnswer}`;
            const stuLines = doc.splitTextToSize(stuStr, contentWidth);
            stuLines.forEach(sl => {
                checkPageBreak(4.5);
                doc.text(sl, margin, y);
                y += 4.3;
            });
        }

        y += 3;
        checkPageBreak(5);
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.25);
        doc.line(margin, y, pageWidth - margin, y);
        y += 5;
    }

    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(156, 163, 175);
        doc.text(`Halaman ${p} dari ${totalPages}  |  Laporan LMS QUIZ Solver`, margin, pageHeight - 8);
    }

    doc.save('Laporan_Hasil_Kuis_LMS.pdf');
    return true;
}

async function generateReviewDocxDocument(reviewData) {
    if (!window.docx) {
        showInPageToast("Pustaka DOCX belum termuat!", "error");
        return false;
    }

    const { Document, Paragraph, TextRun, ImageRun, Packer, AlignmentType, BorderStyle } = window.docx;
    const children = [];

    children.push(
        new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 80, after: 160 },
            children: [
                new TextRun({
                    text: "LAPORAN HASIL & KUNCI JAWABAN KUIS LMS",
                    bold: true,
                    size: 30,
                    font: "Calibri",
                    color: "111827"
                })
            ]
        })
    );

    const sum = reviewData.summary || {};
    const metaItems = [];
    if (sum.grade) metaItems.push(`Nilai Akhir: ${sum.grade}`);
    if (sum.marks) metaItems.push(`Total Poin: ${sum.marks}`);
    if (sum.status) metaItems.push(`Status: ${sum.status}`);
    if (sum.duration) metaItems.push(`Waktu Kerja: ${sum.duration}`);
    if (sum.completed) metaItems.push(`Selesai: ${sum.completed}`);
    metaItems.push(`Statistik: ${reviewData.totalQuestions || 0} Soal (${reviewData.correctCount || 0} Benar, ${reviewData.incorrectCount || 0} Salah)`);

    metaItems.forEach(m => {
        children.push(
            new Paragraph({
                spacing: { after: 50 },
                children: [new TextRun({ text: m, size: 20, font: "Calibri", color: "374151", bold: m.startsWith("Nilai") || m.startsWith("Statistik") })]
            })
        );
    });

    children.push(
        new Paragraph({
            border: { bottom: { color: "000000", space: 6, style: BorderStyle.SINGLE, size: 8 } },
            spacing: { after: 200 }
        })
    );

    const questions = reviewData.questions || [];
    for (const q of questions) {
        children.push(
            new Paragraph({
                spacing: { before: 140, after: 70 },
                children: [
                    new TextRun({
                        text: `Soal No. ${q.number} ${q.isCorrect ? "[BENAR]" : "[SALAH]"} ${q.grade ? `(${q.grade})` : ""}`,
                        bold: true,
                        size: 23,
                        font: "Calibri",
                        color: q.isCorrect ? "166534" : "B91C1C"
                    })
                ]
            })
        );

        if (q.text) {
            q.text.split('\n').forEach(line => {
                if (line.trim()) {
                    children.push(
                        new Paragraph({
                            spacing: { after: 70 },
                            children: [new TextRun({ text: line, size: 21, font: "Calibri", color: "111827" })]
                        })
                    );
                }
            });
        }

        if (q.images && q.images.length > 0) {
            for (const img of q.images) {
                if (img.base64) {
                    try {
                        const compat = await ensureCompatibleImageDataUrl(img.base64);
                        if (compat) {
                            const imgBytes = base64ToUint8Array(compat.dataUrl);
                            let w = img.width || 420;
                            let h = img.height || 240;
                            if (w > 460) { h = Math.round(h * (460 / w)); w = 460; }
                            if (h > 300) { w = Math.round(w * (300 / h)); h = 300; }
                            children.push(
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    spacing: { before: 80, after: 120 },
                                    children: [new ImageRun({ data: imgBytes, transformation: { width: Math.max(50, w), height: Math.max(30, h) } })]
                                })
                            );
                        }
                    } catch (e) { }
                }
            }
        }

        if (q.isMatch && q.matchDetails && q.matchDetails.length > 0) {
            q.matchDetails.forEach(m => {
                const rowText = m.isRowCorrect
                    ? `[BENAR] ${m.letter}. ${m.sub} -> ${m.correct}`
                    : `[SALAH] ${m.letter}. ${m.sub} -> ${m.chosen || '(Kosong)'} (Kunci: ${m.correct})`;
                children.push(
                    new Paragraph({
                        spacing: { after: 45 },
                        indent: { left: 320 },
                        children: [new TextRun({ text: rowText, size: 20, font: "Calibri", bold: m.isRowCorrect, color: m.isRowCorrect ? "166534" : "B91C1C" })]
                    })
                );
            });
        } else if (q.options && q.options.length > 0) {
            q.options.forEach(opt => {
                let tag = "";
                let color = "374151";
                let isBold = false;
                if (opt.isCorrect && opt.isSelected) { tag = "[BENAR - DIPILIH] "; color = "166534"; isBold = true; }
                else if (opt.isCorrect) { tag = "[KUNCI BENAR] "; color = "166534"; isBold = true; }
                else if (opt.isSelected) { tag = "[SALAH - DIPILIH] "; color = "B91C1C"; }
                const optLabel = opt.letter ? `${opt.letter}. ` : "- ";
                children.push(
                    new Paragraph({
                        spacing: { after: 45 },
                        indent: { left: 320 },
                        children: [new TextRun({ text: `${tag}${optLabel}${opt.text}`, size: 20, font: "Calibri", bold: isBold, color: color })]
                    })
                );
            });
        }

        children.push(
            new Paragraph({
                spacing: { before: 60, after: 60 },
                children: [
                    new TextRun({
                        text: `Kunci Jawaban: ${q.reportKey || q.correctAnswer || '(Belum terdeteksi)'}`,
                        bold: true,
                        size: 21,
                        font: "Calibri",
                        color: "065F46"
                    })
                ]
            })
        );

        if (!q.isCorrect && q.studentAnswer) {
            children.push(
                new Paragraph({
                    spacing: { after: 60 },
                    children: [
                        new TextRun({
                            text: `Jawaban Anda: ${q.studentLetter ? q.studentLetter + '. ' : ''}${q.studentAnswer} (Salah)`,
                            size: 20,
                            font: "Calibri",
                            color: "B91C1C"
                        })
                    ]
                })
            );
        }

        children.push(
            new Paragraph({
                border: { bottom: { color: "E5E7EB", space: 4, style: BorderStyle.SINGLE, size: 4 } },
                spacing: { after: 140 }
            })
        );
    }

    const doc = new Document({
        sections: [{ properties: { page: { margin: { top: 1200, right: 1200, bottom: 1200, left: 1200 } } }, children }]
    });

    const blob = await Packer.toBlob(doc);
    downloadBlob(blob, 'Laporan_Hasil_Kuis_LMS.docx');
    return true;
}

// Helper Header + Mode Switcher Bar (Tuckii Popup Shell)
function buildInPageModalShell(activeMode, bodyHtml, footerHtml = "", modalExtraClass = "") {
    let devilIcon = '';
    try {
        devilIcon = chrome.runtime.getURL('asset/devil-svgrepo-com.svg');
    } catch (e) { }

    const isReviewPage = window.location.href.includes('review.php');
    const isAttemptPage = window.location.href.includes('attempt.php');
    const dotClass = isReviewPage ? 'pink' : (isAttemptPage ? '' : 'yellow');
    const pageLabel = isReviewPage ? 'Mode Review Kuis Aktif' : (isAttemptPage ? 'Mode Attempt Kuis Aktif' : 'Halaman Kuis LMS');
    const extraCls = typeof modalExtraClass === 'string'
        ? modalExtraClass
        : (modalExtraClass ? 'wide-modal' : '');

    return `
        <div class="lms-neo-modal ${extraCls}">
            <div class="lms-modal-topbar">
                <div class="lms-hero-brand">
                    <div class="lms-hero-logo-box">
                        ${devilIcon ? `<img src="${devilIcon}" style="width:24px;height:24px;display:block;" alt="Logo">` : LMS_ICONS.bolt(20)}
                    </div>
                    <div class="lms-hero-title-wrap">
                        <h3 class="lms-hero-title">LMS QUIZ Solver.</h3>
                        <div class="lms-hero-sub">
                            <span class="lms-status-dot ${dotClass}"></span>
                            <span>${pageLabel}</span>
                        </div>
                    </div>
                </div>
                <button class="lms-icon-btn" id="lms-modal-close-x" title="Tutup Popup">
                    ${LMS_ICONS.close(16)}
                </button>
            </div>

            <div class="lms-mode-nav">
                <button class="lms-mode-tab ${activeMode === 'attempt' ? 'active-attempt' : ''}" id="lms-nav-attempt">
                    ${LMS_ICONS.bolt(12)}
                    <span>01. Scrape</span>
                </button>
                <button class="lms-mode-tab ${activeMode === 'inject' ? 'active-inject' : ''}" id="lms-nav-inject">
                    ${LMS_ICONS.cpu(12)}
                    <span>02. Injector</span>
                </button>
                <button class="lms-mode-tab ${activeMode === 'review' ? 'active-review' : ''}" id="lms-nav-review">
                    ${LMS_ICONS.award(12)}
                    <span>03. Review</span>
                </button>
            </div>

            <div class="lms-modal-body">
                ${bodyHtml}
            </div>

            ${footerHtml ? `<div class="lms-modal-footer">${footerHtml}</div>` : ''}
        </div>
    `;
}

function attachModalNavHandlers(overlay) {
    const closeBtn = overlay.querySelector('#lms-modal-close-x');
    if (closeBtn) closeBtn.onclick = () => closeInPageModals();

    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeInPageModals();
    });

    const navAttempt = overlay.querySelector('#lms-nav-attempt');
    if (navAttempt) {
        navAttempt.onclick = () => {
            chrome.storage.local.get(['scrapeResult', 'scrapeStructuredData'], (d) => {
                showInPageScrapeResultModal(d.scrapeResult || "", d.scrapeStructuredData || null);
            });
        };
    }

    const navInject = overlay.querySelector('#lms-nav-inject');
    if (navInject) {
        navInject.onclick = () => showInPagePasteModal();
    }

    const navReview = overlay.querySelector('#lms-nav-review');
    if (navReview) {
        navReview.onclick = () => showInPageReviewModal();
    }
}

// ========================================================
// IN-PAGE MODAL 1: 01. ATTEMPT - AUTO-SCRAPE & EKSPOR SOAL
// ========================================================
function showInPageScrapeResultModal(finalResult, structuredData) {
    ensureInjectedStyles();
    closeInPageModals();

    const hasResult = Boolean(finalResult && finalResult.trim().length > 0);
    const hasImages = Boolean(structuredData && structuredData.hasImages && structuredData.totalImages > 0);
    const totalImages = structuredData ? (structuredData.totalImages || 0) : 0;
    const qCount = (structuredData && structuredData.questions) ? structuredData.questions.length : 0;

    let cardContent = '';
    if (!hasResult) {
        cardContent = `
            <button class="lms-neo-btn btn-green" id="lms-btn-run-scrape-now">
                ${LMS_ICONS.play(15)}
                <span>1. Mulai Auto-Scrape Sekarang</span>
            </button>
        `;
    } else if (hasImages) {
        cardContent = `
            <div class="lms-scrape-alert pink">
                ${LMS_ICONS.image(16)}
                <span>Terdeteksi ${totalImages} Gambar pada Soal — Unduh .DOCX atau .PDF agar gambar terbaca AI.</span>
            </div>

            <div class="lms-btn-group-row" style="margin-top:0 !important;">
                <button class="lms-neo-btn btn-yellow" id="lms-btn-modal-pdf">
                    ${LMS_ICONS.fileText(15)}
                    <span>Unduh .PDF</span>
                </button>
                <button class="lms-neo-btn btn-purple" id="lms-btn-modal-docx">
                    ${LMS_ICONS.fileWord(15)}
                    <span>Unduh .DOCX</span>
                </button>
            </div>

            <button class="lms-neo-btn btn-white" id="lms-btn-modal-zip" style="margin-top:8px;">
                ${LMS_ICONS.image(15)}
                <span>Unduh Semua Gambar (${totalImages} File .ZIP)</span>
            </button>

            <button class="lms-neo-btn btn-white" id="lms-btn-modal-copy" style="margin-top:8px;">
                ${LMS_ICONS.copy(14)}
                <span>Salin Teks Saja</span>
            </button>

            <div class="lms-preview-box">
                <div class="lms-preview-header">
                    <span>Cuplikan Prompt &amp; Soal</span>
                    <span>${finalResult.length} Karakter</span>
                </div>
                <pre class="lms-preview-content">${escapeHtml(finalResult.slice(0, 320))}...</pre>
            </div>
        `;
    } else {
        cardContent = `
            <div class="lms-scrape-alert green">
                ${LMS_ICONS.checkCircle(16)}
                <span>Kuis Siap (${qCount} Soal Hanya Teks) — Prompt AI sudah diformat otomatis.</span>
            </div>

            <button class="lms-neo-btn btn-green" id="lms-btn-modal-copy">
                ${LMS_ICONS.copy(15)}
                <span>Salin Teks Soal (Default)</span>
            </button>

            <div class="lms-btn-group-row">
                <button class="lms-neo-btn btn-yellow" id="lms-btn-modal-pdf">
                    ${LMS_ICONS.fileText(15)}
                    <span>Unduh .PDF</span>
                </button>
                <button class="lms-neo-btn btn-purple" id="lms-btn-modal-docx">
                    ${LMS_ICONS.fileWord(15)}
                    <span>Unduh .DOCX</span>
                </button>
            </div>

            <div class="lms-preview-box">
                <div class="lms-preview-header">
                    <span>Cuplikan Prompt &amp; Soal</span>
                    <span>${finalResult.length} Karakter</span>
                </div>
                <pre class="lms-preview-content">${escapeHtml(finalResult.slice(0, 320))}...</pre>
            </div>
        `;
    }

    const bodyHtml = `
        <div class="lms-folder-card card-attempt">
            <div class="lms-folder-tab">
                ${LMS_ICONS.bolt(11)}
                <span>01. ATTEMPT</span>
            </div>
            <div class="lms-folder-card-body">
                <div class="lms-card-header-row">
                    <div class="lms-card-icon-box">
                        ${LMS_ICONS.fileDown(20)}
                    </div>
                    <div class="lms-card-meta-pill">
                        <span>Multi-Page</span>
                        ${hasResult ? `<span class="lms-badge-pill">${qCount} SOAL</span>` : ''}
                    </div>
                </div>
                <h3 class="lms-card-title">Auto-Scrape Soal</h3>
                <p class="lms-card-desc">Salin teks prompt atau unduh dokumen soal kuis. Hasil tetap tersimpan di ekstensi.</p>
                ${cardContent}
            </div>
        </div>
    `;

    const footerHtml = hasResult ? `
        <button class="lms-neo-btn btn-purple" id="lms-btn-to-paste-modal">
            <span>Lanjut ke Auto-Fill Jawaban</span>
            ${LMS_ICONS.arrowRight(15)}
        </button>
    ` : '';

    const overlay = document.createElement('div');
    overlay.id = 'lms-solver-modal-overlay';
    overlay.innerHTML = buildInPageModalShell('attempt', bodyHtml, footerHtml);
    document.body.appendChild(overlay);
    attachModalNavHandlers(overlay);

    const btnRunScrape = overlay.querySelector('#lms-btn-run-scrape-now');
    if (btnRunScrape) {
        btnRunScrape.onclick = () => {
            if (!window.location.href.includes('attempt.php')) {
                showInPageToast("Buka halaman attempt.php terlebih dahulu untuk scrape soal!", "warning");
                return;
            }
            closeInPageModals();
            chrome.storage.local.set({ isAutoScraping: true, scrapedQuestions: "", scrapedQuestionsData: [] }, () => {
                performScrapeStep();
            });
        };
    }

    const btnCopy = overlay.querySelector('#lms-btn-modal-copy');
    if (btnCopy) {
        btnCopy.onclick = async () => {
            const ok = await copyToClipboard(finalResult);
            if (ok) {
                btnCopy.className = 'lms-neo-btn btn-green';
                btnCopy.innerHTML = `${LMS_ICONS.check(15)}<span>Berhasil Disalin ke Clipboard!</span>`;
                showInPageToast("Teks soal tersalin! Membuka form Auto-Fill...");
            }
            setTimeout(() => {
                closeInPageModals();
                showInPagePasteModal();
            }, 380);
        };
    }

    const btnDocx = overlay.querySelector('#lms-btn-modal-docx');
    if (btnDocx) {
        btnDocx.onclick = async () => {
            btnDocx.disabled = true;
            btnDocx.innerHTML = `${LMS_ICONS.clock(14)}<span>Menyiapkan .DOCX...</span>`;
            try {
                await generateDocxDocument(structuredData);
                showInPageToast("File DOCX berhasil diunduh!");
            } catch (e) {
                console.error("Gagal buat DOCX:", e);
                showInPageToast("Gagal membuat file DOCX!", "error");
            }
            setTimeout(() => {
                closeInPageModals();
                showInPagePasteModal();
            }, 500);
        };
    }

    const btnPdf = overlay.querySelector('#lms-btn-modal-pdf');
    if (btnPdf) {
        btnPdf.onclick = async () => {
            btnPdf.disabled = true;
            btnPdf.innerHTML = `${LMS_ICONS.clock(14)}<span>Menyiapkan .PDF...</span>`;
            try {
                await generatePdfDocument(structuredData);
                showInPageToast("File PDF berhasil diunduh!");
            } catch (e) {
                console.error("Gagal buat PDF:", e);
                showInPageToast("Gagal membuat file PDF!", "error");
            }
            setTimeout(() => {
                closeInPageModals();
                showInPagePasteModal();
            }, 500);
        };
    }

    const btnZip = overlay.querySelector('#lms-btn-modal-zip');
    if (btnZip) {
        btnZip.onclick = async () => {
            await downloadQuizImages(structuredData);
            setTimeout(() => {
                closeInPageModals();
                showInPagePasteModal();
            }, 500);
        };
    }

    const btnToPaste = overlay.querySelector('#lms-btn-to-paste-modal');
    if (btnToPaste) {
        btnToPaste.onclick = () => {
            closeInPageModals();
            showInPagePasteModal();
        };
    }
}

// ========================================================
// IN-PAGE MODAL 2: 02. INJECTOR (STEP 2A -> STEP 2B -> STEP 2C)
// ========================================================
function getQuestionTypeDisplayLabel(type) {
    switch (type) {
        case 'single': return 'Pilgan';
        case 'true_false': return 'True/False';
        case 'multi': return 'Multi-Pilih';
        case 'matching': return 'Matching';
        case 'essay': return 'Isian/Essay';
        default: return 'Soal';
    }
}

function resetInjectSessionStorage(callback) {
    clearVerificationPreviewHighlights();
    if (typeof clearQuizNavColors === 'function') clearQuizNavColors();
    chrome.storage.local.remove([
        'savedAnswers',
        'consumedEntryIndexes',
        'injectAuditLog',
        'lastInjectSummary',
        'injectSessionStats',
        'verificationDecisions',
        'isAutoFilling'
    ], () => {
        if (typeof callback === 'function') callback();
    });
}

function navigateToQuestionNumber(questionNo) {
    const targetNo = String(questionNo || '').trim();
    if (!targetNo) return;

    // 1. Cek apakah soal berada pada halaman aktif saat ini
    const currentQuestions = Array.from(document.querySelectorAll('.que'));
    const localMatch = currentQuestions.find((q, idx) => {
        const qn = q.querySelector('.qno')?.innerText.trim() || String(idx + 1);
        return qn === targetNo;
    });

    if (localMatch) {
        closeInPageModals();
        localMatch.scrollIntoView({ behavior: 'smooth', block: 'center' });
        localMatch.classList.add('lms-solver-preview-focus');
        setTimeout(() => localMatch.classList.remove('lms-solver-preview-focus'), 2400);
        return;
    }

    // 2. Jika berada di halaman lain, cari tombol navigasi soal Moodle (.qnbutton)
    const navButtons = Array.from(document.querySelectorAll('#mod_quiz_navblock .qnbutton, .qn_buttons .qnbutton, a.qnbutton'));
    const targetBtn = navButtons.find(btn => {
        const clone = btn.cloneNode(true);
        clone.querySelectorAll('.accesshide, .sr-only, .thispageholder, .trafficlight').forEach(el => el.remove());
        const numTxt = clone.innerText.replace(/\D+/g, '').trim();
        return numTxt === targetNo;
    });

    if (targetBtn) {
        closeInPageModals();
        if (targetBtn.href) {
            window.location.href = targetBtn.href;
        } else {
            targetBtn.click();
        }
    } else {
        showInPageToast(`Navigasi Soal No. ${targetNo} tidak ditemukan di halaman ini.`, "warning");
    }
}

// TAHAP 2A: INPUT JAWABAN AI
function showInPagePasteModal() {
    ensureInjectedStyles();
    closeInPageModals();

    chrome.storage.local.get(['savedAnswers', 'previousAnswers', 'lastInjectSummary'], (data) => {
        const draftAnswers = data.savedAnswers || "";
        const prevAnswers = (data.previousAnswers || "").trim();
        const hasSummary = Boolean(data.lastInjectSummary && typeof data.lastInjectSummary === 'object');
        const initialParsed = summarizeParsedInput(draftAnswers);
        const initBadgeClass = initialParsed.state === 'ok' ? 'green' : (initialParsed.state === 'invalid' ? 'pink' : '');

        const bodyHtml = `
            <div class="lms-folder-card card-inject">
                <div class="lms-folder-tab">
                    ${LMS_ICONS.cpu(11)}
                    <span>02. INJECTOR — TAHAP 2A</span>
                </div>
                <div class="lms-folder-card-body">
                    <div class="lms-card-header-row">
                        <div class="lms-card-icon-box">
                            ${LMS_ICONS.target(20)}
                        </div>
                        <div class="lms-card-meta-pill">
                            <span>Zero False Positive</span>
                            <span class="lms-badge-pill ${initBadgeClass}" id="lms-live-parser-badge">${escapeHtml(initialParsed.label)}</span>
                        </div>
                    </div>
                    <h3 class="lms-card-title">Input Jawaban AI</h3>
                    <p class="lms-card-desc">Tempel jawaban AI (Teks bernomor atau JSON). Sistem memverifikasi kecocokan teks sebelum menyentuh kuis.</p>

                    <textarea id="lms-paste-textarea" class="lms-neo-textarea" spellcheck="false" autocomplete="off" data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" placeholder="# Paste jawaban AI (Teks atau JSON) di sini...&#10;1. a. Event-based coordination&#10;2. False&#10;3. a. Opsi 1 | c. Opsi 3&#10;4. a. Sub A: Opsi 1 | b. Sub B: Opsi 2&#10;5. SDD">${escapeHtml(draftAnswers)}</textarea>

                    <div class="lms-textarea-quick-bar">
                        <button type="button" class="lms-quick-chip" id="lms-btn-paste-clipboard">
                            ${LMS_ICONS.clipboard(12)}
                            <span>Paste Clipboard</span>
                        </button>
                        <button type="button" class="lms-quick-chip" id="lms-btn-toggle-cheatsheet">
                            ${LMS_ICONS.info(12)}
                            <span>Contoh Format</span>
                        </button>
                        <button type="button" class="lms-quick-chip" id="lms-btn-clear-paste">
                            ${LMS_ICONS.trash(12)}
                            <span>Bersihkan</span>
                        </button>
                        ${prevAnswers ? `
                        <button type="button" class="lms-quick-chip" id="lms-btn-use-prev-answers">
                            ${LMS_ICONS.rotateCcw(12)}
                            <span>Gunakan yang Sebelumnya</span>
                        </button>
                        ` : ''}
                        ${hasSummary ? `
                        <button type="button" class="lms-quick-chip" id="lms-btn-open-last-stats">
                            ${LMS_ICONS.barChart(12)}
                            <span>Statistik Sesi</span>
                        </button>
                        ` : ''}
                    </div>

                    <div id="lms-cheatsheet-box" class="lms-cheatsheet-box" style="display:none;">
                        <div class="lms-cheatsheet-item"><b>Ada Huruf Opsi:</b> <code>1. a. Teks Jawaban</code></div>
                        <div class="lms-cheatsheet-item"><b>Tanpa Huruf (True/False):</b> <code>2. False</code></div>
                        <div class="lms-cheatsheet-item"><b>Checkbox (Pilih Banyak):</b> <code>3. a. Opsi 1 | c. Opsi 3</code></div>
                        <div class="lms-cheatsheet-item"><b>Menjodohkan / Sub-soal:</b> <code>4. a. Sub A: Opsi 1 | b. Sub B: Opsi 2</code></div>
                        <div class="lms-cheatsheet-item"><b>Isian Singkat / JSON:</b> <code>5. SDD</code> / <code>[{"no":1,"answer":"a. Teks"}]</code></div>
                    </div>

                    <button type="button" class="lms-neo-btn btn-purple" id="lms-btn-start-inject">
                        ${LMS_ICONS.shieldCheck(15)}
                        <span>Verifikasi Jawaban</span>
                    </button>
                </div>
            </div>
        `;

        const overlay = document.createElement('div');
        overlay.id = 'lms-solver-modal-overlay';
        overlay.innerHTML = buildInPageModalShell('inject', bodyHtml);
        document.body.appendChild(overlay);
        attachModalNavHandlers(overlay);

        const textarea = overlay.querySelector('#lms-paste-textarea');
        const liveBadge = overlay.querySelector('#lms-live-parser-badge');

        const refreshLiveBadge = (rawVal) => {
            if (!liveBadge) return;
            const info = summarizeParsedInput(rawVal);
            liveBadge.textContent = info.label;
            liveBadge.className = `lms-badge-pill ${info.state === 'ok' ? 'green' : (info.state === 'invalid' ? 'pink' : '')}`;
        };

        textarea.focus();

        textarea.addEventListener('input', () => {
            const val = textarea.value;
            refreshLiveBadge(val);
            if (val.trim()) chrome.storage.local.set({ savedAnswers: val });
            else chrome.storage.local.remove(['savedAnswers']);
        });

        const btnToggleCheat = overlay.querySelector('#lms-btn-toggle-cheatsheet');
        const cheatBox = overlay.querySelector('#lms-cheatsheet-box');
        if (btnToggleCheat && cheatBox) {
            btnToggleCheat.onclick = () => {
                cheatBox.style.display = cheatBox.style.display === 'none' ? 'flex' : 'none';
            };
        }

        const btnPasteClip = overlay.querySelector('#lms-btn-paste-clipboard');
        if (btnPasteClip) {
            btnPasteClip.onclick = async () => {
                const clipText = await readFromClipboard();
                if (clipText) {
                    textarea.value = clipText;
                    refreshLiveBadge(clipText);
                    chrome.storage.local.set({ savedAnswers: clipText });
                    showInPageToast("Berhasil ditempel dari Clipboard!");
                } else {
                    showInPageToast("Gunakan Ctrl+V pada kolom teks.", "warning");
                    textarea.focus();
                }
            };
        }

        const btnClear = overlay.querySelector('#lms-btn-clear-paste');
        if (btnClear) {
            btnClear.onclick = () => {
                textarea.value = "";
                refreshLiveBadge("");
                chrome.storage.local.remove(['savedAnswers', 'isAutoFilling']);
                showInPageToast("Input dibersihkan!");
                textarea.focus();
            };
        }

        const btnUsePrev = overlay.querySelector('#lms-btn-use-prev-answers');
        if (btnUsePrev && prevAnswers) {
            btnUsePrev.onclick = () => {
                textarea.value = prevAnswers;
                refreshLiveBadge(prevAnswers);
                chrome.storage.local.set({ savedAnswers: prevAnswers });
                showInPageToast("Jawaban sebelumnya dimuat!");
                textarea.focus();
            };
        }

        const btnStats = overlay.querySelector('#lms-btn-open-last-stats');
        if (btnStats && data.lastInjectSummary) {
            btnStats.onclick = () => {
                showInPageInjectStatsModal(data.lastInjectSummary);
            };
        }

        const btnVerify = overlay.querySelector('#lms-btn-start-inject');
        if (btnVerify) {
            btnVerify.onclick = () => {
                const text = textarea.value.trim();
                if (!text) {
                    showInPageToast("Paste jawaban AI terlebih dahulu!", "warning");
                    textarea.focus();
                    return;
                }
                chrome.storage.local.set({ savedAnswers: text }, () => {
                    if (!window.location.href.includes('attempt.php')) {
                        showInPageToast("Jawaban disimpan! Buka halaman attempt.php untuk verifikasi jawaban.", "warning");
                        return;
                    }
                    const parsedInfo = summarizeParsedInput(text);
                    if (parsedInfo.state === 'invalid') {
                        showInPageToast("Format jawaban tidak terdeteksi! Periksa contoh format.", "warning");
                        return;
                    }
                    showInPageVerificationModal(text);
                });
            };
        }
    });
}

// Helper: Tentukan jumlah kolom dinamis Tahap 2B (<=10: 2, <=15: 3, <=20: 4, >=21: 5)
function getVerificationGridColumns(totalCount) {
    if (totalCount <= 10) return 2;
    if (totalCount <= 15) return 3;
    if (totalCount <= 20) return 4;
    return 5;
}

// Helper: Cek apakah halaman aktif saat ini adalah halaman yang memuat Soal No. 1
function isOnFirstQuestionPage() {
    const q1Nav = findQuizNavButtonByNo('1')
        || document.querySelector('#mod_quiz_navblock .qn_buttons .qnbutton[data-quiz-page="0"]');
    if (q1Nav && q1Nav.classList.contains('thispage')) return true;
    const firstQEl = document.querySelector('.que .qno');
    if (firstQEl && firstQEl.innerText.trim() === '1') return true;
    return false;
}

// Helper: Arahkan halaman ke Soal No. 1 dengan mengklik langsung tombol navigasi soal No. 1 di #mod_quiz_navblock
function navigateToFirstQuestionPage() {
    const q1Btn = findQuizNavButtonByNo('1')
        || document.querySelector('#mod_quiz_navblock .qn_buttons .qnbutton[data-quiz-page="0"]')
        || document.querySelector('#mod_quiz_navblock .qn_buttons .qnbutton');

    if (q1Btn) {
        if (typeof q1Btn.click === 'function') {
            q1Btn.click();
            return true;
        }
        const rawHref = q1Btn.getAttribute('href') || q1Btn.href || '';
        if (rawHref && rawHref.includes('attempt.php')) {
            window.location.href = rawHref.replace(/#.*$/, '');
            return true;
        }
    }
    if (window.location.search.includes('page=')) {
        window.location.search = window.location.search.replace(/page=\d+/, 'page=0');
        return true;
    }
    return false;
}

// Helper: Ringkasan huruf opsi + potongan teks jawaban untuk kartu minimalis 2B
function getMiniCardDisplayParts(item) {
    if (!item) return { letter: "", snippet: "-" };
    if (item.type === 'single' || item.type === 'true_false') {
        const sel = item.selectedOptions && item.selectedOptions[0] ? item.selectedOptions[0] : null;
        if (!sel) return { letter: "", snippet: item.aiRawTarget ? item.aiRawTarget.slice(0, 42) : "-" };
        return {
            letter: sel.letter ? `${sel.letter.toLowerCase()}.` : "",
            snippet: sel.text || sel.cleanedText || "-"
        };
    }
    if (item.type === 'multi') {
        const sels = item.selectedOptions || [];
        if (sels.length === 0) return { letter: "", snippet: "-" };
        const joined = sels.map(s => `${s.letter ? `${s.letter.toLowerCase()}. ` : ''}${s.text}`).join(' | ');
        return { letter: "", snippet: joined };
    }
    if (item.type === 'matching') {
        const subs = item.subItems || [];
        const filled = subs.filter(s => s.matchedOption);
        if (filled.length === 0) return { letter: "", snippet: "-" };
        const joined = filled.map(s => `${s.subLetter}: ${s.matchedOption.text}`).join(' | ');
        return { letter: "", snippet: joined };
    }
    if (item.type === 'essay') {
        return { letter: "", snippet: (item.essayText || "").trim() || "-" };
    }
    return { letter: "", snippet: "-" };
}

// TAHAP 2B: VERIFIKASI JAWABAN (GRID MINIMALIS 2-5 KOLOM, SELURUH SOAL, CLICK-TO-EDIT)
function showInPageVerificationModal(answersText, prebuiltPlan = null) {
    ensureInjectedStyles();
    closeInPageModals();

    const loadAndRender = (rawAnswers) => {
        if (!window.location.href.includes('attempt.php')) {
            showInPageToast("Buka halaman attempt.php terlebih dahulu untuk verifikasi jawaban.", "warning");
            showInPagePasteModal();
            return;
        }

        chrome.storage.local.get(['skipAlreadyAnswered', 'scrapeStructuredData', 'verificationDecisions'], (pref) => {
            let skipAlreadyAnswered = pref.skipAlreadyAnswered !== false;
            const plan = Array.isArray(prebuiltPlan)
                ? prebuiltPlan
                : buildFullQuizVerificationPlan(rawAnswers || "", pref.scrapeStructuredData || null, pref.verificationDecisions || null);

            let activeFilter = 'all';
            let selectedEditIdx = null;

            if (plan.length === 0) {
                showInPageToast("Tidak ditemukan soal kuis untuk diverifikasi.", "warning");
                showInPagePasteModal();
                return;
            }

            const recomputeMatchingParentState = (item) => {
                if (item.type !== 'matching' || !Array.isArray(item.subItems)) return;
                const allValid = item.subItems.length > 0 && item.subItems.every(s => s.status === 'VALID');
                const allFailed = item.subItems.length > 0 && item.subItems.every(s => s.status === 'FAILED');
                item.isManualOverride = item.subItems.some(s => s.isManualOverride);
                if (allValid) {
                    item.status = 'VALID';
                    item.checked = item.subItems.every(s => s.checked);
                } else if (allFailed) {
                    item.status = 'FAILED';
                    item.checked = false;
                } else {
                    item.status = 'NEEDS_REVIEW';
                    item.checked = item.subItems.every(s => s.checked);
                }
                const sumScores = item.subItems.reduce((acc, s) => acc + (s.score || 0), 0);
                item.score = item.subItems.length > 0 ? Math.round(sumScores / item.subItems.length) : 0;
            };

            const renderEditorDrawerHtml = (idx) => {
                if (idx === null || idx === undefined || !plan[idx]) return '';
                const item = plan[idx];

                let editorBody = '';
                if (item.type === 'single' || item.type === 'true_false') {
                    const sel = item.selectedOptions && item.selectedOptions[0] ? item.selectedOptions[0] : null;
                    const noteHtml = (!item.isManualOverride && item.status !== 'VALID') ? `
                        <div class="lms-verif-ai-note">
                            <div><b>AI:</b> ${escapeHtml(item.aiRawTarget || '(Kosong)')}</div>
                            ${item.reason ? `<div>${escapeHtml(item.reason)}</div>` : ''}
                        </div>
                    ` : '';
                    const selectOptsHtml = (item.availableOptions || []).map(opt => {
                        const isSel = sel && sel.index === opt.index;
                        const lbl = `${opt.letter ? `${opt.letter.toLowerCase()}. ` : ''}${opt.text}`;
                        return `<option value="${opt.index}" ${isSel ? 'selected' : ''}>${escapeHtml(lbl)}</option>`;
                    }).join('');

                    editorBody = `
                        ${noteHtml}
                        <select class="lms-override-select" data-override-single="${idx}">
                            <option value="">-- Pilih Opsi Jawaban --</option>
                            ${selectOptsHtml}
                        </select>
                    `;
                } else if (item.type === 'multi') {
                    const selectedIdxSet = new Set((item.selectedOptions || []).map(o => o.index));
                    const noteHtml = (!item.isManualOverride && item.status !== 'VALID') ? `
                        <div class="lms-verif-ai-note">
                            <div><b>AI:</b> ${escapeHtml(item.aiRawTarget || '(Kosong)')}</div>
                            ${item.reason ? `<div>${escapeHtml(item.reason)}</div>` : ''}
                        </div>
                    ` : '';
                    const multiRowsHtml = (item.availableOptions || []).map(opt => {
                        const isTick = selectedIdxSet.has(opt.index);
                        const lbl = `${opt.letter ? `${opt.letter.toLowerCase()}. ` : ''}${opt.text}`;
                        return `
                            <label class="lms-multi-opt-row">
                                <input type="checkbox" class="lms-verif-checkbox" data-override-multi="${idx}:${opt.index}" ${isTick ? 'checked' : ''}>
                                <span>${escapeHtml(lbl)}</span>
                            </label>
                        `;
                    }).join('');
                    editorBody = `${noteHtml}<div class="lms-multi-opt-list">${multiRowsHtml}</div>`;
                } else if (item.type === 'matching') {
                    const subHtml = (item.subItems || []).map((sub, sIdx) => {
                        const subOptsHtml = (sub.availableOptions || []).map(opt => {
                            const isSel = sub.matchedOption && sub.matchedOption.value === opt.value;
                            return `<option value="${escapeHtml(opt.value)}" ${isSel ? 'selected' : ''}>${escapeHtml(opt.text)}</option>`;
                        }).join('');
                        return `
                            <div class="lms-subitem-row">
                                <div class="lms-subitem-top">
                                    <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin:0;">
                                        <input type="checkbox" class="lms-verif-checkbox" data-sub-check="${idx}:${sIdx}" ${sub.checked ? 'checked' : ''}>
                                        <span class="lms-subitem-label">${escapeHtml(sub.subLetter)}. ${escapeHtml(sub.subLabel)}</span>
                                    </label>
                                </div>
                                <select class="lms-override-select" data-override-match="${idx}:${sIdx}">
                                    <option value="">-- Pilih Jawaban --</option>
                                    ${subOptsHtml}
                                </select>
                            </div>
                        `;
                    }).join('');
                    editorBody = `<div class="lms-subitem-list">${subHtml}</div>`;
                } else if (item.type === 'essay') {
                    editorBody = `
                        <input type="text" class="lms-essay-mini-input" data-override-essay="${idx}" spellcheck="false" autocomplete="off" value="${escapeHtml(item.essayText || '')}" placeholder="Ketik jawaban isian...">
                    `;
                }

                return `
                    <div class="lms-verif-editor-drawer" id="lms-verif-editor-drawer">
                        <div class="lms-verif-editor-head">
                            <span class="lms-verif-editor-title">
                                ${LMS_ICONS.edit(13)}
                                <span>Koreksi Soal No. ${escapeHtml(item.questionNo)}</span>
                            </span>
                            <div style="display:inline-flex;gap:6px;align-items:center;">
                                <button type="button" class="lms-quick-chip" data-jump-editor-q="${escapeHtml(item.questionNo)}">
                                    ${LMS_ICONS.arrowUpRight(11)}
                                    <span>Ke Soal</span>
                                </button>
                                <button type="button" class="lms-quick-chip" id="lms-btn-close-editor">
                                    ${LMS_ICONS.close(11)}
                                </button>
                            </div>
                        </div>
                        ${editorBody}
                    </div>
                `;
            };

            const renderModal = () => {
                try {
                    applyVerificationPreviewHighlights(plan);
                } catch (hlErr) {
                    console.warn("LMS Solver preview highlight warning:", hlErr);
                }

                const counts = {
                    all: plan.length,
                    valid: plan.filter(it => it.status === 'VALID').length,
                    review: plan.filter(it => it.status === 'NEEDS_REVIEW').length,
                    failed: plan.filter(it => it.status === 'FAILED').length
                };

                const colCount = getVerificationGridColumns(plan.length);
                const colsClass = `cols-${colCount}`;

                const filteredItems = plan.map((item, idx) => ({ item, idx })).filter(({ item }) => {
                    if (activeFilter === 'valid') return item.status === 'VALID';
                    if (activeFilter === 'review') return item.status === 'NEEDS_REVIEW';
                    if (activeFilter === 'failed') return item.status === 'FAILED';
                    return true;
                });

                const cardsHtml = filteredItems.length === 0 ? `
                    <div class="lms-verif-target-box" style="grid-column: 1 / -1; text-align:center !important; padding:14px !important;">
                        Tidak ada soal pada filter ini.
                    </div>
                ` : filteredItems.map(({ item, idx }) => {
                    const cardStatusClass = item.isManualOverride
                        ? 'status-manual'
                        : (item.status === 'VALID' ? 'status-valid' : (item.status === 'NEEDS_REVIEW' ? 'status-review' : 'status-failed'));
                    const isSelectedCls = selectedEditIdx === idx ? 'is-selected' : '';
                    const parts = getMiniCardDisplayParts(item);

                    return `
                        <div class="lms-verif-card-mini ${cardStatusClass} ${isSelectedCls}" data-open-editor="${idx}" title="Klik untuk koreksi Soal ${escapeHtml(item.questionNo)}">
                            <input type="checkbox" class="lms-verif-checkbox" data-main-check="${idx}" ${item.checked ? 'checked' : ''}>
                            <div class="lms-verif-mini-body">
                                <div class="lms-verif-mini-top">
                                    <span class="lms-verif-mini-num">${escapeHtml(item.questionNo)}.</span>
                                    ${parts.letter ? `<span class="lms-verif-mini-letter">${escapeHtml(parts.letter)}</span>` : ''}
                                </div>
                                <div class="lms-verif-mini-snippet">${escapeHtml(parts.snippet)}</div>
                            </div>
                        </div>
                    `;
                }).join('');

                const bodyHtml = `
                    <div class="lms-folder-card card-inject">
                        <div class="lms-folder-tab">
                            ${LMS_ICONS.shieldCheck(11)}
                            <span>02. INJECTOR — TAHAP 2B</span>
                        </div>
                        <div class="lms-folder-card-body">
                            <div class="lms-verif-topbar">
                                <button type="button" class="lms-btn-back-edit" id="lms-btn-edit-answers">
                                    ${LMS_ICONS.arrowLeft(13)}
                                    <span>Edit Teks</span>
                                </button>
                                <span class="lms-badge-pill purple">${plan.length} SOAL</span>
                            </div>

                            <div class="lms-filter-tabs">
                                <button type="button" class="lms-filter-tab ${activeFilter === 'all' ? 'active-all' : ''}" data-filter="all">
                                    <span>Semua (${counts.all})</span>
                                </button>
                                <button type="button" class="lms-filter-tab ${activeFilter === 'valid' ? 'active-valid' : ''}" data-filter="valid">
                                    <span>Valid (${counts.valid})</span>
                                </button>
                                <button type="button" class="lms-filter-tab ${activeFilter === 'review' ? 'active-review' : ''}" data-filter="review">
                                    <span>Cek (${counts.review})</span>
                                </button>
                                <button type="button" class="lms-filter-tab ${activeFilter === 'failed' ? 'active-failed' : ''}" data-filter="failed">
                                    <span>Gagal (${counts.failed})</span>
                                </button>
                            </div>

                            <div class="lms-verif-grid ${colsClass}">
                                ${cardsHtml}
                            </div>

                            ${renderEditorDrawerHtml(selectedEditIdx)}
                        </div>
                    </div>
                `;

                const footerHtml = `
                    <div class="lms-verif-footer-col">
                        <label class="lms-skip-toggle-row">
                            <input type="checkbox" class="lms-verif-checkbox" id="lms-chk-skip-filled" ${skipAlreadyAnswered ? 'checked' : ''}>
                            <span>Lewati soal yang sudah terisi</span>
                        </label>
                        <button type="button" class="lms-neo-btn btn-purple" id="lms-btn-execute-inject">
                            ${LMS_ICONS.bolt(15)}
                            <span>Inject Jawaban</span>
                        </button>
                    </div>
                `;

                let overlay = document.getElementById('lms-solver-modal-overlay');
                if (!overlay) {
                    overlay = document.createElement('div');
                    overlay.id = 'lms-solver-modal-overlay';
                    document.body.appendChild(overlay);
                }
                overlay.innerHTML = buildInPageModalShell('inject', bodyHtml, footerHtml, `wide-modal ${colsClass}`);
                attachModalNavHandlers(overlay);

                // Tombol kembali "Edit Teks"
                const btnBackEdit = overlay.querySelector('#lms-btn-edit-answers');
                if (btnBackEdit) {
                    btnBackEdit.onclick = () => {
                        clearVerificationPreviewHighlights();
                        showInPagePasteModal();
                    };
                }

                // Tab filter
                overlay.querySelectorAll('[data-filter]').forEach(tabBtn => {
                    tabBtn.onclick = () => {
                        activeFilter = tabBtn.getAttribute('data-filter') || 'all';
                        renderModal();
                    };
                });

                // Klik kartu -> buka / tutup panel koreksi (muncul ketika klik)
                overlay.querySelectorAll('[data-open-editor]').forEach(cardEl => {
                    cardEl.onclick = (e) => {
                        if (e.target && e.target.matches && e.target.matches('input[type="checkbox"]')) return;
                        const idx = Number(cardEl.getAttribute('data-open-editor'));
                        selectedEditIdx = (selectedEditIdx === idx) ? null : idx;
                        renderModal();
                    };
                });

                // Tutup panel editor
                const btnCloseEd = overlay.querySelector('#lms-btn-close-editor');
                if (btnCloseEd) {
                    btnCloseEd.onclick = () => {
                        selectedEditIdx = null;
                        renderModal();
                    };
                }

                // Tombol loncat ke soal dari panel editor
                overlay.querySelectorAll('[data-jump-editor-q]').forEach(btn => {
                    btn.onclick = () => {
                        const qNo = btn.getAttribute('data-jump-editor-q');
                        navigateToQuestionNumber(qNo);
                    };
                });

                // Checkbox persetujuan di kartu
                overlay.querySelectorAll('[data-main-check]').forEach(chk => {
                    chk.onclick = (e) => e.stopPropagation();
                    chk.onchange = () => {
                        const qIdx = Number(chk.getAttribute('data-main-check'));
                        const targetItem = plan[qIdx];
                        if (!targetItem) return;
                        targetItem.checked = chk.checked;
                        if (targetItem.type === 'matching' && Array.isArray(targetItem.subItems)) {
                            targetItem.subItems.forEach(s => {
                                s.checked = chk.checked && Boolean(s.matchedOption);
                            });
                        }
                        applyVerificationPreviewHighlights(plan);
                    };
                });

                // Checkbox sub-soal pada matching
                overlay.querySelectorAll('[data-sub-check]').forEach(subChk => {
                    subChk.onchange = () => {
                        const [qIdxStr, sIdxStr] = (subChk.getAttribute('data-sub-check') || '').split(':');
                        const targetItem = plan[Number(qIdxStr)];
                        const sub = targetItem?.subItems?.[Number(sIdxStr)];
                        if (!sub) return;
                        if (subChk.checked && !sub.matchedOption) {
                            subChk.checked = false;
                            showInPageToast("Pilih jawaban dropdown sub-soal terlebih dahulu!", "warning");
                            return;
                        }
                        sub.checked = subChk.checked;
                        targetItem.checked = targetItem.subItems.every(s => s.checked);
                        applyVerificationPreviewHighlights(plan);
                    };
                });

                // Inline Override Single / True-False
                overlay.querySelectorAll('[data-override-single]').forEach(selEl => {
                    selEl.onchange = () => {
                        const qIdx = Number(selEl.getAttribute('data-override-single'));
                        const targetItem = plan[qIdx];
                        if (!targetItem) return;
                        const chosenVal = selEl.value;
                        if (chosenVal === "") return;
                        const chosenOpt = (targetItem.availableOptions || []).find(o => String(o.index) === String(chosenVal));
                        if (chosenOpt) {
                            targetItem.selectedOptions = [chosenOpt];
                            targetItem.isManualOverride = true;
                            targetItem.status = 'VALID';
                            targetItem.checked = true;
                            targetItem.score = 100;
                            targetItem.reason = 'Dipilih secara manual oleh pengguna.';
                            renderModal();
                        }
                    };
                });

                // Inline Override Multi-checkbox
                overlay.querySelectorAll('[data-override-multi]').forEach(mChk => {
                    mChk.onchange = () => {
                        const [qIdxStr, optIdxStr] = (mChk.getAttribute('data-override-multi') || '').split(':');
                        const targetItem = plan[Number(qIdxStr)];
                        if (!targetItem) return;
                        const optObj = (targetItem.availableOptions || []).find(o => String(o.index) === String(optIdxStr));
                        if (!optObj) return;

                        const currentMap = new Map((targetItem.selectedOptions || []).map(o => [o.index, o]));
                        if (mChk.checked) currentMap.set(optObj.index, optObj);
                        else currentMap.delete(optObj.index);

                        targetItem.selectedOptions = Array.from(currentMap.values()).sort((a, b) => a.index - b.index);
                        targetItem.isManualOverride = true;
                        targetItem.checked = targetItem.selectedOptions.length > 0;
                        targetItem.status = targetItem.checked ? 'VALID' : 'FAILED';
                        targetItem.score = targetItem.checked ? 100 : 0;
                        targetItem.matchRatioText = `${targetItem.selectedOptions.length} dipilih manual`;
                        renderModal();
                    };
                });

                // Inline Override Matching
                overlay.querySelectorAll('[data-override-match]').forEach(mSel => {
                    mSel.onchange = () => {
                        const [qIdxStr, sIdxStr] = (mSel.getAttribute('data-override-match') || '').split(':');
                        const targetItem = plan[Number(qIdxStr)];
                        const sub = targetItem?.subItems?.[Number(sIdxStr)];
                        if (!sub) return;
                        const val = mSel.value;
                        const foundOpt = (sub.availableOptions || []).find(o => o.value === val);
                        if (foundOpt) {
                            sub.matchedOption = foundOpt;
                            sub.isManualOverride = true;
                            sub.status = 'VALID';
                            sub.checked = true;
                            sub.score = 100;
                            sub.reason = 'Dipilih manual oleh pengguna.';
                            recomputeMatchingParentState(targetItem);
                            renderModal();
                        }
                    };
                });

                // Inline Edit Essay
                overlay.querySelectorAll('[data-override-essay]').forEach(inp => {
                    inp.oninput = () => {
                        const qIdx = Number(inp.getAttribute('data-override-essay'));
                        const targetItem = plan[qIdx];
                        if (!targetItem) return;
                        targetItem.essayText = inp.value;
                        targetItem.isManualOverride = true;
                        const hasTxt = inp.value.trim().length > 0;
                        targetItem.checked = hasTxt;
                        targetItem.status = hasTxt ? 'VALID' : 'FAILED';
                        targetItem.score = hasTxt ? 100 : 0;
                        const parentChk = overlay.querySelector(`[data-main-check="${qIdx}"]`);
                        if (parentChk) parentChk.checked = hasTxt;
                    };
                });

                // Toggle Lewati soal sudah terisi
                const skipChk = overlay.querySelector('#lms-chk-skip-filled');
                if (skipChk) {
                    skipChk.onchange = () => {
                        skipAlreadyAnswered = skipChk.checked;
                        chrome.storage.local.set({ skipAlreadyAnswered });
                    };
                }

                // Eksekusi Utama: "Inject Jawaban" — otomatis mulai dari Soal No. 1
                const btnExec = overlay.querySelector('#lms-btn-execute-inject');
                if (btnExec) {
                    btnExec.onclick = () => {
                        clearVerificationPreviewHighlights();
                        closeInPageModals();

                        const decisions = serializeVerificationDecisions(plan);
                        const onPageOne = isOnFirstQuestionPage();

                        chrome.storage.local.remove(['injectSessionStats', 'injectAuditLog', 'lastInjectSummary'], () => {
                            chrome.storage.local.set({
                                savedAnswers: rawAnswers,
                                previousAnswers: rawAnswers,
                                skipAlreadyAnswered: skipAlreadyAnswered,
                                verificationDecisions: decisions,
                                isAutoFilling: true
                            }, () => {
                                if (!onPageOne) {
                                    showLmsHud("INJECTOR AKTIF", "Kembali ke Halaman 1 untuk memulai dari Soal No. 1...", 10, "KE NO. 1");
                                    if (navigateToFirstQuestionPage()) {
                                        return;
                                    }
                                }
                                // Sudah di Halaman 1: bangun plan DOM halaman aktif + terapkan keputusan verifikasi 2B
                                const localDomPlan = applyVerificationDecisionsToPlan(buildVerificationPlan(rawAnswers), decisions);
                                executeVerifiedPlan(localDomPlan, { skipAlreadyAnswered });
                            });
                        });
                    };
                }
            };

            renderModal();

            // HOOK B: VERIFIKASI AUTO — jika 100% Hijau (0 kuning, 0 merah), otomatis klik Inject Jawaban
            chrome.storage.local.get(['fullAutoConfig'], (faData) => {
                const cfg = faData.fullAutoConfig || {};
                if (!cfg.autoVerify || plan.length === 0) return;
                const allValid = plan.every(p => p.status === 'VALID' && p.checked);
                if (allValid) {
                    showInPageToast("Auto-Verifikasi: 100% Hijau! Memulai Inject otomatis...");
                    registerTimer(() => {
                        const liveExecBtn = document.querySelector('#lms-btn-execute-inject');
                        if (liveExecBtn) {
                            liveExecBtn.click();
                        }
                    }, 850);
                } else {
                    showInPageToast("Auto-Verifikasi ditahan: ada soal Kuning/Merah. Cek manual dulu.", "warning");
                }
            });
        });
    };

    if (typeof answersText === 'string' && answersText.trim().length > 0) {
        loadAndRender(answersText);
    } else {
        chrome.storage.local.get(['savedAnswers'], (d) => {
            if (!d.savedAnswers || !d.savedAnswers.trim()) {
                showInPagePasteModal();
                return;
            }
            loadAndRender(d.savedAnswers);
        });
    }
}

// TAHAP 2C: STATISTIK & SUMMARY HASIL INJECT
function showInPageInjectStatsModal(summaryInput = null) {
    ensureInjectedStyles();
    closeInPageModals();

    const renderStats = (summary) => {
        if (!summary || typeof summary !== 'object') {
            showInPageToast("Belum ada data statistik sesi inject.", "warning");
            showInPagePasteModal();
            return;
        }

        const totalScanned = summary.totalScanned || 0;
        const totalFilled = summary.totalFilled || 0;
        const fillPercent = summary.fillPercent || 0;
        const counts = summary.counts || { autoValid: 0, manualOverride: 0, skippedFailed: 0, alreadyFilled: 0 };
        const skippedItems = Array.isArray(summary.skippedItems) ? summary.skippedItems : [];
        const tb = summary.typeBreakdown || {};

        const breakdownParts = [];
        if (tb.single?.total) breakdownParts.push(`Pilgan ${tb.single.filled}/${tb.single.total}`);
        if (tb.true_false?.total) breakdownParts.push(`B/S ${tb.true_false.filled}/${tb.true_false.total}`);
        if (tb.multi?.total) breakdownParts.push(`Multi ${tb.multi.filled}/${tb.multi.total}`);
        if (tb.matching?.total) {
            breakdownParts.push(`Matching ${tb.matching.filled}/${tb.matching.total} (${tb.matching.subFilled || 0}/${tb.matching.subTotal || 0} sub)`);
        }
        if (tb.essay?.total) breakdownParts.push(`Isian ${tb.essay.filled}/${tb.essay.total}`);
        const breakdownStr = breakdownParts.length > 0 ? breakdownParts.join(' • ') : '-';

        const domVerifText = summary.domVerifiedTotal > 0
            ? `DOM Terverifikasi: ${summary.domVerifiedPassed}/${summary.domVerifiedTotal} tersimpan`
            : 'Tidak ada mutasi baru (0/0)';

        const skippedBlockHtml = skippedItems.length > 0 ? `
            <div class="lms-skip-panel">
                <div class="lms-scrape-alert pink" style="margin-bottom:6px !important;">
                    ${LMS_ICONS.alertTriangle(15)}
                    <span>Terdapat ${skippedItems.length} item berstatus Di-skip / Gagal. Klik nomor untuk menuju soal:</span>
                </div>
                <div class="lms-skip-chips">
                    ${skippedItems.map(sk => `
                        <button type="button" class="lms-skip-chip" data-jump-qno="${escapeHtml(sk.questionNo)}" title="${escapeHtml(sk.reason || 'Klik untuk menuju soal')}">
                            ${escapeHtml(sk.label)}
                        </button>
                    `).join('')}
                </div>
                <button type="button" class="lms-btn-mini btn-yellow" id="lms-btn-copy-skipped" style="width:100% !important;">
                    ${LMS_ICONS.copy(13)}
                    <span>Salin Daftar Nomor Terlewat</span>
                </button>
            </div>
        ` : `
            <div class="lms-scrape-alert green" style="margin-bottom:0 !important;">
                ${LMS_ICONS.checkCircle(16)}
                <span>Seluruh soal berhasil terisi tanpa ada nomor yang terlewat. Kuis siap di-submit!</span>
            </div>
        `;

        const bodyHtml = `
            <div class="lms-folder-card card-inject">
                <div class="lms-folder-tab">
                    ${LMS_ICONS.barChart(11)}
                    <span>02. INJECTOR — TAHAP 2C</span>
                </div>
                <div class="lms-folder-card-body">
                    <div class="lms-card-header-row">
                        <div class="lms-card-icon-box">
                            ${LMS_ICONS.barChart(20)}
                        </div>
                        <div class="lms-card-meta-pill">
                            <span>Ringkasan Sesi</span>
                            <span class="lms-badge-pill ${skippedItems.length === 0 ? 'green' : 'pink'}">${skippedItems.length === 0 ? 'LENGKAP' : `${skippedItems.length} TERLEWAT`}</span>
                        </div>
                    </div>
                    <h3 class="lms-card-title">Statistik Hasil Inject</h3>
                    <p class="lms-card-desc">Verifikasi akhir sebelum menekan tombol Finish attempt pada halaman kuis.</p>

                    <!-- Blok 1: KPI Utama & 4 Kotak Status -->
                    <div class="lms-kpi-banner">
                        <div class="lms-kpi-top">
                            <span class="lms-kpi-ratio">${totalFilled} / ${totalScanned} Soal Terisi</span>
                            <span class="lms-kpi-pct lms-mono">${fillPercent}%</span>
                        </div>
                        <div class="lms-kpi-bar-track">
                            <div class="lms-kpi-bar-fill" style="width:${Math.min(100, Math.max(0, fillPercent))}%;"></div>
                        </div>
                    </div>

                    <div class="lms-stat-grid-4">
                        <div class="lms-stat-box4 valid">
                            <span class="lms-stat-box4-lbl">Auto-Valid</span>
                            <span class="lms-stat-num">${counts.autoValid || 0}</span>
                        </div>
                        <div class="lms-stat-box4 manual">
                            <span class="lms-stat-box4-lbl">Koreksi Manual</span>
                            <span class="lms-stat-num">${counts.manualOverride || 0}</span>
                        </div>
                        <div class="lms-stat-box4 skipped">
                            <span class="lms-stat-box4-lbl">Di-skip / Gagal</span>
                            <span class="lms-stat-num">${counts.skippedFailed || 0}</span>
                        </div>
                        <div class="lms-stat-box4 already">
                            <span class="lms-stat-box4-lbl">Sudah Terisi</span>
                            <span class="lms-stat-num">${counts.alreadyFilled || 0}</span>
                        </div>
                    </div>

                    <!-- Blok 2: Ringkasan Teknis -->
                    <div class="lms-tech-box">
                        <div class="lms-tech-row">
                            <span>Rata-rata Confidence</span>
                            <span class="lms-tech-val">${summary.avgConfidence || 0}%</span>
                        </div>
                        <div class="lms-tech-row">
                            <span>Post-Inject Verification</span>
                            <span class="lms-tech-val">${escapeHtml(domVerifText)}</span>
                        </div>
                        <div class="lms-tech-row">
                            <span>Tipe Soal</span>
                            <span class="lms-tech-val">${escapeHtml(breakdownStr)}</span>
                        </div>
                        <div class="lms-tech-row">
                            <span>Durasi Total Sesi</span>
                            <span class="lms-tech-val">${escapeHtml(summary.durationText || '0.0 dtk')}</span>
                        </div>
                    </div>

                    <!-- Blok 3: Daftar Soal Terlewat / Banner Siap Submit -->
                    ${skippedBlockHtml}
                </div>
            </div>
        `;

        const footerHtml = `
            <div class="lms-btn-group-row" style="margin-top:0 !important;">
                <button type="button" class="lms-neo-btn btn-white" id="lms-btn-reset-session" style="flex:0.75 !important;">
                    ${LMS_ICONS.refresh(13)}
                    <span>Reset Sesi</span>
                </button>
                <button type="button" class="lms-neo-btn btn-green" id="lms-btn-highlight-finish" style="flex:1.25 !important;">
                    ${LMS_ICONS.flag(14)}
                    <span>Tutup &amp; Sorot Tombol Finish</span>
                </button>
            </div>
        `;

        const overlay = document.createElement('div');
        overlay.id = 'lms-solver-modal-overlay';
        overlay.innerHTML = buildInPageModalShell('inject', bodyHtml, footerHtml, true);
        document.body.appendChild(overlay);
        attachModalNavHandlers(overlay);

        overlay.querySelectorAll('[data-jump-qno]').forEach(chip => {
            chip.onclick = () => {
                const qNo = chip.getAttribute('data-jump-qno');
                navigateToQuestionNumber(qNo);
            };
        });

        const btnCopySkip = overlay.querySelector('#lms-btn-copy-skipped');
        if (btnCopySkip) {
            btnCopySkip.onclick = async () => {
                const textList = skippedItems.map(s => s.label).join(', ');
                const ok = await copyToClipboard(textList);
                if (ok) showInPageToast(`Daftar nomor terlewat disalin: ${textList}`);
            };
        }

        const btnReset = overlay.querySelector('#lms-btn-reset-session');
        if (btnReset) {
            btnReset.onclick = () => {
                resetInjectSessionStorage(() => {
                    showInPageToast("Sesi inject berhasil direset!");
                    showInPagePasteModal();
                });
            };
        }

        const btnHighlightFinish = overlay.querySelector('#lms-btn-highlight-finish');
        if (btnHighlightFinish) {
            btnHighlightFinish.onclick = () => {
                closeInPageModals();
                const finishBtn = findFinishAttemptButton();
                if (finishBtn) {
                    finishBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    finishBtn.classList.add('lms-solver-finish-highlight');
                    triggerClickFx(finishBtn, '#4ADE80');
                    showInPageToast("Silakan klik tombol Finish attempt yang disorot.");
                    setTimeout(() => finishBtn.classList.remove('lms-solver-finish-highlight'), 6500);
                } else {
                    showInPageToast("Tombol Finish attempt berada di halaman terakhir kuis.", "warning");
                }
            };
        }
    };

    if (summaryInput) {
        renderStats(summaryInput);
    } else {
        chrome.storage.local.get(['lastInjectSummary'], (d) => {
            renderStats(d.lastInjectSummary || null);
        });
    }
}

// ========================================================
// IN-PAGE MODAL 3: 03. REVIEW - SCRAPE HASIL & LAPORAN KUIS
// ========================================================
function showInPageReviewModal(initialReviewData = null, autoOpenReport = false) {
    ensureInjectedStyles();
    closeInPageModals();

    const renderWithData = (reviewData) => {
        const hasReview = Boolean(reviewData && reviewData.questions && reviewData.questions.length > 0);
        let gradeDisplay = "100";
        if (hasReview) {
            let gradeRaw = reviewData.summary?.grade || `${reviewData.correctCount}/${reviewData.totalQuestions}`;
            let gm = String(gradeRaw).match(/([\d.,]+)/);
            gradeDisplay = gm ? gm[1] : gradeRaw;
        }

        const reviewResultHtml = hasReview ? `
            <div class="lms-review-box" id="lms-inpage-review-box">
                <div class="lms-stats-grid">
                    <div class="lms-stat-item grade-stat">
                        <div class="lms-stat-label">Nilai</div>
                        <div class="lms-stat-value">${escapeHtml(String(gradeDisplay))}</div>
                    </div>
                    <div class="lms-stat-item">
                        <div class="lms-stat-label">Total Soal</div>
                        <div class="lms-stat-value">${reviewData.totalQuestions || 0}</div>
                    </div>
                    <div class="lms-stat-item">
                        <div class="lms-stat-label">Benar</div>
                        <div class="lms-stat-value">${reviewData.correctCount || 0}</div>
                    </div>
                </div>

                <div class="lms-action-row-mini">
                    <button class="lms-btn-mini btn-yellow" id="lms-rev-copy-quick" title="Salin kunci singkat siap inject">
                        ${LMS_ICONS.copy(13)}
                        <span>Kunci Singkat</span>
                    </button>
                    <button class="lms-btn-mini btn-green" id="lms-rev-to-injector" title="Masukkan kunci ke Auto-Fill Injector">
                        ${LMS_ICONS.arrowUpRight(13)}
                        <span>Ke Injector</span>
                    </button>
                </div>

                <div class="lms-action-row-mini" style="margin-bottom:0 !important;">
                    <button class="lms-btn-mini btn-purple" id="lms-rev-open-report" title="Lihat & Unduh Laporan Lengkap">
                        ${LMS_ICONS.fileText(13)}
                        <span>Laporan</span>
                    </button>
                    <button class="lms-btn-mini btn-white" id="lms-rev-open-detail" title="Lihat rincian tiap soal & kunci">
                        ${LMS_ICONS.eye(13)}
                        <span>Detail Soal</span>
                    </button>
                </div>

                <!-- Panel Laporan Lengkap (Salin / PDF / DOCX / TXT) -->
                <div id="lms-rev-report-panel" style="display:${autoOpenReport ? 'block' : 'none'}; margin-top:10px; border-top:2px solid #000; padding-top:8px;">
                    <div class="lms-preview-header">
                        <span>LAPORAN HASIL &amp; KUNCI LENGKAP</span>
                        <span>${reviewData.totalQuestions} Soal</span>
                    </div>
                    <pre class="lms-report-pre">${escapeHtml(reviewData.fullReport || "")}</pre>
                    <div class="lms-action-row-mini">
                        <button class="lms-btn-mini btn-green" id="lms-rev-report-copy">
                            ${LMS_ICONS.copy(12)}
                            <span>Salin Laporan</span>
                        </button>
                        <button class="lms-btn-mini btn-yellow" id="lms-rev-report-pdf">
                            ${LMS_ICONS.fileText(12)}
                            <span>Unduh .PDF</span>
                        </button>
                    </div>
                    <div class="lms-action-row-mini" style="margin-bottom:0 !important;">
                        <button class="lms-btn-mini btn-purple" id="lms-rev-report-docx">
                            ${LMS_ICONS.fileWord(12)}
                            <span>Unduh .DOCX</span>
                        </button>
                        <button class="lms-btn-mini btn-white" id="lms-rev-report-txt">
                            ${LMS_ICONS.download(12)}
                            <span>Unduh .TXT</span>
                        </button>
                    </div>
                </div>

                <!-- Panel Detail Soal -->
                <div id="lms-rev-detail-panel" class="lms-detail-scroll" style="display:none; border-top:2px solid #000; padding-top:8px;">
                    ${(reviewData.questions || []).map(q => `
                        <div class="lms-q-card">
                            <div class="lms-q-card-head">
                                <span>Soal No. ${escapeHtml(String(q.number))}</span>
                                <span class="lms-badge-pill ${q.isCorrect ? 'green' : 'pink'}">${q.isCorrect ? 'BENAR' : 'SALAH'}</span>
                            </div>
                            <div class="lms-q-card-text">${escapeHtml(q.text || '')}</div>
                            <div class="lms-q-card-key">Kunci: ${escapeHtml(q.reportKey || q.correctAnswer || q.studentAnswer || '(Tidak terdeteksi)')}</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : '';

        const bodyHtml = `
            <div class="lms-folder-card card-review">
                <div class="lms-folder-tab">
                    ${LMS_ICONS.award(11)}
                    <span>03. REVIEW</span>
                </div>
                <div class="lms-folder-card-body">
                    <div class="lms-card-header-row">
                        <div class="lms-card-icon-box">
                            ${LMS_ICONS.fileText(20)}
                        </div>
                        <div class="lms-card-meta-pill">
                            <span>Kunci Kuis</span>
                            <span class="lms-badge-pill pink">REVIEW</span>
                        </div>
                    </div>
                    <h3 class="lms-card-title">Scrape Hasil Kuis</h3>
                    <p class="lms-card-desc">Ekstrak kunci jawaban benar, laporan lengkap, nilai, dan statistik dari halaman review kuis LMS.</p>

                    <button class="lms-neo-btn btn-pink" id="lms-btn-scrape-review-now">
                        ${LMS_ICONS.checkCircle(16)}
                        <span>3. Scrape Hasil &amp; Kunci Kuis</span>
                    </button>

                    ${reviewResultHtml}
                </div>
            </div>
        `;

        const overlay = document.createElement('div');
        overlay.id = 'lms-solver-modal-overlay';
        overlay.innerHTML = buildInPageModalShell('review', bodyHtml);
        document.body.appendChild(overlay);
        attachModalNavHandlers(overlay);

        const btnScrapeNow = overlay.querySelector('#lms-btn-scrape-review-now');
        if (btnScrapeNow) {
            btnScrapeNow.onclick = async () => {
                if (!window.location.href.includes('review.php')) {
                    showInPageToast("Buka halaman review.php setelah submit kuis untuk scrape hasil jawaban!", "warning");
                    return;
                }
                btnScrapeNow.disabled = true;
                btnScrapeNow.innerHTML = `${LMS_ICONS.clock(15)}<span>Mengekstrak Kunci Jawaban...</span>`;
                try {
                    const res = await scrapeQuizReview();
                    if (res && res.success) {
                        chrome.storage.local.set({ lastReviewResult: res }, () => {
                            showInPageToast(`Berhasil scrape ${res.totalQuestions} soal & kunci jawaban!`);
                            showInPageReviewModal(res);
                        });
                    } else {
                        btnScrapeNow.disabled = false;
                        btnScrapeNow.innerHTML = `${LMS_ICONS.checkCircle(16)}<span>3. Scrape Hasil &amp; Kunci Kuis</span>`;
                        showInPageToast(res?.message || "Gagal menscrape hasil kuis!", "warning");
                    }
                } catch (err) {
                    btnScrapeNow.disabled = false;
                    showInPageToast("Terjadi kesalahan saat membaca halaman review!", "error");
                }
            };
        }

        if (hasReview) {
            const reportPanel = overlay.querySelector('#lms-rev-report-panel');
            const detailPanel = overlay.querySelector('#lms-rev-detail-panel');

            const btnQuick = overlay.querySelector('#lms-rev-copy-quick');
            if (btnQuick) {
                btnQuick.onclick = async () => {
                    const ok = await copyToClipboard(reviewData.quickAnswerKey);
                    if (ok) showInPageToast("Kunci singkat disalin ke clipboard!");
                };
            }

            const btnToInj = overlay.querySelector('#lms-rev-to-injector');
            if (btnToInj) {
                btnToInj.onclick = () => {
                    chrome.storage.local.set({ savedAnswers: reviewData.quickAnswerKey }, () => {
                        showInPageToast("Kunci jawaban dimasukkan ke Auto-Fill Injector!");
                        showInPagePasteModal();
                    });
                };
            }

            const btnOpenReport = overlay.querySelector('#lms-rev-open-report');
            if (btnOpenReport && reportPanel) {
                btnOpenReport.onclick = () => {
                    const nextShow = reportPanel.style.display === 'none';
                    reportPanel.style.display = nextShow ? 'block' : 'none';
                    if (nextShow && detailPanel) detailPanel.style.display = 'none';
                };
            }

            const btnOpenDetail = overlay.querySelector('#lms-rev-open-detail');
            if (btnOpenDetail && detailPanel) {
                btnOpenDetail.onclick = () => {
                    const nextShow = detailPanel.style.display === 'none';
                    detailPanel.style.display = nextShow ? 'block' : 'none';
                    if (nextShow && reportPanel) reportPanel.style.display = 'none';
                };
            }

            const btnRepCopy = overlay.querySelector('#lms-rev-report-copy');
            if (btnRepCopy) {
                btnRepCopy.onclick = async () => {
                    const ok = await copyToClipboard(reviewData.fullReport);
                    if (ok) showInPageToast("Laporan lengkap berhasil disalin!");
                };
            }

            const btnRepPdf = overlay.querySelector('#lms-rev-report-pdf');
            if (btnRepPdf) {
                btnRepPdf.onclick = async () => {
                    btnRepPdf.disabled = true;
                    try {
                        const ok = await generateReviewPdfDocument(reviewData);
                        if (ok) showInPageToast("Laporan .PDF berhasil diunduh!");
                    } finally {
                        btnRepPdf.disabled = false;
                    }
                };
            }

            const btnRepDocx = overlay.querySelector('#lms-rev-report-docx');
            if (btnRepDocx) {
                btnRepDocx.onclick = async () => {
                    btnRepDocx.disabled = true;
                    try {
                        const ok = await generateReviewDocxDocument(reviewData);
                        if (ok) showInPageToast("Laporan .DOCX berhasil diunduh!");
                    } finally {
                        btnRepDocx.disabled = false;
                    }
                };
            }

            const btnRepTxt = overlay.querySelector('#lms-rev-report-txt');
            if (btnRepTxt) {
                btnRepTxt.onclick = () => {
                    const blob = new Blob([reviewData.fullReport || ""], { type: 'text/plain;charset=utf-8' });
                    downloadBlob(blob, `Laporan_Hasil_Kuis_LMS_${new Date().toISOString().slice(0, 10)}.txt`);
                    showInPageToast("Laporan .TXT berhasil diunduh!");
                };
            }
        }
    };

    if (initialReviewData) {
        renderWithData(initialReviewData);
    } else {
        chrome.storage.local.get(['lastReviewResult'], (d) => {
            renderWithData(d.lastReviewResult || null);
        });
    }
}

// ========================================================
// FLOATING QUICK LAUNCHER PILL (POJOK KANAN BAWAH - TUCKII UI)
// ========================================================
function ensureFloatingPill() {
    if (!window.location.href.includes('/mod/quiz/')) return;
    ensureInjectedStyles();

    let pill = document.getElementById('lms-solver-floating-pill');
    if (!pill) {
        pill = document.createElement('div');
        pill.id = 'lms-solver-floating-pill';
        let devilIcon = '';
        try {
            devilIcon = chrome.runtime.getURL('asset/devil-svgrepo-com.svg');
        } catch (e) { }

        pill.innerHTML = `
            <span class="lms-pill-logo">
                ${devilIcon ? `<img src="${devilIcon}" style="width:16px;height:16px;display:block;" alt="LMS">` : LMS_ICONS.bolt(14)}
            </span>
            <span>LMS Solver</span>
            <span class="lms-pill-badge" id="lms-pill-badge">${LMS_ICONS.layers(11)}<span>MENU</span></span>
        `;
        document.body.appendChild(pill);

        pill.onclick = (e) => {
            e.stopPropagation();
            toggleFloatingMenu();
        };

        document.addEventListener('click', (e) => {
            const menu = document.getElementById('lms-solver-floating-menu');
            if (menu && !menu.contains(e.target) && e.target !== pill && !pill.contains(e.target)) {
                menu.remove();
            }
        });
    }

    chrome.storage.local.get(['scrapeResult'], (data) => {
        updateFloatingPillStatus(!!data.scrapeResult);
    });
}

function updateFloatingPillStatus(hasScrape) {
    const badge = document.getElementById('lms-pill-badge');
    if (badge) {
        if (hasScrape) {
            badge.className = 'lms-pill-badge ready';
            badge.innerHTML = `${LMS_ICONS.check(11)}<span>HASIL SIAP</span>`;
        } else {
            badge.className = 'lms-pill-badge';
            badge.innerHTML = `${LMS_ICONS.layers(11)}<span>MENU</span>`;
        }
    }
}

// ========================================================
// FULL AUTO MODULE (PENGATURAN, AUTO-AI, AUTO-FINISH, RETRY POPUP)
// ========================================================
const DEFAULT_FULL_AUTO_CONFIG = {
    autoAI: false,
    autoVerify: false,
    autoFinish: false,
    aiUrl: '',
    aiPlatform: '',
    aiPlatformName: '',
    surveyedModels: [],
    surveyedEfforts: [],
    selectedModel: '',
    selectedEffort: '',
    lastSurveyAt: 0
};

function detectAiPlatformClient(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    try {
        const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
        const host = new URL(normalized).hostname.toLowerCase();
        if (host === 'gemini.google.com' || host.endsWith('.gemini.google.com')) {
            return { id: 'gemini', name: 'Google Gemini', url: normalized };
        }
        if (host === 'claude.ai' || host.endsWith('.claude.ai')) {
            return { id: 'claude', name: 'Anthropic Claude', url: normalized };
        }
        if (host === 'chatgpt.com' || host.endsWith('.chatgpt.com')) {
            return { id: 'chatgpt', name: 'OpenAI ChatGPT', url: normalized };
        }
    } catch (e) {
        return null;
    }
    return null;
}

function showInPageFullAutoModal() {
    ensureInjectedStyles();
    closeInPageModals();

    chrome.storage.local.get(['fullAutoConfig'], (data) => {
        let cfg = { ...DEFAULT_FULL_AUTO_CONFIG, ...(data.fullAutoConfig || {}) };

        const renderOptionsHtml = (list, selectedVal, fallbackLabel) => {
            const items = Array.isArray(list) && list.length > 0 ? list : [fallbackLabel];
            return items.map((opt) => {
                const sel = opt === selectedVal ? 'selected' : '';
                return `<option value="${escapeHtml(opt)}" ${sel}>${escapeHtml(opt)}</option>`;
            }).join('');
        };

        const detectedInit = detectAiPlatformClient(cfg.aiUrl);
        const platformBadgeText = detectedInit ? detectedInit.name : (cfg.aiUrl ? 'Belum Didukung' : 'Belum Diisi');
        const platformBadgeClass = detectedInit ? 'green' : (cfg.aiUrl ? 'pink' : '');

        const bodyHtml = `
            <div class="lms-folder-card card-inject">
                <div class="lms-folder-tab">
                    ${LMS_ICONS.settings(11)}
                    <span>04. PENGATURAN FULL AUTO</span>
                </div>
                <div class="lms-folder-card-body">
                    <div class="lms-card-header-row">
                        <div class="lms-card-icon-box" style="background:#111111; color:#FFDE59;">
                            ${LMS_ICONS.settings(20)}
                        </div>
                        <div class="lms-card-meta-pill">
                            <span>Otomatisasi Penuh</span>
                            <span class="lms-badge-pill ${platformBadgeClass}" id="lms-fa-platform-badge">${escapeHtml(platformBadgeText)}</span>
                        </div>
                    </div>
                    <h3 class="lms-card-title">Mode Full Auto</h3>
                    <p class="lms-card-desc">Centang tahapan yang ingin dijalankan otomatis. Pengaturan ini tersinkron langsung dengan tombol Settings di Popup Extension.</p>

                    <!-- OPSI A: AUTO AI -->
                    <div class="lms-fa-section">
                        <label class="lms-fa-toggle-row">
                            <input type="checkbox" id="lms-fa-chk-ai" ${cfg.autoAI ? 'checked' : ''} />
                            <div>
                                <div class="lms-fa-toggle-title">A. Buka Tab AI Auto</div>
                                <div class="lms-fa-toggle-desc">Setelah scrape selesai, otomatis buka tab AI, pilih model, kirim teks/PDF (jika ada gambar), ambil jawaban, tutup tab AI, lalu buka Verifikasi.</div>
                            </div>
                        </label>
                        <div class="lms-fa-ai-box">
                            <div>
                                <span class="lms-fa-field-label">Link Halaman AI (Gemini / Claude / ChatGPT)</span>
                                <div class="lms-fa-url-row">
                                    <input type="url" id="lms-fa-ai-url" class="lms-fa-input" placeholder="https://gemini.google.com/app" value="${escapeHtml(cfg.aiUrl || '')}" spellcheck="false" autocomplete="off" />
                                    <button type="button" id="lms-fa-btn-survey" class="lms-fa-survey-btn">
                                        ${LMS_ICONS.search(13)}
                                        <span>Survey Model</span>
                                    </button>
                                </div>
                            </div>
                            <div class="lms-fa-grid-2">
                                <div>
                                    <span class="lms-fa-field-label">Model AI</span>
                                    <select id="lms-fa-model-select" class="lms-fa-select">
                                        ${renderOptionsHtml(cfg.surveyedModels, cfg.selectedModel, 'Default (Klik Survey)')}
                                    </select>
                                </div>
                                <div>
                                    <span class="lms-fa-field-label">Effort / Thinking</span>
                                    <select id="lms-fa-effort-select" class="lms-fa-select">
                                        ${renderOptionsHtml(cfg.surveyedEfforts, cfg.selectedEffort, 'Default')}
                                    </select>
                                </div>
                            </div>
                            <div class="lms-fa-status-line" id="lms-fa-survey-status">
                                <span>${cfg.lastSurveyAt ? 'Terakhir disurvei: ' + new Date(cfg.lastSurveyAt).toLocaleTimeString('id-ID') : 'Klik "Survey Model" untuk mendeteksi model & effort aktif di akunmu.'}</span>
                            </div>
                        </div>
                    </div>

                    <!-- OPSI B: AUTO VERIFIKASI -->
                    <div class="lms-fa-section">
                        <label class="lms-fa-toggle-row">
                            <input type="checkbox" id="lms-fa-chk-verify" ${cfg.autoVerify ? 'checked' : ''} />
                            <div>
                                <div class="lms-fa-toggle-title">B. Verifikasi Auto (100% Hijau)</div>
                                <div class="lms-fa-toggle-desc">Jika seluruh soal berstatus Hijau (0 Kuning, 0 Merah), langsung eksekusi Inject Jawaban tanpa klik lagi. Jika ada Kuning/Merah, otomatis berhenti.</div>
                            </div>
                        </label>
                    </div>

                    <!-- OPSI C: AUTO FINISH -->
                    <div class="lms-fa-section">
                        <label class="lms-fa-toggle-row">
                            <input type="checkbox" id="lms-fa-chk-finish" ${cfg.autoFinish ? 'checked' : ''} />
                            <div>
                                <div class="lms-fa-toggle-title">C. Finish &amp; Submit Auto</div>
                                <div class="lms-fa-toggle-desc">Jika semua soal sudah terisi, otomatis klik Finish attempt, Submit all and finish, konfirmasi modal, lalu cek skor. Jika nilai &lt; 100%, muncul popup Ulangi Kuis.</div>
                            </div>
                        </label>
                    </div>

                    <button type="button" class="lms-neo-btn btn-green" id="lms-fa-btn-save-close">
                        ${LMS_ICONS.checkCircle(15)}
                        <span>Simpan &amp; Tutup</span>
                    </button>
                </div>
            </div>
        `;

        const overlay = document.createElement('div');
        overlay.id = 'lms-solver-modal-overlay';
        overlay.innerHTML = buildInPageModalShell('inject', bodyHtml);
        document.body.appendChild(overlay);
        attachModalNavHandlers(overlay);

        const chkAi = overlay.querySelector('#lms-fa-chk-ai');
        const chkVerify = overlay.querySelector('#lms-fa-chk-verify');
        const chkFinish = overlay.querySelector('#lms-fa-chk-finish');
        const urlInput = overlay.querySelector('#lms-fa-ai-url');
        const platformBadge = overlay.querySelector('#lms-fa-platform-badge');
        const modelSel = overlay.querySelector('#lms-fa-model-select');
        const effortSel = overlay.querySelector('#lms-fa-effort-select');
        const btnSurvey = overlay.querySelector('#lms-fa-btn-survey');
        const surveyStatus = overlay.querySelector('#lms-fa-survey-status');
        const btnSaveClose = overlay.querySelector('#lms-fa-btn-save-close');

        const persistConfig = () => {
            const det = detectAiPlatformClient(urlInput.value);
            cfg = {
                ...cfg,
                autoAI: Boolean(chkAi.checked),
                autoVerify: Boolean(chkVerify.checked),
                autoFinish: Boolean(chkFinish.checked),
                aiUrl: det ? det.url : urlInput.value.trim(),
                aiPlatform: det ? det.id : '',
                aiPlatformName: det ? det.name : '',
                selectedModel: modelSel.value || '',
                selectedEffort: effortSel.value || ''
            };
            chrome.storage.local.set({ fullAutoConfig: cfg });
        };

        const updatePlatformBadge = () => {
            const det = detectAiPlatformClient(urlInput.value);
            if (det) {
                platformBadge.textContent = det.name;
                platformBadge.className = 'lms-badge-pill green';
            } else if (urlInput.value.trim()) {
                platformBadge.textContent = 'Belum Didukung';
                platformBadge.className = 'lms-badge-pill pink';
            } else {
                platformBadge.textContent = 'Belum Diisi';
                platformBadge.className = 'lms-badge-pill';
            }
        };

        chkAi.onchange = persistConfig;
        chkVerify.onchange = persistConfig;
        chkFinish.onchange = persistConfig;
        modelSel.onchange = persistConfig;
        effortSel.onchange = persistConfig;
        urlInput.oninput = () => {
            updatePlatformBadge();
            persistConfig();
        };

        btnSurvey.onclick = () => {
            const rawUrl = urlInput.value.trim();
            const det = detectAiPlatformClient(rawUrl);
            if (!det) {
                showInPageToast("Masukkan URL Gemini, Claude, atau ChatGPT terlebih dahulu!", "warning");
                urlInput.focus();
                return;
            }
            persistConfig();
            btnSurvey.disabled = true;
            btnSurvey.innerHTML = `${LMS_ICONS.refresh(13)}<span>Menyurvei...</span>`;
            surveyStatus.innerHTML = `<span>Membuka tab ${escapeHtml(det.name)} untuk membaca model &amp; effort...</span>`;

            chrome.runtime.sendMessage({ action: 'SURVEY_AI_CAPABILITIES', aiUrl: det.url }, (res) => {
                btnSurvey.disabled = false;
                btnSurvey.innerHTML = `${LMS_ICONS.search(13)}<span>Survey Model</span>`;
                if (chrome.runtime.lastError || !res || !res.ok) {
                    const msg = (res && res.error) || chrome.runtime.lastError?.message || 'Survey gagal.';
                    surveyStatus.innerHTML = `<span style="color:#DC2626;font-weight:700;">${escapeHtml(msg)}</span>`;
                    showInPageToast(msg, "warning");
                    return;
                }
                cfg = { ...cfg, ...(res.config || {}) };
                modelSel.innerHTML = renderOptionsHtml(cfg.surveyedModels, cfg.selectedModel, 'Default');
                effortSel.innerHTML = renderOptionsHtml(cfg.surveyedEfforts, cfg.selectedEffort, 'Default');
                surveyStatus.innerHTML = `<span style="color:#15803D;font-weight:700;">Terdeteksi ${cfg.surveyedModels.length} model &amp; ${cfg.surveyedEfforts.length} opsi effort (${escapeHtml(det.name)}).</span>`;
                showInPageToast(`Survey ${det.name} berhasil!`);
            });
        };

        btnSaveClose.onclick = () => {
            persistConfig();
            closeInPageModals();
            showInPageToast("Pengaturan Full Auto disimpan!");
        };
    });
}

async function triggerAutoAiSolve(finalResult, structuredData) {
    ensureInjectedStyles();
    closeInPageModals();

    const hasImages = Boolean(structuredData && structuredData.hasImages);
    showLmsHud(
        "AUTO-AI AKTIF",
        hasImages ? "Menyiapkan PDF soal bergambar untuk dikirim ke AI..." : "Menghubungkan ke tab AI...",
        10,
        "AUTO-AI"
    );

    let pdfBase64 = null;
    let promptText = finalResult;

    if (hasImages) {
        try {
            pdfBase64 = await generatePdfDocument(structuredData, { returnBase64: true });
            promptText = (structuredData.promptHeader || "") +
                "Semua soal beserta gambarnya sudah dilampirkan dalam file PDF. Jawab seluruh soal dengan teliti mengikuti aturan baku format jawaban di atas.";
        } catch (err) {
            console.error("Gagal membuat PDF in-memory untuk Auto-AI:", err);
            pdfBase64 = null;
        }
    }

    chrome.runtime.sendMessage({
        action: 'RUN_AUTO_AI_SOLVE',
        promptText,
        pdfBase64,
        pdfFileName: 'Soal_Kuis_LMS.pdf'
    }, (res) => {
        if (chrome.runtime.lastError) {
            removeLmsHud(1500);
            showInPageToast("Gagal menghubungi Background Service Worker.", "error");
            showInPageScrapeResultModal(finalResult, structuredData);
        } else if (res && !res.ok && res.error) {
            // AUTO_AI_FAILED listener juga menangani fallback; pastikan HUD tidak menggantung
            removeLmsHud(1500);
        }
    });
}

function showInPageRetryQuizModal({ gradePercent, gradeText, wrongNums, retryUrl }) {
    ensureInjectedStyles();
    closeInPageModals();

    const isPerfect = gradePercent !== null && gradePercent >= 100;
    const wrongChipsHtml = (wrongNums && wrongNums.length > 0)
        ? wrongNums.map((no) => `<span class="lms-badge-pill pink" style="font-size:11px;">No. ${escapeHtml(no)}</span>`).join(' ')
        : `<span style="font-size:11.5px; color:#555;">Tidak ada nomor soal salah terdeteksi.</span>`;

    const bodyHtml = `
        <div class="lms-folder-card ${isPerfect ? 'card-scrape' : 'card-review'}">
            <div class="lms-folder-tab">
                ${isPerfect ? LMS_ICONS.checkCircle(11) : LMS_ICONS.alertTriangle(11)}
                <span>${isPerfect ? 'HASIL KUIS — SEMPURNA' : 'HASIL KUIS — BELUM 100%'}</span>
            </div>
            <div class="lms-folder-card-body">
                <div class="lms-card-header-row">
                    <div class="lms-card-icon-box" style="background:${isPerfect ? '#4ADE80' : '#FF6B8B'}; color:#000;">
                        ${LMS_ICONS.award(20)}
                    </div>
                    <div class="lms-card-meta-pill">
                        <span>Auto-Finish Review</span>
                        <span class="lms-badge-pill ${isPerfect ? 'green' : 'pink'}">${gradePercent !== null ? gradePercent + '%' : 'CEK NILAI'}</span>
                    </div>
                </div>
                <h3 class="lms-card-title">${isPerfect ? 'Skor 100% Tercapai!' : 'Nilai Belum 100% — Ulangi Kuis?'}</h3>
                <p class="lms-card-desc" style="font-family:'JetBrains Mono',monospace; font-weight:700; color:#111;">${escapeHtml(gradeText || 'Nilai tercatat di halaman review.')}</p>

                ${!isPerfect ? `
                <div class="lms-fa-section">
                    <span class="lms-fa-field-label">Soal Salah / Belum Sempurna</span>
                    <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px;">${wrongChipsHtml}</div>
                </div>
                ` : ''}

                <div style="display:flex; flex-direction:column; gap:8px; margin-top:10px;">
                    ${!isPerfect && retryUrl ? `
                    <button type="button" class="lms-neo-btn btn-purple" id="lms-btn-retry-quiz-now">
                        ${LMS_ICONS.rotateCcw(15)}
                        <span>Ulangi Kuis Sekarang</span>
                    </button>
                    ` : ''}
                    <button type="button" class="lms-neo-btn btn-yellow" id="lms-btn-scrape-review-after-finish">
                        ${LMS_ICONS.copy(15)}
                        <span>Scrape &amp; Salin Kunci Jawaban</span>
                    </button>
                    <button type="button" class="lms-neo-btn" id="lms-btn-close-retry-modal" style="background:#FFFFFF; color:#111;">
                        <span>Tutup</span>
                    </button>
                </div>
            </div>
        </div>
    `;

    const overlay = document.createElement('div');
    overlay.id = 'lms-solver-modal-overlay';
    overlay.innerHTML = buildInPageModalShell('review', bodyHtml);
    document.body.appendChild(overlay);
    attachModalNavHandlers(overlay);

    const btnRetry = overlay.querySelector('#lms-btn-retry-quiz-now');
    if (btnRetry && retryUrl) {
        btnRetry.onclick = () => {
            window.location.href = retryUrl;
        };
    }

    const btnScrapeRev = overlay.querySelector('#lms-btn-scrape-review-after-finish');
    if (btnScrapeRev) {
        btnScrapeRev.onclick = async () => {
            btnScrapeRev.disabled = true;
            const res = await scrapeQuizReview();
            if (res && res.success) {
                chrome.storage.local.set({ lastReviewResult: res });
                showInPageReviewModal(res);
            } else {
                btnScrapeRev.disabled = false;
                showInPageToast("Gagal mengambil kunci jawaban review.", "warning");
            }
        };
    }

    const btnClose = overlay.querySelector('#lms-btn-close-retry-modal');
    if (btnClose) {
        btnClose.onclick = () => closeInPageModals();
    }
}

function handleSummaryPageAutoSubmit() {
    ensureInjectedStyles();
    const rows = Array.from(document.querySelectorAll('.quizsummaryofattempt tbody tr')).filter(
        (tr) => !tr.classList.contains('quizsummaryheading') && tr.querySelector('td')
    );

    if (rows.length === 0) {
        chrome.storage.local.remove(['autoFinishPending']);
        return;
    }

    const unansweredRows = rows.filter((tr) => tr.classList.contains('notyetanswered') || tr.classList.contains('invalidanswer'));
    if (unansweredRows.length > 0) {
        chrome.storage.local.remove(['autoFinishPending']);
        showLmsHud("AUTO-FINISH DITAHAN", `${unansweredRows.length} soal belum tersimpan! Silakan cek kembali.`, 0, "PERINGATAN");
        removeLmsHud(4000);
        return;
    }

    const submitBtn = document.querySelector('#frm-finishattempt button[type="submit"], .btn-finishattempt button[type="submit"]');
    if (!submitBtn) {
        chrome.storage.local.remove(['autoFinishPending']);
        return;
    }

    showLmsHud("AUTO-FINISH AKTIF", "Semua soal tersimpan! Mengirim jawaban (Submit all and finish)...", 80, "SUBMIT");
    // Set autoReviewCheckPending SEBELUM klik submit agar tetap jalan walau Moodle langsung redirect tanpa modal konfirmasi
    chrome.storage.local.set({ autoFinishPending: false, autoReviewCheckPending: true }, () => {
        submitBtn.scrollIntoView({ behavior: 'auto', block: 'center' });
        submitBtn.click();

        // Tunggu modal konfirmasi Moodle muncul & terlihat lalu klik button[data-action="save"]
        let attempts = 0;
        const pollModal = () => {
            attempts++;
            const candidates = document.querySelectorAll('[data-region="modal"] button[data-action="save"], .modal-dialog button[data-action="save"], .modal-content button[data-action="save"]');
            const confirmBtn = Array.from(candidates).find((btn) => btn.offsetParent !== null);
            if (confirmBtn) {
                showLmsHud("AUTO-FINISH AKTIF", "Mengonfirmasi Submit all and finish...", 95, "KONFIRMASI");
                confirmBtn.click();
                return;
            }
            if (attempts < 45) {
                registerTimer(pollModal, 200);
            } else {
                removeLmsHud(1500);
            }
        };
        registerTimer(pollModal, 250);
    });
}

function handleReviewPageAutoCheck() {
    chrome.storage.local.remove(['autoReviewCheckPending']);

    let gradeText = '';
    let gradePercent = null;
    const summaryRows = document.querySelectorAll('.quizreviewsummary tr');
    summaryRows.forEach((tr) => {
        const th = (tr.querySelector('th')?.innerText || '').trim().toLowerCase();
        if (th.includes('grade') || th.includes('nilai')) {
            gradeText = (tr.querySelector('td')?.innerText || '').trim();
            const pctMatch = gradeText.match(/\((\d+(?:[.,]\d+)?)\s*%\)/) || gradeText.match(/(\d+(?:[.,]\d+)?)\s*%/);
            if (pctMatch) {
                gradePercent = parseFloat(pctMatch[1].replace(',', '.'));
            }
        }
    });

    const wrongNums = [];
    document.querySelectorAll('.que.incorrect, .que.partiallycorrect, .que.notanswered').forEach((qEl) => {
        const qNo = qEl.querySelector('.qno')?.innerText?.trim();
        if (qNo) wrongNums.push(qNo);
    });

    let retryUrl = '';
    const cmidMatch = window.location.search.match(/cmid=(\d+)/);
    if (cmidMatch) {
        retryUrl = `${window.location.origin}/mod/quiz/view.php?id=${cmidMatch[1]}`;
    } else {
        const backLink = document.querySelector('a[href*="/mod/quiz/view.php?id="]');
        if (backLink) retryUrl = backLink.href;
    }

    showInPageRetryQuizModal({ gradePercent, gradeText, wrongNums, retryUrl });
}

function toggleFloatingMenu() {
    let existingMenu = document.getElementById('lms-solver-floating-menu');
    if (existingMenu) {
        existingMenu.remove();
        return;
    }

    ensureInjectedStyles();
    chrome.storage.local.get(['scrapeResult', 'scrapeStructuredData', 'savedAnswers', 'lastReviewResult', 'lastInjectSummary', 'fullAutoConfig'], (data) => {
        const menu = document.createElement('div');
        menu.id = 'lms-solver-floating-menu';
        const isAttempt = window.location.href.includes('attempt.php');
        const isReview = window.location.href.includes('review.php');
        const faCfg = data.fullAutoConfig || {};
        const activeAutoCount = [faCfg.autoAI, faCfg.autoVerify, faCfg.autoFinish].filter(Boolean).length;

        let html = `
            <div class="lms-fmenu-heading">
                <span>Koleksi Fitur</span>
                <span class="lms-fmenu-badge">4 FITUR</span>
            </div>
        `;

        if (isAttempt) {
            html += `
                <button class="lms-floating-menu-item" id="lms-fmenu-start-scrape">
                    <span class="lms-fmenu-icon green">${LMS_ICONS.play(13)}</span>
                    <span>1. Mulai Auto-Scrape Soal</span>
                </button>
            `;
        }

        if (data.scrapeResult) {
            html += `
                <button class="lms-floating-menu-item" id="lms-fmenu-scrape-result">
                    <span class="lms-fmenu-icon yellow">${LMS_ICONS.fileDown(13)}</span>
                    <span>Hasil Scrape Soal</span>
                </button>
            `;
        }

        html += `
            <button class="lms-floating-menu-item" id="lms-fmenu-paste-answer">
                <span class="lms-fmenu-icon purple">${LMS_ICONS.cpu(13)}</span>
                <span>2. Verifikasi &amp; Inject Jawaban</span>
            </button>
        `;

        if (data.lastInjectSummary) {
            html += `
                <button class="lms-floating-menu-item" id="lms-fmenu-inject-stats">
                    <span class="lms-fmenu-icon yellow">${LMS_ICONS.barChart(13)}</span>
                    <span>Statistik Hasil Inject</span>
                </button>
            `;
        }

        html += `
            <button class="lms-floating-menu-item" id="lms-fmenu-scrape-review">
                <span class="lms-fmenu-icon pink">${LMS_ICONS.award(13)}</span>
                <span>3. Scrape Hasil Jawaban</span>
            </button>
            <button class="lms-floating-menu-item" id="lms-fmenu-full-auto">
                <span class="lms-fmenu-icon dark">${LMS_ICONS.settings(13)}</span>
                <span>4. Pengaturan Full Auto${activeAutoCount > 0 ? ` (${activeAutoCount} Aktif)` : ''}</span>
            </button>
        `;

        menu.innerHTML = html;
        document.body.appendChild(menu);

        const btnStartScrape = menu.querySelector('#lms-fmenu-start-scrape');
        if (btnStartScrape) {
            btnStartScrape.onclick = () => {
                menu.remove();
                chrome.storage.local.set({ isAutoScraping: true, scrapedQuestions: "", scrapedQuestionsData: [] }, () => {
                    performScrapeStep();
                });
            };
        }

        const btnScrapeRes = menu.querySelector('#lms-fmenu-scrape-result');
        if (btnScrapeRes) {
            btnScrapeRes.onclick = () => {
                menu.remove();
                showInPageScrapeResultModal(data.scrapeResult, data.scrapeStructuredData);
            };
        }

        const btnPaste = menu.querySelector('#lms-fmenu-paste-answer');
        if (btnPaste) {
            btnPaste.onclick = () => {
                menu.remove();
                showInPagePasteModal();
            };
        }

        const btnInjectStats = menu.querySelector('#lms-fmenu-inject-stats');
        if (btnInjectStats && data.lastInjectSummary) {
            btnInjectStats.onclick = () => {
                menu.remove();
                showInPageInjectStatsModal(data.lastInjectSummary);
            };
        }

        const btnScrapeReview = menu.querySelector('#lms-fmenu-scrape-review');
        if (btnScrapeReview) {
            btnScrapeReview.onclick = async () => {
                menu.remove();
                if (isReview) {
                    const res = await scrapeQuizReview();
                    if (res && res.success) {
                        chrome.storage.local.set({ lastReviewResult: res }, () => {
                            showInPageToast(`Berhasil scrape ${res.totalQuestions} soal & kunci jawaban!`);
                            showInPageReviewModal(res);
                        });
                    } else {
                        showInPageReviewModal();
                    }
                } else {
                    showInPageReviewModal(data.lastReviewResult || null);
                }
            };
        }

        const btnFullAuto = menu.querySelector('#lms-fmenu-full-auto');
        if (btnFullAuto) {
            btnFullAuto.onclick = () => {
                menu.remove();
                showInPageFullAutoModal();
            };
        }
    });
}


// ========================================================
// 3. LISTENER PERINTAH DARI POPUP
// ========================================================
if (!window.__LMS_SOLVER_LISTENER_REGISTERED__) {
    window.__LMS_SOLVER_LISTENER_REGISTERED__ = true;
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === "get_page_info") {
            let pageType = "unknown";
            if (window.location.href.includes("review.php")) {
                pageType = "review";
            } else if (window.location.href.includes("attempt.php")) {
                pageType = "attempt";
            } else if (window.location.href.includes("/mod/quiz/")) {
                pageType = "quiz_home";
            }
            let totalQuestions = document.querySelectorAll('.que').length;
            sendResponse({
                pageType: pageType,
                url: window.location.href,
                totalQuestions: totalQuestions,
                isBusy: (window.__activeOperationTimers || []).length > 0
            });
            return true;
        }

        if (request.action === "start_auto_scrape") {
            chrome.storage.local.set({ isAutoScraping: true, scrapedQuestions: "", scrapedQuestionsData: [] }, () => {
                performScrapeStep();
                sendResponse({ success: true, status: "started" });
            });
            return true;
        } else if (request.action === "inject" || request.action === "OPEN_VERIFICATION_STEP") {
            chrome.storage.local.get(['savedAnswers'], (data) => {
                const ans = request.answersText || data.savedAnswers || "";
                if (ans && window.location.href.includes('attempt.php')) {
                    showInPageVerificationModal(ans);
                    sendResponse({ success: true, status: "verification_opened" });
                } else {
                    showInPagePasteModal();
                    sendResponse({ success: true, status: "paste_opened" });
                }
            });
            return true;
        } else if (request.action === "OPEN_INJECT_STATS_MODAL") {
            showInPageInjectStatsModal(request.summary || null);
            sendResponse({ success: true });
            return true;
        } else if (request.action === "RESET_INJECT_SESSION") {
            resetInjectSessionStorage(() => {
                closeInPageModals();
                sendResponse({ success: true });
            });
            return true;
        } else if (request.action === "JUMP_TO_QUESTION") {
            if (request.questionNo) navigateToQuestionNumber(request.questionNo);
            sendResponse({ success: true });
            return true;
        } else if (request.action === "cancel_operation") {
            let result = abortCurrentOperation();
            sendResponse(result);
            return true;
        } else if (request.action === "scrape_quiz_review") {
            (async () => {
                try {
                    let result = await scrapeQuizReview();
                    if (result && result.success) {
                        chrome.storage.local.set({ lastReviewResult: result });
                    }
                    sendResponse(result);
                } catch (err) {
                    console.error("Error scraping quiz review:", err);
                    sendResponse({ success: false, message: err.message || "Gagal menscrape review kuis." });
                }
            })();
            return true;
        } else if (request.action === "open_inpage_review_modal") {
            showInPageReviewModal();
            sendResponse({ success: true });
            return true;
        } else if (request.action === "open_inpage_scrape_modal") {
            chrome.storage.local.get(['scrapeResult', 'scrapeStructuredData'], (data) => {
                if (data.scrapeResult) {
                    showInPageScrapeResultModal(data.scrapeResult, data.scrapeStructuredData);
                    sendResponse({ success: true });
                } else {
                    showInPageToast("Belum ada hasil scrape kuis!", "warning");
                    sendResponse({ success: false, message: "No scrape data" });
                }
            });
            return true;
        } else if (request.action === "open_inpage_paste_modal") {
            showInPagePasteModal();
            sendResponse({ success: true });
            return true;
        } else if (request.action === "OPEN_FULL_AUTO_MODAL") {
            showInPageFullAutoModal();
            sendResponse({ success: true });
            return true;
        } else if (request.action === "AUTO_AI_STATUS_UPDATE") {
            showLmsHud("AUTO-AI AKTIF", request.statusText || "Memproses di tab AI...", request.percent || 50, "AUTO-AI");
            sendResponse({ success: true });
            return true;
        } else if (request.action === "AUTO_AI_ANSWERS_READY") {
            removeLmsHud(300);
            const aiText = (request.answersText || "").trim();
            if (aiText) {
                showInPageToast(`Jawaban diterima dari ${request.platformName || 'AI'}! Membuka Verifikasi...`);
                chrome.storage.local.set({ savedAnswers: aiText }, () => {
                    showInPageVerificationModal(aiText);
                });
            }
            sendResponse({ success: true });
            return true;
        } else if (request.action === "AUTO_AI_FAILED") {
            removeLmsHud(1000);
            showInPageToast(request.error || "Auto-AI gagal. Silakan salin manual.", "warning");
            if (!request.blocked) {
                chrome.storage.local.get(['scrapeResult', 'scrapeStructuredData'], (d) => {
                    if (d.scrapeResult) showInPageScrapeResultModal(d.scrapeResult, d.scrapeStructuredData);
                });
            }
            sendResponse({ success: true });
            return true;
        }
        return true;
    });
}


// Auto-Resume saat pindah halaman (Attempt Mode) tanpa menimpa window.onload Moodle
if (!window.__LMS_SOLVER_INIT_REGISTERED__) {
    window.__LMS_SOLVER_INIT_REGISTERED__ = true;
    const runAutoResumeCheck = () => {
        chrome.storage.local.get(['isAutoScraping', 'isAutoFilling', 'savedAnswers', 'skipAlreadyAnswered', 'verificationDecisions', 'injectSessionStats', 'autoFinishPending', 'autoReviewCheckPending'], (data) => {
            if (window.location.href.includes('summary.php') && data.autoFinishPending) {
                registerTimer(() => {
                    handleSummaryPageAutoSubmit();
                }, 300);
                return;
            }
            if (window.location.href.includes('review.php') && data.autoReviewCheckPending) {
                registerTimer(() => {
                    handleReviewPageAutoCheck();
                }, 400);
                return;
            }
            if (window.location.href.includes('attempt.php') && data.injectSessionStats) {
                const currentQuizUrlBase = window.location.href.split('?')[0] + (window.location.search.match(/attempt=\d+/) ? `?${window.location.search.match(/attempt=\d+/)[0]}` : '');
                if (!data.injectSessionStats.quizUrlBase || data.injectSessionStats.quizUrlBase === currentQuizUrlBase) {
                    ensureInjectedStyles();
                    applyQuizNavColors(data.injectSessionStats);
                }
            }

            if (data.isAutoScraping && window.location.href.includes('attempt.php')) {
                registerTimer(() => {
                    performScrapeStep();
                }, 80);
            } else if (data.isAutoFilling && data.savedAnswers && window.location.href.includes('attempt.php')) {
                registerTimer(() => {
                    const skipFilled = data.skipAlreadyAnswered !== false;
                    const localPlan = applyVerificationDecisionsToPlan(
                        buildVerificationPlan(data.savedAnswers),
                        data.verificationDecisions || null
                    );
                    executeVerifiedPlan(localPlan, { skipAlreadyAnswered: skipFilled });
                }, 100);
            }
        });
    };

    if (document.readyState === 'complete') {
        runAutoResumeCheck();
        ensureFloatingPill();
    } else {
        window.addEventListener('load', () => {
            runAutoResumeCheck();
            ensureFloatingPill();
        }, { once: true });
    }
}


// ========================================================
// 4. FUNGSI: SIKLUS AUTO-SCRAPE MULTI-PAGE (DAPAT DIBATALKAN)
// ========================================================
async function resolveAndFetchQuizImage(imgEl, qNum, prefix = "Soal") {
    if (!imgEl || !imgEl.src) return null;

    const src = imgEl.src;
    // Abaikan gambar icon/theme Moodle yang bukan bagian dari materi soal
    if (src.includes('/pix/') || src.includes('/theme/') || imgEl.classList.contains('icon') || src.startsWith('data:image/svg+xml')) {
        return null;
    }

    const rawName = imgEl.alt || imgEl.getAttribute('title') || `img_${Date.now()}.png`;
    let safeName = `${prefix}_${qNum}_${rawName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    if (!safeName.toLowerCase().endsWith('.png') && !safeName.toLowerCase().endsWith('.jpg') && !safeName.toLowerCase().endsWith('.jpeg')) {
        safeName += '.png';
    }

    let width = imgEl.naturalWidth || imgEl.width || 450;
    let height = imgEl.naturalHeight || imgEl.height || 260;
    let base64 = null;

    // 1. Ekstraksi visual via Canvas (apabila gambar sudah selesai di-render di DOM)
    try {
        if (imgEl.complete && imgEl.naturalWidth > 0) {
            const canvas = document.createElement('canvas');
            canvas.width = imgEl.naturalWidth;
            canvas.height = imgEl.naturalHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(imgEl, 0, 0);
            const dataUrl = canvas.toDataURL('image/png');
            if (dataUrl && dataUrl.length > 100) {
                base64 = dataUrl;
                width = imgEl.naturalWidth;
                height = imgEl.naturalHeight;
            }
        }
    } catch (e) {
        // Tainted canvas jika cross-origin, lanjut ke fetch
    }

    // 2. Fetch langsung menggunakan sesi login browser aktif (cookies LMS)
    if (!base64) {
        try {
            const resp = await fetch(src, { credentials: 'include' });
            if (resp.ok) {
                const blob = await resp.blob();
                base64 = await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onloadend = () => resolve(reader.result);
                    reader.onerror = () => resolve(null);
                    reader.readAsDataURL(blob);
                });

                // Dapatkan dimensi alami gambar jika belum diketahui
                if (base64 && (width <= 0 || height <= 0)) {
                    await new Promise((resolve) => {
                        const tempImg = new Image();
                        tempImg.onload = () => {
                            width = tempImg.naturalWidth || 450;
                            height = tempImg.naturalHeight || 260;
                            resolve();
                        };
                        tempImg.onerror = () => resolve();
                        tempImg.src = base64;
                    });
                }
            }
        } catch (err) {
            console.log("LMS Auto-Solver: Gagal fetch gambar:", src, err);
        }
    }

    return {
        src: src,
        alt: rawName,
        name: safeName,
        base64: base64,
        width: width,
        height: height
    };
}

async function performScrapeStep() {
    ensureInjectedStyles();
    showLmsHud("AUTO-SCRAPER AKTIF", "Membaca soal pada halaman saat ini...", 30);

    chrome.storage.local.get(['scrapedQuestions', 'scrapedQuestionsData'], async (data) => {
        let currentText = data.scrapedQuestions || "";
        let currentData = data.scrapedQuestionsData || [];

        // Efek visual scanner pada pertanyaan di halaman
        let questions = document.querySelectorAll('.que');
        questions.forEach((q, idx) => {
            registerTimer(() => {
                q.style.animation = "lmsSolverScanner 0.8s ease";
                setTimeout(() => { q.style.animation = ""; }, 800);
            }, idx * 150);
        });

        // 1. Baca dan catat soal di halaman saat ini (termasuk gambar jika ada)
        let pageResult = await scrapeCurrentPage();
        let existingNums = new Set(currentData.map(item => String(item.num)));
        let newItems = pageResult.questionItems.filter(item => !existingNums.has(String(item.num)));
        if (newItems.length > 0) {
            currentText += pageResult.textChunk;
            currentData = currentData.concat(newItems);
        }

        // 2. Simpan data sementara ke memori
        chrome.storage.local.set({
            scrapedQuestions: currentText,
            scrapedQuestionsData: currentData
        }, () => {
            if (chrome.runtime.lastError) {
                console.error("LMS Auto-Solver storage error:", chrome.runtime.lastError.message);
            }
            let nextBtn = findNextPageButton();

            if (nextBtn) {
                showLmsHud("AUTO-SCRAPER AKTIF", `Halaman tercatat (${currentData.length} soal)! Menuju halaman berikutnya...`, 70);
                animateNextButtonClick(nextBtn, () => {
                    nextBtn.click();
                }, 140);
            } else {
                let normalQuestions = currentData.filter(q => !q.isMatch && !q.isShortAnswer);
                let anyWithLetters = normalQuestions.some(q => q.hasOptionLetters);
                let anyWithoutLetters = normalQuestions.some(q => q.hasOptionLetters === false);

                let normalRuleText = "";
                if (anyWithLetters && !anyWithoutLetters) {
                    normalRuleText =
                        "1. Soal Pilihan Ganda (memiliki huruf opsi a/b/c/d/e): WAJIB tulis persis `Nomor. HurufOpsi. TeksJawabanPersis`\n" +
                        "(Pastikan huruf opsi DAN teks jawaban persis sama dengan teks opsi di soal! Contoh: `1. a. Event-based coordination` atau `2. c. Shared data space`).\n";
                } else if (!anyWithLetters && anyWithoutLetters) {
                    normalRuleText =
                        "1. Soal Pilihan Ganda / True-False (tanpa huruf opsi a/b/c/d): Tulis LANGSUNG teks jawabannya persis sesuai opsi TANPA menambahkan huruf a/b/c/d sendiri!\n" +
                        "Format: `Nomor. TeksJawabanPersis` (Contoh: `1. False` atau `2. True` atau `3. Event-based coordination`).\n";
                } else {
                    normalRuleText =
                        "1. Soal Biasa (Pilihan Ganda / True-False):\n" +
                        "   - Jika opsi di soal ADA huruf opsi (a/b/c/d/e): WAJIB tulis `Nomor. HurufOpsi. TeksJawabanPersis` (Contoh: `1. a. Event-based coordination`). Pastikan huruf opsi dan teksnya tidak tertukar!\n" +
                        "   - Jika opsi di soal TIDAK ADA huruf opsi (seperti True/False): Tulis LANGSUNG teks jawabannya TANPA menambahkan huruf a/b/c/d sendiri! Format: `Nomor. TeksJawabanPersis` (Contoh: `8. False` atau `9. True`).\n";
                }

                let finalPromptHeader = "Tolong jawab kuis ini dengan teliti. Berikan HANYA daftar jawaban akhirnya saja tanpa kalimat pembuka, tanpa penjelasan, dan tanpa format bold/markdown.\n\n" +
                    "ATURAN BAKU FORMAT JAWABAN (WAJIB DIIKUTI 100%):\n\n" +
                    normalRuleText +
                    "2. Soal Pilih Lebih Dari Satu (Checkbox): Pisahkan setiap jawaban benar dengan tanda pipa (` | `). Sertakan huruf opsi hanya jika di soal terdapat huruf opsi (Contoh: `4. a. Opsi 1 | c. Opsi 3` atau `4. Opsi 1 | Opsi 3`).\n" +
                    "3. Soal Menjodohkan / Beranak (Matching): WAJIB tuliskan seluruh pasangan sub-soal dalam SATU baris di bawah nomor soal utamanya, dipisahkan tanda pipa (` | `), dan WAJIB sertakan huruf sub-soal (`a.`, `b.`, `c.`) beserta teks sub-soal persis diikuti titik dua (`:`) dan teks pilihan dropdown persis.\n" +
                    "Format Wajib Matching: `Nomor. a. Teks Sub-soal A: Teks Pilihan Dropdown | b. Teks Sub-soal B: Teks Pilihan Dropdown | dst...`\n" +
                    "4. Soal Isian Singkat / Angka: Tulis langsung `Nomor. Jawaban` (contoh: `5. SDD`).\n\n" +
                    "LARANGAN KERAS:\n" +
                    "- JANGAN membuat nomor urut baru untuk sub-soal matching! Nomor soal berikutnya wajib mengikuti nomor asli di kuis.\n" +
                    "- JANGAN melewatkan nomor soal dan JANGAN mengubah kata negasi (seperti tidak/bukan/kecuali) atau angka pada teks opsi.\n\n";

                let finalResult = finalPromptHeader + currentText;
                let hasAnyImages = currentData.some(q => q.images && q.images.some(img => img.base64));
                let totalImages = currentData.reduce((acc, q) => acc + (q.images ? q.images.filter(img => img.base64).length : 0), 0);

                let structuredData = {
                    hasImages: hasAnyImages,
                    totalImages: totalImages,
                    questions: currentData,
                    promptHeader: finalPromptHeader
                };

                chrome.storage.local.set({
                    isAutoScraping: false,
                    scrapeResult: finalResult,
                    scrapeStructuredData: structuredData
                }, () => {
                    chrome.storage.local.remove(['scrapedQuestions', 'scrapedQuestionsData']);
                    updateFloatingPillStatus(true);

                    // HOOK A: AUTO-AI — jika aktif & URL AI valid, langsung kirim ke tab AI
                    chrome.storage.local.get(['fullAutoConfig'], (faData) => {
                        const faCfg = faData.fullAutoConfig || {};
                        if (faCfg.autoAI && detectAiPlatformClient(faCfg.aiUrl)) {
                            triggerAutoAiSolve(finalResult, structuredData);
                            return;
                        }
                        if (hasAnyImages) {
                            showLmsHud("SCRAPE SELESAI!", `Berhasil! ${currentData.length} soal (${totalImages} gambar). Menampilkan hasil...`, 100, "SELESAI");
                        } else {
                            showLmsHud("SCRAPE SELESAI!", `Seluruh ${currentData.length} soal berhasil discrape! Menampilkan hasil...`, 100, "SELESAI");
                        }
                        removeLmsHud(2500);
                        showInPageScrapeResultModal(finalResult, structuredData);
                    });
                });
            }
        });
    });
}

async function scrapeCurrentPage() {
    let output = "";
    let questionItems = [];
    let questions = document.querySelectorAll('.que');

    for (let q of questions) {
        let qNum = q.querySelector('.qno')?.innerText.trim() || "?";

        let qTextElem = q.querySelector('.qtext');
        let qText = "";
        let images = [];

        if (qTextElem) {
            let clone = qTextElem.cloneNode(true);
            clone.querySelectorAll('.accesshide, .sr-only').forEach(el => el.remove());
            qText = clone.innerText.trim();
        }

        // Ekstrak seluruh gambar soal & opsi secara paralel agar jauh lebih cepat namun tetap akurat
        const qImgs = qTextElem ? Array.from(qTextElem.querySelectorAll('img')).map(el => ({ el, prefix: "Soal" })) : [];
        const ansImgs = Array.from(q.querySelectorAll('.answer img')).map(el => ({ el, prefix: "Opsi" }));
        const allImgTasks = qImgs.concat(ansImgs);
        if (allImgTasks.length > 0) {
            const resolvedImgs = await Promise.all(
                allImgTasks.map(item => resolveAndFetchQuizImage(item.el, qNum, item.prefix))
            );
            images = resolvedImgs.filter(Boolean);
        }

        // Deteksi Tipe Soal: Soal Beranak / Menjodohkan (Matching Question)
        let matchRows = Array.from(q.querySelectorAll('table.answer tbody tr, table.answer tr, .ablock table tr'))
            .filter(r => r.querySelector('td.text') !== null);
        let hasSelect = q.querySelector('select') !== null;
        let isMatchQuestion = q.classList.contains('match') || (hasSelect && matchRows.length > 0);

        // Deteksi Tipe Soal: Isian Singkat (Short Answer / Text Input / Numerical)
        let textInput = q.querySelector('.answer input[type="text"], .answer input[type="number"], .answer input:not([type]), .ablock input[type="text"], input[type="text"].form-control, .answer textarea, input[type="text"]');
        let isShortAnswer = q.classList.contains('shortanswer') || q.classList.contains('numerical') || (textInput !== null && !isMatchQuestion && !q.querySelector('input[type="radio"], input[type="checkbox"]'));

        let optionsList = [];
        let structuredOptions = [];
        let subQuestions = [];
        let dropdownOptions = [];
        let hasOptionLetters = false;
        let isMultiCheckbox = false;

        if (isMatchQuestion && matchRows.length > 0) {
            let qHeader = `Soal ${qNum} (Tipe Menjodohkan / Sub-soal):\n${qText}`;
            if (images.length > 0) {
                qHeader += `\n[Gambar Terlampir: ${images.map(i => i.alt).join(', ')}]`;
            }
            output += `${qHeader}\n\nSub-soal (pasangkan masing-masing dengan pilihan dropdown):\n`;
            let uniqueOptions = new Set();

            matchRows.forEach((row, idx) => {
                let subText = row.querySelector('td.text')?.innerText.trim() || `Sub-soal ${idx + 1}`;
                let letter = getLetterLabel(idx);
                let subLine = `${letter}. ${subText}`;
                output += `${subLine}\n`;
                optionsList.push(subLine);
                subQuestions.push({ subIndex: idx, subLetter: letter, subLabel: subText });

                let select = row.querySelector('select');
                if (select) {
                    Array.from(select.options).forEach(opt => {
                        let optText = opt.text.trim();
                        if (optText && opt.value !== "0" && !optText.toLowerCase().startsWith('choose') && !optText.toLowerCase().startsWith('pilih')) {
                            uniqueOptions.add(optText);
                        }
                    });
                }
            });

            if (uniqueOptions.size > 0) {
                output += `\nPilihan Dropdown:\n`;
                uniqueOptions.forEach(opt => {
                    output += `- ${opt}\n`;
                    optionsList.push(`Dropdown: ${opt}`);
                    dropdownOptions.push(opt);
                });
            }
            output += "\n";
        } else if (isShortAnswer && textInput) {
            // Tipe Soal Isian Singkat (Short Answer)
            let qHeader = `Soal ${qNum} (Tipe Isian Singkat / Short Answer):\n${qText}`;
            if (images.length > 0) {
                qHeader += `\n[Gambar Terlampir: ${images.map(i => i.alt).join(', ')}]`;
            }
            output += `${qHeader}\nJawaban: [Isian Singkat / Ketik Langsung]\n\n`;
            optionsList.push("[Isian Singkat / Short Answer]");
        } else {
            // Tipe Soal Normal (Pilihan Ganda / Checkbox / True-False)
            isMultiCheckbox = q.querySelectorAll('.answer input[type="checkbox"]').length > 0;
            let qHeader = isMultiCheckbox
                ? `Soal ${qNum} (Tipe Pilih Lebih Dari Satu / Checkbox): ${qText}`
                : `Soal ${qNum}: ${qText}`;
            if (images.length > 0) {
                qHeader += `\n[Gambar Terlampir: ${images.map(i => i.alt).join(', ')}]`;
            }
            output += `${qHeader}\nOpsi:\n`;

            let optNodes = Array.from(q.querySelectorAll('.answer .r0, .answer .r1'));
            if (optNodes.length === 0) {
                optNodes = Array.from(q.querySelectorAll('.answer > div, .answer fieldset > div'));
            }

            let seenOpts = new Set();
            optNodes.forEach((optNode) => {
                let extracted = extractOptionData(optNode);
                let optText = extracted.cleanedText || extracted.rawText;
                if (!optText) return;
                let dedupKey = `${extracted.letter}|${optText.toLowerCase()}`;
                if (seenOpts.has(dedupKey)) return;
                seenOpts.add(dedupKey);

                structuredOptions.push({
                    letter: extracted.letter ? extracted.letter.toUpperCase() : "",
                    text: optText
                });

                if (extracted.letter) {
                    hasOptionLetters = true;
                    let displayLetter = extracted.letter.toLowerCase();
                    let formattedOpt = `${displayLetter}. ${optText}`;
                    output += `${formattedOpt}\n`;
                    optionsList.push(formattedOpt);
                } else {
                    output += `- ${optText}\n`;
                    optionsList.push(optText);
                }
            });
            output += "\n";
        }

        questionItems.push({
            num: qNum,
            text: qText,
            images: images,
            options: optionsList,
            structuredOptions: structuredOptions,
            subQuestions: subQuestions,
            dropdownOptions: dropdownOptions,
            isMatch: isMatchQuestion,
            isShortAnswer: isShortAnswer,
            isCheckbox: isMultiCheckbox,
            hasOptionLetters: hasOptionLetters
        });
    }

    return {
        textChunk: output,
        questionItems: questionItems
    };
}


// ========================================================
// 5. EKSTRAKSI OPSI DOM & DRY-RUN VERIFICATION PLANNER
//    (Algoritma parser & text-first matcher berada di matcher.js)
// ========================================================

// Ekstraksi data lengkap tiap node opsi (radio/checkbox)
function extractOptionData(optNode) {
    let radioBtn = optNode.querySelector('input[type="radio"], input[type="checkbox"]');

    let letterElem = optNode.querySelector('.answernumber');
    let letterText = "";
    if (letterElem) {
        letterText = letterElem.innerText.replace(/[.\s)]/g, '').trim().toUpperCase();
    }

    let labelDiv = optNode.querySelector('div[data-region="answer-label"] .flex-fill')
        || optNode.querySelector('.flex-fill')
        || optNode.querySelector('label')
        || optNode;

    let rawText = "";
    if (labelDiv) {
        let clone = labelDiv.cloneNode(true);
        // Hapus icon tanpa menghapus tag format styling teks seperti <i>, <em>, <b>
        clone.querySelectorAll('.answernumber, .icon, i.icon, i.fa, i[class*="fa"], .accesshide, .sr-only, .lms-solver-auto-badge, .lms-solver-review-badge').forEach(el => el.remove());
        rawText = clone.innerText.trim();
    } else {
        rawText = optNode.innerText.trim();
    }

    let cleanedText = normalizeExactStr(rawText);

    if (!letterText) {
        let letterMatch = rawText.match(/^([a-zA-Z])[.)]\s+/);
        if (letterMatch) {
            letterText = letterMatch[1].toUpperCase();
        }
    }

    return {
        node: optNode,
        radioBtn: radioBtn,
        letter: letterText,
        rawText: rawText,
        cleanedText: cleanedText
    };
}

function clearVerificationPreviewHighlights() {
    document.querySelectorAll('.lms-solver-preview-valid, .lms-solver-preview-review, .lms-solver-preview-focus').forEach(el => {
        el.classList.remove('lms-solver-preview-valid', 'lms-solver-preview-review', 'lms-solver-preview-focus');
    });
}

function applyVerificationPreviewHighlights(plan) {
    clearVerificationPreviewHighlights();
    if (!Array.isArray(plan)) return;

    plan.forEach(item => {
        if (!item) return;
        if (item.type === 'single' || item.type === 'true_false' || item.type === 'multi') {
            (item.selectedOptions || []).forEach(sel => {
                if (!sel || !sel.node || !sel.node.classList) return;
                if (item.checked && (item.status === 'VALID' || item.isManualOverride)) {
                    sel.node.classList.add('lms-solver-preview-valid');
                } else if (item.status === 'NEEDS_REVIEW') {
                    sel.node.classList.add('lms-solver-preview-review');
                }
            });
        } else if (item.type === 'matching' && Array.isArray(item.subItems)) {
            item.subItems.forEach(sub => {
                if (!sub || !sub.rowEl || !sub.rowEl.classList) return;
                if (sub.checked && (sub.status === 'VALID' || sub.isManualOverride)) {
                    sub.rowEl.classList.add('lms-solver-preview-valid');
                } else if (sub.status === 'NEEDS_REVIEW') {
                    sub.rowEl.classList.add('lms-solver-preview-review');
                }
            });
        } else if (item.type === 'essay' && item.inputEl && item.inputEl.classList) {
            if (item.checked && (item.status === 'VALID' || item.isManualOverride)) {
                item.inputEl.classList.add('lms-solver-preview-valid');
            } else if (item.status === 'NEEDS_REVIEW') {
                item.inputEl.classList.add('lms-solver-preview-review');
            }
        }
    });
}

// 2.1 FASE DRY-RUN (TANPA MUTASI DOM JAWABAN KUIS)
function buildVerificationPlan(answersText) {
    const unified = parseAnswersUnified(answersText || "");
    const questionElements = Array.from(document.querySelectorAll('.que'));
    const plan = [];

    questionElements.forEach((q, qIdx) => {
        const questionNo = q.querySelector('.qno')?.innerText.trim()
            || q.querySelector('h3.no')?.innerText.replace(/Question|Soal/i, '').trim()
            || String(qIdx + 1);

        const qEntry = unified.byQuestionNo[questionNo] || null;

        // 1. Deteksi tipe soal secara presisi
        const matchRows = Array.from(q.querySelectorAll('table.answer tbody tr, table.answer tr, .ablock table tr'))
            .filter(r => r.querySelector('select') !== null);
        const isMatching = q.classList.contains('match') || matchRows.length > 0;

        let rawOptNodes = Array.from(q.querySelectorAll('.answer .r0, .answer .r1'));
        if (rawOptNodes.length === 0) {
            rawOptNodes = Array.from(q.querySelectorAll('.answer > div, .answer fieldset > div'));
        }

        const seenInputs = new Set();
        const extractedOptions = [];
        if (!isMatching) {
            rawOptNodes.forEach(node => {
                const ext = extractOptionData(node);
                if (ext.radioBtn && !seenInputs.has(ext.radioBtn)) {
                    seenInputs.add(ext.radioBtn);
                    extractedOptions.push(ext);
                }
            });
        }

        const textInputEl = !isMatching && extractedOptions.length === 0
            ? q.querySelector('.answer input[type="text"], .answer input[type="number"], .answer textarea, .ablock input[type="text"], .ablock textarea, input[type="text"].form-control, .answer input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"])')
            : null;

        // KASUS TIPE 4: MATCHING (SOAL BERANAK / DROPDOWN)
        if (isMatching && matchRows.length > 0) {
            const subRowsMeta = matchRows.map((row, rIdx) => {
                const selectEl = row.querySelector('select');
                const subLabel = row.querySelector('td.text')?.innerText.trim() || `Sub-soal ${rIdx + 1}`;
                const validOptions = selectEl
                    ? Array.from(selectEl.options)
                        .filter(o => o.value !== "0" && !cleanCompareStr(o.text).startsWith('choose') && !cleanCompareStr(o.text).startsWith('pilih'))
                        .map(o => ({ value: o.value, text: o.text.trim(), optionEl: o }))
                    : [];
                const subAlreadyAnswered = Boolean(selectEl && selectEl.value && selectEl.value !== "0");

                return {
                    subIndex: rIdx,
                    subLetter: getLetterLabel(rIdx),
                    subLabel,
                    rowEl: row,
                    selectEl,
                    availableOptions: validOptions,
                    alreadyAnswered: subAlreadyAnswered
                };
            });

            const resolvedTargets = resolveMatchingSubTargets(qEntry, subRowsMeta);
            const subItems = resolvedTargets.map(sub => {
                if (!qEntry) {
                    return {
                        subIndex: sub.subIndex,
                        subLetter: sub.subLetter,
                        subLabel: sub.subLabel,
                        aiRawText: "",
                        matchedOption: null,
                        availableOptions: sub.availableOptions,
                        rowEl: sub.rowEl,
                        selectEl: sub.selectEl,
                        alreadyAnswered: sub.alreadyAnswered,
                        status: "FAILED",
                        checked: false,
                        score: 0,
                        delta: 0,
                        reason: "Nomor soal tidak ditemukan pada input jawaban AI.",
                        isManualOverride: false
                    };
                }

                const dropMatch = matchDropdownOption(sub.availableOptions, sub.targetText);
                let finalSubStatus = dropMatch.status;
                let finalSubReason = sub.targetText ? dropMatch.reason : (sub.subMatchReason || dropMatch.reason);

                if (sub.ambiguousSubMatch && finalSubStatus === "VALID") {
                    finalSubStatus = "NEEDS_REVIEW";
                    finalSubReason = sub.subMatchReason || "Label sub-soal ambigu, harap periksa.";
                }

                return {
                    subIndex: sub.subIndex,
                    subLetter: sub.subLetter,
                    subLabel: sub.subLabel,
                    aiRawText: sub.aiRawText || "",
                    matchedOption: dropMatch.matchedOption,
                    availableOptions: sub.availableOptions,
                    rowEl: sub.rowEl,
                    selectEl: sub.selectEl,
                    alreadyAnswered: sub.alreadyAnswered,
                    status: finalSubStatus,
                    checked: finalSubStatus === "VALID",
                    score: dropMatch.score,
                    delta: dropMatch.delta,
                    reason: finalSubReason,
                    isManualOverride: false
                };
            });

            const allSubValid = subItems.length > 0 && subItems.every(s => s.status === "VALID");
            const allSubFailed = subItems.length > 0 && subItems.every(s => s.status === "FAILED");
            const parentStatus = !qEntry ? "FAILED" : (allSubValid ? "VALID" : (allSubFailed ? "FAILED" : "NEEDS_REVIEW"));
            const avgSubScore = subItems.length > 0
                ? Math.round(subItems.reduce((acc, s) => acc + (s.score || 0), 0) / subItems.length)
                : 0;
            const minDelta = subItems.length > 0
                ? Math.min(...subItems.map(s => typeof s.delta === 'number' ? s.delta : 0))
                : 0;

            plan.push({
                questionNo,
                type: "matching",
                questionEl: q,
                alreadyAnswered: subItems.length > 0 && subItems.every(s => s.alreadyAnswered),
                status: parentStatus,
                checked: parentStatus === "VALID",
                isManualOverride: false,
                score: avgSubScore,
                delta: minDelta,
                reason: !qEntry
                    ? "Nomor soal tidak ditemukan pada input jawaban AI."
                    : (parentStatus === "VALID" ? "Seluruh pasangan sub-soal cocok." : "Sebagian sub-soal memerlukan pemeriksaan manual."),
                aiRawTarget: qEntry ? qEntry.rawContent : "",
                selectedOptions: [],
                availableOptions: [],
                subItems: subItems,
                essayText: "",
                inputEl: null
            });
            return;
        }

        // KASUS TIPE 5: ESSAY / ISIAN SINGKAT / ANGKA
        if (textInputEl || q.classList.contains('shortanswer') || q.classList.contains('numerical') || q.classList.contains('essay')) {
            const inputEl = textInputEl || q.querySelector('textarea, input[type="text"], input[type="number"]');
            const alreadyAnswered = Boolean(inputEl && String(inputEl.value || '').trim().length > 0);

            if (!qEntry) {
                plan.push({
                    questionNo,
                    type: "essay",
                    questionEl: q,
                    alreadyAnswered,
                    status: "FAILED",
                    checked: false,
                    isManualOverride: false,
                    score: 0,
                    delta: 0,
                    reason: "Nomor soal tidak ditemukan pada input jawaban AI.",
                    aiRawTarget: "",
                    selectedOptions: [],
                    availableOptions: [],
                    subItems: [],
                    essayText: "",
                    inputEl
                });
                return;
            }

            let cleanedEssay = String(qEntry.singleTarget || qEntry.rawContent || "")
                .replace(/^(?:jawaban|answer)\s*[:=]\s*/i, '')
                .trim();

            let status = "FAILED";
            let score = 0;
            let reason = "Jawaban isian kosong.";

            if (cleanedEssay.length > 0) {
                const isNumInput = Boolean(inputEl && (inputEl.type === 'number' || q.classList.contains('numerical')));
                if (isNumInput && !/\d/.test(cleanedEssay)) {
                    status = "NEEDS_REVIEW";
                    score = 50;
                    reason = "Kolom kuis meminta angka, tetapi jawaban AI tidak mengandung angka.";
                } else if (inputEl && inputEl.tagName === 'INPUT' && cleanedEssay.length > 180) {
                    status = "NEEDS_REVIEW";
                    score = 65;
                    reason = "Teks jawaban cukup panjang untuk isian singkat, periksa sebelum inject.";
                } else {
                    status = "VALID";
                    score = 100;
                    reason = "Teks jawaban isian siap diisi.";
                }
            }

            plan.push({
                questionNo,
                type: "essay",
                questionEl: q,
                alreadyAnswered,
                status,
                checked: status === "VALID",
                isManualOverride: false,
                score,
                delta: status === "VALID" ? 1 : 0,
                reason,
                aiRawTarget: qEntry.rawContent,
                selectedOptions: [],
                availableOptions: [],
                subItems: [],
                essayText: cleanedEssay,
                inputEl
            });
            return;
        }

        // KASUS TIPE 1, 2, 3: PILIHAN GANDA / TRUE-FALSE / MULTI CHECKBOX
        const availableOptions = extractedOptions.map((opt, oIdx) => ({
            index: oIdx,
            letter: opt.letter || "",
            text: opt.cleanedText || opt.rawText || "",
            rawText: opt.rawText || "",
            cleanedText: opt.cleanedText || "",
            node: opt.node,
            inputEl: opt.radioBtn,
            radioBtn: opt.radioBtn
        }));

        const isCheckbox = availableOptions.length > 0 && availableOptions.every(o => o.inputEl && o.inputEl.type === 'checkbox');
        const isTrueFalse = !isCheckbox && (
            q.classList.contains('truefalse') ||
            (availableOptions.length === 2 && availableOptions.every(o => {
                const low = cleanCompareStr(o.text);
                return ['true', 'false', 'benar', 'salah'].includes(low);
            }))
        );
        const qType = isCheckbox ? "multi" : (isTrueFalse ? "true_false" : "single");
        const alreadyAnswered = availableOptions.some(o => Boolean(o.inputEl && o.inputEl.checked));

        if (!qEntry) {
            plan.push({
                questionNo,
                type: qType,
                questionEl: q,
                alreadyAnswered,
                status: "FAILED",
                checked: false,
                isManualOverride: false,
                score: 0,
                delta: 0,
                reason: "Nomor soal tidak ditemukan pada input jawaban AI.",
                aiRawTarget: "",
                selectedOptions: [],
                availableOptions,
                subItems: [],
                essayText: "",
                inputEl: null,
                matchRatioText: qType === "multi" ? "0/0 cocok" : ""
            });
            return;
        }

        if (qType === "multi") {
            const parts = (qEntry.multiTargets && qEntry.multiTargets.length > 0)
                ? qEntry.multiTargets
                : [qEntry.singleTarget || qEntry.rawContent];

            const selectedMap = new Map();
            let validMatchCount = 0;
            let minScore = 100;
            let minDelta = 1;
            const conflictReasons = [];

            parts.forEach(partStr => {
                const m = findBestNormalOption(availableOptions, partStr);
                if (m && m.status !== "FAILED" && m.node) {
                    if (m.status === "VALID") validMatchCount++;
                    else if (m.reason) conflictReasons.push(m.reason);

                    minScore = Math.min(minScore, m.matchScore || 0);
                    minDelta = Math.min(minDelta, typeof m.delta === 'number' ? m.delta : 0);

                    const foundAvail = availableOptions.find(ao => ao.node === m.node);
                    if (foundAvail) selectedMap.set(foundAvail.index, foundAvail);
                } else if (m && m.reason) {
                    conflictReasons.push(m.reason);
                }
            });

            const selectedOptions = Array.from(selectedMap.values());
            let status = "FAILED";
            let reason = "";

            if (selectedOptions.length === 0) {
                status = "FAILED";
                minScore = 0;
                minDelta = 0;
                reason = conflictReasons[0] || "Tidak ada opsi checkbox yang cocok dengan jawaban AI.";
            } else if (validMatchCount === parts.length && selectedOptions.length === parts.length) {
                status = "VALID";
                reason = `${selectedOptions.length}/${parts.length} opsi cocok.`;
            } else {
                status = "NEEDS_REVIEW";
                reason = conflictReasons[0] || `Hanya ${selectedOptions.length}/${parts.length} opsi yang cocok — periksa pilihan sebelum inject.`;
            }

            plan.push({
                questionNo,
                type: "multi",
                questionEl: q,
                alreadyAnswered,
                status,
                checked: status === "VALID",
                isManualOverride: false,
                score: minScore,
                delta: minDelta,
                reason,
                aiRawTarget: qEntry.rawContent,
                selectedOptions,
                availableOptions,
                subItems: [],
                essayText: "",
                inputEl: null,
                matchRatioText: `${selectedOptions.length}/${parts.length} cocok`
            });
            return;
        }

        const bestMatch = findBestNormalOption(availableOptions, qEntry.singleTarget || qEntry.rawContent);
        const matchedAvail = (bestMatch && bestMatch.node)
            ? availableOptions.find(ao => ao.node === bestMatch.node)
            : null;

        plan.push({
            questionNo,
            type: qType,
            questionEl: q,
            alreadyAnswered,
            status: bestMatch.status,
            checked: bestMatch.status === "VALID",
            isManualOverride: false,
            score: bestMatch.matchScore || 0,
            delta: typeof bestMatch.delta === 'number' ? bestMatch.delta : 0,
            reason: bestMatch.reason || "",
            aiRawTarget: qEntry.rawContent,
            selectedOptions: matchedAvail ? [matchedAvail] : [],
            availableOptions,
            subItems: [],
            essayText: "",
            inputEl: matchedAvail ? matchedAvail.inputEl : null
        });
    });

    return plan;
}

// ========================================================
// 5B. FULL-QUIZ VERIFICATION PLANNER (LINTAS HALAMAN DARI HASIL SCRAPE)
//     & PEWARNAAN SIDEBAR QUIZ NAVIGATION (#mod_quiz_navblock)
// ========================================================
function clearQuizNavColors() {
    document.querySelectorAll('#mod_quiz_navblock .qnbutton, .qn_buttons .qnbutton').forEach(btn => {
        btn.classList.remove('lms-qn-valid', 'lms-qn-review', 'lms-qn-failed');
    });
}

function findQuizNavButtonByNo(questionNo) {
    const qNoStr = String(questionNo || '').trim();
    if (!qNoStr) return null;
    // PENTING: Jangan gunakan getElementById('quiznavbutton' + qNoStr) karena pada kuis Moodle acak (shuffled),
    // angka pada id="quiznavbuttonX" adalah slot internal database, BUKAN nomor urut soal yang tampil!
    const navButtons = Array.from(document.querySelectorAll('#mod_quiz_navblock .qn_buttons .qnbutton, .qn_buttons .qnbutton'));
    const byVisibleText = navButtons.find(btn => {
        const clone = btn.cloneNode(true);
        clone.querySelectorAll('.accesshide, .sr-only, .thispageholder, .trafficlight').forEach(el => el.remove());
        const visibleNum = (clone.innerText || clone.textContent || '').replace(/\D+/g, '').trim();
        return visibleNum === qNoStr;
    });
    if (byVisibleText) return byVisibleText;

    // Fallback menggunakan atribut title (misal: "Question 1 - Not yet answered" / "Soal 1 - ...")
    const titleRx = new RegExp(`^(?:question|soal)\\s+${qNoStr}(?:\\b|\\s|-)`, 'i');
    return navButtons.find(btn => titleRx.test((btn.getAttribute('title') || '').trim())) || null;
}

function applyQuizNavColors(sessionStats) {
    clearQuizNavColors();
    if (!sessionStats || !sessionStats.questions) return;

    Object.values(sessionStats.questions).forEach(rec => {
        if (!rec || !rec.questionNo) return;
        const btn = findQuizNavButtonByNo(rec.questionNo);
        if (!btn) return;

        // Hijau: AUTO_VALID, MANUAL_OVERRIDE, ALREADY_FILLED
        // Kuning: SKIPPED_FAILED dengan status NEEDS_REVIEW (atau matching parsial)
        // Merah: SKIPPED_FAILED dengan status FAILED 100%
        if (rec.navColor === 'valid' || rec.outcome === 'AUTO_VALID' || rec.outcome === 'MANUAL_OVERRIDE' || rec.outcome === 'ALREADY_FILLED') {
            btn.classList.add('lms-qn-valid');
        } else if (rec.navColor === 'review') {
            btn.classList.add('lms-qn-review');
        } else {
            btn.classList.add('lms-qn-failed');
        }
    });
}

function buildScrapedQuestionPlanItem(scrapedQ, unified) {
    const questionNo = String(scrapedQ.num || '').trim();
    const qEntry = unified.byQuestionNo[questionNo] || null;
    const navBtn = findQuizNavButtonByNo(questionNo);
    const alreadyAnswered = Boolean(navBtn && navBtn.classList.contains('answersaved'));

    // 1. Soal Matching dari data hasil scrape
    if (scrapedQ.isMatch) {
        let subRows = Array.isArray(scrapedQ.subQuestions) && scrapedQ.subQuestions.length > 0
            ? scrapedQ.subQuestions
            : (scrapedQ.options || []).filter(o => !String(o).startsWith('Dropdown:')).map((line, idx) => {
                const m = String(line).match(/^([a-zA-Z])[.)]\s+(.*)$/);
                return {
                    subIndex: idx,
                    subLetter: m ? m[1].toLowerCase() : getLetterLabel(idx),
                    subLabel: m ? m[2].trim() : String(line).trim()
                };
            });

        let dropOptsRaw = Array.isArray(scrapedQ.dropdownOptions) && scrapedQ.dropdownOptions.length > 0
            ? scrapedQ.dropdownOptions
            : (scrapedQ.options || []).filter(o => String(o).startsWith('Dropdown:')).map(o => String(o).replace(/^Dropdown:\s*/i, '').trim());

        const availDropOpts = dropOptsRaw.map((txt, idx) => ({
            value: `scraped_${idx}_${txt}`,
            text: txt,
            optionEl: null
        }));

        const subMeta = subRows.map((sr, idx) => ({
            subIndex: sr.subIndex ?? idx,
            subLetter: sr.subLetter || getLetterLabel(idx),
            subLabel: sr.subLabel || `Sub-soal ${idx + 1}`,
            rowEl: null,
            selectEl: null,
            availableOptions: availDropOpts,
            alreadyAnswered: false
        }));

        const resolvedTargets = resolveMatchingSubTargets(qEntry, subMeta);
        const subItems = resolvedTargets.map(sub => {
            if (!qEntry) {
                return {
                    ...sub,
                    aiRawText: "",
                    matchedOption: null,
                    status: "FAILED",
                    checked: false,
                    score: 0,
                    delta: 0,
                    reason: "Nomor soal tidak ditemukan pada input jawaban AI.",
                    isManualOverride: false
                };
            }
            const dropMatch = matchDropdownOption(sub.availableOptions, sub.targetText);
            let finalSubStatus = dropMatch.status;
            let finalSubReason = sub.targetText ? dropMatch.reason : (sub.subMatchReason || dropMatch.reason);
            if (sub.ambiguousSubMatch && finalSubStatus === "VALID") {
                finalSubStatus = "NEEDS_REVIEW";
                finalSubReason = sub.subMatchReason || "Label sub-soal ambigu, harap periksa.";
            }
            return {
                ...sub,
                aiRawText: sub.aiRawText || "",
                matchedOption: dropMatch.matchedOption,
                status: finalSubStatus,
                checked: finalSubStatus === "VALID",
                score: dropMatch.score,
                delta: dropMatch.delta,
                reason: finalSubReason,
                isManualOverride: false
            };
        });

        const allSubValid = subItems.length > 0 && subItems.every(s => s.status === "VALID");
        const allSubFailed = subItems.length > 0 && subItems.every(s => s.status === "FAILED");
        const parentStatus = !qEntry ? "FAILED" : (allSubValid ? "VALID" : (allSubFailed ? "FAILED" : "NEEDS_REVIEW"));
        const avgSubScore = subItems.length > 0
            ? Math.round(subItems.reduce((acc, s) => acc + (s.score || 0), 0) / subItems.length)
            : 0;

        return {
            questionNo,
            type: "matching",
            questionEl: null,
            fromScrapeOnly: true,
            alreadyAnswered,
            status: parentStatus,
            checked: parentStatus === "VALID",
            isManualOverride: false,
            score: avgSubScore,
            delta: 0,
            reason: !qEntry ? "Nomor soal tidak ditemukan pada input jawaban AI." : (parentStatus === "VALID" ? "Cocok" : "Sebagian sub-soal perlu diperiksa."),
            aiRawTarget: qEntry ? qEntry.rawContent : "",
            selectedOptions: [],
            availableOptions: [],
            subItems,
            essayText: "",
            inputEl: null
        };
    }

    // 2. Soal Isian Singkat / Essay dari data hasil scrape
    if (scrapedQ.isShortAnswer) {
        const cleanedEssay = qEntry
            ? String(qEntry.singleTarget || qEntry.rawContent || "").replace(/^(?:jawaban|answer)\s*[:=]\s*/i, '').trim()
            : "";
        const status = cleanedEssay.length > 0 ? "VALID" : "FAILED";
        return {
            questionNo,
            type: "essay",
            questionEl: null,
            fromScrapeOnly: true,
            alreadyAnswered,
            status,
            checked: status === "VALID",
            isManualOverride: false,
            score: status === "VALID" ? 100 : 0,
            delta: status === "VALID" ? 1 : 0,
            reason: status === "VALID" ? "Siap diisi." : "Nomor soal tidak ditemukan pada input jawaban AI.",
            aiRawTarget: qEntry ? qEntry.rawContent : "",
            selectedOptions: [],
            availableOptions: [],
            subItems: [],
            essayText: cleanedEssay,
            inputEl: null
        };
    }

    // 3. Pilgan / True-False / Multi Checkbox dari data hasil scrape
    let parsedOpts = [];
    if (Array.isArray(scrapedQ.structuredOptions) && scrapedQ.structuredOptions.length > 0) {
        parsedOpts = scrapedQ.structuredOptions.map((o, idx) => ({
            index: idx,
            letter: (o.letter || "").toUpperCase(),
            text: o.text || "",
            rawText: o.text || "",
            cleanedText: normalizeExactStr(o.text || ""),
            node: { __scrapedIdx: idx },
            inputEl: null,
            radioBtn: null
        }));
    } else {
        parsedOpts = (scrapedQ.options || []).map((rawOpt, idx) => {
            const s = String(rawOpt || "").trim();
            const lm = s.match(/^([a-zA-Z])[.)]\s+(.*)$/);
            const letter = lm ? lm[1].toUpperCase() : "";
            const text = lm ? lm[2].trim() : s;
            return {
                index: idx,
                letter,
                text,
                rawText: text,
                cleanedText: normalizeExactStr(text),
                node: { __scrapedIdx: idx },
                inputEl: null,
                radioBtn: null
            };
        });
    }

    const isTrueFalse = !scrapedQ.isCheckbox && parsedOpts.length === 2 && parsedOpts.every(o => {
        const low = cleanCompareStr(o.text);
        return ['true', 'false', 'benar', 'salah'].includes(low);
    });
    const qType = scrapedQ.isCheckbox ? "multi" : (isTrueFalse ? "true_false" : "single");

    if (!qEntry) {
        return {
            questionNo,
            type: qType,
            questionEl: null,
            fromScrapeOnly: true,
            alreadyAnswered,
            status: "FAILED",
            checked: false,
            isManualOverride: false,
            score: 0,
            delta: 0,
            reason: "Nomor soal tidak ditemukan pada input jawaban AI.",
            aiRawTarget: "",
            selectedOptions: [],
            availableOptions: parsedOpts,
            subItems: [],
            essayText: "",
            inputEl: null,
            matchRatioText: qType === "multi" ? "0/0 cocok" : ""
        };
    }

    if (qType === "multi") {
        const parts = (qEntry.multiTargets && qEntry.multiTargets.length > 0)
            ? qEntry.multiTargets
            : [qEntry.singleTarget || qEntry.rawContent];
        const selectedMap = new Map();
        let validMatchCount = 0;
        let minScore = 100;
        const reasons = [];

        parts.forEach(partStr => {
            const m = findBestNormalOption(parsedOpts, partStr);
            if (m && m.status !== "FAILED" && m.node) {
                if (m.status === "VALID") validMatchCount++;
                else if (m.reason) reasons.push(m.reason);
                minScore = Math.min(minScore, m.matchScore || 0);
                const avail = parsedOpts.find(ao => ao.node === m.node);
                if (avail) selectedMap.set(avail.index, avail);
            } else if (m && m.reason) {
                reasons.push(m.reason);
            }
        });

        const selectedOptions = Array.from(selectedMap.values());
        let status = "FAILED";
        let reason = "";
        if (selectedOptions.length === 0) {
            status = "FAILED";
            minScore = 0;
            reason = reasons[0] || "Tidak ada opsi checkbox yang cocok.";
        } else if (validMatchCount === parts.length && selectedOptions.length === parts.length) {
            status = "VALID";
            reason = `${selectedOptions.length}/${parts.length} cocok.`;
        } else {
            status = "NEEDS_REVIEW";
            reason = reasons[0] || `${selectedOptions.length}/${parts.length} opsi cocok.`;
        }

        return {
            questionNo,
            type: "multi",
            questionEl: null,
            fromScrapeOnly: true,
            alreadyAnswered,
            status,
            checked: status === "VALID",
            isManualOverride: false,
            score: minScore,
            delta: 0,
            reason,
            aiRawTarget: qEntry.rawContent,
            selectedOptions,
            availableOptions: parsedOpts,
            subItems: [],
            essayText: "",
            inputEl: null,
            matchRatioText: `${selectedOptions.length}/${parts.length} cocok`
        };
    }

    const bestMatch = findBestNormalOption(parsedOpts, qEntry.singleTarget || qEntry.rawContent);
    const matchedAvail = (bestMatch && bestMatch.node)
        ? parsedOpts.find(ao => ao.node === bestMatch.node)
        : null;

    return {
        questionNo,
        type: qType,
        questionEl: null,
        fromScrapeOnly: true,
        alreadyAnswered,
        status: bestMatch.status,
        checked: bestMatch.status === "VALID",
        isManualOverride: false,
        score: bestMatch.matchScore || 0,
        delta: typeof bestMatch.delta === 'number' ? bestMatch.delta : 0,
        reason: bestMatch.reason || "",
        aiRawTarget: qEntry.rawContent,
        selectedOptions: matchedAvail ? [matchedAvail] : [],
        availableOptions: parsedOpts,
        subItems: [],
        essayText: "",
        inputEl: null
    };
}

function serializeVerificationDecisions(plan) {
    const decisions = {};
    (plan || []).forEach(item => {
        if (!item) return;
        const qNo = String(item.questionNo);
        const rec = {
            checked: Boolean(item.checked),
            isManualOverride: Boolean(item.isManualOverride),
            type: item.type
        };
        if (item.type === 'single' || item.type === 'true_false') {
            const sel = item.selectedOptions && item.selectedOptions[0];
            if (sel) {
                rec.selectedLetter = sel.letter || "";
                rec.selectedText = sel.text || sel.cleanedText || "";
            }
        } else if (item.type === 'multi') {
            rec.selectedItems = (item.selectedOptions || []).map(o => ({
                letter: o.letter || "",
                text: o.text || o.cleanedText || ""
            }));
        } else if (item.type === 'matching') {
            rec.subDecisions = {};
            (item.subItems || []).forEach(sub => {
                rec.subDecisions[sub.subLetter] = {
                    checked: Boolean(sub.checked),
                    isManualOverride: Boolean(sub.isManualOverride),
                    matchedText: sub.matchedOption ? sub.matchedOption.text : ""
                };
            });
        } else if (item.type === 'essay') {
            rec.essayText = item.essayText || "";
        }
        decisions[qNo] = rec;
    });
    return decisions;
}

function applyVerificationDecisionsToPlan(plan, decisions) {
    if (!Array.isArray(plan) || !decisions || typeof decisions !== 'object') return plan;

    plan.forEach(item => {
        const dec = decisions[String(item.questionNo)];
        if (!dec) return;

        if (item.type === 'single' || item.type === 'true_false') {
            if (dec.isManualOverride && (dec.selectedText || dec.selectedLetter)) {
                let matched = (item.availableOptions || []).find(o =>
                    dec.selectedText && cleanCompareStr(o.text) === cleanCompareStr(dec.selectedText)
                );
                if (!matched && dec.selectedLetter) {
                    matched = (item.availableOptions || []).find(o => (o.letter || "").toUpperCase() === dec.selectedLetter.toUpperCase());
                }
                if (matched) {
                    item.selectedOptions = [matched];
                    item.inputEl = matched.inputEl || null;
                    item.isManualOverride = true;
                    item.status = "VALID";
                    item.score = 100;
                }
            }
            item.checked = Boolean(dec.checked);
        } else if (item.type === 'multi') {
            if (dec.isManualOverride && Array.isArray(dec.selectedItems)) {
                const picked = [];
                dec.selectedItems.forEach(si => {
                    const found = (item.availableOptions || []).find(o =>
                        (si.text && cleanCompareStr(o.text) === cleanCompareStr(si.text)) ||
                        (si.letter && (o.letter || "").toUpperCase() === si.letter.toUpperCase())
                    );
                    if (found && !picked.includes(found)) picked.push(found);
                });
                item.selectedOptions = picked;
                item.isManualOverride = true;
                item.status = picked.length > 0 ? "VALID" : "FAILED";
                item.score = picked.length > 0 ? 100 : 0;
            }
            item.checked = Boolean(dec.checked);
        } else if (item.type === 'matching' && dec.subDecisions) {
            (item.subItems || []).forEach(sub => {
                const sd = dec.subDecisions[sub.subLetter];
                if (!sd) return;
                if (sd.isManualOverride && sd.matchedText) {
                    const opt = (sub.availableOptions || []).find(o => cleanCompareStr(o.text) === cleanCompareStr(sd.matchedText));
                    if (opt) {
                        sub.matchedOption = opt;
                        sub.isManualOverride = true;
                        sub.status = "VALID";
                        sub.score = 100;
                    }
                }
                sub.checked = Boolean(sd.checked);
            });
            item.isManualOverride = item.subItems.some(s => s.isManualOverride);
            item.checked = item.subItems.every(s => s.checked);
        } else if (item.type === 'essay') {
            if (dec.isManualOverride) {
                item.essayText = dec.essayText || "";
                item.isManualOverride = true;
                item.status = item.essayText.trim() ? "VALID" : "FAILED";
                item.score = item.essayText.trim() ? 100 : 0;
            }
            item.checked = Boolean(dec.checked);
        }
    });
    return plan;
}

function buildFullQuizVerificationPlan(answersText, scrapeStructuredData, savedDecisions = null) {
    const domPlan = buildVerificationPlan(answersText);
    const domByNo = {};
    domPlan.forEach(it => { domByNo[String(it.questionNo)] = it; });

    const scrapedQs = (scrapeStructuredData && Array.isArray(scrapeStructuredData.questions))
        ? scrapeStructuredData.questions
        : [];

    if (scrapedQs.length === 0) {
        return applyVerificationDecisionsToPlan(domPlan, savedDecisions);
    }

    const unified = parseAnswersUnified(answersText || "");
    const combinedByNo = {};

    scrapedQs.forEach(sq => {
        const qNo = String(sq.num || '').trim();
        if (!qNo) return;
        if (domByNo[qNo]) {
            combinedByNo[qNo] = domByNo[qNo];
        } else {
            combinedByNo[qNo] = buildScrapedQuestionPlanItem(sq, unified);
        }
    });

    // Pastikan soal pada DOM halaman aktif juga selalu tercakup bila belum ada di scrape
    domPlan.forEach(it => {
        const qNo = String(it.questionNo);
        if (!combinedByNo[qNo]) combinedByNo[qNo] = it;
    });

    const fullPlan = Object.values(combinedByNo).sort((a, b) => Number(a.questionNo) - Number(b.questionNo));
    return applyVerificationDecisionsToPlan(fullPlan, savedDecisions);
}

// ========================================================
// 6. DOM EXECUTOR & LINTAS-HALAMAN TELEMETRY (executeVerifiedPlan)
// ========================================================
function dispatchFullDomEvents(el, actionType, valueToSet) {
    if (!el) return;
    try { el.focus(); } catch (e) { }

    if (actionType === 'check') {
        if (!el.checked) {
            el.click();
            if (!el.checked) el.checked = true;
        }
    } else if (actionType === 'uncheck') {
        if (el.checked) {
            el.click();
            if (el.checked) el.checked = false;
        }
    } else if (actionType === 'select') {
        try { el.click(); } catch (e) { }
        el.value = valueToSet;
        const opt = Array.from(el.options || []).find(o => o.value === valueToSet);
        if (opt) opt.selected = true;
    } else if (actionType === 'text') {
        try { el.click(); } catch (e) { }
        el.value = valueToSet;
    }

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
}

function formatSessionDuration(durationMs) {
    const sec = Math.max(0.1, (durationMs || 0) / 1000);
    if (sec < 60) return `${sec.toFixed(1)} dtk`;
    const mins = Math.floor(sec / 60);
    const remSec = Math.round(sec % 60);
    return `${mins}m ${remSec}d`;
}

function buildSessionSummarySnapshot(sessionStats) {
    const qMap = (sessionStats && sessionStats.questions) ? sessionStats.questions : {};
    const qList = Object.values(qMap).sort((a, b) => Number(a.questionNo) - Number(b.questionNo));

    let autoValid = 0;
    let manualOverride = 0;
    let skippedFailed = 0;
    let alreadyFilled = 0;
    let confidenceSum = 0;
    let confidenceCount = 0;
    let domVerifiedPassed = 0;
    let domVerifiedTotal = 0;
    const skippedItems = [];

    const typeBreakdown = {
        single: { total: 0, filled: 0 },
        true_false: { total: 0, filled: 0 },
        multi: { total: 0, filled: 0 },
        matching: { total: 0, filled: 0, subTotal: 0, subFilled: 0 },
        essay: { total: 0, filled: 0 }
    };

    qList.forEach(rec => {
        const tKey = typeBreakdown[rec.type] ? rec.type : 'single';
        typeBreakdown[tKey].total++;

        if (rec.outcome === 'AUTO_VALID') {
            autoValid++;
            typeBreakdown[tKey].filled++;
        } else if (rec.outcome === 'MANUAL_OVERRIDE') {
            manualOverride++;
            typeBreakdown[tKey].filled++;
        } else if (rec.outcome === 'ALREADY_FILLED') {
            alreadyFilled++;
            typeBreakdown[tKey].filled++;
        } else {
            skippedFailed++;
        }

        if (rec.type === 'matching') {
            typeBreakdown.matching.subTotal += (rec.subTotal || 0);
            typeBreakdown.matching.subFilled += (rec.subFilled || 0);
        }

        if (rec.outcome === 'AUTO_VALID' || rec.outcome === 'MANUAL_OVERRIDE') {
            confidenceSum += (typeof rec.score === 'number' ? rec.score : 100);
            confidenceCount++;
        }

        domVerifiedPassed += (rec.domVerifiedPassed || 0);
        domVerifiedTotal += (rec.domVerifiedTotal || 0);

        if (Array.isArray(rec.skippedDetails) && rec.skippedDetails.length > 0) {
            rec.skippedDetails.forEach(sk => skippedItems.push(sk));
        }
    });

    const totalScanned = qList.length;
    const totalFilled = autoValid + manualOverride + alreadyFilled;
    const fillPercent = totalScanned > 0 ? Math.round((totalFilled / totalScanned) * 100) : 0;
    const avgConfidence = confidenceCount > 0 ? Math.round(confidenceSum / confidenceCount) : (alreadyFilled > 0 ? 100 : 0);
    const now = Date.now();
    const startedAt = (sessionStats && sessionStats.startedAt) ? sessionStats.startedAt : now;
    const durationMs = Math.max(100, (sessionStats?.completedAt || now) - startedAt);

    return {
        startedAt,
        completedAt: sessionStats?.completedAt || now,
        durationMs,
        durationText: formatSessionDuration(durationMs),
        totalScanned,
        totalFilled,
        fillPercent,
        counts: {
            autoValid,
            manualOverride,
            skippedFailed,
            alreadyFilled
        },
        avgConfidence,
        domVerifiedPassed,
        domVerifiedTotal,
        allDomVerified: domVerifiedPassed === domVerifiedTotal,
        typeBreakdown,
        skippedItems
    };
}

// 2.2 FASE EKSEKUSI INJECT (Hanya mengeksekusi checked === true + Post-Inject DOM Verification)
function executeVerifiedPlan(plan, options = {}) {
    ensureInjectedStyles();
    clearVerificationPreviewHighlights();

    if (!Array.isArray(plan) || plan.length === 0) {
        showInPageToast("Tidak ada rencana verifikasi soal untuk dieksekusi.", "warning");
        return;
    }

    const skipAlreadyAnswered = options.skipAlreadyAnswered !== false;
    const currentQuizUrlBase = window.location.href.split('?')[0] + (window.location.search.match(/attempt=\d+/) ? `?${window.location.search.match(/attempt=\d+/)[0]}` : '');

    showLmsHud("INJECTOR AKTIF", "Mengeksekusi jawaban terverifikasi pada halaman ini...", 12, "INJECTING");
    setLmsHudExtraActions(null);

    chrome.storage.local.get(['injectSessionStats', 'injectAuditLog'], (data) => {
        const now = Date.now();
        let sessionStats = data.injectSessionStats;
        if (!sessionStats || typeof sessionStats !== 'object' || sessionStats.quizUrlBase !== currentQuizUrlBase) {
            sessionStats = {
                quizUrlBase: currentQuizUrlBase,
                startedAt: now,
                updatedAt: now,
                questions: {}
            };
        }

        let currentAuditLog = Array.isArray(data.injectAuditLog) ? data.injectAuditLog : [];
        let currentDelay = 50;
        const totalOnPage = plan.length;
        const pageVerificationPromises = [];
        let pageSkippedCount = 0;

        plan.forEach((item, qIdx) => {
            const qNum = String(item.questionNo);
            const percent = Math.round(((qIdx + 1) / totalOnPage) * 85);

            // Bersihkan entri audit lama untuk nomor soal ini
            currentAuditLog = currentAuditLog.filter(log => String(log.qNum) !== qNum && !String(log.qNum).startsWith(`${qNum} (`));

            registerTimer(() => {
                if (item.questionEl) {
                    item.questionEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }

                // 1. Cek opsi Lewati soal yang sudah terisi (kecuali di-override manual)
                if (skipAlreadyAnswered && item.alreadyAnswered && !item.isManualOverride) {
                    sessionStats.questions[qNum] = {
                        questionNo: qNum,
                        type: item.type,
                        outcome: "ALREADY_FILLED",
                        navColor: "valid",
                        score: item.score || 100,
                        domVerifiedPassed: 0,
                        domVerifiedTotal: 0,
                        subTotal: item.type === 'matching' ? (item.subItems?.length || 0) : 0,
                        subFilled: item.type === 'matching' ? (item.subItems?.length || 0) : 0,
                        skippedDetails: []
                    };
                    applyQuizNavColors(sessionStats);
                    showLmsHud("INJECTOR AKTIF", `Soal No. ${qNum}: Sudah terisi sebelumnya (Dilewati).`, percent, "INJECTING");
                    return;
                }

                // 2. Eksekusi khusus soal Matching per sub-soal
                if (item.type === 'matching' && Array.isArray(item.subItems)) {
                    let subFilledCount = 0;
                    let subAlreadyCount = 0;
                    let domAttempted = 0;
                    let domPassed = 0;
                    const skippedSubDetails = [];

                    item.subItems.forEach(sub => {
                        const subKey = `${qNum} (${sub.subLetter})`;
                        if (skipAlreadyAnswered && sub.alreadyAnswered && !sub.isManualOverride) {
                            subFilledCount++;
                            subAlreadyCount++;
                            return;
                        }

                        if (sub.checked && sub.selectEl && sub.matchedOption) {
                            domAttempted++;
                            dispatchFullDomEvents(sub.selectEl, 'select', sub.matchedOption.value);

                            if (sub.rowEl) {
                                sub.rowEl.classList.remove('lms-solver-highlight-review');
                                sub.rowEl.classList.add('lms-solver-highlight-selected');
                                sub.rowEl.querySelectorAll('.lms-solver-auto-badge, .lms-solver-review-badge').forEach(b => b.remove());
                                const badge = document.createElement('span');
                                badge.className = 'lms-solver-auto-badge';
                                badge.innerText = sub.isManualOverride ? 'MANUAL' : 'AUTO-FILLED';
                                (sub.rowEl.querySelector('td.control') || sub.rowEl).appendChild(badge);
                            }
                            triggerClickFx(sub.selectEl, sub.isManualOverride ? '#818CF8' : '#22C55E');
                            subFilledCount++;

                            // Post-Inject DOM Verification (150ms)
                            const verifPromise = new Promise(resolve => {
                                setTimeout(() => {
                                    const ok = Boolean(sub.selectEl && sub.selectEl.value === sub.matchedOption.value);
                                    if (ok) domPassed++;
                                    resolve(ok);
                                }, 150);
                            });
                            pageVerificationPromises.push(verifPromise);
                        } else {
                            pageSkippedCount++;
                            const skipLabel = `No. ${qNum} (${sub.subLetter})`;
                            const skipReason = sub.reason || "Sub-soal tidak dicentang / dilewati.";
                            skippedSubDetails.push({
                                label: skipLabel,
                                questionNo: qNum,
                                subLetter: sub.subLetter,
                                reason: skipReason
                            });
                            currentAuditLog.push({
                                qNum: subKey,
                                status: sub.status === 'NEEDS_REVIEW' ? 'NEEDS_REVIEW' : 'FAILED',
                                score: sub.score || 0,
                                selectedLetter: sub.subLetter.toUpperCase(),
                                selectedText: "-",
                                targetInput: sub.aiRawText || "(Tidak terdeteksi)",
                                reason: skipReason
                            });
                        }
                    });

                    const outcome = subAlreadyCount === item.subItems.length
                        ? "ALREADY_FILLED"
                        : (skippedSubDetails.length > 0
                            ? "SKIPPED_FAILED"
                            : ((item.isManualOverride || item.subItems.some(s => s.isManualOverride)) ? "MANUAL_OVERRIDE" : "AUTO_VALID"));

                    const hasAnyFilledSub = subFilledCount > 0;
                    const hasReviewSub = item.subItems.some(s => s.status === 'NEEDS_REVIEW');
                    const navColor = (outcome === 'AUTO_VALID' || outcome === 'MANUAL_OVERRIDE' || outcome === 'ALREADY_FILLED')
                        ? 'valid'
                        : ((hasAnyFilledSub || hasReviewSub) ? 'review' : 'failed');

                    const rec = {
                        questionNo: qNum,
                        type: "matching",
                        outcome,
                        navColor,
                        score: item.score || 0,
                        domVerifiedPassed: domAttempted,
                        domVerifiedTotal: domAttempted,
                        subTotal: item.subItems.length,
                        subFilled: subFilledCount,
                        skippedDetails: skippedSubDetails
                    };
                    sessionStats.questions[qNum] = rec;
                    applyQuizNavColors(sessionStats);

                    pageVerificationPromises.push(Promise.resolve().then(async () => {
                        await new Promise(r => setTimeout(r, 170));
                        rec.domVerifiedPassed = domPassed;
                    }));

                    showLmsHud("INJECTOR AKTIF", `Soal Matching No. ${qNum}: ${subFilledCount}/${item.subItems.length} sub-soal terisi.`, percent, "INJECTING");
                    return;
                }

                // 3. Jika item tidak dicentang (NEEDS_REVIEW atau FAILED yang tidak di-approve) -> SKIP murni!
                if (!item.checked) {
                    pageSkippedCount++;
                    const skipReason = item.reason || "Soal tidak dicentang pada tahap verifikasi (Zero False Positive).";
                    const navColor = item.status === 'NEEDS_REVIEW' ? 'review' : 'failed';
                    sessionStats.questions[qNum] = {
                        questionNo: qNum,
                        type: item.type,
                        outcome: "SKIPPED_FAILED",
                        navColor,
                        score: item.score || 0,
                        domVerifiedPassed: 0,
                        domVerifiedTotal: 0,
                        subTotal: 0,
                        subFilled: 0,
                        skippedDetails: [{
                            label: `No. ${qNum}`,
                            questionNo: qNum,
                            reason: skipReason
                        }]
                    };
                    applyQuizNavColors(sessionStats);
                    currentAuditLog.push({
                        qNum: qNum,
                        status: item.status === 'NEEDS_REVIEW' ? 'NEEDS_REVIEW' : 'FAILED',
                        score: item.score || 0,
                        selectedLetter: "-",
                        selectedText: "DILEWATI (SKIP)",
                        targetInput: item.aiRawTarget || "(Tidak ada jawaban)",
                        reason: skipReason
                    });
                    showLmsHud("INJECTOR AKTIF", `Soal No. ${qNum}: Dilewati demi mencegah salah klik.`, percent, "INJECTING");
                    return;
                }

                // 4. Eksekusi Essay / Isian Singkat
                if (item.type === 'essay') {
                    const inp = item.inputEl;
                    const val = String(item.essayText || '').trim();
                    if (!inp || !val) {
                        pageSkippedCount++;
                        sessionStats.questions[qNum] = {
                            questionNo: qNum,
                            type: "essay",
                            outcome: "SKIPPED_FAILED",
                            score: 0,
                            domVerifiedPassed: 0,
                            domVerifiedTotal: 0,
                            subTotal: 0,
                            subFilled: 0,
                            skippedDetails: [{ label: `No. ${qNum}`, questionNo: qNum, reason: "Kolom atau teks isian kosong." }]
                        };
                        return;
                    }

                    dispatchFullDomEvents(inp, 'text', val);
                    inp.classList.remove('lms-solver-highlight-review');
                    inp.classList.add('lms-solver-highlight-selected');
                    triggerClickFx(inp, item.isManualOverride ? '#818CF8' : '#22C55E');

                    if (item.questionEl) {
                        item.questionEl.querySelectorAll('.lms-solver-auto-badge, .lms-solver-review-badge').forEach(b => b.remove());
                        const badge = document.createElement('span');
                        badge.className = 'lms-solver-auto-badge';
                        badge.innerText = item.isManualOverride ? 'MANUAL' : 'AUTO-FILLED';
                        (inp.parentElement || item.questionEl).appendChild(badge);
                    }

                    const rec = {
                        questionNo: qNum,
                        type: "essay",
                        outcome: item.isManualOverride ? "MANUAL_OVERRIDE" : "AUTO_VALID",
                        navColor: "valid",
                        score: item.score || 100,
                        domVerifiedPassed: 1,
                        domVerifiedTotal: 1,
                        subTotal: 0,
                        subFilled: 0,
                        skippedDetails: []
                    };
                    sessionStats.questions[qNum] = rec;
                    applyQuizNavColors(sessionStats);

                    pageVerificationPromises.push(new Promise(resolve => {
                        setTimeout(() => {
                            const ok = String(inp.value || '').trim() === val;
                            rec.domVerifiedPassed = ok ? 1 : 0;
                            resolve(ok);
                        }, 150);
                    }));

                    showLmsHud("INJECTOR AKTIF", `Soal Isian No. ${qNum} -> "${val}" terisi!`, percent, "INJECTING");
                    return;
                }

                // 5. Eksekusi Checkbox Multi-pilih
                if (item.type === 'multi') {
                    const selectedSet = new Set((item.selectedOptions || []).map(o => o.inputEl));
                    if (selectedSet.size === 0) {
                        pageSkippedCount++;
                        sessionStats.questions[qNum] = {
                            questionNo: qNum,
                            type: "multi",
                            outcome: "SKIPPED_FAILED",
                            score: 0,
                            domVerifiedPassed: 0,
                            domVerifiedTotal: 0,
                            subTotal: 0,
                            subFilled: 0,
                            skippedDetails: [{ label: `No. ${qNum}`, questionNo: qNum, reason: "Tidak ada opsi checkbox terpilih." }]
                        };
                        return;
                    }

                    // Pastikan checkbox yang tidak termasuk pilihan dilepas jika sebelumnya tercentang
                    (item.availableOptions || []).forEach(opt => {
                        if (opt.inputEl && !selectedSet.has(opt.inputEl) && opt.inputEl.checked) {
                            dispatchFullDomEvents(opt.inputEl, 'uncheck');
                            if (opt.node) {
                                opt.node.classList.remove('lms-solver-highlight-selected', 'lms-solver-highlight-review');
                                opt.node.querySelectorAll('.lms-solver-auto-badge, .lms-solver-review-badge').forEach(b => b.remove());
                            }
                        }
                    });

                    (item.selectedOptions || []).forEach(sel => {
                        if (!sel.inputEl) return;
                        dispatchFullDomEvents(sel.inputEl, 'check');
                        if (sel.node) {
                            sel.node.classList.remove('lms-solver-highlight-review');
                            sel.node.classList.add('lms-solver-highlight-selected');
                            sel.node.querySelectorAll('.lms-solver-auto-badge, .lms-solver-review-badge').forEach(b => b.remove());
                            const badge = document.createElement('span');
                            badge.className = 'lms-solver-auto-badge';
                            badge.innerText = item.isManualOverride ? 'MANUAL' : 'AUTO-FILLED';
                            (sel.node.querySelector('div[data-region="answer-label"]') || sel.node).appendChild(badge);
                        }
                        triggerClickFx(sel.inputEl, item.isManualOverride ? '#818CF8' : '#22C55E');
                    });

                    const totalExpected = item.selectedOptions.length;
                    const rec = {
                        questionNo: qNum,
                        type: "multi",
                        outcome: item.isManualOverride ? "MANUAL_OVERRIDE" : "AUTO_VALID",
                        navColor: "valid",
                        score: item.score || 100,
                        domVerifiedPassed: totalExpected,
                        domVerifiedTotal: totalExpected,
                        subTotal: 0,
                        subFilled: 0,
                        skippedDetails: []
                    };
                    sessionStats.questions[qNum] = rec;
                    applyQuizNavColors(sessionStats);

                    pageVerificationPromises.push(new Promise(resolve => {
                        setTimeout(() => {
                            const passed = (item.selectedOptions || []).filter(s => s.inputEl && s.inputEl.checked).length;
                            rec.domVerifiedPassed = passed;
                            resolve(passed === totalExpected);
                        }, 150);
                    }));

                    showLmsHud("INJECTOR AKTIF", `Soal Multi No. ${qNum}: ${totalExpected} opsi tercentang!`, percent, "INJECTING");
                    return;
                }

                // 6. Eksekusi Pilihan Ganda Tunggal / True-False
                const chosen = item.selectedOptions && item.selectedOptions[0] ? item.selectedOptions[0] : null;
                if (!chosen || !chosen.inputEl) {
                    pageSkippedCount++;
                    sessionStats.questions[qNum] = {
                        questionNo: qNum,
                        type: item.type,
                        outcome: "SKIPPED_FAILED",
                        score: 0,
                        domVerifiedPassed: 0,
                        domVerifiedTotal: 0,
                        subTotal: 0,
                        subFilled: 0,
                        skippedDetails: [{ label: `No. ${qNum}`, questionNo: qNum, reason: "Opsi tidak valid." }]
                    };
                    return;
                }

                dispatchFullDomEvents(chosen.inputEl, 'check');
                if (chosen.node) {
                    chosen.node.classList.remove('lms-solver-highlight-review');
                    chosen.node.classList.add('lms-solver-highlight-selected');
                    chosen.node.querySelectorAll('.lms-solver-auto-badge, .lms-solver-review-badge').forEach(b => b.remove());
                    const badge = document.createElement('span');
                    badge.className = 'lms-solver-auto-badge';
                    badge.innerText = item.isManualOverride ? 'MANUAL' : 'AUTO-FILLED';
                    (chosen.node.querySelector('div[data-region="answer-label"]') || chosen.node).appendChild(badge);
                }
                triggerClickFx(chosen.inputEl, item.isManualOverride ? '#818CF8' : '#22C55E');

                const rec = {
                    questionNo: qNum,
                    type: item.type,
                    outcome: item.isManualOverride ? "MANUAL_OVERRIDE" : "AUTO_VALID",
                    navColor: "valid",
                    score: item.score || 100,
                    domVerifiedPassed: 1,
                    domVerifiedTotal: 1,
                    subTotal: 0,
                    subFilled: 0,
                    skippedDetails: []
                };
                sessionStats.questions[qNum] = rec;
                applyQuizNavColors(sessionStats);

                pageVerificationPromises.push(new Promise(resolve => {
                    setTimeout(() => {
                        const ok = Boolean(chosen.inputEl && chosen.inputEl.checked === true);
                        rec.domVerifiedPassed = ok ? 1 : 0;
                        resolve(ok);
                    }, 150);
                }));

                showLmsHud("INJECTOR AKTIF", `Soal No. ${qNum} -> "${chosen.text}" terisi!`, percent, "INJECTING");
            }, currentDelay);

            currentDelay += 110;
        });

        // 7. Setelah semua soal pada halaman aktif dieksekusi & Post-Inject DOM Verification selesai
        registerTimer(async () => {
            await Promise.all(pageVerificationPromises);

            sessionStats.updatedAt = Date.now();
            const nextBtn = findNextPageButton();
            const finishBtn = findFinishAttemptButton();
            const isFinalPage = Boolean(finishBtn) || !nextBtn;

            if (isFinalPage) {
                sessionStats.completedAt = Date.now();
            }

            const summarySnapshot = buildSessionSummarySnapshot(sessionStats);
            applyQuizNavColors(sessionStats);

            chrome.storage.local.set({
                injectSessionStats: sessionStats,
                injectAuditLog: currentAuditLog,
                lastInjectSummary: summarySnapshot,
                isAutoFilling: !isFinalPage
            }, () => {
                if (!isFinalPage && nextBtn) {
                    // KASUS A: BUKAN HALAMAN AKHIR -> Langsung lanjut otomatis sampai halaman terakhir
                    showLmsHud("INJECTOR AKTIF", "Halaman selesai diproses! Menuju halaman berikutnya...", 95, "NEXT PAGE");
                    animateNextButtonClick(nextBtn, () => {
                        nextBtn.click();
                    }, 200);
                } else {
                    // KASUS B: HALAMAN AKHIR
                    // Kosongkan savedAnswers agar tidak tersimpan otomatis di kolom input berikutnya (tetap ada di previousAnswers)
                    chrome.storage.local.set({ isAutoFilling: false });
                    chrome.storage.local.remove(['savedAnswers', 'verificationDecisions']);

                    // HOOK C: FINISH AUTO — jika aktif, 0 soal di-skip/gagal, dan tidak ada .qnbutton halaman lain yang belum terjawab
                    // Catatan: .thispage dikecualikan karena Moodle belum mengubah class .qnbutton halaman aktif menjadi answersaved sampai Finish attempt diklik
                    chrome.storage.local.get(['fullAutoConfig'], (faData) => {
                        const faCfg = faData.fullAutoConfig || {};
                        const skippedCount = summarySnapshot?.counts?.skippedFailed ?? 0;
                        const otherPagesUnanswered = document.querySelectorAll('#mod_quiz_navblock .qnbutton.notyetanswered:not(.thispage)').length;
                        if (faCfg.autoFinish && finishBtn && skippedCount === 0 && summarySnapshot.totalFilled > 0 && otherPagesUnanswered === 0) {
                            closeInPageModals();
                            chrome.storage.local.set({ autoFinishPending: true }, () => {
                                showLmsHud("AUTO-FINISH AKTIF", "Semua soal terisi! Mengklik Finish attempt...", 98, "FINISH");
                                animateNextButtonClick(finishBtn, () => {
                                    finishBtn.click();
                                }, 250);
                            });
                            return;
                        }
                        if (faCfg.autoFinish && otherPagesUnanswered > 0) {
                            showInPageToast(`Auto-Finish ditahan: masih ada ${otherPagesUnanswered} soal di halaman lain belum terjawab.`, "warning");
                        }
                        removeLmsHud(250);
                        showInPageInjectStatsModal(summarySnapshot);
                    });
                }
            });
        }, currentDelay + 130);
    });
}

function autoFillAndNext() {
    chrome.storage.local.get(['savedAnswers'], (data) => {
        if (data.savedAnswers) {
            showInPageVerificationModal(data.savedAnswers);
        } else {
            showInPagePasteModal();
        }
    });
}

// Fungsi Khusus: Animasi Klik pada Tombol "Next page" di LMS (Dengan Timer Terdaftar)
function animateNextButtonClick(nextBtn, onComplete, totalDurationMs = 180) {
    if (!nextBtn) {
        if (onComplete) onComplete();
        return;
    }

    window.__currentActiveNextBtn = nextBtn;

    const pressDelay = Math.max(60, Math.round(totalDurationMs * 0.65));
    const clickDelay = Math.max(40, totalDurationMs - pressDelay);

    // 1. Scroll tombol Next page ke tengah layar
    nextBtn.scrollIntoView({ behavior: 'auto', block: 'center' });

    // 2. Tambahkan class highlight bercahaya pada tombol
    nextBtn.classList.add('lms-solver-btn-next-active');

    // 3. Tambahkan tag melayang di atas tombol: "PINDAH HALAMAN..."
    let countdownBadge = document.createElement('div');
    countdownBadge.className = 'lms-solver-next-countdown';
    countdownBadge.innerText = 'PINDAH HALAMAN...';

    if (nextBtn.parentElement) {
        nextBtn.parentElement.style.position = 'relative';
        nextBtn.parentElement.appendChild(countdownBadge);
    }

    // 4. Efek partikel dan ripple pada tombol Next
    triggerClickFx(nextBtn, '#FFDE59');

    // 5. Animasi tactile press down cepat sebelum click
    registerTimer(() => {
        nextBtn.classList.add('lms-solver-btn-pressed');
        triggerClickFx(nextBtn, '#FFDE59');

        registerTimer(() => {
            window.__currentActiveNextBtn = null;
            if (onComplete) onComplete();
        }, clickDelay);
    }, pressDelay);
}


// ========================================================
// 7. FUNGSI: SCRAPER HASIL KUIS / REVIEW
// ========================================================
function stripRightAnswerPrefix(text) {
    if (!text) return "";
    return text
        .replace(/\u00A0/g, ' ')
        .replace(/^(?:the\s+correct\s+answers?\s+(?:is|are)|jawaban\s+yang\s+benar\s+adalah|correct\s+answers?)\s*:?\s*/i, '')
        .trim();
}

function cleanSingleRightAnswer(text) {
    let cleaned = stripRightAnswerPrefix(text);
    // Hapus tanda petik & titik pembungkus khas Moodle True/False: 'True'. -> True
    let quotedMatch = cleaned.match(/^['"‘’“”](.+?)['"‘’“”]\.?$/);
    if (quotedMatch) {
        cleaned = quotedMatch[1].trim();
    }
    return cleaned;
}

function extractRightAnswerItems(rightAnswerNode) {
    if (!rightAnswerNode) return [];
    let blockNodes = Array.from(rightAnswerNode.querySelectorAll('p, li'));
    if (blockNodes.length > 0) {
        return blockNodes
            .map(el => el.innerText.replace(/\u00A0/g, ' ').replace(/,\s*$/, '').trim())
            .filter(Boolean);
    }
    let stripped = stripRightAnswerPrefix(rightAnswerNode.innerText || "");
    if (!stripped) return [];
    let lines = stripped.split(/\r?\n/).map(s => s.replace(/,\s*$/, '').trim()).filter(Boolean);
    if (lines.length > 1) return lines;
    return [stripped];
}

async function scrapeQuizReview() {
    ensureInjectedStyles();
    showLmsHud("REVIEW SCRAPER", "Mengekstrak nilai, gambar & kunci jawaban kuis...", 50);

    function markCorrectOptionDom(optNode) {
        if (!optNode) return;
        optNode.classList.add('lms-solver-highlight-selected');
        let existingBadge = optNode.querySelector('.lms-solver-auto-badge');
        if (!existingBadge) {
            let badge = document.createElement('span');
            badge.className = 'lms-solver-auto-badge';
            badge.innerText = 'KUNCI BENAR';
            let labelContainer = optNode.querySelector('div[data-region="answer-label"]') || optNode;
            labelContainer.appendChild(badge);
        }
    }

    // 1. Ekstrak data ringkasan review kuis (Summary Table)
    let summary = {
        status: "",
        started: "",
        completed: "",
        duration: "",
        marks: "",
        grade: ""
    };

    let summaryTable = document.querySelector('table.quizreviewsummary');
    if (summaryTable) {
        let rows = summaryTable.querySelectorAll('tr');
        rows.forEach(tr => {
            let th = tr.querySelector('th')?.innerText.trim().toLowerCase() || "";
            let td = tr.querySelector('td')?.innerText.trim() || "";

            if (th.includes('status')) summary.status = td;
            else if (th.includes('started') || th.includes('mulai')) summary.started = td;
            else if (th.includes('completed') || th.includes('selesai')) summary.completed = td;
            else if (th.includes('duration') || th.includes('waktu') || th.includes('durasi')) summary.duration = td;
            else if (th.includes('marks') || th.includes('tanda') || th.includes('poin')) summary.marks = td;
            else if (th.includes('grade') || th.includes('nilai')) summary.grade = td;
        });
    }

    // 2. Ekstrak seluruh pertanyaan kuis
    let questionElements = Array.from(document.querySelectorAll('.que'));
    if (!questionElements || questionElements.length === 0) {
        removeLmsHud(500);
        return {
            success: false,
            message: "Tidak ditemukan soal kuis di halaman ini. Pastikan Anda membuka halaman Review Kuis (review.php) di LMS Telkom University."
        };
    }

    let questionsData = [];
    let quickAnswerKeyList = [];
    let correctCount = 0;
    let incorrectCount = 0;

    for (let idx = 0; idx < questionElements.length; idx++) {
        let q = questionElements[idx];
        let qNum = q.querySelector('.qno')?.innerText.trim()
            || q.querySelector('h3.no')?.innerText.replace(/Question|Soal/i, '').trim()
            || (idx + 1).toString();

        let qTextElem = q.querySelector('.qtext');
        let qText = "";
        let images = [];
        if (qTextElem) {
            let imgElements = qTextElem.querySelectorAll('img');
            for (let mIdx = 0; mIdx < imgElements.length; mIdx++) {
                let imgData = await resolveAndFetchQuizImage(imgElements[mIdx], qNum, "ReviewSoal");
                if (imgData) images.push(imgData);
            }
            let clone = qTextElem.cloneNode(true);
            clone.querySelectorAll('.accesshide, .sr-only').forEach(el => el.remove());
            qText = clone.innerText.trim();
        }

        let ansImgElements = q.querySelectorAll('.answer img');
        for (let aIdx = 0; aIdx < ansImgElements.length; aIdx++) {
            let imgData = await resolveAndFetchQuizImage(ansImgElements[aIdx], qNum, "ReviewOpsi");
            if (imgData) images.push(imgData);
        }

        let state = q.querySelector('.state')?.innerText.trim() || "";
        let grade = q.querySelector('.grade')?.innerText.trim() || "";
        let stateLower = state.toLowerCase();
        let isExplicitIncorrect = q.classList.contains('incorrect')
            || q.classList.contains('partiallycorrect')
            || q.classList.contains('notanswered')
            || stateLower.includes('incorrect')
            || stateLower.includes('salah')
            || stateLower.includes('partially')
            || stateLower.includes('sebagian')
            || stateLower.includes('not answered')
            || stateLower.includes('belum');
        let isQuestionCorrect = !isExplicitIncorrect && (
            q.classList.contains('correct')
            || stateLower === 'correct'
            || stateLower === 'benar'
            || (/\bcorrect\b/.test(stateLower) && !stateLower.includes('incorrect'))
            || stateLower.includes('benar')
        );

        let matchRows = Array.from(q.querySelectorAll('table.answer tbody tr, table.answer tr, .ablock table tr'))
            .filter(r => r.querySelector('td.text') !== null);
        let isMatchQuestion = q.classList.contains('match') || matchRows.length > 0;

        let textInput = q.querySelector('.answer input[type="text"], .answer input[type="number"], .answer input:not([type]), .ablock input[type="text"], input[type="text"].form-control, .answer textarea, input[type="text"]');
        let isShortAnswer = q.classList.contains('shortanswer') || q.classList.contains('numerical') || (textInput !== null && !isMatchQuestion && !q.querySelector('input[type="radio"], input[type="checkbox"]'));

        let options = [];
        let matchDetails = [];
        let correctAnswerText = "";
        let reportKey = "";
        let correctOptionLetter = "";
        let studentSelectedAnswer = "";
        let studentSelectedLetter = "";
        let isCheckboxQuestion = false;

        if (isMatchQuestion && matchRows.length > 0) {
            let matchPairs = [];
            let rowInfos = [];
            matchRows.forEach((row, rIdx) => {
                let subName = row.querySelector('td.text')?.innerText.trim() || "";
                let chosenSelect = row.querySelector('select');
                let chosenText = "";
                if (chosenSelect) {
                    let selOpt = chosenSelect.options[chosenSelect.selectedIndex];
                    chosenText = (selOpt && selOpt.value !== "0") ? selOpt.text.trim() : "";
                } else {
                    chosenText = row.querySelector('td.control')?.innerText.trim() || "";
                }
                let ctrlCell = row.querySelector('td.control');
                let isRowCorrect = Boolean(
                    (ctrlCell && ctrlCell.classList.contains('correct'))
                    || row.querySelector('.fa-circle-check, .fa-check, [title="Correct"], [aria-label="Correct"]')
                    || (isQuestionCorrect && chosenText)
                );
                rowInfos.push({ subName, chosenText, isRowCorrect, row });
                matchPairs.push(`${getLetterLabel(rIdx)}. ${subName}: ${chosenText || '-'}`);
            });
            studentSelectedAnswer = matchPairs.join(' | ');

            let parsedPairs = [];
            let rightAnswerNode = q.querySelector('.rightanswer, .outcome .feedback, .specificfeedback');
            if (rightAnswerNode) {
                let rawItems = extractRightAnswerItems(rightAnswerNode);
                if (rawItems.length === 1 && (rawItems[0].match(/→|->|=>/g) || []).length > 1) {
                    rawItems = rawItems[0].split(/,\s*(?=[^,]+?(?:→|->|=>))/).map(s => s.replace(/,\s*$/, '').trim()).filter(Boolean);
                }

                rawItems.forEach(item => {
                    let cleanItem = stripRightAnswerPrefix(item);
                    let arrowMatch = cleanItem.match(/^(.+?)\s*(?:→|->|=>)\s*(.+)$/);
                    if (arrowMatch) {
                        parsedPairs.push({
                            sub: arrowMatch[1].trim(),
                            ans: arrowMatch[2].replace(/,\s*$/, '').trim()
                        });
                    }
                });
            }

            if (parsedPairs.length > 0) {
                let usedIdx = new Set();
                rowInfos.forEach((rInfo, rIdx) => {
                    let foundIdx = parsedPairs.findIndex((p, pIdx) => !usedIdx.has(pIdx) && cleanCompareStr(p.sub) === cleanCompareStr(rInfo.subName));
                    let corrAns = foundIdx !== -1 ? parsedPairs[foundIdx].ans : (rInfo.isRowCorrect ? rInfo.chosenText : "");
                    if (foundIdx !== -1) usedIdx.add(foundIdx);
                    matchDetails.push({
                        letter: getLetterLabel(rIdx),
                        sub: rInfo.subName,
                        chosen: rInfo.chosenText,
                        correct: corrAns,
                        isRowCorrect: rInfo.isRowCorrect || (corrAns && cleanCompareStr(rInfo.chosenText) === cleanCompareStr(corrAns))
                    });
                });
                parsedPairs.forEach((p, pIdx) => {
                    if (!usedIdx.has(pIdx)) {
                        matchDetails.push({
                            letter: getLetterLabel(matchDetails.length),
                            sub: p.sub,
                            chosen: "",
                            correct: p.ans,
                            isRowCorrect: false
                        });
                    }
                });

                correctAnswerText = matchDetails
                    .map(m => `${m.letter}. ${m.sub}: ${m.correct}`)
                    .join(' | ');
                reportKey = correctAnswerText;
            } else {
                rowInfos.forEach((rInfo, rIdx) => {
                    matchDetails.push({
                        letter: getLetterLabel(rIdx),
                        sub: rInfo.subName,
                        chosen: rInfo.chosenText,
                        correct: rInfo.isRowCorrect ? rInfo.chosenText : "",
                        isRowCorrect: rInfo.isRowCorrect
                    });
                });
                if (isQuestionCorrect) {
                    correctAnswerText = studentSelectedAnswer;
                    reportKey = studentSelectedAnswer;
                }
            }
        } else if (isShortAnswer && textInput) {
            let studentVal = textInput.value || textInput.getAttribute('value') || "";
            studentSelectedAnswer = studentVal;

            let rightAnswerNode = q.querySelector('.rightanswer, .outcome .feedback, .specificfeedback');
            if (rightAnswerNode) {
                correctAnswerText = cleanSingleRightAnswer(rightAnswerNode.innerText);
            } else if (isQuestionCorrect) {
                correctAnswerText = studentSelectedAnswer;
            }
            reportKey = correctAnswerText;

            if (isQuestionCorrect) {
                textInput.classList.add('lms-solver-highlight-selected');
                let existingBadge = q.querySelector('.lms-solver-auto-badge');
                if (!existingBadge) {
                    let badge = document.createElement('span');
                    badge.className = 'lms-solver-auto-badge';
                    badge.innerText = 'KUNCI BENAR';
                    let container = textInput.parentElement || q;
                    container.appendChild(badge);
                }
            }
        } else {
            let optNodes = Array.from(q.querySelectorAll('.answer .r0, .answer .r1'));
            if (optNodes.length === 0) {
                optNodes = Array.from(q.querySelectorAll('.answer > div, .answer fieldset > div'));
            }

            isCheckboxQuestion = optNodes.some(n => n.querySelector('input[type="checkbox"]') !== null);
            let studentSelectedItems = [];

            optNodes.forEach(optNode => {
                let letterText = optNode.querySelector('.answernumber')?.innerText.replace(/[.\s)]/g, '').trim() || "";

                let labelDiv = optNode.querySelector('div[data-region="answer-label"] .flex-fill')
                    || optNode.querySelector('.flex-fill')
                    || optNode.querySelector('label')
                    || optNode;

                let optCleanText = "";
                if (labelDiv) {
                    let clone = labelDiv.cloneNode(true);
                    clone.querySelectorAll('.answernumber, .icon, i.icon, i.fa, i[class*="fa"], .accesshide, .sr-only, .lms-solver-auto-badge, .lms-solver-review-badge').forEach(el => el.remove());
                    optCleanText = clone.innerText.replace(/\u00A0/g, ' ').trim();
                }

                let radio = optNode.querySelector('input[type="radio"], input[type="checkbox"]');
                let isSelected = radio ? radio.checked : false;
                if (isSelected && optCleanText) {
                    studentSelectedItems.push({ letter: letterText, text: optCleanText });
                }

                let isOptCorrect = false;
                let checkIcon = optNode.querySelector('.fa-circle-check, .fa-check, [title="Correct"], [aria-label="Correct"], .text-success');

                if (optNode.classList.contains('correct') || checkIcon !== null) {
                    isOptCorrect = true;
                } else if (isQuestionCorrect && isSelected) {
                    isOptCorrect = true;
                }

                let isOptIncorrect = optNode.classList.contains('incorrect') || optNode.querySelector('.fa-times, .fa-circle-xmark, [title="Incorrect"], [aria-label="Incorrect"], .text-danger') !== null;

                let optObj = {
                    node: optNode,
                    letter: letterText,
                    text: optCleanText,
                    isSelected: isSelected,
                    isCorrect: isOptCorrect,
                    isIncorrect: isOptIncorrect
                };
                options.push(optObj);

                if (isOptCorrect) {
                    markCorrectOptionDom(optNode);
                }
            });

            if (studentSelectedItems.length > 0) {
                studentSelectedAnswer = studentSelectedItems
                    .map(it => it.letter && studentSelectedItems.length > 1 ? `${it.letter}. ${it.text}` : it.text)
                    .join(' | ');
                studentSelectedLetter = studentSelectedItems.length === 1 ? studentSelectedItems[0].letter : "";
            }

            let rightAnswerNode = q.querySelector('.rightanswer, .outcome .feedback, .specificfeedback');
            let rightItems = [];
            if (rightAnswerNode) {
                if (isCheckboxQuestion) {
                    rightItems = extractRightAnswerItems(rightAnswerNode).map(s => cleanSingleRightAnswer(s)).filter(Boolean);
                    rightItems.forEach(rText => {
                        let rCmp = cleanCompareStr(rText);
                        let matchedOpt = options.find(opt => opt.text && cleanCompareStr(opt.text) === rCmp);
                        if (!matchedOpt) {
                            let bestOpt = null;
                            let bestSim = 0;
                            options.forEach(opt => {
                                if (!opt.text) return;
                                let sim = computeRefinedSimilarity(rText, opt.text);
                                if (sim > bestSim) {
                                    bestSim = sim;
                                    bestOpt = opt;
                                }
                            });
                            if (bestOpt && bestSim >= 0.85) matchedOpt = bestOpt;
                        }
                        if (matchedOpt) {
                            matchedOpt.isCorrect = true;
                            markCorrectOptionDom(matchedOpt.node);
                        }
                    });
                } else {
                    let hasDomCorrect = options.some(o => o.isCorrect);
                    if (!hasDomCorrect) {
                        let cleanedRight = cleanSingleRightAnswer(rightAnswerNode.innerText);
                        if (cleanedRight) {
                            let rCmp = cleanCompareStr(cleanedRight);
                            let matchedOpt = options.find(opt => opt.text && cleanCompareStr(opt.text) === rCmp);
                            if (!matchedOpt) {
                                let bestOpt = null;
                                let bestSim = 0;
                                options.forEach(opt => {
                                    if (!opt.text) return;
                                    let sim = computeRefinedSimilarity(cleanedRight, opt.text);
                                    if (sim > bestSim) {
                                        bestSim = sim;
                                        bestOpt = opt;
                                    }
                                });
                                if (bestOpt && bestSim >= 0.80) matchedOpt = bestOpt;
                            }

                            if (matchedOpt) {
                                matchedOpt.isCorrect = true;
                                markCorrectOptionDom(matchedOpt.node);
                            } else {
                                correctAnswerText = cleanedRight;
                            }
                        }
                    }
                }
            }

            let correctOpts = options.filter(o => o.isCorrect && o.text);
            if (correctOpts.length > 0) {
                if (isCheckboxQuestion || correctOpts.length > 1) {
                    correctAnswerText = correctOpts.map(o => o.text).join(' | ');
                    reportKey = correctOpts.map(o => o.letter ? `${o.letter}. ${o.text}` : o.text).join(' | ');
                    correctOptionLetter = "";
                } else {
                    correctAnswerText = correctOpts[0].text;
                    correctOptionLetter = correctOpts[0].letter || "";
                    reportKey = correctOptionLetter ? `${correctOptionLetter}. ${correctAnswerText}` : correctAnswerText;
                }
            } else if (!correctAnswerText && rightItems.length > 0) {
                correctAnswerText = rightItems.join(' | ');
                reportKey = correctAnswerText;
            } else if (!correctAnswerText && isQuestionCorrect && studentSelectedAnswer) {
                correctAnswerText = studentSelectedAnswer;
                correctOptionLetter = studentSelectedLetter;
                reportKey = correctOptionLetter ? `${correctOptionLetter}. ${correctAnswerText}` : correctAnswerText;
            } else {
                reportKey = correctOptionLetter ? `${correctOptionLetter}. ${correctAnswerText}` : correctAnswerText;
            }
        }

        if (isQuestionCorrect) {
            correctCount++;
        } else {
            incorrectCount++;
        }

        let serializableOptions = options.map(({ node, ...rest }) => rest);

        questionsData.push({
            number: qNum,
            text: qText,
            images: images,
            state: state,
            grade: grade,
            isCorrect: isQuestionCorrect,
            isMatch: isMatchQuestion,
            isCheckbox: isCheckboxQuestion,
            matchDetails: matchDetails,
            options: serializableOptions,
            correctAnswer: correctAnswerText,
            reportKey: reportKey,
            correctLetter: correctOptionLetter,
            studentAnswer: studentSelectedAnswer,
            studentLetter: studentSelectedLetter
        });

        let answerForQuick = correctAnswerText || studentSelectedAnswer || "(Tidak terdeteksi)";
        quickAnswerKeyList.push(`${qNum}. ${answerForQuick}`);
    }

    let quickAnswerKey = quickAnswerKeyList.join('\n');

    // 3. Bangun Laporan Lengkap yang Rapi & Terstruktur
    let fullReport = "";
    fullReport += "========================================================\n";
    fullReport += "         LMS QUIZ REVIEW - LAPORAN & KUNCI JAWABAN      \n";
    fullReport += "========================================================\n";
    if (summary.grade) fullReport += `Nilai Akhir : ${summary.grade}\n`;
    if (summary.marks) fullReport += `Total Poin  : ${summary.marks}\n`;
    if (summary.status) fullReport += `Status      : ${summary.status}\n`;
    if (summary.duration) fullReport += `Waktu Kerja : ${summary.duration}\n`;
    if (summary.completed) fullReport += `Selesai     : ${summary.completed}\n`;
    fullReport += `Statistik   : ${questionsData.length} Soal (${correctCount} Benar, ${incorrectCount} Salah)\n`;
    fullReport += "========================================================\n\n";

    questionsData.forEach(q => {
        fullReport += `--------------------------------------------------------\n`;
        let statusTag = q.isCorrect ? "[BENAR]" : "[SALAH]";
        fullReport += `[SOAL NO. ${q.number}] ${statusTag} ${q.grade ? `(${q.grade})` : ""}\n`;
        fullReport += `Pertanyaan :\n${q.text}\n\n`;

        if (q.isMatch && q.matchDetails && q.matchDetails.length > 0) {
            fullReport += `Pasangan Sub-Soal :\n`;
            q.matchDetails.forEach(m => {
                if (m.isRowCorrect) {
                    fullReport += `  [BENAR]           ${m.letter}. ${m.sub} -> ${m.correct}\n`;
                } else {
                    fullReport += `  [SALAH]           ${m.letter}. ${m.sub} -> ${m.chosen || '(Kosong)'}  (Kunci: ${m.correct})\n`;
                }
            });
            fullReport += `\n`;
        } else if (q.options && q.options.length > 0) {
            fullReport += `Pilihan Jawaban :\n`;
            q.options.forEach(opt => {
                let statusMark = "                  ";
                if (opt.isCorrect && opt.isSelected) statusMark = "[BENAR - DIPILIH] ";
                else if (opt.isCorrect) statusMark = "[KUNCI BENAR]     ";
                else if (opt.isSelected) statusMark = "[SALAH - DIPILIH] ";

                let optLabel = opt.letter ? `${opt.letter}. ` : "- ";
                fullReport += `  ${statusMark}${optLabel}${opt.text}\n`;
            });
            fullReport += `\n`;
        }

        let displayKey = q.reportKey || (q.correctAnswer ? `${q.correctLetter ? q.correctLetter + '. ' : ''}${q.correctAnswer}` : '(Belum terdeteksi)');
        fullReport += `>>> Kunci Jawaban : ${displayKey}\n`;
        if (!q.isCorrect && q.studentAnswer) {
            fullReport += `>>> Jawaban Anda  : ${q.studentLetter ? q.studentLetter + '. ' : ''}${q.studentAnswer} (Salah)\n`;
        }
        fullReport += `\n`;
    });

    fullReport += "========================================================\n";
    fullReport += "         RINGKASAN KUNCI CEPAT (SIAP AUTO-FILL)         \n";
    fullReport += "========================================================\n";
    fullReport += quickAnswerKey + "\n";

    showLmsHud("REVIEW SUKSES!", `Berhasil ekstrak ${questionsData.length} soal! Nilai: ${summary.grade || '100'}`, 100, "SELESAI");
    removeLmsHud(3500);

    return {
        success: true,
        summary: summary,
        totalQuestions: questionsData.length,
        correctCount: correctCount,
        incorrectCount: incorrectCount,
        questions: questionsData,
        quickAnswerKey: quickAnswerKey,
        fullReport: fullReport
    };
}