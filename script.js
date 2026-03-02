const MAX_PLAYS   = 5;
const MAX_GUESSES = 5;

let currentWord        = '';
let currentDescription = '';
let currentCategory    = '';
let currentGuess       = 0;
let wordLength         = 0;
let gameOver           = false;
let letterStatus       = {};

// --- Screens ---
const screens = {
    category: document.getElementById('category-screen'),
    loading:  document.getElementById('loading-screen'),
    game:     document.getElementById('game-screen'),
    result:   document.getElementById('result-screen'),
};

function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.add('hidden'));
    screens[name].classList.remove('hidden');
}

// --- Plays Tracking (localStorage) ---
function getPlaysData() {
    const today = new Date().toDateString();
    const raw   = JSON.parse(localStorage.getItem('wordspy') || '{}');
    if (raw.date !== today) return { date: today, count: 0 };
    return raw;
}

function savePlaysData(d) {
    localStorage.setItem('wordspy', JSON.stringify(d));
}

function getPlaysRemaining() {
    return MAX_PLAYS - getPlaysData().count;
}

function incrementPlays() {
    const d = getPlaysData();
    d.count += 1;
    savePlaysData(d);
}

// --- Category Screen ---
function initCategoryScreen() {
    const remaining = getPlaysRemaining();
    document.getElementById('plays-count').textContent = remaining;

    document.querySelectorAll('.cat-btn').forEach(btn => {
        // Remove old listeners by cloning
        const fresh = btn.cloneNode(true);
        btn.replaceWith(fresh);

        fresh.disabled = remaining <= 0;

        fresh.addEventListener('click', () => {
            if (getPlaysRemaining() > 0) startGame(fresh.dataset.cat);
        });
    });

    showScreen('category');
}

// --- Fetch Word from API ---
async function fetchWord(category) {
    const res  = await fetch(`/api/word?category=${encodeURIComponent(category)}`);
    if (!res.ok) throw new Error('API error');
    return res.json(); // { word, description }
}

// --- Start Game ---
async function startGame(category) {
    currentCategory = category;
    showScreen('loading');

    try {
        const data = await fetchWord(category);

        currentWord        = data.word.toUpperCase().replace(/[^A-Z]/g, '');
        currentDescription = data.description;
        wordLength         = currentWord.length;
        currentGuess       = 0;
        gameOver           = false;
        letterStatus       = {};

        incrementPlays();

        buildGameScreen();
        showScreen('game');
    } catch (err) {
        showToast('Failed to load word. Try again!');
        showScreen('category');
    }
}

// --- Build Game Screen ---
function buildGameScreen() {
    document.getElementById('current-category').textContent  = currentCategory;
    document.getElementById('game-plays-count').textContent  = getPlaysRemaining();
    document.getElementById('description-text').textContent  = currentDescription;
    document.getElementById('guesses-used').textContent      = '0';

    buildGrid();
    buildKeyboard();

    const input = document.getElementById('guess-input');
    input.value     = '';
    input.maxLength = wordLength;
    input.focus();

    // Fresh listeners
    const btn = document.getElementById('submit-btn');
    btn.onclick = submitGuess;

    input.onkeydown = (e) => { if (e.key === 'Enter') submitGuess(); };
}

// --- Build Grid ---
function buildGrid() {
    const container = document.getElementById('grid-container');
    container.innerHTML = '';

    // Shrink cells for long words
    const size = wordLength >= 9 ? 38 : wordLength >= 7 ? 45 : 52;
    const fontSize = wordLength >= 9 ? '0.9rem' : '1.2rem';

    for (let r = 0; r < MAX_GUESSES; r++) {
        const row = document.createElement('div');
        row.className = 'grid-row';
        row.id = `row-${r}`;

        for (let c = 0; c < wordLength; c++) {
            const cell = document.createElement('div');
            cell.className = 'grid-cell';
            cell.id = `cell-${r}-${c}`;
            cell.style.width    = `${size}px`;
            cell.style.height   = `${size}px`;
            cell.style.fontSize = fontSize;
            row.appendChild(cell);
        }
        container.appendChild(row);
    }
}

// --- Build Keyboard ---
function buildKeyboard() {
    const keyboard = document.getElementById('keyboard');
    keyboard.innerHTML = '';

    const rows = [
        ['Q','W','E','R','T','Y','U','I','O','P'],
        ['A','S','D','F','G','H','J','K','L'],
        ['ENTER','Z','X','C','V','B','N','M','⌫'],
    ];

    rows.forEach(row => {
        const rowEl = document.createElement('div');
        rowEl.className = 'keyboard-row';

        row.forEach(key => {
            const btn = document.createElement('button');
            btn.className   = 'key' + (key.length > 1 ? ' wide' : '');
            btn.textContent = key;
            btn.id          = `key-${key}`;
            btn.addEventListener('click', () => handleKeyboardPress(key));
            rowEl.appendChild(btn);
        });

        keyboard.appendChild(rowEl);
    });
}

function handleKeyboardPress(key) {
    const input = document.getElementById('guess-input');
    if (key === 'ENTER') {
        submitGuess();
    } else if (key === '⌫') {
        input.value = input.value.slice(0, -1);
    } else {
        if (input.value.length < wordLength) input.value += key;
    }
    input.focus();
}

// --- Submit Guess ---
function submitGuess() {
    if (gameOver) return;

    const input = document.getElementById('guess-input');
    const guess = input.value.toUpperCase().replace(/[^A-Z]/g, '');

    if (guess.length !== wordLength) {
        showToast(`Word must be ${wordLength} letters!`);
        return;
    }

    const result = evaluateGuess(guess);
    revealRow(guess, result);

    currentGuess++;
    document.getElementById('guesses-used').textContent = currentGuess;
    input.value = '';
    input.focus();

    const won = result.every(r => r === 'correct');

    if (won) {
        gameOver = true;
        setTimeout(() => showResult(true), wordLength * 120 + 300);
    } else if (currentGuess >= MAX_GUESSES) {
        gameOver = true;
        setTimeout(() => showResult(false), wordLength * 120 + 300);
    }
}

// --- Evaluate Guess ---
function evaluateGuess(guess) {
    const result    = new Array(wordLength).fill('absent');
    const wordArr   = currentWord.split('');
    const guessArr  = guess.split('');
    const remaining = {};

    // Count available letters
    wordArr.forEach(l => remaining[l] = (remaining[l] || 0) + 1);

    // Pass 1: correct positions
    for (let i = 0; i < wordLength; i++) {
        if (guessArr[i] === wordArr[i]) {
            result[i] = 'correct';
            remaining[guessArr[i]]--;
        }
    }

    // Pass 2: present (wrong position)
    for (let i = 0; i < wordLength; i++) {
        if (result[i] === 'correct') continue;
        if ((remaining[guessArr[i]] || 0) > 0) {
            result[i] = 'present';
            remaining[guessArr[i]]--;
        }
    }

    return result;
}

// --- Reveal Row With Flip Animation ---
function revealRow(guess, result) {
    const delay = 120;

    for (let i = 0; i < wordLength; i++) {
        const cell = document.getElementById(`cell-${currentGuess}-${i}`);

        setTimeout(() => {
            cell.textContent = guess[i];
            cell.classList.add('flip');

            setTimeout(() => {
                cell.classList.add(result[i]);
            }, 200); // apply color mid-flip

            // Update keyboard after last cell
            if (i === wordLength - 1) {
                setTimeout(() => updateKeyboard(guess, result), 250);
            }
        }, i * delay);
    }
}

// --- Update Keyboard Colors ---
function updateKeyboard(guess, result) {
    const priority = { correct: 3, present: 2, absent: 1 };

    for (let i = 0; i < wordLength; i++) {
        const letter = guess[i];
        const status = result[i];

        if (!letterStatus[letter] || priority[status] > priority[letterStatus[letter]]) {
            letterStatus[letter] = status;
        }
    }

    Object.entries(letterStatus).forEach(([letter, status]) => {
        const key = document.getElementById(`key-${letter}`);
        if (key) key.className = `key ${status}`;
    });
}

// --- Show Result Screen ---
function showResult(won) {
    document.getElementById('result-emoji').textContent = won ? '🎉' : '😞';
    document.getElementById('result-title').textContent = won
        ? `Got it in ${currentGuess}!`
        : 'Better luck next time!';
    document.getElementById('result-word').textContent = `The word was: ${currentWord}`;

    document.getElementById('result-card').innerHTML = buildResultEmojis();

    const remaining   = getPlaysRemaining();
    const playAgainBtn = document.getElementById('play-again-btn');
    const noPlaysMsg   = document.getElementById('no-plays-msg');

    if (remaining > 0) {
        playAgainBtn.classList.remove('hidden');
        noPlaysMsg.classList.add('hidden');
        playAgainBtn.onclick = initCategoryScreen;
    } else {
        playAgainBtn.classList.add('hidden');
        noPlaysMsg.classList.remove('hidden');
    }

    document.getElementById('share-btn').onclick = shareResult;

    showScreen('result');
}

// --- Build Emoji Grid ---
function buildResultEmojis() {
    let html = '';
    for (let r = 0; r < currentGuess; r++) {
        for (let c = 0; c < wordLength; c++) {
            const cell = document.getElementById(`cell-${r}-${c}`);
            if      (cell.classList.contains('correct')) html += '🟩';
            else if (cell.classList.contains('present')) html += '🟨';
            else                                          html += '⬛';
        }
        html += '<br>';
    }
    return html;
}

// --- Share ---
function shareResult() {
    let text = `🔍 WordSpy — ${currentCategory}\n`;
    const won = currentGuess <= MAX_GUESSES &&
        document.getElementById(`cell-${currentGuess - 1}-0`).classList.contains('correct') &&
        document.getElementById(`cell-${currentGuess - 1}-${wordLength - 1}`).classList.contains('correct');

    text += won ? `Solved in ${currentGuess}/5 guesses\n\n` : `X/5\n\n`;

    for (let r = 0; r < currentGuess; r++) {
        for (let c = 0; c < wordLength; c++) {
            const cell = document.getElementById(`cell-${r}-${c}`);
            if      (cell.classList.contains('correct')) text += '🟩';
            else if (cell.classList.contains('present')) text += '🟨';
            else                                          text += '⬛';
        }
        text += '\n';
    }
    text += '\nPlay at wordspy.io';

    if (navigator.share) {
        navigator.share({ text });
    } else {
        navigator.clipboard.writeText(text);
        showToast('Copied to clipboard! ✅');
    }
}

// --- Toast ---
function showToast(message) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const toast = document.createElement('div');
    toast.className   = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2400);
}

// --- Boot ---
initCategoryScreen();