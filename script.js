/**
 * Memory Game Logic
 * Handles game state, UI updates, and local storage persistence.
 */

// --- Sound Manager ---
class SoundManager {
    constructor() {
        this.sounds = {
            flip: new Audio('https://assets.mixkit.co/active_storage/sfx/2578/2578-preview.mp3'),
            match: new Audio('https://assets.mixkit.co/active_storage/sfx/270/270-preview.mp3'),
            win: new Audio('https://assets.mixkit.co/active_storage/sfx/1435/1435-preview.mp3'),
            click: new Audio('https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3')
        };
        this.muted = false;

        // Preload sounds
        Object.values(this.sounds).forEach(sound => sound.load());
    }

    play(name) {
        if (!this.muted && this.sounds[name]) {
            this.sounds[name].currentTime = 0;
            this.sounds[name].play().catch(e => console.log('Audio play failed:', e));
        }
    }

    toggleMute() {
        this.muted = !this.muted;
        return this.muted;
    }
}

// --- Game Class ---
class MemoryGame {
    constructor() {
        this.soundManager = new SoundManager();

        // State
        this.playerName = '';
        this.gridSize = 16; // Total cards
        this.cols = 4;
        this.theme = 'classic';
        this.cards = [];
        this.flippedCards = [];
        this.matchedPairs = 0;
        this.moves = 0;
        this.time = 0;
        this.timerInterval = null;
        this.isPaused = false;
        this.isLocked = false;

        // DOM Elements
        this.screens = {
            setup: document.getElementById('setupScreen'),
            game: document.getElementById('gameScreen')
        };
        this.grid = document.getElementById('gameGrid');
        this.modals = {
            gameOver: document.getElementById('gameOverModal')
        };

        // Bind methods
        this.init();
    }

    init() {
        // Event Listeners
        document.getElementById('startGameBtn').addEventListener('click', () => this.startGame());
        document.getElementById('playAgainBtn').addEventListener('click', () => this.resetGame());
        document.getElementById('mainMenuBtn').addEventListener('click', () => location.reload());
        document.getElementById('pauseBtn').addEventListener('click', () => this.togglePause());
        document.getElementById('muteBtn').addEventListener('click', () => this.toggleMute());

        // Theme selection
        document.querySelectorAll('input[name="theme"]').forEach(input => {
            input.addEventListener('change', (e) => this.theme = e.target.value);
        });
    }

    startGame() {
        const nameInput = document.getElementById('playerName');
        if (!nameInput.value.trim()) {
            nameInput.focus();
            nameInput.style.borderColor = '#ff4757';
            setTimeout(() => nameInput.style.borderColor = '', 2000);
            return;
        }

        this.playerName = nameInput.value;

        // Get selected difficulty (value is total cards or indicator)
        // Values: 2 (2x2), 12 (4x3), 4 (4x4), 20 (5x4), 6 (6x6), 8 (8x8)
        // Wait, the values in HTML were:
        // 2 -> 2x2 = 4 cards
        // 12 -> 4x3 = 12 cards
        // 4 -> 4x4 = 16 cards
        // 20 -> 5x4 = 20 cards
        // 6 -> 6x6 = 36 cards
        // 8 -> 8x8 = 64 cards

        const diffValue = parseInt(document.querySelector('input[name="difficulty"]:checked').value);

        if (diffValue === 2) { this.cols = 2; this.gridSize = 4; }
        else if (diffValue === 12) { this.cols = 4; this.gridSize = 12; }
        else if (diffValue === 4) { this.cols = 4; this.gridSize = 16; }
        else if (diffValue === 20) { this.cols = 5; this.gridSize = 20; }
        else if (diffValue === 6) { this.cols = 6; this.gridSize = 36; }
        else if (diffValue === 8) { this.cols = 8; this.gridSize = 64; }

        // Switch screens
        this.screens.setup.classList.remove('active');
        this.screens.game.classList.add('active');

        // Update UI
        document.getElementById('displayPlayerName').textContent = this.playerName;
        document.getElementById('avatarLetter').textContent = this.playerName.charAt(0).toUpperCase();

        this.soundManager.play('click');
        this.setupBoard();
        this.startTimer();
    }

    setupBoard() {
        this.grid.innerHTML = '';
        this.grid.style.gridTemplateColumns = `repeat(${this.cols}, 1fr)`;

        // Adjust card size for larger grids
        if (this.gridSize > 36) {
            this.grid.style.gap = '5px';
        } else {
            this.grid.style.gap = '15px';
        }

        this.cards = this.generateCards();
        this.cards.forEach(card => this.grid.appendChild(card.element));

        this.moves = 0;
        this.matchedPairs = 0;
        this.updateHUD();
    }

    generateCards() {
        const totalCards = this.gridSize;
        const pairs = totalCards / 2;

        // Expanded Icon Sets (Need at least 32 icons for 8x8 grid)
        const iconSets = {
            classic: [
                'star', 'heart', 'bolt', 'cloud', 'moon', 'sun', 'snowflake', 'fire',
                'water', 'leaf', 'ghost', 'gem', 'anchor', 'key', 'bell', 'gift',
                'crown', 'rocket', 'flask', 'globe', 'bicycle', 'plane', 'car', 'bus',
                'home', 'tree', 'camera', 'video', 'music', 'headphones', 'microphone', 'book',
                'pen', 'umbrella', 'eye', 'hand-paper'
            ],
            animals: [
                'cat', 'dog', 'fish', 'crow', 'dragon', 'hippo', 'horse', 'frog',
                'spider', 'dove', 'kiwi-bird', 'otter', 'paw', 'feather', 'bug', 'locust',
                'mosquito', 'worm', 'cat-space', 'dog-leashed', 'fish-fins', 'horse-head', 'frog-face', 'spider-web',
                'dove-alt', 'otter-alt', 'paw-alt', 'feather-alt', 'bug-alt', 'locust-alt', 'mosquito-alt', 'worm-alt'
            ]
        };

        // Fallback for animals if not enough unique icons (using classic as backup or repeating with color variation - simple approach: mix sets)
        let themeIcons = iconSets[this.theme];
        if (themeIcons.length < pairs) {
            // If theme doesn't have enough, fill with classic
            const remaining = pairs - themeIcons.length;
            const extra = iconSets['classic'].slice(0, remaining);
            themeIcons = [...themeIcons, ...extra];
        }

        let selectedIcons = themeIcons.slice(0, pairs);

        // Double the icons to create pairs
        let deck = [...selectedIcons, ...selectedIcons];

        // Shuffle
        deck.sort(() => Math.random() - 0.5);

        return deck.map((icon, index) => {
            const card = document.createElement('div');
            card.classList.add('card');

            // Adjust card size based on grid density
            if (this.gridSize === 64) {
                card.style.width = '50px';
                card.style.height = '50px';
            } else if (this.gridSize === 36) {
                card.style.width = '70px';
                card.style.height = '70px';
            } else if (this.gridSize === 4) {
                card.style.width = '120px';
                card.style.height = '120px';
            }

            card.dataset.icon = icon;
            card.dataset.index = index;

            card.innerHTML = `
                <div class="card-face card-front">
                    <i class="fas fa-question"></i>
                </div>
                <div class="card-face card-back">
                    <i class="fas fa-${icon}"></i>
                </div>
            `;

            card.addEventListener('click', () => this.flipCard(card));

            return { element: card, icon: icon, isMatched: false };
        });
    }

    flipCard(cardElement) {
        if (this.isLocked || this.isPaused) return;
        if (cardElement.classList.contains('flipped') || cardElement.classList.contains('matched')) return;

        this.soundManager.play('flip');
        cardElement.classList.add('flipped');
        this.flippedCards.push(cardElement);

        if (this.flippedCards.length === 2) {
            this.moves++;
            this.updateHUD();
            this.checkMatch();
        }
    }

    checkMatch() {
        this.isLocked = true;
        const [card1, card2] = this.flippedCards;
        const match = card1.dataset.icon === card2.dataset.icon;

        if (match) {
            this.handleMatch(card1, card2);
        } else {
            this.handleMismatch(card1, card2);
        }
    }

    handleMatch(card1, card2) {
        this.soundManager.play('match');
        setTimeout(() => {
            card1.classList.add('matched');
            card2.classList.add('matched');
            this.matchedPairs++;
            this.flippedCards = [];
            this.isLocked = false;

            if (this.matchedPairs === this.gridSize / 2) {
                this.endGame();
            }
        }, 500);
    }

    handleMismatch(card1, card2) {
        setTimeout(() => {
            card1.classList.remove('flipped');
            card2.classList.remove('flipped');
            this.flippedCards = [];
            this.isLocked = false;
        }, 1000);
    }

    startTimer() {
        this.time = 0;
        clearInterval(this.timerInterval);
        this.timerInterval = setInterval(() => {
            if (!this.isPaused) {
                this.time++;
                this.updateHUD();
            }
        }, 1000);
    }

    togglePause() {
        this.isPaused = !this.isPaused;
        const btn = document.getElementById('pauseBtn');
        btn.innerHTML = this.isPaused ? '<i class="fas fa-play"></i>' : '<i class="fas fa-pause"></i>';
        this.grid.style.opacity = this.isPaused ? '0.3' : '1';
    }

    toggleMute() {
        const isMuted = this.soundManager.toggleMute();
        const btn = document.getElementById('muteBtn');
        btn.innerHTML = isMuted ? '<i class="fas fa-volume-mute"></i>' : '<i class="fas fa-volume-up"></i>';
    }

    updateHUD() {
        document.getElementById('timer').textContent = this.formatTime(this.time);
        document.getElementById('moves').textContent = this.moves;

        // Calculate dynamic score
        const baseScore = 1000 * (this.gridSize / 2);
        const timePenalty = this.time * 2;
        const movePenalty = this.moves * 10;
        const currentScore = Math.max(0, baseScore - timePenalty - movePenalty);
        document.getElementById('score').textContent = currentScore;
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    endGame() {
        clearInterval(this.timerInterval);
        this.soundManager.play('win');

        const finalScore = parseInt(document.getElementById('score').textContent);

        // Update Modal
        document.getElementById('finalScore').textContent = finalScore;
        document.getElementById('finalTime').textContent = this.formatTime(this.time);
        document.getElementById('finalMoves').textContent = this.moves;

        setTimeout(() => {
            this.modals.gameOver.classList.add('active');
        }, 500);
    }

    resetGame() {
        this.modals.gameOver.classList.remove('active');
        this.setupBoard();
        this.startTimer();
    }
}

// Initialize Game
window.addEventListener('DOMContentLoaded', () => {
    new MemoryGame();
});
