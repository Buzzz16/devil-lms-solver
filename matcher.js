// ========================================================
// LMS QUIZ SOLVER - ZERO FALSE POSITIVE MATCHER & PARSER ENGINE
// Dual Parser (Strict JSON + Sanitized Text) & Text-First Scorer
// ========================================================

(function (globalScope) {
    'use strict';

    // Daftar kata negasi kritis (ID & EN) untuk deteksi kontradiksi makna
    const NEGATION_PHRASES = [
        'bukan merupakan',
        'tidak termasuk',
        'tidak pernah',
        'tidak dapat',
        'tidak bisa',
        'tidak boleh',
        'tidak akan',
        'tidak ada',
        'tidak memiliki',
        'tidak mempunyai'
    ];

    const NEGATION_WORDS = new Set([
        'tidak', 'bukan', 'kecuali', 'tanpa', 'belum', 'jangan', 'mustahil', 'nir',
        'not', 'never', 'without', 'except', 'neither', 'none', 'cannot',
        'cant', 'dont', 'doesnt', 'isnt', 'arent', 'wasnt', 'werent', 'wont', 'shouldnt', 'wouldnt', 'couldnt'
    ]);

    const TRUE_SYNONYMS = new Set(['true', 'benar', 'ya', 'yes']);
    const FALSE_SYNONYMS = new Set(['false', 'salah', 'tidak', 'no']);

    // Baris basa-basi pembuka/penutup AI yang harus dibuang saat pre-sanitize
    const BOILERPLATE_LINE_PATTERNS = [
        /^(?:berikut|ini)\s+(?:adalah\s+)?(?:daftar\s+)?(?:jawaban|hasil|kunci)/i,
        /^(?:tentu|baik|oke|siap|sure|here\s+are|here\s+is|below\s+are)/i,
        /^(?:semoga\s+membantu|selamat\s+mengerjakan|good\s+luck|hope\s+this\s+helps|silakan\s+dicek)/i,
        /^(?:catatan|note|disclaimer|penting|keterangan)\s*[:\-]/i,
        /^[-=_*]{3,}$/,
        /^```/
    ];

    function stripMarkdownFormatting(str) {
        if (!str) return "";
        return String(str)
            .replace(/\u00A0/g, ' ')
            .replace(/^#{1,6}\s+/gm, '')
            .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/__([^_]+)__/g, '$1')
            .replace(/\*([^*\n]+)\*/g, '$1')
            .replace(/(^|\s)_([^_\n]+)_(?=\s|$)/g, '$1$2')
            .replace(/~~([^~]+)~~/g, '$1')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/^\s*[-*•>]+\s+/, '')
            .trim();
    }

    function cleanCompareStr(str) {
        if (!str) return "";
        return stripMarkdownFormatting(str)
            .replace(/[’‘]/g, "'")
            .replace(/[“”]/g, '"')
            .replace(/(\w)'(\w)/g, '$1$2') // don't -> dont, isn't -> isnt
            .replace(/["']/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    function normalizeExactStr(str) {
        if (!str) return "";
        return stripMarkdownFormatting(str)
            .replace(/\u00A0/g, ' ')
            .replace(/^[a-zA-Z0-9]+[.)]\s+/, '')
            .replace(/\s+/g, ' ')
            .replace(/\.+$/, '')
            .trim();
    }

    function escapeRegExp(string) {
        return String(string || "").replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function getLetterLabel(idx) {
        if (idx < 26) {
            return String.fromCharCode(97 + idx);
        }
        let label = "";
        let n = idx;
        while (n >= 0) {
            label = String.fromCharCode(97 + (n % 26)) + label;
            n = Math.floor(n / 26) - 1;
        }
        return label;
    }

    // ========================================================
    // 1.1 PRE-SANITIZER & DUAL PARSER (JSON + FALLBACK TEKS)
    // ========================================================
    function preSanitizeAnswerInput(rawText) {
        if (!rawText) return "";
        const normalized = String(rawText)
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .replace(/\u00A0/g, ' ');

        const lines = normalized.split('\n');
        const cleanedLines = [];
        let seenFirstQuestion = false;

        for (let i = 0; i < lines.length; i++) {
            let rawLine = lines[i].trim();
            if (!rawLine) continue;

            // Buang pagar blok kode markdown
            if (/^```/.test(rawLine)) continue;

            let stripped = stripMarkdownFormatting(rawLine);
            if (!stripped) continue;

            // Cek apakah baris ini adalah awal nomor soal (misal: "1. ...", "Soal 1: ...", "No. 1 ...", "Q1. ...")
            const isNumberedQuestion = /^(?:soal\s*|question\s*|no\.?\s*|q\s*)?\d+\s*[.):\-]\s*.+/i.test(stripped);

            if (isNumberedQuestion) {
                seenFirstQuestion = true;
                cleanedLines.push(stripped);
                continue;
            }

            // Abaikan basa-basi AI yang sering muncul sebelum soal pertama atau di akhir
            if (BOILERPLATE_LINE_PATTERNS.some(rx => rx.test(stripped))) {
                continue;
            }

            // Sebelum soal pertama ditemukan, abaikan kalimat pengantar biasa
            if (!seenFirstQuestion) {
                continue;
            }

            // Setelah soal pertama ditemukan, izinkan hanya baris sub-soal valid (misal "a. Sub: Target" atau pasangan "Sub -> Target")
            const isSubContinuation = /^(?:\[?\(?[a-zA-Z]\)?[.)\]]\s+.+|.+?\s*(?::|->|=>|=|—|–|→)\s*.+)$/.test(stripped);
            if (isSubContinuation && stripped.length < 260) {
                cleanedLines.push(stripped);
            }
        }

        return cleanedLines.join('\n');
    }

    // Hapus trailing comma di luar string literal agar JSON dari AI lebih tahan banting
    function sanitizeJsonCandidate(jsonStr) {
        if (!jsonStr) return "";
        let result = "";
        let inString = false;
        let quoteChar = '"';
        let escaped = false;

        for (let i = 0; i < jsonStr.length; i++) {
            const ch = jsonStr[i];
            if (inString) {
                result += ch;
                if (escaped) {
                    escaped = false;
                } else if (ch === '\\') {
                    escaped = true;
                } else if (ch === quoteChar) {
                    inString = false;
                }
            } else {
                if (ch === '"' || ch === "'") {
                    inString = true;
                    quoteChar = ch;
                    result += '"';
                } else if (ch === ',') {
                    // Intip karakter non-whitespace berikutnya
                    let j = i + 1;
                    while (j < jsonStr.length && /\s/.test(jsonStr[j])) j++;
                    if (j < jsonStr.length && (jsonStr[j] === '}' || jsonStr[j] === ']')) {
                        continue; // Lewati trailing comma
                    }
                    result += ch;
                } else {
                    result += ch;
                }
            }
        }
        return result.trim();
    }

    function tryExtractStructuredJson(rawText) {
        if (!rawText) return null;
        const trimmed = String(rawText).trim();

        const candidates = [];
        // 1. Cek blok ```json ... ``` atau ``` ... ```
        const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
        let match;
        while ((match = fenceRegex.exec(trimmed)) !== null) {
            if (match[1] && (match[1].includes('{') || match[1].includes('['))) {
                candidates.push(match[1].trim());
            }
        }

        // 2. Cek apakah keseluruhan teks langsung berupa JSON object/array
        if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
            candidates.push(trimmed);
        } else {
            // 3. Cek jika ada blok JSON di tengah teks pengantar AI
            const firstBrace = trimmed.search(/[\[{]/);
            if (firstBrace !== -1) {
                const openCh = trimmed[firstBrace];
                const closeCh = openCh === '[' ? ']' : '}';
                const lastBrace = trimmed.lastIndexOf(closeCh);
                if (lastBrace > firstBrace + 2) {
                    const slice = trimmed.slice(firstBrace, lastBrace + 1);
                    if (slice.includes(':')) {
                        candidates.push(slice);
                    }
                }
            }
        }

        for (const cand of candidates) {
            const attempts = [cand, sanitizeJsonCandidate(cand)];
            for (const attemptStr of attempts) {
                try {
                    const parsed = JSON.parse(attemptStr);
                    if (parsed && typeof parsed === 'object') {
                        return parsed;
                    }
                } catch (e) {
                    // Lanjut ke kandidat berikutnya
                }
            }
        }
        return null;
    }

    function parsePipeSubPart(part) {
        let p = stripMarkdownFormatting(part || "").trim();
        let letter = "";
        let rest = p;

        // Periksa pemisah pasangan terlebih dahulu: apakah awalan "a. Sub: Opsi" atau hanya "Sub: Opsi"?
        let lMatch = p.match(/^\[?\(?([a-zA-Z0-9]+)\)?[.)\]]\s+(.*)$/);
        if (lMatch && lMatch[1].length <= 2) {
            letter = lMatch[1].toLowerCase();
            rest = lMatch[2].trim();
        }

        let sepMatch = rest.match(/^(.+?)\s*(?::|->|=>|=|—|–|→)\s*(.+)$/);
        let rawSubName = "";
        let rawTarget = rest;
        if (sepMatch && sepMatch[1].length < 140) {
            rawSubName = sepMatch[1].trim();
            rawTarget = sepMatch[2].trim();
        }

        return {
            original: p,
            letter: letter,
            rawSubName: rawSubName,
            subName: cleanCompareStr(rawSubName),
            rawTarget: rawTarget,
            target: cleanCompareStr(rawTarget),
            consumed: false
        };
    }

    function parseRawAnswerEntries(answersText) {
        const sanitized = preSanitizeAnswerInput(answersText);
        const lines = sanitized.split('\n').map(l => l.trim()).filter(Boolean);
        const parsedEntries = [];

        lines.forEach((rawLine, index) => {
            const line = stripMarkdownFormatting(rawLine);
            if (!line) return;
            let qNum = null;
            let content = line;

            const qMatch = line.match(/^(?:soal\s*|question\s*|no\.?\s*|q\s*)?(\d+)\s*[.):\-]\s*(.*)/i);
            if (qMatch) {
                qNum = String(parseInt(qMatch[1], 10));
                content = qMatch[2].trim();
            } else if (parsedEntries.length > 0) {
                // Baris lanjutan sub-soal milik nomor soal sebelumnya (tanpa nomor soal baru)
                const prev = parsedEntries[parsedEntries.length - 1];
                prev.continuationLines = prev.continuationLines || [];
                prev.continuationLines.push(line);
                const subPart = parsePipeSubPart(line);
                prev.pipeItems.push(subPart);
                prev.hasPipes = prev.pipeItems.length > 0;
                prev.content = `${prev.content} | ${line}`;
                prev.cleanContent = `${prev.cleanContent} | ${line}`;
                return;
            }

            if (!qNum) return;

            const cleanContent = (content || "").replace(/^[-*•\s]+/, '').trim();
            const hasPipes = cleanContent.includes('|');
            let pipeItems = [];
            if (hasPipes) {
                const rawParts = cleanContent.split('|').map(p => p.trim()).filter(Boolean);
                pipeItems = rawParts.map(parsePipeSubPart);
            }

            const pairMatch = !hasPipes ? cleanContent.match(/^(.+?)\s*(?::|->|=>|=|—|–|→)\s*(.+)$/) : null;
            let pair = null;
            if (pairMatch && pairMatch[1].length < 120) {
                const subParsed = parsePipeSubPart(cleanContent);
                if (subParsed.rawSubName) {
                    pair = {
                        letter: subParsed.letter,
                        subName: subParsed.subName,
                        rawSubName: subParsed.rawSubName,
                        target: subParsed.target,
                        rawTarget: subParsed.rawTarget
                    };
                }
            }

            parsedEntries.push({
                index: index,
                originalLine: line,
                qNum: qNum,
                content: content,
                cleanContent: cleanContent,
                hasPipes: hasPipes,
                pipeItems: pipeItems,
                pair: pair,
                continuationLines: [],
                consumed: false
            });
        });

        return parsedEntries;
    }

    function parseAnswersToMap(answersText) {
        const entries = parseRawAnswerEntries(answersText);
        const questionMap = {};
        entries.forEach(entry => {
            if (!entry.qNum) return;
            questionMap[entry.qNum] = {
                qNum: entry.qNum,
                rawContent: entry.cleanContent,
                entry: entry
            };
        });
        return questionMap;
    }

    function normalizeJsonItemToUnified(qNumRaw, val) {
        const qNumMatch = String(qNumRaw || "").match(/(\d+)/);
        if (!qNumMatch) return null;
        const qNum = String(parseInt(qNumMatch[1], 10));

        if (val === null || val === undefined) return null;

        // Jika nilai berupa string/number/boolean langsung
        if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
            const strVal = stripMarkdownFormatting(String(val));
            const hasPipes = strVal.includes('|');
            const pipeItems = hasPipes ? strVal.split('|').map(s => s.trim()).filter(Boolean).map(parsePipeSubPart) : [];
            return {
                qNum,
                rawContent: strVal,
                singleTarget: strVal,
                multiTargets: hasPipes ? strVal.split('|').map(s => s.trim()).filter(Boolean) : null,
                matchingItems: pipeItems.filter(p => p.rawSubName),
                pipeItems
            };
        }

        // Jika berupa Array (biasanya Checkbox multi-jawaban atau Matching array)
        if (Array.isArray(val)) {
            if (val.length > 0 && typeof val[0] === 'object' && val[0] !== null) {
                const mItems = val.map((obj, idx) => {
                    const sub = String(obj.sub || obj.subQuestion || obj.left || obj.prompt || obj.label || "").trim();
                    const ans = String(obj.answer || obj.target || obj.right || obj.value || obj.option || "").trim();
                    const letStr = String(obj.letter || getLetterLabel(idx)).toLowerCase();
                    return {
                        original: `${letStr}. ${sub}: ${ans}`,
                        letter: letStr,
                        rawSubName: sub,
                        subName: cleanCompareStr(sub),
                        rawTarget: ans,
                        target: cleanCompareStr(ans)
                    };
                }).filter(it => it.rawTarget);
                return {
                    qNum,
                    rawContent: mItems.map(m => `${m.letter}. ${m.rawSubName}: ${m.rawTarget}`).join(' | '),
                    singleTarget: mItems[0] ? mItems[0].rawTarget : "",
                    multiTargets: mItems.map(m => m.rawTarget),
                    matchingItems: mItems,
                    pipeItems: mItems
                };
            }
            const arrStrs = val.map(v => stripMarkdownFormatting(String(v))).filter(Boolean);
            return {
                qNum,
                rawContent: arrStrs.join(' | '),
                singleTarget: arrStrs[0] || "",
                multiTargets: arrStrs,
                matchingItems: arrStrs.map(parsePipeSubPart).filter(p => p.rawSubName),
                pipeItems: arrStrs.map(parsePipeSubPart)
            };
        }

        // Jika berupa Object
        if (typeof val === 'object') {
            const letter = val.letter || val.option || val.opt || val.choice || "";
            const ansText = val.answer ?? val.text ?? val.value ?? val.jawaban ?? val.essay ?? "";
            const multi = val.answers || val.options || val.choices || null;
            const matchingObj = val.matching || val.pairs || val.subQuestions || val.sub || null;

            if (matchingObj && typeof matchingObj === 'object') {
                let mItems = [];
                if (Array.isArray(matchingObj)) {
                    mItems = matchingObj.map((m, idx) => {
                        if (typeof m === 'string') return parsePipeSubPart(m);
                        const sub = String(m.sub || m.left || m.prompt || m.name || "").trim();
                        const target = String(m.answer || m.target || m.right || m.value || "").trim();
                        const lt = String(m.letter || getLetterLabel(idx)).toLowerCase();
                        return {
                            original: `${lt}. ${sub}: ${target}`,
                            letter: lt,
                            rawSubName: sub,
                            subName: cleanCompareStr(sub),
                            rawTarget: target,
                            target: cleanCompareStr(target)
                        };
                    });
                } else {
                    mItems = Object.entries(matchingObj).map(([k, v], idx) => {
                        const subParsed = parsePipeSubPart(`${k}: ${v}`);
                        if (!subParsed.letter) subParsed.letter = getLetterLabel(idx);
                        return subParsed;
                    });
                }
                return {
                    qNum,
                    rawContent: mItems.map(m => `${m.letter ? m.letter + '. ' : ''}${m.rawSubName}: ${m.rawTarget}`).join(' | '),
                    singleTarget: "",
                    multiTargets: null,
                    matchingItems: mItems,
                    pipeItems: mItems
                };
            }

            if (Array.isArray(multi)) {
                const arrStrs = multi.map(v => stripMarkdownFormatting(String(v))).filter(Boolean);
                return {
                    qNum,
                    rawContent: arrStrs.join(' | '),
                    singleTarget: arrStrs[0] || "",
                    multiTargets: arrStrs,
                    matchingItems: [],
                    pipeItems: arrStrs.map(parsePipeSubPart)
                };
            }

            if (letter || ansText !== "") {
                const combined = letter && ansText
                    ? `${String(letter).replace(/[.)\s]/g, '')}. ${stripMarkdownFormatting(String(ansText))}`
                    : stripMarkdownFormatting(String(letter || ansText));
                const hasPipes = combined.includes('|');
                const pipeItems = hasPipes ? combined.split('|').map(s => s.trim()).filter(Boolean).map(parsePipeSubPart) : [];
                return {
                    qNum,
                    rawContent: combined,
                    singleTarget: combined,
                    multiTargets: hasPipes ? combined.split('|').map(s => s.trim()).filter(Boolean) : null,
                    matchingItems: pipeItems.filter(p => p.rawSubName),
                    pipeItems
                };
            }

            // Jika object berisi pasangan langsung { "Low Level": "Memodifikasi...", "High Level": "..." }
            const objKeys = Object.keys(val).filter(k => !['no', 'number', 'qNum', 'question', 'id', 'nomor', 'type'].includes(k));
            if (objKeys.length > 0) {
                const mItems = objKeys.map((k, idx) => {
                    const p = parsePipeSubPart(`${k}: ${val[k]}`);
                    if (!p.letter) p.letter = getLetterLabel(idx);
                    return p;
                });
                return {
                    qNum,
                    rawContent: mItems.map(m => `${m.letter}. ${m.rawSubName}: ${m.rawTarget}`).join(' | '),
                    singleTarget: "",
                    multiTargets: null,
                    matchingItems: mItems,
                    pipeItems: mItems
                };
            }
        }

        return null;
    }

    // Dual Parser Utama: coba JSON terlebih dahulu, fallback ke parser teks ter-sanitasi
    function parseAnswersUnified(rawText) {
        const result = {
            format: "empty",
            totalDetected: 0,
            questionNumbers: [],
            byQuestionNo: {}
        };

        if (!rawText || !String(rawText).trim()) {
            return result;
        }

        // 1. Jalur Utama: Strict JSON Extractor
        const parsedJson = tryExtractStructuredJson(rawText);
        if (parsedJson) {
            const listCandidate = Array.isArray(parsedJson)
                ? parsedJson
                : (Array.isArray(parsedJson.answers) ? parsedJson.answers
                    : (Array.isArray(parsedJson.jawaban) ? parsedJson.jawaban
                        : (Array.isArray(parsedJson.items) ? parsedJson.items : null)));

            if (listCandidate) {
                listCandidate.forEach((item, idx) => {
                    if (item && typeof item === 'object') {
                        const qNo = item.no ?? item.number ?? item.qNum ?? item.question ?? item.nomor ?? item.id ?? (idx + 1);
                        const unified = normalizeJsonItemToUnified(qNo, item);
                        if (unified && unified.rawContent) {
                            result.byQuestionNo[unified.qNum] = unified;
                        }
                    }
                });
            } else if (typeof parsedJson === 'object') {
                Object.entries(parsedJson).forEach(([k, v]) => {
                    if (/^(?:soal\s*|question\s*|no\.?\s*|q\s*)?\d+$/i.test(k.trim())) {
                        const unified = normalizeJsonItemToUnified(k, v);
                        if (unified && unified.rawContent) {
                            result.byQuestionNo[unified.qNum] = unified;
                        }
                    }
                });
            }

            const qKeys = Object.keys(result.byQuestionNo).sort((a, b) => Number(a) - Number(b));
            if (qKeys.length > 0) {
                result.format = "json";
                result.totalDetected = qKeys.length;
                result.questionNumbers = qKeys;
                return result;
            }
        }

        // 2. Jalur Fallback: Sanitized Text Parser
        const entries = parseRawAnswerEntries(rawText);
        entries.forEach(entry => {
            if (!entry.qNum || !entry.cleanContent) return;
            const matchingItems = [];
            if (entry.pipeItems && entry.pipeItems.length > 0) {
                entry.pipeItems.forEach(p => {
                    if (p.rawSubName || p.rawTarget) matchingItems.push(p);
                });
            } else if (entry.pair) {
                matchingItems.push({
                    original: entry.cleanContent,
                    letter: entry.pair.letter || "",
                    rawSubName: entry.pair.rawSubName,
                    subName: entry.pair.subName,
                    rawTarget: entry.pair.rawTarget,
                    target: entry.pair.target
                });
            }

            const rawVal = entry.cleanContent;
            let multiTargets = null;
            if (rawVal.includes('|')) {
                multiTargets = rawVal.split('|').map(s => s.trim()).filter(Boolean);
            } else if (rawVal.includes(';')) {
                multiTargets = rawVal.split(';').map(s => s.trim()).filter(Boolean);
            } else if (/^[a-zA-Z](?:\s*,\s*[a-zA-Z])+$/.test(rawVal)) {
                multiTargets = rawVal.split(',').map(s => s.trim()).filter(Boolean);
            }

            result.byQuestionNo[entry.qNum] = {
                qNum: entry.qNum,
                rawContent: entry.cleanContent,
                singleTarget: entry.cleanContent,
                multiTargets: multiTargets,
                matchingItems: matchingItems,
                pipeItems: entry.pipeItems || []
            };
        });

        const textKeys = Object.keys(result.byQuestionNo).sort((a, b) => Number(a) - Number(b));
        if (textKeys.length > 0) {
            result.format = "text";
            result.totalDetected = textKeys.length;
            result.questionNumbers = textKeys;
        } else {
            result.format = "unrecognized";
        }

        return result;
    }

    // Ringkasan cepat untuk live badge di Tahap 2A (Popup & Floating Modal)
    function summarizeParsedInput(rawText) {
        if (!rawText || !String(rawText).trim()) {
            return { state: "empty", count: 0, format: "empty", label: "Menunggu Input" };
        }
        const parsed = parseAnswersUnified(rawText);
        if (parsed.totalDetected > 0) {
            const fmtSuffix = parsed.format === "json" ? " (JSON)" : "";
            return {
                state: "ok",
                count: parsed.totalDetected,
                format: parsed.format,
                label: `${parsed.totalDetected} Soal Terbaca${fmtSuffix}`
            };
        }
        return {
            state: "invalid",
            count: 0,
            format: "unrecognized",
            label: "Format Tidak Terdeteksi"
        };
    }

    // ========================================================
    // 1.2 TEXT-FIRST SCORING, NEGATION/NUMBER PENALTY,
    //     CONFLICT GUARD & MARGIN THRESHOLD
    // ========================================================
    function levenshteinDistance(s1, s2) {
        const m = s1.length, n = s2.length;
        const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
        for (let i = 0; i <= m; i++) dp[i][0] = i;
        for (let j = 0; j <= n; j++) dp[0][j] = j;
        for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
                const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
                dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
            }
        }
        return dp[m][n];
    }

    function detectNegationSignal(cleanStr) {
        if (!cleanStr) return false;
        for (const phrase of NEGATION_PHRASES) {
            const rx = new RegExp(`(?:^|\\s)${escapeRegExp(phrase)}(?:$|\\s|[.,;:!?])`, 'i');
            if (rx.test(cleanStr)) return true;
        }
        const tokens = cleanStr.split(/[\s,.;:!?()/\\-]+/).filter(Boolean);
        let negCount = 0;
        for (const tok of tokens) {
            if (NEGATION_WORDS.has(tok)) negCount++;
        }
        return (negCount % 2) === 1;
    }

    function extractNumericTokens(cleanStr) {
        if (!cleanStr) return [];
        const matches = cleanStr.match(/\d+(?:[.,]\d+)?%?/g);
        if (!matches) return [];
        return matches.map(num => num.replace(',', '.'));
    }

    function computeRefinedSimilarityDetails(rawStr1, rawStr2) {
        if (!rawStr1 || !rawStr2) {
            return { score: 0, negationPenalty: false, numberPenalty: false };
        }
        const s1 = cleanCompareStr(rawStr1);
        const s2 = cleanCompareStr(rawStr2);
        if (!s1 || !s2) {
            return { score: 0, negationPenalty: false, numberPenalty: false };
        }
        if (s1 === s2) {
            return { score: 1.0, negationPenalty: false, numberPenalty: false };
        }

        // Sinonim True/False murni (EN <-> ID)
        if ((TRUE_SYNONYMS.has(s1) && TRUE_SYNONYMS.has(s2)) || (FALSE_SYNONYMS.has(s1) && FALSE_SYNONYMS.has(s2))) {
            return { score: 1.0, negationPenalty: false, numberPenalty: false };
        }
        if ((TRUE_SYNONYMS.has(s1) && FALSE_SYNONYMS.has(s2)) || (FALSE_SYNONYMS.has(s1) && TRUE_SYNONYMS.has(s2))) {
            return { score: 0.0, negationPenalty: true, numberPenalty: false };
        }

        const w1 = s1.split(/[\s,.;:!?()/\\-]+/).filter(Boolean);
        const w2 = s2.split(/[\s,.;:!?()/\\-]+/).filter(Boolean);

        // Deteksi konflik negasi & angka/nominal
        let negationPenalty = false;
        if (w1.length > 1 || w2.length > 1) {
            const neg1 = detectNegationSignal(s1);
            const neg2 = detectNegationSignal(s2);
            if (neg1 !== neg2) {
                negationPenalty = true;
            }
        }

        let numberPenalty = false;
        const nums1 = extractNumericTokens(s1);
        const nums2 = extractNumericTokens(s2);
        if (nums1.length > 0 || nums2.length > 0) {
            const set1 = Array.from(new Set(nums1)).sort().join('|');
            const set2 = Array.from(new Set(nums2)).sort().join('|');
            if (set1 !== set2) {
                numberPenalty = true;
            }
        }

        let baseSim = 0;

        // Substring containment boost yang diperketat (tanpa konflik negasi/angka & rasio panjang memadai)
        const minLen = Math.min(s1.length, s2.length);
        const maxLen = Math.max(s1.length, s2.length);
        const minWords = Math.min(w1.length, w2.length);
        const lenRatio = maxLen === 0 ? 0 : (minLen / maxLen);

        if (!negationPenalty && !numberPenalty && minLen >= 5 && lenRatio >= 0.45 && (minWords >= 2 || minLen >= 8)) {
            if (s1.includes(s2) || s2.includes(s1)) {
                baseSim = Math.max(0.78, Math.min(0.95, lenRatio * 1.15));
            }
        }

        if (baseSim === 0) {
            const levSim = maxLen === 0 ? 1 : 1 - (levenshteinDistance(s1, s2) / maxLen);
            const set2 = new Set(w2);
            const intersection = w1.filter(x => set2.has(x)).length;
            const union = new Set([...w1, ...w2]).size;
            const jaccard = union === 0 ? 0 : intersection / union;

            if (w1.length > 1 && w2.length > 1) {
                baseSim = (jaccard * 0.72) + (levSim * 0.28);
            } else {
                baseSim = Math.max(levSim, jaccard);
            }
        }

        // Terapkan penalti besar (0.48) jika terdapat perbedaan negasi atau angka/nominal
        let penaltyAmount = 0;
        if (negationPenalty) penaltyAmount += 0.48;
        if (numberPenalty) penaltyAmount += 0.48;

        const finalSim = Math.max(0, Math.min(1, baseSim - penaltyAmount));
        return {
            score: finalSim,
            negationPenalty,
            numberPenalty
        };
    }

    function computeRefinedSimilarity(rawStr1, rawStr2) {
        return computeRefinedSimilarityDetails(rawStr1, rawStr2).score;
    }

    function parseEntryTarget(contentStr) {
        const clean = stripMarkdownFormatting(contentStr || "").replace(/^[-*•\s]+/, '').trim();
        let letter = null;
        let text = clean;

        // Pola format: "a. ...", "a) ...", "(a) ...", "[a] ..."
        const lm = clean.match(/^\[?\(?([a-zA-Z])\)?[.)\]]\s+(.*)$/);
        if (lm) {
            letter = lm[1].toUpperCase();
            text = lm[2].trim();
        } else {
            // Pola jika baris hanya berisi huruf opsi tunggal (misal "A", "a.", "(c)")
            const singleMatch = clean.match(/^\[?\(?([a-zA-Z])\)?[.)\]]?$/);
            if (singleMatch) {
                letter = singleMatch[1].toUpperCase();
                text = "";
            }
        }

        return {
            targetLetter: letter,
            targetText: text,
            raw: contentStr
        };
    }

    // Text-First Scoring: (textScore * 0.80) + (letterScore * 0.20)
    function calculateOptionMatchScore(parsedTarget, opt) {
        const hasLetter = Boolean(parsedTarget.targetLetter);
        const hasText = Boolean(parsedTarget.targetText && parsedTarget.targetText.trim().length > 0);
        const optHasLetter = Boolean(opt.letter && opt.letter.trim().length > 0);

        let letterScore = 0;
        let textScore = 0;
        let finalScore = 0;
        let negationPenalty = false;
        let numberPenalty = false;

        if (hasLetter && hasText) {
            const simDetails = computeRefinedSimilarityDetails(parsedTarget.targetText, opt.cleanedText);
            textScore = simDetails.score;
            negationPenalty = simDetails.negationPenalty;
            numberPenalty = simDetails.numberPenalty;

            if (optHasLetter) {
                letterScore = (opt.letter.toUpperCase() === parsedTarget.targetLetter.toUpperCase()) ? 1.0 : 0.0;
                finalScore = (textScore * 0.80) + (letterScore * 0.20);
            } else {
                // Opsi LMS tanpa huruf (misal True/False): 100% dari kecocokan teks
                finalScore = textScore;
            }
        } else if (hasLetter && !hasText) {
            if (optHasLetter) {
                letterScore = (opt.letter.toUpperCase() === parsedTarget.targetLetter.toUpperCase()) ? 1.0 : 0.0;
                finalScore = letterScore;
            } else {
                // Jika soal True/False tanpa huruf dan AI menjawab singkat "T" / "F"
                const shortLower = parsedTarget.targetLetter.toLowerCase();
                const optLower = cleanCompareStr(opt.cleanedText);
                if ((shortLower === 't' && TRUE_SYNONYMS.has(optLower)) || (shortLower === 'f' && FALSE_SYNONYMS.has(optLower))) {
                    textScore = 1.0;
                    finalScore = 1.0;
                } else {
                    finalScore = 0;
                }
            }
        } else if (hasText) {
            const simDetails = computeRefinedSimilarityDetails(parsedTarget.targetText, opt.cleanedText);
            textScore = simDetails.score;
            negationPenalty = simDetails.negationPenalty;
            numberPenalty = simDetails.numberPenalty;
            finalScore = textScore;
        }

        const scorePercent = Math.round(finalScore * 100);
        let status = "FAILED";
        if (finalScore >= 0.75) {
            status = "VALID";
        } else if (finalScore >= 0.45) {
            status = "NEEDS_REVIEW";
        }

        return {
            finalScore,
            scorePercent,
            status,
            letterScore,
            textScore,
            negationPenalty,
            numberPenalty
        };
    }

    // Pencocokan opsi utama dengan Conflict Guard + Margin Threshold (delta < 0.15)
    function findBestNormalOption(optionList, targetRaw) {
        if (!optionList || optionList.length === 0 || !targetRaw || !String(targetRaw).trim()) {
            return {
                node: null,
                radioBtn: null,
                letter: "-",
                rawText: "",
                cleanedText: "",
                finalScore: 0,
                matchScore: 0,
                delta: 0,
                status: "FAILED",
                reason: "Input jawaban kosong atau opsi tidak ditemukan.",
                isConflict: false,
                parsedTarget: parseEntryTarget(targetRaw || "")
            };
        }

        const parsedTarget = parseEntryTarget(targetRaw);
        const anyOptHasLetter = optionList.some(o => o.letter && o.letter.trim().length > 0);

        const scored = optionList.map(opt => {
            const scoreData = calculateOptionMatchScore(parsedTarget, opt);
            return {
                ...opt,
                finalScore: scoreData.finalScore,
                matchScore: scoreData.scorePercent,
                status: scoreData.status,
                scoreData: scoreData,
                parsedTarget: parsedTarget
            };
        });

        // 1. CONFLICT GUARD: Deteksi bentrok antara targetLetter (opsi X) vs teks jawaban (opsi Y)
        if (parsedTarget.targetLetter && parsedTarget.targetText && anyOptHasLetter) {
            const targetLetterUpper = parsedTarget.targetLetter.toUpperCase();
            const optX = scored.find(s => (s.letter || "").toUpperCase() === targetLetterUpper);
            const otherHighText = scored
                .filter(s => s !== optX)
                .sort((a, b) => b.scoreData.textScore - a.scoreData.textScore)[0];

            const optXTextScore = optX ? optX.scoreData.textScore : 0;
            if (optXTextScore < 0.40 && otherHighText && otherHighText.scoreData.textScore >= 0.80) {
                const allByFinal = scored.slice().sort((a, b) => b.finalScore - a.finalScore);
                const secondScore = allByFinal[1] ? allByFinal[1].finalScore : 0;
                return {
                    ...otherHighText,
                    delta: Math.max(0, otherHighText.finalScore - secondScore),
                    status: "NEEDS_REVIEW",
                    isConflict: true,
                    reason: `Konflik antara huruf opsi [${targetLetterUpper}] dan teks jawaban (teks cocok ke opsi [${otherHighText.letter || '-'}]).`
                };
            }
        }

        // 2. Urutkan kandidat dari skor tertinggi ke terendah
        scored.sort((a, b) => b.finalScore - a.finalScore);
        const best = scored[0];
        const secondBest = scored[1] || { finalScore: 0 };
        const delta = best ? Math.max(0, best.finalScore - secondBest.finalScore) : 0;

        if (!best || best.finalScore < 0.45) {
            let failReason = "Tidak ada opsi yang cukup cocok (< 45%).";
            if (scored.some(s => s.scoreData.negationPenalty)) {
                failReason = "Terdeteksi perbedaan kata negasi kritis pada opsi jawaban.";
            } else if (scored.some(s => s.scoreData.numberPenalty)) {
                failReason = "Terdeteksi perbedaan angka/nominal pada opsi jawaban.";
            }
            return {
                node: null,
                radioBtn: null,
                letter: "-",
                rawText: "",
                cleanedText: "",
                finalScore: best ? best.finalScore : 0,
                matchScore: best ? best.matchScore : 0,
                delta: delta,
                status: "FAILED",
                reason: failReason,
                isConflict: false,
                parsedTarget: parsedTarget
            };
        }

        let finalStatus = best.status;
        let reason = "Kecocokan teks & opsi valid.";

        // 3. MARGIN THRESHOLD: Jika lolos >= 0.75 tetapi selisih dengan peringkat #2 < 0.15 -> turunkan ke NEEDS_REVIEW
        if (finalStatus === "VALID" && scored.length > 1 && delta < 0.15) {
            finalStatus = "NEEDS_REVIEW";
            reason = `Opsi terlalu mirip / margin skor tipis (selisih ${Math.round(delta * 100)}% dengan kandidat kedua).`;
        } else if (finalStatus === "NEEDS_REVIEW") {
            if (best.scoreData.negationPenalty) {
                reason = "Perlu cek ulang: terdeteksi perbedaan kata negasi.";
            } else if (best.scoreData.numberPenalty) {
                reason = "Perlu cek ulang: terdeteksi perbedaan angka/nominal.";
            } else {
                reason = `Skor kemiripan menengah (${best.matchScore}% < 75%), perlu verifikasi manual.`;
            }
        }

        return {
            ...best,
            delta: delta,
            status: finalStatus,
            reason: reason,
            isConflict: false
        };
    }

    // Pencocokan opsi dropdown untuk setiap sub-soal pada soal Matching (tanpa blind fallback)
    function matchDropdownOption(validOptions, rawTargetText) {
        if (!validOptions || validOptions.length === 0 || !rawTargetText || !String(rawTargetText).trim()) {
            return {
                matchedOption: null,
                score: 0,
                delta: 0,
                status: "FAILED",
                reason: "Target jawaban sub-soal tidak ditemukan pada input AI."
            };
        }

        const targetCleanExact = normalizeExactStr(rawTargetText);

        // Hitung skor terhadap semua opsi dropdown
        const scored = validOptions.map(opt => {
            const optNorm = normalizeExactStr(opt.text);
            if (optNorm === targetCleanExact) {
                return { opt, finalScore: 1.0, simDetails: { score: 1.0, negationPenalty: false, numberPenalty: false } };
            }
            const simDetails = computeRefinedSimilarityDetails(targetCleanExact, optNorm);
            return { opt, finalScore: simDetails.score, simDetails };
        });

        scored.sort((a, b) => b.finalScore - a.finalScore);
        const best = scored[0];
        const secondBest = scored[1] || { finalScore: 0 };
        const delta = best ? Math.max(0, best.finalScore - secondBest.finalScore) : 0;
        const scorePercent = best ? Math.round(best.finalScore * 100) : 0;

        if (!best || best.finalScore < 0.50) {
            return {
                matchedOption: null,
                score: scorePercent,
                delta: delta,
                status: "FAILED",
                reason: "Tidak ada pilihan dropdown yang cocok (< 50%)."
            };
        }

        if (best.finalScore >= 0.75) {
            if (scored.length > 1 && delta < 0.15) {
                return {
                    matchedOption: best.opt,
                    score: scorePercent,
                    delta: delta,
                    status: "NEEDS_REVIEW",
                    reason: `Pilihan dropdown terlalu mirip / margin tipis (selisih ${Math.round(delta * 100)}%).`
                };
            }
            return {
                matchedOption: best.opt,
                score: scorePercent,
                delta: delta,
                status: "VALID",
                reason: "Pasangan sub-soal cocok."
            };
        }

        return {
            matchedOption: best.opt,
            score: scorePercent,
            delta: delta,
            status: "NEEDS_REVIEW",
            reason: best.simDetails.negationPenalty
                ? "Perbedaan kata negasi pada pilihan dropdown."
                : `Kemiripan dropdown menengah (${scorePercent}%), perlu dicek.`
        };
    }

    // Pemetaan sub-soal Matching untuk satu nomor soal (tanpa pernah mengambil nomor soal lain)
    function resolveMatchingSubTargets(unifiedQuestionEntry, subRowsMeta) {
        if (!unifiedQuestionEntry) {
            return subRowsMeta.map(r => ({
                ...r,
                aiRawText: "",
                targetText: "",
                subMatchReason: "Nomor soal ini tidak ditemukan di jawaban AI."
            }));
        }

        const candidates = (unifiedQuestionEntry.pipeItems && unifiedQuestionEntry.pipeItems.length > 0)
            ? unifiedQuestionEntry.pipeItems.map(p => ({ ...p, used: false }))
            : (unifiedQuestionEntry.matchingItems || []).map(p => ({ ...p, used: false }));

        // Jika AI hanya menulis 1 target tanpa pipa untuk 1 sub-soal
        if (candidates.length === 0 && subRowsMeta.length === 1 && unifiedQuestionEntry.rawContent) {
            const singleSub = parsePipeSubPart(unifiedQuestionEntry.rawContent);
            candidates.push({ ...singleSub, used: false });
        }

        return subRowsMeta.map((rowMeta) => {
            const rowSubClean = cleanCompareStr(rowMeta.subLabel);
            const expectedLetter = rowMeta.subLetter.toLowerCase();

            // Prioritas 1: Cocokkan berdasarkan nama sub-soal (similarity >= 0.72 atau exact/substring bersih)
            let chosenCand = null;
            let bestSubSim = 0;
            candidates.forEach(c => {
                if (c.used || !c.subName) return;
                let sim = computeRefinedSimilarity(rowSubClean, c.subName);
                if (sim === 0 && rowSubClean.length >= 4 && c.subName.length >= 4) {
                    if (rowSubClean.includes(c.subName) || c.subName.includes(rowSubClean)) {
                        sim = 0.80;
                    }
                }
                if (sim > bestSubSim) {
                    bestSubSim = sim;
                    chosenCand = c;
                }
            });

            if (chosenCand && bestSubSim >= 0.70) {
                chosenCand.used = true;
                return {
                    ...rowMeta,
                    aiRawText: chosenCand.original || chosenCand.rawTarget,
                    targetText: chosenCand.rawTarget,
                    ambiguousSubMatch: false
                };
            }

            // Prioritas 2: Cocokkan berdasarkan label abjad eksplisit (a, b, c...) HANYA jika kandidat tidak punya subName yang bertabrakan
            const byLetter = candidates.find(c => !c.used && c.letter && c.letter.toLowerCase() === expectedLetter);
            if (byLetter) {
                const hasConflictingSubName = Boolean(byLetter.subName && bestSubSim < 0.40 && rowSubClean.length > 3);
                byLetter.used = true;
                return {
                    ...rowMeta,
                    aiRawText: byLetter.original || byLetter.rawTarget,
                    targetText: byLetter.rawTarget,
                    ambiguousSubMatch: hasConflictingSubName,
                    subMatchReason: hasConflictingSubName
                        ? `Label sub-soal AI ("${byLetter.rawSubName}") berbeda dengan teks sub-soal LMS.`
                        : ""
                };
            }

            // Prioritas 3: Urutan baris HANYA jika jumlah kandidat == jumlah sub-soal dan kandidat tidak punya subName/letter lain
            const positional = candidates[rowMeta.subIndex];
            if (
                candidates.length === subRowsMeta.length &&
                positional &&
                !positional.used &&
                !positional.subName &&
                !positional.letter
            ) {
                positional.used = true;
                return {
                    ...rowMeta,
                    aiRawText: positional.original || positional.rawTarget,
                    targetText: positional.rawTarget,
                    ambiguousSubMatch: true,
                    subMatchReason: "Dicocokkan berdasarkan urutan baris tanpa label sub-soal, harap periksa."
                };
            }

            return {
                ...rowMeta,
                aiRawText: "",
                targetText: "",
                ambiguousSubMatch: false,
                subMatchReason: `Sub-soal (${expectedLetter}) tidak ditemukan di jawaban AI untuk nomor ini.`
            };
        });
    }

    // Ekspor seluruh fungsi ke global window agar langsung tersedia di content.js dan popup.js
    const exported = {
        stripMarkdownFormatting,
        cleanCompareStr,
        normalizeExactStr,
        escapeRegExp,
        getLetterLabel,
        preSanitizeAnswerInput,
        tryExtractStructuredJson,
        parsePipeSubPart,
        parseRawAnswerEntries,
        parseAnswersToMap,
        parseAnswersUnified,
        summarizeParsedInput,
        levenshteinDistance,
        detectNegationSignal,
        extractNumericTokens,
        computeRefinedSimilarityDetails,
        computeRefinedSimilarity,
        parseEntryTarget,
        calculateOptionMatchScore,
        findBestNormalOption,
        matchDropdownOption,
        resolveMatchingSubTargets
    };

    Object.assign(globalScope, exported);
    globalScope.LMSMatcher = exported;
})(typeof globalThis !== 'undefined' ? globalThis : window);
