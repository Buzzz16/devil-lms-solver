// ========================================================
// LMS AUTO SOLVER - POPUP CONTROLLER & NEO-BRUTALISM ENGINE
// Tuckii Style Interactive UI
// ========================================================

// Safe fallback for testing/preview outside extension context
if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    window.chrome = {
        storage: {
            local: {
                get: (keys, cb) => {
                    let res = {};
                    if (Array.isArray(keys)) {
                        keys.forEach(k => { res[k] = localStorage.getItem(k); });
                    } else if (typeof keys === 'object') {
                        Object.keys(keys).forEach(k => { res[k] = localStorage.getItem(k); });
                    }
                    setTimeout(() => cb(res), 10);
                },
                set: (items, cb) => {
                    Object.keys(items).forEach(k => { localStorage.setItem(k, typeof items[k] === 'object' ? JSON.stringify(items[k]) : items[k]); });
                    if (cb) setTimeout(cb, 10);
                },
                remove: (keys, cb) => {
                    (Array.isArray(keys) ? keys : [keys]).forEach(k => localStorage.removeItem(k));
                    if (cb) setTimeout(cb, 10);
                }
            },
            onChanged: {
                addListener: () => {}
            }
        },
        tabs: {
            query: async () => [{
                id: 1,
                url: 'https://lms.telkomuniversity.ac.id/mod/quiz/review.php?attempt=525440&cmid=61623'
            }],
            sendMessage: async (tabId, msg) => {
                console.log("[Demo Mode] Message sent:", msg);
                if (msg.action === "scrape_quiz_review") {
                    return {
                        success: true,
                        totalQuestions: 30,
                        correctCount: 30,
                        incorrectCount: 0,
                        summary: { grade: "100.00", marks: "30.00/30.00", status: "Finished", duration: "3 mins 5 secs" },
                        quickAnswerKey: "1. Memusatkan distribusi session key tanpa mengharuskan setiap pasangan pengguna berbagi kunci jangka panjang.\n2. Keamanan sistem bergantung pada kerahasiaan desain, bukan terutama pada perlindungan kunci.\n3. Message authentication, untuk membantu memverifikasi sumber dan integritas pesan.",
                        fullReport: "=== LMS QUIZ REVIEW ===\nNilai: 100.00/100.00\nTotal: 30 Soal",
                        questions: [
                            { number: "1", text: "Sebuah perusahaan menggunakan Key Distribution Center (KDC)...", isCorrect: true, correctAnswer: "Memusatkan distribusi session key..." }
                        ]
                    };
                }
                return { success: true };
            }
        },
        scripting: {
            executeScript: async () => {}
        }
    };
}

let currentReviewData = null;

// Helper: Auto-close popup setelah aksi button selesai
function closePopupDelayed(delayMs = 250) {
    setTimeout(() => {
        try {
            window.close();
        } catch (e) {
            console.log("Window close not supported in this environment");
        }
    }, delayMs);
}

// ========================================================
// 1. NEO-BRUTALISM PARTICLE CONFETTI ENGINE (Canvas based)
// ========================================================
const canvas = document.getElementById('particleCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;
let particles = [];

function resizeCanvas() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

const TUCKII_COLORS = ['#FFDE59', '#FF6B8B', '#4ADE80', '#818CF8', '#A3E635', '#000000', '#FFFFFF'];
const SHAPES = ['square', 'circle', 'triangle', 'cross'];

class NeoParticle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        let angle = Math.random() * Math.PI * 2;
        let speed = Math.random() * 6 + 2.5;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed - 1.5;
        this.gravity = 0.22;
        this.color = TUCKII_COLORS[Math.floor(Math.random() * TUCKII_COLORS.length)];
        this.shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
        this.size = Math.random() * 7 + 4;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotSpeed = (Math.random() - 0.5) * 0.25;
        this.alpha = 1;
        this.decay = Math.random() * 0.025 + 0.02;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += this.gravity;
        this.rotation += this.rotSpeed;
        this.alpha -= this.decay;
    }

    draw(ctx) {
        if (this.alpha <= 0) return;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.globalAlpha = Math.max(0, this.alpha);
        ctx.fillStyle = this.color;
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;

        let s = this.size;
        if (this.shape === 'square') {
            ctx.fillRect(-s / 2, -s / 2, s, s);
            ctx.strokeRect(-s / 2, -s / 2, s, s);
        } else if (this.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, s / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        } else if (this.shape === 'triangle') {
            ctx.beginPath();
            ctx.moveTo(0, -s / 2);
            ctx.lineTo(s / 2, s / 2);
            ctx.lineTo(-s / 2, s / 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else if (this.shape === 'cross') {
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(-s / 2, 0); ctx.lineTo(s / 2, 0);
            ctx.moveTo(0, -s / 2); ctx.lineTo(0, s / 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}

let particleAnimId = null;

function spawnParticles(x, y, count = 16) {
    if (!ctx) return;
    for (let i = 0; i < count; i++) {
        particles.push(new NeoParticle(x, y));
    }
    if (!particleAnimId) {
        particleAnimId = requestAnimationFrame(renderParticles);
    }
}

function renderParticles() {
    if (!ctx) {
        particleAnimId = null;
        return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.update();
        p.draw(ctx);
        if (p.alpha <= 0) {
            particles.splice(i, 1);
        }
    }
    if (particles.length > 0) {
        particleAnimId = requestAnimationFrame(renderParticles);
    } else {
        particleAnimId = null;
    }
}

// Global Button Click Animator (Bouncy Pop & Geometric Particle Burst)
document.addEventListener('click', (e) => {
    let btn = e.target.closest('button, .quick-chip, .neo-icon-btn, .status-action-btn');
    if (btn) {
        btn.classList.remove('btn-pop');
        void btn.offsetWidth;
        btn.classList.add('btn-pop');

        let rect = btn.getBoundingClientRect();
        let clickX = e.clientX || (rect.left + rect.width / 2);
        let clickY = e.clientY || (rect.top + rect.height / 2);
        spawnParticles(clickX, clickY, 14);

        let ripple = document.createElement('span');
        ripple.classList.add('ripple-wave');
        let size = Math.max(rect.width, rect.height);
        ripple.style.width = ripple.style.height = `${size}px`;
        ripple.style.left = `${clickX - rect.left - size / 2}px`;
        ripple.style.top = `${clickY - rect.top - size / 2}px`;
        btn.appendChild(ripple);
        setTimeout(() => ripple.remove(), 600);
    }
});


// ========================================================
// 2. TOAST NOTIFICATION SYSTEM
// ========================================================
let toastTimeout = null;
function showToast(text, duration = 2400) {
    let toast = document.getElementById('toastBanner');
    let toastText = document.getElementById('toastText');

    if (!toast) return;
    if (toastText) toastText.innerText = text;

    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toast.classList.remove('show');
    }, duration);
}


// ========================================================
// 3. LIVE CLOCK (Tuckii Status Bar)
// ========================================================
function updateLiveTime() {
    let now = new Date();
    let hours = String(now.getHours()).padStart(2, '0');
    let minutes = String(now.getMinutes()).padStart(2, '0');
    let el = document.getElementById('liveTime');
    if (el) el.innerText = `${hours}:${minutes}`;
}
setInterval(updateLiveTime, 1000);
updateLiveTime();


// ========================================================
// 4. TAB DETECTION & RESILIENT MESSAGING
// ========================================================
async function getActiveTab() {
    let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
}

async function sendTabMessage(message) {
    let tab = await getActiveTab();
    if (!tab || !tab.id) {
        throw new Error("Tidak menemukan tab aktif.");
    }

    try {
        let response = await chrome.tabs.sendMessage(tab.id, message);
        return response;
    } catch (err) {
        console.log("Tab belum terhubung, mencoba re-injeksi script content.js:", err?.message || err);
        try {
            await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                files: ['matcher.js', 'content.js']
            });
            // Beri jeda kecil agar script selesai menginisialisasi listener
            await new Promise(r => setTimeout(r, 150));
            return await chrome.tabs.sendMessage(tab.id, message);
        } catch (injectionErr) {
            console.log("Gagal auto-inject script:", injectionErr?.message || injectionErr);
            throw new Error("Koneksi ke halaman terputus karena ekstensi baru saja di-reload. Silakan REFRESH halaman kuis (tekan F5) lalu coba lagi.");
        }
    }
}

function isSupportedLmsUrl(url) {
    if (!url) return false;
    return url.includes('lms.telkomuniversity.ac.id')
        || url.startsWith('http://localhost:8000/')
        || url.startsWith('http://127.0.0.1:8000/');
}

async function checkCurrentTabStatus() {
    let dot = document.getElementById('statusDot');
    let label = document.getElementById('statusLabel');

    try {
        let tab = await getActiveTab();
        if (!tab || !tab.url) {
            label.innerText = "Tab tidak terdeteksi";
            dot.className = "status-dot yellow";
            return;
        }

        let url = tab.url;
        let isLocalTest = url.startsWith('http://localhost:8000/') || url.startsWith('http://127.0.0.1:8000/');
        if (isSupportedLmsUrl(url) && url.includes('/mod/quiz/') && url.includes('review.php')) {
            dot.className = "status-dot pink";
            label.innerText = isLocalTest ? "Mode Review (Localhost Test)" : "Mode Review Kuis (review.php)";
            highlightCard('cardReview');
        } else if (isSupportedLmsUrl(url) && url.includes('/mod/quiz/') && url.includes('attempt.php')) {
            dot.className = "status-dot green";
            label.innerText = isLocalTest ? "Mode Attempt (Localhost Test)" : "Mode Pengerjaan (attempt.php)";
            highlightCard('cardAttempt');
        } else if (isSupportedLmsUrl(url)) {
            dot.className = "status-dot yellow";
            label.innerText = isLocalTest ? "Localhost Test Terdeteksi" : "LMS Telkom Terdeteksi";
        } else {
            dot.className = "status-dot";
            label.innerText = "Bukan LMS Telkom";
        }
    } catch (e) {
        dot.className = "status-dot yellow";
        label.innerText = "LMS Solver Siap";
    }
}

function highlightCard(cardId) {
    let card = document.getElementById(cardId);
    if (card) {
        let body = card.querySelector('.folder-card-body');
        if (body) {
            body.style.boxShadow = "6px 6px 0px #000";
            body.style.borderColor = "#000";
        }
    }
}


// ========================================================
// 5. FITUR BATALKAN OPERASI (EMERGENCY ABORT)
// ========================================================
async function triggerCancelOperation() {
    showToast("Menghentikan operasi...");

    try {
        await sendTabMessage({ action: "cancel_operation" });
    } catch (err) {
        console.log("Direct tab message failed, clearing storage flags directly:", err);
    }

    await chrome.storage.local.set({ isAutoScraping: false, isAutoFilling: false });
    await chrome.storage.local.remove(['savedAnswers', 'isAutoScraping', 'isAutoFilling', 'scrapedQuestions', 'scrapedQuestionsData', 'consumedEntryIndexes', 'injectAuditLog', 'injectSessionStats', 'autoFinishPending', 'autoReviewCheckPending', 'pendingAutoAiPdf']);
    try { chrome.runtime.sendMessage({ action: 'EMERGENCY_STOP_ALL' }).catch(() => {}); } catch (e) {}
    checkInjectAuditLog();

    let cancelBtn = document.getElementById('btnCancelOp');
    if (cancelBtn) cancelBtn.style.display = 'none';

    let statusDot = document.getElementById('statusDot');
    let statusLabel = document.getElementById('statusLabel');
    if (statusDot) statusDot.className = "status-dot yellow";
    if (statusLabel) statusLabel.innerText = "Operasi Berhasil Dibatalkan";

    showToast("Operasi kuis dibatalkan!");
    closePopupDelayed(250);
}

document.getElementById('btnCancelOp').addEventListener('click', triggerCancelOperation);
document.getElementById('btnEmergencyStop').addEventListener('click', triggerCancelOperation);


// ========================================================
// 6. BUTTON 1: AUTO-SCRAPE ATTEMPT (CARD 1)
// ========================================================
document.getElementById('btnScrape').addEventListener('click', async () => {
    try {
        let tab = await getActiveTab();
        if (!tab.url || !tab.url.includes('attempt.php')) {
            showToast("Buka halaman attempt.php untuk scrape!");
            return;
        }

        showToast("Auto-Scrape dimulai!");
        document.getElementById('btnCancelOp').style.display = 'flex';
        await sendTabMessage({ action: "start_auto_scrape" });

        // Auto close popup sesuai instruksi user
        closePopupDelayed(250);
    } catch (err) {
        showToast("Buka halaman kuis LMS Telkom University dahulu!");
    }
});

// Helper unduh file Blob
function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 20000);
}

// Helper unduh file Base64 Data URL
function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

// Helper: Deteksi format gambar & konversi ke PNG via Canvas jika format non-PNG/JPEG (misal WebP)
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
    // Konversi WebP/GIF/BMP ke PNG agar kompatibel dengan jsPDF dan docx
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

// Generator Dokumen PDF (Multimodal Vision Friendly untuk AI)
async function generatePdfDocument(structuredData) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        showToast("Pustaka PDF belum dimuat!");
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

    doc.save('Soal_Kuis_LMS.pdf');
    return true;
}

// Helper konversi Base64 Data URL menjadi Uint8Array untuk docx ImageRun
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

// Generator Dokumen Word .DOCX Modern menggunakan library OpenXML native (docx by dolanmiu)
async function generateDocxDocument(structuredData) {
    if (!window.docx) {
        showToast("Pustaka docx belum dimuat!");
        return false;
    }

    const { Document, Paragraph, TextRun, ImageRun, Packer, AlignmentType, BorderStyle } = window.docx;

    const docChildren = [];

    // 1. Header Judul Dokumen
    docChildren.push(
        new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 100, after: 180 },
            children: [
                new TextRun({
                    text: "LMS QUIZ - SOAL & PROMPT AI",
                    bold: true,
                    size: 32, // 16pt
                    font: "Calibri",
                    color: "111827"
                })
            ]
        })
    );

    // 2. Aturan & Petunjuk Jawaban untuk AI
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
                            size: 20, // 10pt
                            font: "Calibri",
                            color: "4B5563"
                        })
                    ]
                })
            );
        }
    });

    // 3. Garis Pembatas Header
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

    // 4. Bangun Node Soal, Gambar (ImageRun), dan Opsi Jawaban
    const questions = structuredData.questions || [];

    for (const q of questions) {
        // Judul Nomor Soal
        const qTitle = q.isMatch ? `Soal ${q.num} (Tipe Menjodohkan / Sub-soal):` : (q.isShortAnswer ? `Soal ${q.num} (Tipe Isian Singkat):` : `Soal ${q.num}:`);
        docChildren.push(
            new Paragraph({
                spacing: { before: 160, after: 80 },
                children: [
                    new TextRun({
                        text: qTitle,
                        bold: true,
                        size: 24, // 12pt
                        font: "Calibri",
                        color: "111827"
                    })
                ]
            })
        );

        // Teks Soal
        if (q.text) {
            q.text.split('\n').forEach(line => {
                if (line.trim()) {
                    docChildren.push(
                        new Paragraph({
                            spacing: { after: 80 },
                            children: [
                                new TextRun({
                                    text: line,
                                    size: 22, // 11pt
                                    font: "Calibri",
                                    color: "1F2937"
                                })
                            ]
                        })
                    );
                }
            });
        }

        // Resolusi Gambar Soal ke Node ImageRun dengan Dimensi Proporsional
        if (q.images && q.images.length > 0) {
            for (const img of q.images) {
                if (img.base64) {
                    try {
                        const compat = await ensureCompatibleImageDataUrl(img.base64);
                        if (!compat) throw new Error("Format gambar tidak didukung");
                        const imgBytes = base64ToUint8Array(compat.dataUrl);

                        // Batasi lebar maksimal 480pt agar rapi di margin kertas A4
                        let w = img.width || 450;
                        let h = img.height || 260;
                        const maxWidth = 480;
                        const maxHeight = 320;

                        if (w > maxWidth) {
                            h = Math.round(h * (maxWidth / w));
                            w = maxWidth;
                        }
                        if (h > maxHeight) {
                            w = Math.round(w * (maxHeight / h));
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
                        console.error("Gagal menyematkan ImageRun:", imgErr);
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

        // Opsi Pilihan Jawaban
        if (q.options && q.options.length > 0) {
            q.options.forEach(opt => {
                docChildren.push(
                    new Paragraph({
                        spacing: { after: 50 },
                        indent: { left: 360 }, // Indentasi 0.25 inci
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

        // Garis Pembatas Halus Antar Soal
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

    // 5. Instansiasi Document OpenXML
    const doc = new Document({
        sections: [
            {
                properties: {
                    page: {
                        margin: {
                            top: 1440,    // 1 inci (1440 dxa)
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

    // 6. Tunggu seluruh kompresi dan assembly OpenXML selesai sempurna sebelum download
    const docxBlob = await Packer.toBlob(doc);
    downloadBlob(docxBlob, 'Soal_Kuis_LMS.docx');
    return true;
}

// Unduh Kumpulan Gambar Soal (PNG satuan atau ZIP koleksi)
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
        showToast("Tidak ada file gambar yang berhasil diambil!");
        return;
    }

    if (allImages.length === 1) {
        const img = allImages[0];
        downloadDataUrl(img.base64, img.name || 'Soal_Gambar.png');
        showToast("Gambar soal berhasil diunduh (.PNG)!");
        return;
    }

    if (!window.JSZip) {
        showToast("Pustaka ZIP belum dimuat!");
        return;
    }

    const zip = new window.JSZip();
    const usedNames = new Set();
    allImages.forEach((img, idx) => {
        const cleanBase64 = img.base64.replace(/^data:image\/[^;]+;base64,/, '');
        let filename = img.name || `Soal_Gambar_${idx + 1}.png`;
        if (usedNames.has(filename.toLowerCase())) {
            const dotIdx = filename.lastIndexOf('.');
            const base = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
            const ext = dotIdx > 0 ? filename.slice(dotIdx) : '.png';
            let counter = 2;
            while (usedNames.has(`${base}_${counter}${ext}`.toLowerCase())) counter++;
            filename = `${base}_${counter}${ext}`;
        }
        usedNames.add(filename.toLowerCase());
        zip.file(filename, cleanBase64, { base64: true });
    });

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zipBlob, 'Koleksi_Gambar_Soal_LMS.zip');
    showToast(`${allImages.length} gambar berhasil diunduh (.ZIP)!`);
}

// Mengecek apakah ada hasil scrape attempt yang siap di-download / di-copy
function checkPendingScrapeResult() {
    chrome.storage.local.get(['scrapeResult', 'scrapeStructuredData'], (data) => {
        const btnCopy = document.getElementById('btnCopyResult');
        const containerImages = document.getElementById('scrapeWithImagesContainer');

        if (!data.scrapeResult) {
            if (btnCopy) btnCopy.style.display = 'none';
            if (containerImages) containerImages.style.display = 'none';
            return;
        }

        const structured = data.scrapeStructuredData;
        const hasImages = structured && structured.hasImages && structured.totalImages > 0;

        if (containerImages) {
            containerImages.style.display = 'flex';
            if (btnCopy) btnCopy.style.display = 'none';

            const alertBox = document.getElementById('scrapeImageAlert');
            const alertText = document.getElementById('scrapeImageAlertText');
            const btnImg = document.getElementById('btnDownloadImages');
            const btnCopyText = document.getElementById('btnCopyTextOnly');

            if (hasImages) {
                if (alertBox) {
                    alertBox.style.backgroundColor = 'var(--color-pink-light)';
                    alertBox.style.borderColor = '#000000';
                }
                if (alertText) {
                    alertText.innerText = `Terdeteksi ${structured.totalImages} Gambar pada Soal`;
                }
                if (btnImg) {
                    btnImg.style.display = 'flex';
                    const imgBtnText = document.getElementById('btnDownloadImagesText');
                    if (imgBtnText) {
                        imgBtnText.innerText = structured.totalImages > 1
                            ? `Unduh Semua Gambar (${structured.totalImages} File .ZIP)`
                            : `Unduh Gambar Soal (.PNG)`;
                    }
                }
                if (btnCopyText) {
                    btnCopyText.className = 'neo-btn btn-white';
                    btnCopyText.style.marginTop = '8px';
                    const label = btnCopyText.querySelector('span');
                    if (label) label.innerText = 'Salin Teks Saja';
                }
            } else {
                if (alertBox) {
                    alertBox.style.backgroundColor = 'var(--color-green-light)';
                    alertBox.style.borderColor = '#000000';
                }
                if (alertText) {
                    const qLen = structured && structured.questions ? structured.questions.length : '';
                    alertText.innerText = `Kuis Siap (Hanya Teks ${qLen ? `- ${qLen} Soal` : ''})`;
                }
                if (btnImg) {
                    btnImg.style.display = 'none';
                }
                if (btnCopyText) {
                    btnCopyText.className = 'neo-btn btn-green';
                    btnCopyText.style.marginTop = '8px';
                    const label = btnCopyText.querySelector('span');
                    if (label) label.innerText = 'Salin Teks Soal (Default)';
                }
            }

            // Tombol Kiri: Unduh PDF
            const btnPdf = document.getElementById('btnDownloadPdf');
            if (btnPdf) {
                btnPdf.onclick = async () => {
                    btnPdf.disabled = true;
                    try {
                        const ok = await generatePdfDocument(structured);
                        if (ok) showToast("File PDF soal berhasil diunduh!");
                    } catch (err) {
                        console.error("Gagal membuat PDF:", err);
                        showToast("Gagal membuat file PDF!");
                    } finally {
                        btnPdf.disabled = false;
                    }
                };
            }

            // Tombol Kanan: Unduh DOCX
            const btnDocx = document.getElementById('btnDownloadDocx');
            if (btnDocx) {
                btnDocx.onclick = async () => {
                    btnDocx.disabled = true;
                    try {
                        const ok = await generateDocxDocument(structured);
                        if (ok) showToast("File DOCX soal berhasil diunduh!");
                    } catch (err) {
                        console.error("Gagal membuat DOCX:", err);
                        showToast("Gagal membuat file DOCX!");
                    } finally {
                        btnDocx.disabled = false;
                    }
                };
            }

            // Tombol Unduh File Gambar
            if (btnImg) {
                btnImg.onclick = async () => {
                    await downloadQuizImages(structured);
                };
            }

            // Tombol Salin Teks Saja (TIDAK MENGHAPUS DATA DARI STORAGE)
            if (btnCopyText) {
                btnCopyText.onclick = () => {
                    navigator.clipboard.writeText(data.scrapeResult).then(() => {
                        showToast("Teks prompt disalin ke clipboard!");
                        triggerBurst(window.innerWidth / 2, window.innerHeight / 2);
                    });
                };
            }

            // Tombol Selesai / Bersihkan Hasil
            const btnClear = document.getElementById('btnClearScrapeResult');
            if (btnClear) {
                btnClear.onclick = () => {
                    chrome.storage.local.remove(['scrapeResult', 'scrapeStructuredData'], () => {
                        containerImages.style.display = 'none';
                        showToast("Hasil scrape dibersihkan!");
                    });
                };
            }
        } else if (btnCopy) {
            btnCopy.style.display = 'flex';
            btnCopy.onclick = () => {
                navigator.clipboard.writeText(data.scrapeResult).then(() => {
                    showToast("Semua soal kuis disalin!");
                    triggerBurst(window.innerWidth / 2, window.innerHeight / 2);
                });
            };
        }
    });
}


// ========================================================
// 7. BUTTON 2: VERIFIKASI & INJECTOR (CARD 2 - TAHAP 2A)
// ========================================================
function updatePopupLiveParserBadge(rawText) {
    const badge = document.getElementById('liveParserBadge');
    if (!badge || typeof summarizeParsedInput !== 'function') return;
    const info = summarizeParsedInput(rawText || "");
    badge.innerText = info.label;
    badge.className = 'live-parser-pill';
    if (info.state === 'ok') badge.classList.add('ok');
    else if (info.state === 'invalid') badge.classList.add('invalid');
}

document.getElementById('btnInject').addEventListener('click', async () => {
    let inputText = document.getElementById('answerInput').value;
    if (!inputText.trim()) {
        showToast("Paste jawaban AI terlebih dahulu!");
        document.getElementById('answerInput').focus();
        return;
    }

    if (typeof summarizeParsedInput === 'function') {
        const parsedInfo = summarizeParsedInput(inputText);
        if (parsedInfo.state === 'invalid') {
            showToast("Format jawaban tidak terdeteksi!");
            document.getElementById('answerInput').focus();
            return;
        }
    }

    try {
        await chrome.storage.local.set({ savedAnswers: inputText });

        let tab = await getActiveTab();
        if (!tab || !tab.url || !tab.url.includes('attempt.php')) {
            showToast("Jawaban disimpan! Buka halaman attempt.php untuk verifikasi.");
            return;
        }

        showToast("Membuka Verifikasi Jawaban di halaman LMS...");
        await sendTabMessage({ action: "OPEN_VERIFICATION_STEP", answersText: inputText });
        closePopupDelayed(180);
    } catch (err) {
        showToast(err?.message || "Gagal membuka verifikasi! Coba refresh tab kuis (F5).");
    }
});

// Auto-simpan draft jawaban & update indikator live parser secara real-time
let draftSaveTimer = null;
document.getElementById('answerInput').addEventListener('input', (e) => {
    clearTimeout(draftSaveTimer);
    const val = e.target.value;
    updatePopupLiveParserBadge(val);
    draftSaveTimer = setTimeout(() => {
        if (val.trim()) {
            chrome.storage.local.set({ savedAnswers: val });
        } else {
            chrome.storage.local.remove(['savedAnswers']);
        }
    }, 300);
});

// Quick Action Chips: Paste Clipboard, Contoh Format & Bersihkan
document.getElementById('btnPasteClipboard').addEventListener('click', async () => {
    try {
        let text = await navigator.clipboard.readText();
        if (text) {
            document.getElementById('answerInput').value = text;
            updatePopupLiveParserBadge(text);
            chrome.storage.local.set({ savedAnswers: text });
            showToast("Berhasil ditempel dari Clipboard!");
        } else {
            showToast("Clipboard kosong!");
        }
    } catch (err) {
        showToast("Izin clipboard diperlukan, gunakan Ctrl+V.");
    }
});

document.getElementById('btnToggleFormatGuide')?.addEventListener('click', () => {
    const box = document.getElementById('popupCheatsheetBox');
    if (!box) return;
    box.style.display = (box.style.display === 'flex') ? 'none' : 'flex';
});

document.getElementById('btnClearInput').addEventListener('click', () => {
    document.getElementById('answerInput').value = "";
    updatePopupLiveParserBadge("");
    chrome.storage.local.remove(['savedAnswers', 'isAutoFilling']);
    showToast("Input dibersihkan!");
});

document.getElementById('btnUsePrevAnswers')?.addEventListener('click', () => {
    chrome.storage.local.get(['previousAnswers'], (data) => {
        const prev = (data.previousAnswers || "").trim();
        if (!prev) {
            showToast("Belum ada jawaban sebelumnya.");
            return;
        }
        const inputEl = document.getElementById('answerInput');
        inputEl.value = prev;
        updatePopupLiveParserBadge(prev);
        chrome.storage.local.set({ savedAnswers: prev });
        showToast("Jawaban sebelumnya dimuat!");
        inputEl.focus();
    });
});


// ========================================================
// 8. BUTTON 3: SCRAPE HASIL KUIS / QUIZ REVIEW (CARD 3)
// ========================================================
document.getElementById('btnScrapeReview').addEventListener('click', async () => {
    showToast("Menganalisis hasil review kuis...");

    try {
        let tab = await getActiveTab();
        if (!tab.url || !tab.url.includes('review.php')) {
            showToast("Fitur ini khusus untuk halaman review.php!");
            return;
        }

        let response = await sendTabMessage({ action: "scrape_quiz_review" });
        if (response && response.success) {
            currentReviewData = response;
            displayReviewResult(response);
            showToast(`Berhasil scrape ${response.totalQuestions} soal!`);
        } else {
            showToast(response?.message || "Tidak menemukan data review kuis.");
        }
    } catch (err) {
        showToast(err?.message || "Buka halaman review kuis di LMS Telkom University!");
    }
});

function displayReviewResult(data) {
    let container = document.getElementById('reviewResultContainer');
    if (!container) return;

    container.style.display = 'block';

    let gradeText = data.summary?.grade || (data.correctCount ? `${data.correctCount}/${data.totalQuestions}` : "100.00");
    let gradeMatch = gradeText.match(/([\d.,]+)/);
    document.getElementById('statGrade').innerText = gradeMatch ? gradeMatch[1] : gradeText;
    document.getElementById('statTotal').innerText = data.totalQuestions || 0;
    document.getElementById('statCorrect').innerText = data.correctCount || 0;

    container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Helper salin teks dengan fallback textarea
async function copyTextReliable(text) {
    if (!text) return false;
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (e) {}
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    } catch (err) {
        return false;
    }
}

// Generator PDF untuk Laporan Hasil Review Kuis
async function generateReviewPdfDocument(reviewData) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        showToast("Pustaka PDF belum dimuat!");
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(17, 24, 39);
    doc.text("LAPORAN HASIL & KUNCI JAWABAN KUIS LMS", margin, y);
    y += 6.5;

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
        doc.text(`Soal No. ${q.number} ${q.isCorrect ? "[BENAR]" : "[SALAH]"} ${q.grade ? `(${q.grade})` : ""}`, margin, y);
        y += 5;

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
                            if (imgH > maxImgH) { imgH = maxImgH; imgW = imgH * ratio; }
                        }
                        checkPageBreak(imgH + 5);
                        try {
                            const imgX = margin + (contentWidth - imgW) / 2;
                            doc.addImage(compat.dataUrl, compat.format, imgX, y, imgW, imgH);
                            y += imgH + 4;
                        } catch (e) {}
                    }
                }
            }
        }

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

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(6, 95, 70);
        const keyLines = doc.splitTextToSize(`Kunci Jawaban: ${q.reportKey || q.correctAnswer || '(Belum terdeteksi)'}`, contentWidth);
        keyLines.forEach(kl => {
            checkPageBreak(4.5);
            doc.text(kl, margin, y);
            y += 4.3;
        });

        if (!q.isCorrect && q.studentAnswer) {
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(185, 28, 28);
            const stuLines = doc.splitTextToSize(`Jawaban Anda: ${q.studentLetter ? q.studentLetter + '. ' : ''}${q.studentAnswer}`, contentWidth);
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

// Generator DOCX untuk Laporan Hasil Review Kuis
async function generateReviewDocxDocument(reviewData) {
    if (!window.docx) {
        showToast("Pustaka docx belum dimuat!");
        return false;
    }

    const { Document, Paragraph, TextRun, ImageRun, Packer, AlignmentType, BorderStyle } = window.docx;
    const children = [];

    children.push(
        new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 80, after: 160 },
            children: [new TextRun({ text: "LAPORAN HASIL & KUNCI JAWABAN KUIS LMS", bold: true, size: 30, font: "Calibri", color: "111827" })]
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
                children: [new TextRun({ text: `Soal No. ${q.number} ${q.isCorrect ? "[BENAR]" : "[SALAH]"} ${q.grade ? `(${q.grade})` : ""}`, bold: true, size: 23, font: "Calibri", color: q.isCorrect ? "166534" : "B91C1C" })]
            })
        );

        if (q.text) {
            q.text.split('\n').forEach(line => {
                if (line.trim()) {
                    children.push(new Paragraph({ spacing: { after: 70 }, children: [new TextRun({ text: line, size: 21, font: "Calibri", color: "111827" })] }));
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
                    } catch (e) {}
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
                children: [new TextRun({ text: `Kunci Jawaban: ${q.reportKey || q.correctAnswer || '(Belum terdeteksi)'}`, bold: true, size: 21, font: "Calibri", color: "065F46" })]
            })
        );

        if (!q.isCorrect && q.studentAnswer) {
            children.push(
                new Paragraph({
                    spacing: { after: 60 },
                    children: [new TextRun({ text: `Jawaban Anda: ${q.studentLetter ? q.studentLetter + '. ' : ''}${q.studentAnswer} (Salah)`, size: 20, font: "Calibri", color: "B91C1C" })]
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

// Sub-Action: Copy Kunci Singkat
document.getElementById('btnCopyQuickKey').addEventListener('click', async () => {
    if (!currentReviewData || !currentReviewData.quickAnswerKey) {
        showToast("Belum ada data review kuis!");
        return;
    }
    const ok = await copyTextReliable(currentReviewData.quickAnswerKey);
    if (ok) {
        showToast("Kunci singkat disalin ke clipboard!");
        triggerBurst(window.innerWidth / 2, window.innerHeight / 2);
    } else {
        showToast("Gagal menyalin kunci singkat!");
    }
});

// Sub-Action: Langsung masukkan kunci ke Textarea Injector (Card 2)
document.getElementById('btnSendToInjector').addEventListener('click', () => {
    if (!currentReviewData || !currentReviewData.quickAnswerKey) {
        showToast("Belum ada data review kuis!");
        return;
    }

    let textarea = document.getElementById('answerInput');
    textarea.value = currentReviewData.quickAnswerKey;
    updatePopupLiveParserBadge(currentReviewData.quickAnswerKey);
    chrome.storage.local.set({ savedAnswers: currentReviewData.quickAnswerKey });
    showToast("Kunci dimasukkan ke Auto-Fill!");

    let cardInject = document.getElementById('cardInject');
    if (cardInject) {
        cardInject.scrollIntoView({ behavior: 'smooth' });
        let body = cardInject.querySelector('.folder-card-body');
        if (body) {
            body.style.transform = "scale(1.02)";
            setTimeout(() => { body.style.transform = "scale(1)"; }, 300);
        }
    }
});

// Sub-Action: Buka Modal Laporan Lengkap (Salin / PDF / DOCX / TXT)
document.getElementById('btnCopyFullReport').addEventListener('click', () => {
    if (!currentReviewData || !currentReviewData.fullReport) {
        showToast("Belum ada data review kuis!");
        return;
    }
    const modal = document.getElementById('modalLaporan');
    const pre = document.getElementById('modalLaporanPre');
    const title = document.getElementById('modalLaporanTitle');
    if (title) {
        title.innerText = `Laporan (${currentReviewData.totalQuestions || 0} Soal - Nilai: ${currentReviewData.summary?.grade || '100'})`;
    }
    if (pre) {
        pre.textContent = currentReviewData.fullReport;
    }
    if (modal) {
        modal.classList.add('open');
    }
});

document.getElementById('btnCloseLaporanModal')?.addEventListener('click', () => {
    document.getElementById('modalLaporan')?.classList.remove('open');
});

document.getElementById('btnLaporanCopy')?.addEventListener('click', async () => {
    if (!currentReviewData || !currentReviewData.fullReport) return;
    const ok = await copyTextReliable(currentReviewData.fullReport);
    if (ok) {
        showToast("Laporan lengkap berhasil disalin!");
        triggerBurst(window.innerWidth / 2, window.innerHeight / 2);
    } else {
        showToast("Gagal menyalin laporan!");
    }
});

document.getElementById('btnLaporanPdf')?.addEventListener('click', async (e) => {
    if (!currentReviewData) return;
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
        const ok = await generateReviewPdfDocument(currentReviewData);
        if (ok) showToast("Laporan .PDF berhasil diunduh!");
    } catch (err) {
        console.error("Gagal export PDF laporan:", err);
        showToast("Gagal membuat PDF laporan!");
    } finally {
        btn.disabled = false;
    }
});

document.getElementById('btnLaporanDocx')?.addEventListener('click', async (e) => {
    if (!currentReviewData) return;
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
        const ok = await generateReviewDocxDocument(currentReviewData);
        if (ok) showToast("Laporan .DOCX berhasil diunduh!");
    } catch (err) {
        console.error("Gagal export DOCX laporan:", err);
        showToast("Gagal membuat DOCX laporan!");
    } finally {
        btn.disabled = false;
    }
});

document.getElementById('btnLaporanTxt')?.addEventListener('click', () => {
    if (!currentReviewData || !currentReviewData.fullReport) return;
    let blob = new Blob([currentReviewData.fullReport], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `Laporan_Hasil_Kuis_LMS_${new Date().toISOString().slice(0, 10)}.txt`);
    showToast("Laporan .TXT berhasil diunduh!");
});

// Sub-Action: Preview Detail Soal (Modal)
document.getElementById('btnPreviewQuestions').addEventListener('click', () => {
    if (!currentReviewData || !currentReviewData.questions) {
        showToast("Belum ada data review kuis!");
        return;
    }
    openPreviewModal(currentReviewData);
});

function openPreviewModal(data) {
    let modal = document.getElementById('modalPreview');
    let modalBody = document.getElementById('modalBody');
    let modalTitle = document.getElementById('modalTitle');

    modalTitle.innerText = `Review (${data.totalQuestions} Soal - Nilai: ${data.summary?.grade || '100'})`;
    modalBody.innerHTML = '';

    data.questions.forEach(q => {
        let card = document.createElement('div');
        card.className = 'preview-question-card';

        let statusBadge = q.isCorrect 
            ? `<span style="background:var(--color-green); padding:2px 6px; border:1px solid #000; border-radius:4px; font-weight:800;">Benar</span>`
            : `<span style="background:var(--color-pink); padding:2px 6px; border:1px solid #000; border-radius:4px; font-weight:800;">Salah</span>`;

        card.innerHTML = `
            <div class="preview-q-header">
                <span>Soal No. ${escapeHtml(String(q.number))}</span>
                ${statusBadge}
            </div>
            <div class="preview-q-text">${escapeHtml(q.text)}</div>
            <div class="preview-q-key">
                <b>Kunci:</b> ${escapeHtml(q.reportKey || q.correctAnswer || q.studentAnswer || "(Tidak terdeteksi)")}
            </div>
        `;
        modalBody.appendChild(card);
    });

    modal.classList.add('open');
}

function escapeHtml(str) {
    if (!str) return "";
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

document.getElementById('btnCloseModal').addEventListener('click', () => {
    document.getElementById('modalPreview').classList.remove('open');
});

document.getElementById('btnModalCopyAll').addEventListener('click', () => {
    if (currentReviewData && currentReviewData.quickAnswerKey) {
        navigator.clipboard.writeText(currentReviewData.quickAnswerKey).then(() => {
            showToast("Semua kunci jawaban disalin!");
            closePopupDelayed(250);
        });
    }
});

document.getElementById('btnDownloadTxt').addEventListener('click', () => {
    if (!currentReviewData || !currentReviewData.fullReport) return;
    let blob = new Blob([currentReviewData.fullReport], { type: 'text/plain;charset=utf-8' });
    let url = URL.createObjectURL(blob);
    let a = document.createElement('a');
    a.href = url;
    a.download = `LMS_Kunci_Kuis_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("File .TXT diunduh!");
    closePopupDelayed(250);
});


// ========================================================
// 9. PENGATURAN FULL AUTO (AMBIL ALIH #btnSettings), INFO MODAL & REFRESH
// ========================================================
const POPUP_DEFAULT_FULL_AUTO = {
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

let popupFullAutoCfg = { ...POPUP_DEFAULT_FULL_AUTO };

function detectPopupAiPlatform(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    try {
        const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
        const host = new URL(normalized).hostname.toLowerCase();
        if (host === 'gemini.google.com' || host.endsWith('.gemini.google.com')) return { id: 'gemini', name: 'Google Gemini', url: normalized };
        if (host === 'claude.ai' || host.endsWith('.claude.ai')) return { id: 'claude', name: 'Anthropic Claude', url: normalized };
        if (host === 'chatgpt.com' || host.endsWith('.chatgpt.com')) return { id: 'chatgpt', name: 'OpenAI ChatGPT', url: normalized };
    } catch (e) {
        return null;
    }
    return null;
}

function populatePopupSelect(selectEl, list, selectedVal, fallbackLabel) {
    if (!selectEl) return;
    const items = Array.isArray(list) && list.length > 0 ? list : [fallbackLabel];
    selectEl.innerHTML = items.map((opt) => {
        const safe = String(opt).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const sel = opt === selectedVal ? 'selected' : '';
        return `<option value="${safe}" ${sel}>${safe}</option>`;
    }).join('');
}

function updatePopupPlatformBadge(rawUrl) {
    const badge = document.getElementById('popFaPlatformBadge');
    if (!badge) return;
    const det = detectPopupAiPlatform(rawUrl);
    if (det) {
        badge.textContent = det.name;
        badge.style.background = '#4ADE80';
        badge.style.color = '#000';
    } else if ((rawUrl || '').trim()) {
        badge.textContent = 'Belum Didukung';
        badge.style.background = '#FF6B8B';
        badge.style.color = '#000';
    } else {
        badge.textContent = 'Belum Diisi';
        badge.style.background = '#FAF7F2';
        badge.style.color = '#111';
    }
}

function savePopupFullAutoConfig() {
    const chkAi = document.getElementById('popFaChkAi');
    const chkVerify = document.getElementById('popFaChkVerify');
    const chkFinish = document.getElementById('popFaChkFinish');
    const urlInput = document.getElementById('popFaAiUrl');
    const modelSel = document.getElementById('popFaModelSelect');
    const effortSel = document.getElementById('popFaEffortSelect');

    const det = detectPopupAiPlatform(urlInput?.value || '');
    popupFullAutoCfg = {
        ...popupFullAutoCfg,
        autoAI: Boolean(chkAi?.checked),
        autoVerify: Boolean(chkVerify?.checked),
        autoFinish: Boolean(chkFinish?.checked),
        aiUrl: det ? det.url : (urlInput?.value || '').trim(),
        aiPlatform: det ? det.id : '',
        aiPlatformName: det ? det.name : '',
        selectedModel: modelSel?.value || '',
        selectedEffort: effortSel?.value || ''
    };
    chrome.storage.local.set({ fullAutoConfig: popupFullAutoCfg });
}

function openPopupFullAutoModal() {
    chrome.storage.local.get(['fullAutoConfig'], (data) => {
        popupFullAutoCfg = { ...POPUP_DEFAULT_FULL_AUTO, ...(data.fullAutoConfig || {}) };
        const chkAi = document.getElementById('popFaChkAi');
        const chkVerify = document.getElementById('popFaChkVerify');
        const chkFinish = document.getElementById('popFaChkFinish');
        const urlInput = document.getElementById('popFaAiUrl');
        const modelSel = document.getElementById('popFaModelSelect');
        const effortSel = document.getElementById('popFaEffortSelect');
        const statusEl = document.getElementById('popFaSurveyStatus');

        if (chkAi) chkAi.checked = Boolean(popupFullAutoCfg.autoAI);
        if (chkVerify) chkVerify.checked = Boolean(popupFullAutoCfg.autoVerify);
        if (chkFinish) chkFinish.checked = Boolean(popupFullAutoCfg.autoFinish);
        if (urlInput) urlInput.value = popupFullAutoCfg.aiUrl || '';

        updatePopupPlatformBadge(popupFullAutoCfg.aiUrl || '');
        populatePopupSelect(modelSel, popupFullAutoCfg.surveyedModels, popupFullAutoCfg.selectedModel, 'Default (Klik Survey)');
        populatePopupSelect(effortSel, popupFullAutoCfg.surveyedEfforts, popupFullAutoCfg.selectedEffort, 'Default');

        if (statusEl) {
            statusEl.style.color = '#444';
            statusEl.textContent = popupFullAutoCfg.lastSurveyAt
                ? `Terakhir disurvei: ${new Date(popupFullAutoCfg.lastSurveyAt).toLocaleTimeString('id-ID')}`
                : 'Klik "Survey" untuk deteksi model & effort dari akunmu.';
        }

        document.getElementById('modalFullAuto')?.classList.add('open');
    });
}

document.getElementById('btnSettings').addEventListener('click', () => {
    openPopupFullAutoModal();
});

document.getElementById('btnCloseFullAutoModal')?.addEventListener('click', () => {
    savePopupFullAutoConfig();
    document.getElementById('modalFullAuto')?.classList.remove('open');
});

document.getElementById('btnSaveFullAutoModal')?.addEventListener('click', () => {
    savePopupFullAutoConfig();
    document.getElementById('modalFullAuto')?.classList.remove('open');
    showToast("Pengaturan Full Auto disimpan!");
});

document.getElementById('btnOpenInfoFromSettings')?.addEventListener('click', () => {
    document.getElementById('modalFullAuto')?.classList.remove('open');
    document.getElementById('modalInfo')?.classList.add('open');
});

['popFaChkAi', 'popFaChkVerify', 'popFaChkFinish', 'popFaModelSelect', 'popFaEffortSelect'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', savePopupFullAutoConfig);
});

document.getElementById('popFaAiUrl')?.addEventListener('input', (e) => {
    updatePopupPlatformBadge(e.target.value);
    savePopupFullAutoConfig();
});

document.getElementById('popFaBtnSurvey')?.addEventListener('click', async () => {
    const urlInput = document.getElementById('popFaAiUrl');
    const btn = document.getElementById('popFaBtnSurvey');
    const statusEl = document.getElementById('popFaSurveyStatus');
    const modelSel = document.getElementById('popFaModelSelect');
    const effortSel = document.getElementById('popFaEffortSelect');

    const det = detectPopupAiPlatform(urlInput?.value || '');
    if (!det) {
        showToast("Masukkan link Gemini, Claude, atau ChatGPT dulu!");
        urlInput?.focus();
        return;
    }

    savePopupFullAutoConfig();
    if (btn) btn.disabled = true;
    if (statusEl) {
        statusEl.style.color = '#111';
        statusEl.textContent = `Membuka ${det.name} untuk survey model & effort...`;
    }

    const activeTab = await getActiveTab().catch(() => null);
    chrome.runtime.sendMessage({
        action: 'SURVEY_AI_CAPABILITIES',
        aiUrl: det.url,
        originTabId: activeTab?.id || null,
        fromPopup: true
    }, (res) => {
        if (btn) btn.disabled = false;
        if (chrome.runtime.lastError || !res || !res.ok) {
            const msg = (res && res.error) || chrome.runtime.lastError?.message || 'Survey gagal.';
            if (statusEl) {
                statusEl.style.color = '#DC2626';
                statusEl.textContent = msg;
            }
            showToast(msg);
            return;
        }
        popupFullAutoCfg = { ...popupFullAutoCfg, ...(res.config || {}) };
        populatePopupSelect(modelSel, popupFullAutoCfg.surveyedModels, popupFullAutoCfg.selectedModel, 'Default');
        populatePopupSelect(effortSel, popupFullAutoCfg.surveyedEfforts, popupFullAutoCfg.selectedEffort, 'Default');
        if (statusEl) {
            statusEl.style.color = '#15803D';
            statusEl.textContent = `Terdeteksi ${popupFullAutoCfg.surveyedModels.length} model & ${popupFullAutoCfg.surveyedEfforts.length} opsi effort.`;
        }
        showToast(`Survey ${det.name} berhasil!`);
    });
});

document.getElementById('btnCloseInfo').addEventListener('click', () => {
    document.getElementById('modalInfo').classList.remove('open');
});

document.getElementById('btnUnderstand').addEventListener('click', () => {
    document.getElementById('modalInfo').classList.remove('open');
});

document.getElementById('btnRefreshTab').addEventListener('click', () => {
    checkCurrentTabStatus();
    checkPendingScrapeResult();
    checkInjectAuditLog();
    showToast("Status diperbarui!");
});

document.getElementById('btnQuickAction').addEventListener('click', async () => {
    await checkCurrentTabStatus();
    try {
        let tab = await getActiveTab();
        if (!tab || !tab.url || !isSupportedLmsUrl(tab.url) || !tab.url.includes('/mod/quiz/')) {
            showToast("Buka halaman kuis LMS Telkom atau localhost:8000/mod/quiz/!");
            return;
        }
        let info = await sendTabMessage({ action: "get_page_info" });
        if (info) {
            showToast(`Terhubung! ${info.totalQuestions || 0} soal terdeteksi.`);
        } else {
            showToast("Koneksi LMS Normal & Aktif!");
        }
    } catch (err) {
        showToast("Belum terhubung ke halaman kuis (Coba F5).");
    }
});

document.getElementById('btnHistory').addEventListener('click', () => {
    chrome.storage.local.get(['lastReviewResult'], (data) => {
        if (data.lastReviewResult) {
            currentReviewData = data.lastReviewResult;
            displayReviewResult(currentReviewData);
            openPreviewModal(currentReviewData);
            showToast("Riwayat review kuis dibuka!");
        } else {
            showToast("Belum ada riwayat review tersimpan.");
        }
    });
});


// ========================================================
// 10. STATISTIK & SUMMARY HASIL INJECT (SYNCED STEP 2C)
// ========================================================
function normalizeSummaryFromStorage(data) {
    if (data.lastInjectSummary && typeof data.lastInjectSummary === 'object') {
        return data.lastInjectSummary;
    }
    const auditLog = Array.isArray(data.injectAuditLog) ? data.injectAuditLog : [];
    if (auditLog.length === 0) return null;

    const issues = auditLog.filter(it => it.status === "NEEDS_REVIEW" || it.status === "FAILED");
    const validCount = auditLog.length - issues.length;
    return {
        totalScanned: auditLog.length,
        totalFilled: validCount,
        fillPercent: auditLog.length > 0 ? Math.round((validCount / auditLog.length) * 100) : 0,
        counts: {
            autoValid: validCount,
            manualOverride: 0,
            skippedFailed: issues.length,
            alreadyFilled: 0
        },
        avgConfidence: validCount > 0 ? 100 : 0,
        domVerifiedPassed: validCount,
        domVerifiedTotal: validCount,
        durationText: "-",
        typeBreakdown: {},
        skippedItems: issues.map(it => ({
            label: `No. ${it.qNum}`,
            questionNo: String(it.qNum).replace(/\s*\(.*$/, ''),
            reason: it.reason || ''
        }))
    };
}

function checkInjectAuditLog() {
    chrome.storage.local.get(['lastInjectSummary', 'injectAuditLog'], (data) => {
        const summary = normalizeSummaryFromStorage(data);
        const statsBtn = document.getElementById('btnInjectStats');
        const countBadge = document.getElementById('injectStatsCount');
        if (!statsBtn) return;

        if (!summary) {
            statsBtn.style.display = 'none';
            return;
        }

        const skippedCount = Array.isArray(summary.skippedItems)
            ? summary.skippedItems.length
            : (summary.counts?.skippedFailed || 0);

        statsBtn.style.display = 'flex';
        if (skippedCount > 0) {
            statsBtn.style.background = '#FFDE59';
            statsBtn.title = `Statistik Hasil Inject (${skippedCount} Soal Terlewat)`;
            if (countBadge) {
                countBadge.style.display = 'flex';
                countBadge.innerText = skippedCount;
            }
        } else {
            statsBtn.style.background = '#4ADE80';
            statsBtn.title = `Statistik Hasil Inject (${summary.totalFilled || 0}/${summary.totalScanned || 0} Terisi)`;
            if (countBadge) {
                countBadge.style.display = 'none';
            }
        }
    });
}

async function openAuditModal() {
    const tab = await getActiveTab().catch(() => null);
    const isAttemptTab = Boolean(tab && tab.url && tab.url.includes('attempt.php'));

    chrome.storage.local.get(['lastInjectSummary', 'injectAuditLog'], (data) => {
        const summary = normalizeSummaryFromStorage(data);
        const modalBody = document.getElementById('modalAuditBody');
        const btnOpenInLms = document.getElementById('btnOpenStatsInLms');
        const btnCopySkipped = document.getElementById('btnCopyAuditNumbers');

        if (btnOpenInLms) {
            btnOpenInLms.style.display = (isAttemptTab && summary) ? 'inline-flex' : 'none';
        }

        if (!summary) {
            modalBody.innerHTML = `
                <div style="text-align: center; padding: 22px 10px;">
                    <div style="font-weight: 900; font-size: 12px; color: #374151; margin-bottom: 4px;">BELUM ADA DATA SESI INJECT</div>
                    <div style="font-size: 10.5px; color: #6B7280;">Jalankan Verifikasi &amp; Inject Jawaban terlebih dahulu untuk melihat statistik.</div>
                </div>
            `;
            if (btnCopySkipped) btnCopySkipped.disabled = true;
            document.getElementById('modalAuditReview').classList.add('open');
            return;
        }

        const totalScanned = summary.totalScanned || 0;
        const totalFilled = summary.totalFilled || 0;
        const fillPercent = summary.fillPercent || 0;
        const counts = summary.counts || { autoValid: 0, manualOverride: 0, skippedFailed: 0, alreadyFilled: 0 };
        const skippedItems = Array.isArray(summary.skippedItems) ? summary.skippedItems : [];
        const tb = summary.typeBreakdown || {};

        if (btnCopySkipped) {
            btnCopySkipped.disabled = skippedItems.length === 0;
        }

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
            ? `${summary.domVerifiedPassed}/${summary.domVerifiedTotal} tersimpan`
            : '0/0 mutasi';

        const skippedHtml = skippedItems.length > 0 ? `
            <div style="background:#FFF5F6; border:1.8px solid #000; border-radius:8px; padding:8px; box-shadow:2px 2px 0px #000;">
                <div style="display:flex; align-items:center; gap:6px; font-size:10px; font-weight:800; color:#881337;">
                    <svg class="neo-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                    <span>${skippedItems.length} item Di-skip / Gagal${isAttemptTab ? ' (klik untuk loncat)' : ''}:</span>
                </div>
                <div class="pop-skip-chips">
                    ${skippedItems.map(sk => `
                        <button type="button" class="pop-skip-chip" data-pop-jump="${escapeHtml(sk.questionNo)}" title="${escapeHtml(sk.reason || '')}">
                            ${escapeHtml(sk.label)}
                        </button>
                    `).join('')}
                </div>
            </div>
        ` : `
            <div style="background:#BBF7D0; border:1.8px solid #000; border-radius:8px; padding:8px; box-shadow:2px 2px 0px #000; display:flex; align-items:center; gap:7px; font-size:10.5px; font-weight:800; color:#065F46;">
                <svg class="neo-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                <span>Semua soal terisi &amp; siap di-submit di halaman LMS!</span>
            </div>
        `;

        modalBody.innerHTML = `
            <div class="pop-kpi-box">
                <div class="pop-kpi-head">
                    <span class="pop-kpi-ratio">${totalFilled} / ${totalScanned} Soal Terisi</span>
                    <span class="pop-kpi-pct">${fillPercent}%</span>
                </div>
                <div class="pop-kpi-track">
                    <div class="pop-kpi-fill" style="width:${Math.min(100, Math.max(0, fillPercent))}%;"></div>
                </div>
            </div>

            <div class="pop-stat4-grid">
                <div class="pop-stat4-card valid">
                    <span class="pop-stat4-lbl">Auto-Valid</span>
                    <span class="pop-stat4-val">${counts.autoValid || 0}</span>
                </div>
                <div class="pop-stat4-card manual">
                    <span class="pop-stat4-lbl">Koreksi Manual</span>
                    <span class="pop-stat4-val">${counts.manualOverride || 0}</span>
                </div>
                <div class="pop-stat4-card skipped">
                    <span class="pop-stat4-lbl">Di-skip / Gagal</span>
                    <span class="pop-stat4-val">${counts.skippedFailed || 0}</span>
                </div>
                <div class="pop-stat4-card already">
                    <span class="pop-stat4-lbl">Sudah Terisi</span>
                    <span class="pop-stat4-val">${counts.alreadyFilled || 0}</span>
                </div>
            </div>

            <div class="pop-tech-card">
                <div class="pop-tech-row">
                    <span>Rata-rata Confidence</span>
                    <span class="pop-tech-val">${summary.avgConfidence || 0}%</span>
                </div>
                <div class="pop-tech-row">
                    <span>DOM Terverifikasi</span>
                    <span class="pop-tech-val">${escapeHtml(domVerifText)}</span>
                </div>
                <div class="pop-tech-row">
                    <span>Tipe Soal</span>
                    <span class="pop-tech-val">${escapeHtml(breakdownStr)}</span>
                </div>
                <div class="pop-tech-row">
                    <span>Durasi Sesi</span>
                    <span class="pop-tech-val">${escapeHtml(summary.durationText || '-')}</span>
                </div>
            </div>

            ${skippedHtml}
        `;

        modalBody.querySelectorAll('[data-pop-jump]').forEach(chip => {
            chip.onclick = async () => {
                const qNo = chip.getAttribute('data-pop-jump');
                if (!isAttemptTab) {
                    showToast(`Buka tab attempt.php untuk loncat ke Soal ${qNo}.`);
                    return;
                }
                try {
                    await sendTabMessage({ action: "JUMP_TO_QUESTION", questionNo: qNo });
                    closePopupDelayed(150);
                } catch (e) {
                    showToast("Gagal terhubung ke tab LMS (coba F5).");
                }
            };
        });

        document.getElementById('modalAuditReview').classList.add('open');
    });
}

document.getElementById('btnInjectStats')?.addEventListener('click', () => {
    openAuditModal();
});

document.getElementById('btnOpenStatsInLms')?.addEventListener('click', async () => {
    try {
        await sendTabMessage({ action: "OPEN_INJECT_STATS_MODAL" });
        closePopupDelayed(150);
    } catch (err) {
        showToast("Buka halaman attempt.php terlebih dahulu!");
    }
});

document.getElementById('btnCloseAuditModal')?.addEventListener('click', () => {
    document.getElementById('modalAuditReview').classList.remove('open');
});

document.getElementById('btnCopyAuditNumbers')?.addEventListener('click', () => {
    chrome.storage.local.get(['lastInjectSummary', 'injectAuditLog'], async (data) => {
        const summary = normalizeSummaryFromStorage(data);
        const skippedItems = summary && Array.isArray(summary.skippedItems) ? summary.skippedItems : [];
        if (skippedItems.length > 0) {
            const numbersList = skippedItems.map(it => it.label).join(', ');
            const ok = await copyTextReliable(numbersList);
            if (ok) showToast(`Nomor terlewat disalin: ${numbersList}`);
        } else {
            showToast("Tidak ada nomor soal yang terlewat.");
        }
    });
});

document.getElementById('btnClearAuditLog')?.addEventListener('click', async () => {
    await chrome.storage.local.remove([
        'savedAnswers',
        'consumedEntryIndexes',
        'injectAuditLog',
        'lastInjectSummary',
        'injectSessionStats',
        'verificationDecisions',
        'isAutoFilling'
    ]);
    try {
        await sendTabMessage({ action: "RESET_INJECT_SESSION" });
    } catch (e) {}
    const answerEl = document.getElementById('answerInput');
    if (answerEl) answerEl.value = '';
    updatePopupLiveParserBadge('');
    checkInjectAuditLog();
    document.getElementById('modalAuditReview').classList.remove('open');
    showToast("Sesi inject berhasil direset!");
});

if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        if (changes.injectAuditLog || changes.lastInjectSummary || changes.injectSessionStats) {
            checkInjectAuditLog();
        }
        if (changes.scrapeResult || changes.scrapeStructuredData) {
            checkPendingScrapeResult();
        }
        if (changes.isAutoScraping || changes.isAutoFilling) {
            chrome.storage.local.get(['isAutoScraping', 'isAutoFilling'], (d) => {
                let cancelBtn = document.getElementById('btnCancelOp');
                if (cancelBtn) {
                    cancelBtn.style.display = (d.isAutoScraping || d.isAutoFilling) ? 'flex' : 'none';
                }
            });
        }
    });
}

// Tutup modal saat klik backdrop atau tekan tombol Escape
document.querySelectorAll('.neo-modal-backdrop').forEach(backdrop => {
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
            backdrop.classList.remove('open');
        }
    });
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.neo-modal-backdrop.open').forEach(m => m.classList.remove('open'));
    }
});


// ========================================================
// 11. INISIALISASI SAAT POPUP DIBUKA
// ========================================================
window.addEventListener('DOMContentLoaded', () => {
    checkCurrentTabStatus();
    checkPendingScrapeResult();
    checkInjectAuditLog();

    chrome.storage.local.get(['savedAnswers', 'previousAnswers', 'lastReviewResult', 'isAutoScraping', 'isAutoFilling'], (data) => {
        if (data.savedAnswers) {
            document.getElementById('answerInput').value = data.savedAnswers;
            updatePopupLiveParserBadge(data.savedAnswers);
        } else {
            updatePopupLiveParserBadge("");
        }
        const btnUsePrev = document.getElementById('btnUsePrevAnswers');
        if (btnUsePrev) {
            btnUsePrev.style.display = (data.previousAnswers && data.previousAnswers.trim()) ? 'inline-flex' : 'none';
        }
        if (data.lastReviewResult) {
            currentReviewData = data.lastReviewResult;
            displayReviewResult(currentReviewData);
        }

        let cancelBtn = document.getElementById('btnCancelOp');
        if (data.isAutoScraping || data.isAutoFilling) {
            if (cancelBtn) cancelBtn.style.display = 'flex';
        } else {
            if (cancelBtn) cancelBtn.style.display = 'none';
        }
    });
});