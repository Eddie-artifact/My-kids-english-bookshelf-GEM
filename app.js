(function () {
  // Constants
  const RATE_SLOW = 0.55;
  const RATE_NORMAL = 0.95;

  // State
  let currentBook = null;
  let currentPage = 0;
  let currentLevel = "beginner"; // "beginner" | "advanced"
  let isSlowMode = false;
  let speechRate = RATE_NORMAL;
  let isAutoPlaying = false;
  let autoPlayTimer = null;

  let quizMode = "listen"; // "listen" | "story"
  let quizIndex = 0;
  let stars = 0;
  let quizLocked = false;

  // Word Bank State
  let vocabCache = null; // { entries: [], perBook: [], totalUnique: 0, sharedCount: 0, iconMap: {} }
  let wbBookFilter = "all";
  let wbMode = "all"; // "all" | "new" | "shared" | "icons"
  let wbSort = "az";
  let wbQuery = "";

  // DOM Elements
  const viewBookshelf = document.getElementById("view-bookshelf");
  const viewReader = document.getElementById("view-reader");
  const viewWordbank = document.getElementById("view-wordbank");
  const bookshelfGrid = document.getElementById("bookshelf-grid");
  const btnBackShelf = document.getElementById("btn-back-shelf");
  const brandTitle = document.getElementById("brand-title");
  const toggleCn = document.getElementById("toggle-cn");
  const btnFullscreen = document.getElementById("btn-fullscreen");
  const btnOpenWordbank = document.getElementById("btn-open-wordbank");
  const shelfUniqueCount = document.getElementById("shelf-unique-count");

  const readerBookTitle = document.getElementById("reader-book-title");
  const readerBookTitleCn = document.getElementById("reader-book-title-cn");
  const pageIndicator = document.getElementById("page-indicator");
  const storyIllustration = document.getElementById("story-illustration");
  const storyWords = document.getElementById("story-words");
  const storyCnText = document.getElementById("story-cn-text");
  const storyTipEn = document.getElementById("story-tip-en");
  const storyTipCn = document.getElementById("story-tip-cn");
  const pageDots = document.getElementById("page-dots");

  const btnLvlBeginner = document.getElementById("btn-lvl-beginner");
  const btnLvlAdvanced = document.getElementById("btn-lvl-advanced");
  const btnSpdSlow = document.getElementById("btn-spd-slow");
  const btnSpdNormal = document.getElementById("btn-spd-normal");
  const btnReadPage = document.getElementById("btn-read-page");
  const btnAutoPlay = document.getElementById("btn-autoplay");
  const btnPrevPage = document.getElementById("btn-prev-page");
  const btnNextPage = document.getElementById("btn-next-page");

  const phonicsGrid = document.getElementById("phonics-grid");
  const btnQuizListen = document.getElementById("btn-quiz-listen");
  const btnQuizStory = document.getElementById("btn-quiz-story");
  const quizContainer = document.getElementById("quiz-container");
  const starCountEl = document.getElementById("star-count");

  // Word Bank Elements
  const wbStatsRow = document.getElementById("wb-stats-row");
  const wbBreakdownBody = document.getElementById("wb-breakdown-body");
  const wbBookSelect = document.getElementById("wb-book-select");
  const wbSortSelect = document.getElementById("wb-sort-select");
  const wbSpdSlow = document.getElementById("wb-spd-slow");
  const wbSpdNormal = document.getElementById("wb-spd-normal");
  const btnWbModeNew = document.getElementById("btn-wb-mode-new");
  const wbSearch = document.getElementById("wb-search");
  const wbResultCount = document.getElementById("wb-result-count");
  const wbGrid = document.getElementById("wb-grid");

  // Popup & Toast
  const wordPopup = document.getElementById("word-popup");
  const btnClosePopup = document.getElementById("btn-close-popup");
  const popupIcon = document.getElementById("popup-icon");
  const popupWord = document.getElementById("popup-word");
  const btnPopupSpeak = document.getElementById("btn-popup-speak");
  const popupPhonetic = document.getElementById("popup-phonetic");
  const popupEn = document.getElementById("popup-en");
  const popupCn = document.getElementById("popup-cn");
  const toastEl = document.getElementById("toast");

  // --- Fullscreen Helpers ---
  function isStandaloneMode() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function isInFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function updateFullscreenButton() {
    if (!btnFullscreen) return;
    if (isStandaloneMode()) {
      btnFullscreen.classList.add("hidden");
      return;
    }
    if (isInFullscreen()) {
      btnFullscreen.textContent = "✕ Exit";
      btnFullscreen.classList.add("active");
    } else {
      btnFullscreen.textContent = "⛶ Full";
      btnFullscreen.classList.remove("active");
    }
  }

  function toggleFullscreen() {
    const docEl = document.documentElement;
    if (!isInFullscreen()) {
      const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(docEl)).catch(() => {
          showToast("Tap Share → Add to Home Screen for full screen on iOS!");
        });
      } else {
        showToast("Tap Share → Add to Home Screen for full screen on iOS!");
      }
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) {
        Promise.resolve(exit.call(document)).catch(() => {});
      }
    }
  }

  // --- Speed Sync Helper ---
  function setSpeedMode(slow) {
    isSlowMode = Boolean(slow);
    speechRate = isSlowMode ? RATE_SLOW : RATE_NORMAL;
    btnSpdSlow.classList.toggle("active", isSlowMode);
    btnSpdNormal.classList.toggle("active", !isSlowMode);
    if (wbSpdSlow && wbSpdNormal) {
      wbSpdSlow.classList.toggle("active", isSlowMode);
      wbSpdNormal.classList.toggle("active", !isSlowMode);
    }
  }

  function getWordSpeakRate() {
    return isSlowMode ? RATE_SLOW : 0.85;
  }

  // --- Audio & Speech Helpers ---
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", startOffset = 0) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
    gain.gain.setValueAtTime(0.16, ctx.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffset);
    osc.stop(ctx.currentTime + startOffset + duration);
  }

  function playSuccessChime() {
    playTone(523.25, 0.16, "triangle", 0);
    playTone(659.25, 0.16, "triangle", 0.12);
    playTone(783.99, 0.28, "triangle", 0.24);
  }

  function playWrongSound() {
    playTone(220, 0.22, "sawtooth", 0);
  }

  function getEnglishVoice() {
    const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    return (
      voices.find((v) => v.lang === "en-US" && /Samantha|Google US|Alex|Natural/i.test(v.name)) ||
      voices.find((v) => v.lang === "en-US") ||
      voices.find((v) => v.lang && v.lang.startsWith("en")) ||
      null
    );
  }

  function speakText(text, rate = speechRate, onEnd = null) {
    if (!("speechSynthesis" in window)) {
      if (onEnd) onEnd();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = rate;
    const voice = getEnglishVoice();
    if (voice) utter.voice = voice;
    if (onEnd) {
      utter.onend = onEnd;
      utter.onerror = onEnd;
    }
    window.speechSynthesis.speak(utter);
  }

  function stopAutoPlay() {
    isAutoPlaying = false;
    if (autoPlayTimer) {
      clearTimeout(autoPlayTimer);
      autoPlayTimer = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    btnAutoPlay.textContent = "▶️ Auto-Play Book";
    btnAutoPlay.classList.remove("playing");
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add("hidden"), 3200);
  }

  // --- Confetti (used strictly when Auto-Play finishes the whole book) ---
  function launchConfetti() {
    const canvas = document.getElementById("confetti-canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ["#FF8C42", "#2EC4B6", "#FFD166", "#E63946", "#7C5CFC"];
    const pieces = Array.from({ length: 90 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 140,
      r: 5 + Math.random() * 6,
      c: colors[Math.floor(Math.random() * colors.length)],
      vx: (Math.random() - 0.5) * 4,
      vy: 3 + Math.random() * 4,
      rot: Math.random() * 360
    }));
    let frames = 0;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += 5;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 1.4);
        ctx.restore();
      });
      frames++;
      if (frames < 130) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(tick);
  }

  // --- Vocabulary & Verified Icon Indexer ---
  function getLowerDict(book) {
    const out = {};
    Object.entries((book && book.dictionary) || {}).forEach(([k, v]) => {
      out[k.toLowerCase()] = v;
    });
    return out;
  }

  function buildVocabIndex() {
    const books = window.BOOKSHELF_BOOKS || [];
    const wordMap = new Map();
    const iconMap = {};
    const perBook = [];

    books.forEach((book) => {
      (book.phonics || []).forEach((ph) => {
        const k = (ph.word || "").toLowerCase();
        if (k && ph.emoji && !iconMap[k]) {
          iconMap[k] = ph.emoji;
        }
      });
      const dictLower = getLowerDict(book);
      Object.entries(dictLower).forEach(([key, val]) => {
        if (val && val.emoji && !iconMap[key]) {
          iconMap[key] = val.emoji;
        }
      });
    });

    books.forEach((book) => {
      const dictLower = getLowerDict(book);
      const uniqueBookKeys = Object.keys(dictLower);
      let newCount = 0;
      let repeatCount = 0;

      uniqueBookKeys.forEach((key) => {
        const info = dictLower[key] || {};
        if (!wordMap.has(key)) {
          wordMap.set(key, {
            word: key,
            ipa: info.ipa || "",
            en: info.en || "",
            cn: info.cn || "",
            icon: iconMap[key] || "",
            books: [{ id: book.id, title: book.title }],
            firstBookId: book.id
          });
          newCount++;
        } else {
          const existing = wordMap.get(key);
          if (!existing.books.some((b) => b.id === book.id)) {
            existing.books.push({ id: book.id, title: book.title });
          }
          if (!existing.ipa && info.ipa) existing.ipa = info.ipa;
          if (!existing.en && info.en) existing.en = info.en;
          if (!existing.cn && info.cn) existing.cn = info.cn;
          if (!existing.icon && iconMap[key]) existing.icon = iconMap[key];
          repeatCount++;
        }
      });

      perBook.push({
        id: book.id,
        title: book.title,
        titleCn: book.titleCn || "",
        pagesCount: (book.pages || []).length,
        uniqueCount: uniqueBookKeys.length,
        newCount,
        repeatCount
      });
    });

    const entries = Array.from(wordMap.values());
    const sharedCount = entries.filter((e) => e.books.length >= 2).length;
    vocabCache = {
      entries,
      perBook,
      totalUnique: entries.length,
      sharedCount,
      totalBooks: books.length,
      iconMap
    };
    return vocabCache;
  }

  // --- Load Books Dynamically ---
  function loadBookScripts(files, done) {
    if (!files || !files.length) return done();
    let idx = 0;
    function next() {
      if (idx >= files.length) return done();
      const s = document.createElement("script");
      s.src = files[idx++];
      s.onload = next;
      s.onerror = next;
      document.body.appendChild(s);
    }
    next();
  }

  // --- Navigation Between Views ---
  function showBookshelf() {
    stopAutoPlay();
    wordPopup.classList.add("hidden");
    currentBook = null;
    viewReader.classList.add("hidden");
    viewWordbank.classList.add("hidden");
    viewBookshelf.classList.remove("hidden");
    btnBackShelf.classList.add("hidden");
    brandTitle.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function showWordBank() {
    stopAutoPlay();
    wordPopup.classList.add("hidden");
    currentBook = null;
    viewBookshelf.classList.add("hidden");
    viewReader.classList.add("hidden");
    viewWordbank.classList.remove("hidden");
    btnBackShelf.classList.remove("hidden");
    brandTitle.classList.add("hidden");
    renderWordBank();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // --- Bookshelf View ---
  function renderBookshelf() {
    const books = window.BOOKSHELF_BOOKS || [];
    const idx = buildVocabIndex();
    if (shelfUniqueCount) shelfUniqueCount.textContent = String(idx.totalUnique);

    bookshelfGrid.innerHTML = "";
    books.forEach((book) => {
      const stats = idx.perBook.find((p) => p.id === book.id);
      const card = document.createElement("article");
      card.className = "book-card";
      card.innerHTML = `
        <div class="book-cover" style="background:${book.coverBg || "#EAF7F0"}">${book.coverSvg || ""}</div>
        <div class="book-card-body">
          <h2 class="book-card-title">${book.title}</h2>
          <p class="book-card-cn cn-only">${book.titleCn || ""}</p>
          <div class="book-meta">
            <span class="meta-tag">📖 ${book.pages.length} Pages</span>
            <span class="meta-tag">🔤 ${stats ? stats.uniqueCount : 0} Words</span>
          </div>
          <button class="btn-open-book">Read Book ▶</button>
        </div>
      `;
      card.addEventListener("click", () => openBook(book));
      bookshelfGrid.appendChild(card);
    });
  }

  function openBook(book) {
    currentBook = book;
    currentPage = 0;
    currentLevel = "beginner";
    quizMode = "listen";
    quizIndex = 0;
    stars = 0;
    starCountEl.textContent = "0";

    readerBookTitle.textContent = book.title;
    readerBookTitleCn.textContent = book.titleCn || "";

    viewBookshelf.classList.add("hidden");
    viewWordbank.classList.add("hidden");
    viewReader.classList.remove("hidden");
    btnBackShelf.classList.remove("hidden");
    brandTitle.classList.add("hidden");

    switchTab("story");
    updateLevelButtons();
    renderStoryPage();
    renderPhonics();
    renderQuiz();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // --- Tabs ---
  function switchTab(tabName) {
    stopAutoPlay();
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
  }

  // --- Story Reader ---
  function updateLevelButtons() {
    btnLvlBeginner.classList.toggle("active", currentLevel === "beginner");
    btnLvlAdvanced.classList.toggle("active", currentLevel === "advanced");
  }

  function renderPagination(total) {
    pageDots.innerHTML = "";
    if (total <= 12) {
      for (let i = 0; i < total; i++) {
        const dot = document.createElement("button");
        dot.className = "page-dot" + (i === currentPage ? " active" : "");
        dot.setAttribute("aria-label", `Go to page ${i + 1}`);
        dot.addEventListener("click", () => {
          stopAutoPlay();
          currentPage = i;
          renderStoryPage();
        });
        pageDots.appendChild(dot);
      }
    } else {
      const pct = total > 1 ? ((currentPage + 1) / total) * 100 : 100;
      const wrap = document.createElement("div");
      wrap.className = "page-progress-wrap";
      wrap.innerHTML = `
        <div class="page-progress-track" title="Tap to jump to a page">
          <div class="page-progress-fill" style="width:${pct}%"></div>
        </div>
        <span class="page-progress-label">${currentPage + 1} / ${total}</span>
      `;
      const track = wrap.querySelector(".page-progress-track");
      track.addEventListener("click", (e) => {
        const rect = track.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const target = Math.min(total - 1, Math.floor(ratio * total));
        stopAutoPlay();
        currentPage = target;
        renderStoryPage();
      });
      pageDots.appendChild(wrap);
    }
  }

  function renderStoryPage() {
    if (!currentBook) return;
    const page = currentBook.pages[currentPage];
    const total = currentBook.pages.length;

    pageIndicator.textContent = `Page ${currentPage + 1} / ${total}`;
    storyIllustration.innerHTML = page.svg || "";
    storyCnText.textContent = page.cn || "";
    storyTipEn.textContent = page.tipEn || "";
    storyTipCn.textContent = page.tipCn || "";

    const rawText = page[currentLevel] || page.beginner;
    storyWords.innerHTML = "";
    rawText.split(/\s+/).forEach((token) => {
      const span = document.createElement("span");
      span.className = "word-token";
      span.textContent = token;
      span.addEventListener("click", () => handleWordTap(token, span));
      storyWords.appendChild(span);
    });

    btnPrevPage.disabled = currentPage === 0;
    btnNextPage.disabled = false;
    if (currentPage === total - 1) {
      btnNextPage.textContent = "🏠 Home";
      btnNextPage.classList.add("home-btn");
      btnNextPage.setAttribute("aria-label", "Back to Home");
    } else {
      btnNextPage.textContent = "Next ▶";
      btnNextPage.classList.remove("home-btn");
      btnNextPage.setAttribute("aria-label", "Next page");
    }

    renderPagination(total);
  }

  function showWordPopupModal(word, entry, iconStr) {
    if (iconStr) {
      popupIcon.innerHTML = iconStr;
      popupIcon.classList.remove("hidden");
    } else {
      popupIcon.innerHTML = "";
      popupIcon.classList.add("hidden");
    }
    popupWord.textContent = word;
    popupPhonetic.textContent = entry.ipa || "";
    popupEn.textContent = entry.en || "";
    popupCn.textContent = entry.cn || "";
    wordPopup.classList.remove("hidden");
  }

  function handleWordTap(rawToken, el) {
    stopAutoPlay();
    const cleaned = rawToken.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, "");
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    const dictLower = getLowerDict(currentBook);
    const entry = dictLower[key] || {
      ipa: "",
      en: "Tap the speaker to hear this word.",
      cn: cleaned
    };
    const iconStr = (vocabCache && vocabCache.iconMap && vocabCache.iconMap[key]) || "";

    document.querySelectorAll(".word-token.active-word").forEach((n) => n.classList.remove("active-word"));
    el.classList.add("active-word");

    showWordPopupModal(cleaned, entry, iconStr);
    speakText(cleaned, getWordSpeakRate());
  }

  function readCurrentPage(onDone = null) {
    if (!currentBook) return;
    const page = currentBook.pages[currentPage];
    const text = page[currentLevel] || page.beginner;
    speakText(text, speechRate, onDone);
  }

  function startAutoPlay() {
    if (!currentBook) return;
    isAutoPlaying = true;
    btnAutoPlay.textContent = "⏹️ Stop Auto-Play";
    btnAutoPlay.classList.add("playing");

    function playStep() {
      if (!isAutoPlaying || !currentBook) return;
      renderStoryPage();
      readCurrentPage(() => {
        if (!isAutoPlaying || !currentBook) return;
        if (currentPage < currentBook.pages.length - 1) {
          autoPlayTimer = setTimeout(() => {
            if (!isAutoPlaying) return;
            currentPage++;
            playStep();
          }, 1200);
        } else {
          stopAutoPlay();
          playSuccessChime();
          launchConfetti();
          showToast("🎉 Great job! You finished the whole book!");
        }
      });
    }
    playStep();
  }

  // --- Phonics Cards ---
  function renderPhonics() {
    if (!currentBook) return;
    phonicsGrid.innerHTML = "";
    (currentBook.phonics || []).forEach((item) => {
      const card = document.createElement("div");
      card.className = "phonics-card";
      const tilesHtml = item.tiles
        .map((t) => `<button class="letter-tile" data-sound="${t}">${t}</button>`)
        .join("");
      card.innerHTML = `
        <div class="phonics-emoji">${item.emoji || "✨"}</div>
        <div class="phonics-tiles">${tilesHtml}</div>
        <div class="phonics-ipa">${item.ipa || ""}</div>
        <div class="phonics-cn cn-only">${item.cn || ""}</div>
        <button class="btn-blend">🔊 Blend &amp; Read</button>
      `;
      card.querySelectorAll(".letter-tile").forEach((btn) => {
        btn.addEventListener("click", () => speakText(btn.dataset.sound, isSlowMode ? RATE_SLOW : 0.72));
      });
      card.querySelector(".btn-blend").addEventListener("click", () => speakText(item.word, isSlowMode ? RATE_SLOW : 0.82));
      phonicsGrid.appendChild(card);
    });
  }

  // --- Fun Quiz (NO confetti here; confetti is strictly for Auto-Play completion) ---
  function renderQuiz() {
    if (!currentBook) return;
    quizLocked = false;
    btnQuizListen.classList.toggle("active", quizMode === "listen");
    btnQuizStory.classList.toggle("active", quizMode === "story");

    const list = quizMode === "listen" ? currentBook.listenQuiz : currentBook.storyQuiz;
    if (!list || !list.length) {
      quizContainer.innerHTML = "<p>No quiz questions yet.</p>";
      return;
    }

    if (quizIndex >= list.length) {
      playSuccessChime();
      quizContainer.innerHTML = `
        <h2 class="quiz-question">🎉 Awesome Job!</h2>
        <p class="quiz-question-cn cn-only">太棒了！你完成了全部測驗！</p>
        <p style="font-size:1.2rem;font-weight:800;">Total Stars: ⭐ ${stars}</p>
        <button id="btn-quiz-restart" class="quiz-next-btn">🔄 Play Again</button>
      `;
      document.getElementById("btn-quiz-restart").addEventListener("click", () => {
        quizIndex = 0;
        renderQuiz();
      });
      return;
    }

    if (quizMode === "listen") {
      const q = list[quizIndex];
      const dictLower = getLowerDict(currentBook);
      quizContainer.innerHTML = `
        <div class="quiz-progress">Question ${quizIndex + 1} / ${list.length}</div>
        <h2 class="quiz-question">Listen and tap the right word!</h2>
        <p class="quiz-question-cn cn-only">聽聲音，選出正確的英文單字！</p>
        <button id="btn-play-quiz-word" class="quiz-audio-btn">🔊 Play Word</button>
        <div class="quiz-options">
          ${q.options
            .map((opt) => {
              const cn = (dictLower[opt.toLowerCase()] && dictLower[opt.toLowerCase()].cn) || "";
              return `<button class="quiz-opt-btn" data-val="${opt}">${opt}<span class="quiz-opt-cn cn-only">${cn}</span></button>`;
            })
            .join("")}
        </div>
        <div id="quiz-feedback" class="quiz-feedback"></div>
        <button id="btn-quiz-next" class="quiz-next-btn hidden">Next Question ▶</button>
      `;

      const playBtn = document.getElementById("btn-play-quiz-word");
      playBtn.addEventListener("click", () => speakText(q.target, isSlowMode ? RATE_SLOW : 0.8));

      quizContainer.querySelectorAll(".quiz-opt-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (quizLocked) return;
          const fb = document.getElementById("quiz-feedback");
          const nextBtn = document.getElementById("btn-quiz-next");
          if (btn.dataset.val === q.target) {
            quizLocked = true;
            btn.classList.add("correct");
            stars++;
            starCountEl.textContent = String(stars);
            playSuccessChime();
            fb.textContent = "⭐ Correct! Well done!";
            nextBtn.classList.remove("hidden");
          } else {
            btn.classList.add("wrong");
            playWrongSound();
            fb.textContent = "Try again! Listen carefully.";
          }
        });
      });

      document.getElementById("btn-quiz-next").addEventListener("click", () => {
        quizIndex++;
        renderQuiz();
      });
    } else {
      const q = list[quizIndex];
      quizContainer.innerHTML = `
        <div class="quiz-progress">Question ${quizIndex + 1} / ${list.length}</div>
        <h2 class="quiz-question">${q.q}</h2>
        <p class="quiz-question-cn cn-only">${q.qCn || ""}</p>
        <button id="btn-play-quiz-q" class="quiz-audio-btn">🔊 Read Question</button>
        <div class="quiz-options">
          ${q.options
            .map(
              (opt, idx) =>
                `<button class="quiz-opt-btn" data-idx="${idx}">${opt.en}<span class="quiz-opt-cn cn-only">${opt.cn || ""}</span></button>`
            )
            .join("")}
        </div>
        <div id="quiz-feedback" class="quiz-feedback"></div>
        <button id="btn-quiz-next" class="quiz-next-btn hidden">Next Question ▶</button>
      `;

      document.getElementById("btn-play-quiz-q").addEventListener("click", () => speakText(q.q, isSlowMode ? RATE_SLOW : 0.88));

      quizContainer.querySelectorAll(".quiz-opt-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (quizLocked) return;
          const fb = document.getElementById("quiz-feedback");
          const nextBtn = document.getElementById("btn-quiz-next");
          if (Number(btn.dataset.idx) === q.answer) {
            quizLocked = true;
            btn.classList.add("correct");
            stars++;
            starCountEl.textContent = String(stars);
            playSuccessChime();
            fb.textContent = "⭐ Great answer!";
            nextBtn.classList.remove("hidden");
          } else {
            btn.classList.add("wrong");
            playWrongSound();
            fb.textContent = "Not quite! Try another one.";
          }
        });
      });

      document.getElementById("btn-quiz-next").addEventListener("click", () => {
        quizIndex++;
        renderQuiz();
      });
    }
  }

  // --- Word Bank Renderer ---
  function renderWordBank() {
    const idx = vocabCache || buildVocabIndex();

    wbStatsRow.innerHTML = `
      <div class="wb-stat-card">
        <div class="wb-stat-num">${idx.totalUnique}</div>
        <div class="wb-stat-label">Unique Words <span class="cn-only">不重複總字數</span></div>
      </div>
      <div class="wb-stat-card">
        <div class="wb-stat-num">${idx.totalBooks}</div>
        <div class="wb-stat-label">Books <span class="cn-only">書本數</span></div>
      </div>
      <div class="wb-stat-card">
        <div class="wb-stat-num">${idx.sharedCount}</div>
        <div class="wb-stat-label">Shared (2+) <span class="cn-only">跨書重複字</span></div>
      </div>
    `;

    wbBreakdownBody.innerHTML = idx.perBook
      .map(
        (b) => `
          <tr>
            <td><strong>${b.title}</strong><div class="cn-only" style="font-size:0.82rem;color:#6C757D;">${b.titleCn}</div></td>
            <td>${b.pagesCount}</td>
            <td>${b.uniqueCount}</td>
            <td style="color:#1F9E92;font-weight:800;">+${b.newCount}</td>
            <td style="color:#6C757D;">${b.repeatCount}</td>
          </tr>
        `
      )
      .join("");

    const prevVal = wbBookSelect.value || "all";
    wbBookSelect.innerHTML =
      `<option value="all">All Books (Deduplicated)</option>` +
      idx.perBook.map((b) => `<option value="${b.id}">${b.title}</option>`).join("");
    wbBookSelect.value = idx.perBook.some((b) => b.id === prevVal) ? prevVal : "all";
    wbBookFilter = wbBookSelect.value;

    btnWbModeNew.disabled = wbBookFilter === "all";
    if (wbBookFilter === "all" && wbMode === "new") {
      wbMode = "all";
    }
    document.querySelectorAll(".wb-mode-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === wbMode);
    });

    let list = idx.entries.slice();
    if (wbBookFilter !== "all") {
      list = list.filter((e) => e.books.some((b) => b.id === wbBookFilter));
      if (wbMode === "new") {
        list = list.filter((e) => e.firstBookId === wbBookFilter);
      }
    }
    if (wbMode === "shared") {
      list = list.filter((e) => e.books.length >= 2);
    } else if (wbMode === "icons") {
      list = list.filter((e) => Boolean(e.icon));
    }

    const q = wbQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) =>
          e.word.includes(q) ||
          (e.en && e.en.toLowerCase().includes(q)) ||
          (e.cn && e.cn.includes(q))
      );
    }

    if (wbSort === "az") {
      list.sort((a, b) => a.word.localeCompare(b.word));
    } else if (wbSort === "za") {
      list.sort((a, b) => b.word.localeCompare(a.word));
    } else if (wbSort === "freq") {
      list.sort((a, b) => b.books.length - a.books.length || a.word.localeCompare(b.word));
    }

    wbResultCount.textContent = `Showing ${list.length} unique word${list.length === 1 ? "" : "s"}`;

    wbGrid.innerHTML = "";
    list.forEach((entry) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "wb-word-card";
      const iconHtml = entry.icon ? `<div class="wb-icon">${entry.icon}</div>` : "";
      const bookLabel =
        entry.books.length > 1 ? `${entry.books.length} books` : "1 book";
      card.innerHTML = `
        ${iconHtml}
        <div class="wb-word">${entry.word}</div>
        <div class="wb-ipa">${entry.ipa || ""}</div>
        <div class="wb-en">${entry.en || ""}</div>
        <div class="wb-cn cn-only">${entry.cn || ""}</div>
        <span class="wb-badge">${bookLabel}</span>
      `;
      card.addEventListener("click", () => {
        speakText(entry.word, getWordSpeakRate());
      });
      wbGrid.appendChild(card);
    });
  }

  // --- Event Listeners ---
  toggleCn.addEventListener("change", () => {
    document.body.classList.toggle("show-cn", toggleCn.checked);
  });

  if (btnFullscreen) {
    updateFullscreenButton();
    btnFullscreen.addEventListener("click", toggleFullscreen);
    document.addEventListener("fullscreenchange", updateFullscreenButton);
    document.addEventListener("webkitfullscreenchange", updateFullscreenButton);
  }

  if (btnOpenWordbank) {
    btnOpenWordbank.addEventListener("click", showWordBank);
  }

  btnBackShelf.addEventListener("click", showBookshelf);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  btnLvlBeginner.addEventListener("click", () => {
    stopAutoPlay();
    currentLevel = "beginner";
    updateLevelButtons();
    renderStoryPage();
  });

  btnLvlAdvanced.addEventListener("click", () => {
    stopAutoPlay();
    currentLevel = "advanced";
    updateLevelButtons();
    renderStoryPage();
  });

  btnSpdSlow.addEventListener("click", () => setSpeedMode(true));
  btnSpdNormal.addEventListener("click", () => setSpeedMode(false));
  if (wbSpdSlow) wbSpdSlow.addEventListener("click", () => setSpeedMode(true));
  if (wbSpdNormal) wbSpdNormal.addEventListener("click", () => setSpeedMode(false));

  btnReadPage.addEventListener("click", () => {
    stopAutoPlay();
    readCurrentPage();
  });

  btnAutoPlay.addEventListener("click", () => {
    if (isAutoPlaying) stopAutoPlay();
    else startAutoPlay();
  });

  btnPrevPage.addEventListener("click", () => {
    if (currentPage > 0) {
      stopAutoPlay();
      currentPage--;
      renderStoryPage();
    }
  });

  btnNextPage.addEventListener("click", () => {
    if (!currentBook) return;
    if (currentPage < currentBook.pages.length - 1) {
      stopAutoPlay();
      currentPage++;
      renderStoryPage();
    } else {
      showBookshelf();
    }
  });

  btnQuizListen.addEventListener("click", () => {
    quizMode = "listen";
    quizIndex = 0;
    renderQuiz();
  });

  btnQuizStory.addEventListener("click", () => {
    quizMode = "story";
    quizIndex = 0;
    renderQuiz();
  });

  wbBookSelect.addEventListener("change", () => {
    wbBookFilter = wbBookSelect.value;
    renderWordBank();
  });
  wbSortSelect.addEventListener("change", () => {
    wbSort = wbSortSelect.value;
    renderWordBank();
  });
  wbSearch.addEventListener("input", () => {
    wbQuery = wbSearch.value;
    renderWordBank();
  });
  document.querySelectorAll(".wb-mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      wbMode = btn.dataset.mode;
      renderWordBank();
    });
  });

  btnClosePopup.addEventListener("click", () => wordPopup.classList.add("hidden"));
  wordPopup.addEventListener("click", (e) => {
    if (e.target === wordPopup) wordPopup.classList.add("hidden");
  });
  btnPopupSpeak.addEventListener("click", () => {
    if (popupWord.textContent) speakText(popupWord.textContent, getWordSpeakRate());
  });

  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = () => {};
  }

  // Boot
  loadBookScripts(window.BOOK_FILES || [], renderBookshelf);
})();
