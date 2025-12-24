// --- CONFIGURATION & SETUP ---
const boardElement = document.getElementById('game-board');
const scoreElement = document.getElementById('score-value');
const configElement = document.getElementById('game-config');

// FIX: Read the data attribute and parse it to a Boolean
// If configElement is missing (for safety), default to false
const IS_LOGGED_IN = configElement ? JSON.parse(configElement.dataset.loggedIn) : false;

let board = [];
let score = 0;
const size = 4;

// --- CORE GAME LOGIC ---

function initGame() {
    // Create empty 4x4 matrix
    board = Array(size).fill().map(() => Array(size).fill(0));
    score = 0;
    updateScore();
    addNewTile();
    addNewTile();
    renderBoard();
}

function addNewTile() {
    let emptyTiles = [];
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (board[r][c] === 0) emptyTiles.push({ r, c });
        }
    }
    if (emptyTiles.length > 0) {
        let { r, c } = emptyTiles[Math.floor(Math.random() * emptyTiles.length)];
        // 90% chance of 2, 10% chance of 4
        board[r][c] = Math.random() < 0.9 ? 2 : 4;
    }
}

function renderBoard() {
    boardElement.innerHTML = '';
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            let tile = document.createElement('div');
            tile.classList.add('tile');
            let value = board[r][c];
            if (value > 0) {
                tile.innerText = value;
                tile.classList.add(`tile-${value}`);
            }
            boardElement.appendChild(tile);
        }
    }
}

function updateScore() {
    if(scoreElement) {
        scoreElement.innerText = score;
    }
}

// --- MOVEMENT LOGIC ---

function slide(row) {
    let arr = row.filter(val => val); // Remove zeros
    let missing = size - arr.length;
    let zeros = Array(missing).fill(0);
    return arr.concat(zeros); // [2, 2, 0, 0]
}

function combine(row) {
    for (let i = 0; i < size - 1; i++) {
        if (row[i] !== 0 && row[i] === row[i + 1]) {
            row[i] *= 2;
            row[i + 1] = 0;
            score += row[i];
        }
    }
    return row;
}

function moveRight() {
    let moved = false;
    for (let r = 0; r < size; r++) {
        let original = [...board[r]];
        let reversed = board[r].reverse();
        let slid = slide(reversed);
        let combined = combine(slid);
        let final = slide(combined).reverse();
        board[r] = final;
        if (JSON.stringify(original) !== JSON.stringify(board[r])) moved = true;
    }
    return moved;
}

function moveLeft() {
    let moved = false;
    for (let r = 0; r < size; r++) {
        let original = [...board[r]];
        let slid = slide(board[r]);
        let combined = combine(slid);
        let final = slide(combined);
        board[r] = final;
        if (JSON.stringify(original) !== JSON.stringify(board[r])) moved = true;
    }
    return moved;
}

function transpose(matrix) {
    return matrix[0].map((col, i) => matrix.map(row => row[i]));
}

function moveDown() {
    let moved = false;
    let transposed = transpose(board);
    for (let r = 0; r < size; r++) {
        let original = [...transposed[r]];
        let reversed = transposed[r].reverse();
        let slid = slide(reversed);
        let combined = combine(slid);
        let final = slide(combined).reverse();
        transposed[r] = final;
        if (JSON.stringify(original) !== JSON.stringify(transposed[r])) moved = true;
    }
    board = transpose(transposed);
    return moved;
}

function moveUp() {
    let moved = false;
    let transposed = transpose(board);
    for (let r = 0; r < size; r++) {
        let original = [...transposed[r]];
        let slid = slide(transposed[r]);
        let combined = combine(slid);
        let final = slide(combined);
        transposed[r] = final;
        if (JSON.stringify(original) !== JSON.stringify(transposed[r])) moved = true;
    }
    board = transpose(transposed);
    return moved;
}

// --- GAME OVER & SAVING ---

function checkGameOver() {
    for(let r=0; r<size; r++){
        for(let c=0; c<size; c++){
            if(board[r][c] == 0) return false;
            if(c < size-1 && board[r][c] == board[r][c+1]) return false;
            if(r < size-1 && board[r][c] == board[r+1][c]) return false;
        }
    }
    return true;
}

async function saveScoreToDB() {
    if (IS_LOGGED_IN) {
        try {
            console.log("Saving score:", score);
            const response = await fetch('/api/save_score', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ score: score })
            });
            const data = await response.json();
            console.log("Server response:", data);
        } catch (error) {
            console.error("Error saving score:", error);
        }
    } else {
        console.log("User not logged in, score not saved.");
    }
}

function restartGame() {
    // Save previous game score if valid
    if (score > 0) {
        saveScoreToDB();
    }
    initGame();
}

// --- EVENT LISTENERS ---

document.addEventListener('keyup', (e) => {
    let moved = false;
    if (e.key === 'ArrowLeft') moved = moveLeft();
    else if (e.key === 'ArrowRight') moved = moveRight();
    else if (e.key === 'ArrowUp') moved = moveUp();
    else if (e.key === 'ArrowDown') moved = moveDown();

    if (moved) {
        updateScore();
        addNewTile();
        renderBoard();
        if (checkGameOver()) {
            // Small delay to let the UI update before alert
            setTimeout(() => {
                alert(`Game Over! Final Score: ${score}`);
                saveScoreToDB();
            }, 100);
        }
    }
});

// --- TOUCH / SWIPE SUPPORT ---

let touchStartX = 0;
let touchStartY = 0;

// 1. Listen for the start of a touch
document.addEventListener('touchstart', function(event) {
    // We only care about the first finger touching
    touchStartX = event.changedTouches[0].screenX;
    touchStartY = event.changedTouches[0].screenY;
}, {passive: false});

// 2. Listen for the end of a touch
document.addEventListener('touchend', function(event) {
    let touchEndX = event.changedTouches[0].screenX;
    let touchEndY = event.changedTouches[0].screenY;
    
    handleSwipe(touchStartX, touchStartY, touchEndX, touchEndY);
}, {passive: false});

// 3. Calculate direction
function handleSwipe(startX, startY, endX, endY) {
    let deltaX = endX - startX;
    let deltaY = endY - startY;
    
    // We check absolute values to see if the swipe was mostly horizontal or vertical
    let absX = Math.abs(deltaX);
    let absY = Math.abs(deltaY);
    
    let moved = false;
    
    // Minimum swipe distance (pixels) to count as a move
    // This prevents accidental taps from moving tiles
    const SWIPE_THRESHOLD = 30; 

    if (Math.max(absX, absY) > SWIPE_THRESHOLD) {
        if (absX > absY) {
            // Horizontal Move
            if (deltaX > 0) moved = moveRight();
            else moved = moveLeft();
        } else {
            // Vertical Move
            if (deltaY > 0) moved = moveDown();
            else moved = moveUp();
        }
    }

    if (moved) {
        updateScore();
        addNewTile();
        renderBoard();
        if (checkGameOver()) {
            setTimeout(() => {
                alert(`Game Over! Final Score: ${score}`);
                saveScoreToDB();
            }, 100);
        }
    }
}

// Start the game immediately
initGame();