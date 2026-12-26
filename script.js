document.addEventListener("DOMContentLoaded", () => {
    // GOOGLE MAPS LINKS — only add a link when a card contains an address.
    document.querySelectorAll(".card").forEach(card => {
        const content = card.querySelector(".card-content");
        if (!content || content.querySelector(".map-link")) return;
        const addressParagraph = [...content.querySelectorAll("p")].find(p => {
            const label = p.querySelector("strong");
            return label && label.textContent.trim().toLowerCase().startsWith("address");
        });
        if (!addressParagraph) return;
        const address = addressParagraph.textContent.replace(/^\s*Address:\s*/i, "").trim();
        if (!address) return;
        const link = document.createElement("a");
        link.className = "map-link";
        link.textContent = "View on Map";
        link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        // Keep the map action at the bottom of the card for a consistent layout.
        content.append(link);
    });

    // SNAKE GAME
    const canvas = document.getElementById("game");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const scoreEl = document.getElementById("score");
    const highScoreEl = document.getElementById("high-score");
    const leaderboardList = document.getElementById("leaderboard-list");
    const startButton = document.getElementById("start-game");
    const restartButton = document.getElementById("restart-game");
    const submitButton = document.getElementById("submit-score");
    const submitMessage = document.getElementById("submit-message");
    const nameInput = document.getElementById("player-name");
    if (!ctx || !scoreEl || !highScoreEl || !leaderboardList || !startButton || !restartButton || !submitButton || !submitMessage || !nameInput) {
        console.warn("Snake game: one or more required HTML elements are missing.");
        return;
    }

    const CELL = 20;
    const COLS = Math.floor(canvas.width / CELL);
    const ROWS = Math.floor(canvas.height / CELL);
    const HIGH_SCORE_KEY = "tomaselliHighScore";
    const PLAYER_SCORES_KEY = "tomaselliPlayerScores";
    const GAME_SPEED = 110;

    const demoPlayers = [
        { name: "TekinYoucancomeherenow", score: 32, demo: true },
        { name: "HandsomeVuk", score: 27, demo: true },
        { name: "AlanGGG", score: 23, demo: true },
        { name: "KuntaiLover", score: 19, demo: true },
        { name: "AngeloProGaslighter", score: 16, demo: true },
        { name: "Strawliman", score: 14, demo: true },
        { name: "chatgp", score: 12, demo: true },
        { name: "HairInBrownie", score: 10, demo: true },
        { name: "Double P", score: 8, demo: true },
        { name: "Spounge", score: 6, demo: true }
    ];

    let snake = [];
    let direction = { x: 1, y: 0 };
    let nextDirection = { x: 1, y: 0 };
    let food = { x: 15, y: 10 };
    let score = 0;
    let highScore = readNumber(HIGH_SCORE_KEY);
    let gameOver = true;
    let gameStarted = false;
    let hasPlayed = false;
    let submitted = false;
    let gameInterval = null;

    function readNumber(key) {
        try {
            const value = Number(localStorage.getItem(key));
            return Number.isFinite(value) && value >= 0 ? value : 0;
        } catch (error) {
            return 0;
        }
    }

    function readPlayerScores() {
        try {
            const saved = JSON.parse(localStorage.getItem(PLAYER_SCORES_KEY) || "[]");
            if (!Array.isArray(saved)) return [];
            return saved.filter(player => player && typeof player.name === "string" && Number.isFinite(Number(player.score)) && Number(player.score) >= 0)
                .map(player => ({ name: player.name.slice(0, 15), score: Math.floor(Number(player.score)), demo: false, id: String(player.id || "") }));
        } catch (error) {
            console.warn("Could not read saved leaderboard scores.", error);
            return [];
        }
    }

    function savePlayerScores(scores) {
        try {
            localStorage.setItem(PLAYER_SCORES_KEY, JSON.stringify(scores.slice(-100)));
            return true;
        } catch (error) {
            console.warn("Could not save leaderboard scores.", error);
            return false;
        }
    }

    function getRankedPlayers() {
        return [...demoPlayers, ...readPlayerScores()]
            .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
            .slice(0, 10);
    }

    function displayLeaderboard() {
        leaderboardList.replaceChildren();
        const players = getRankedPlayers();
        if (!players.length) {
            const empty = document.createElement("p");
            empty.className = "leaderboard-empty";
            empty.textContent = "No scores yet. Be the first to play!";
            leaderboardList.appendChild(empty);
            return;
        }

        players.forEach((player, index) => {
            const row = document.createElement("div");
            row.className = `leaderboard-row${index === 0 ? " first-place" : ""}${index < 5 ? " reward-10" : " reward-5"}`;

            const rank = document.createElement("span");
            rank.className = "leaderboard-rank";
            rank.textContent = index === 0 ? "1st" : index === 1 ? "2nd" : index === 2 ? "3rd" : `#${index + 1}`;


            const playerInfo = document.createElement("span");
            playerInfo.className = "leaderboard-player-info";
            const name = document.createElement("strong");
            name.className = "leaderboard-player";
            name.textContent = player.name;
            const source = document.createElement("small");
            source.className = "leaderboard-source";
            source.textContent = player.demo ? "Sample player" : "Saved on this device";
            playerInfo.append(name, source);

            const points = document.createElement("strong");
            points.className = "leaderboard-score";
            points.textContent = `${player.score} pts`;

            const reward = document.createElement("span");
            reward.className = "leaderboard-prize";
            reward.textContent = index < 5 ? "10% OFF" : "5% OFF";

            row.append(rank, playerInfo, points, reward);
            leaderboardList.appendChild(row);
        });
    }

    function updateHighScore() {
        highScoreEl.textContent = String(highScore);
        try { localStorage.setItem(HIGH_SCORE_KEY, String(highScore)); }
        catch (error) { console.warn("Could not save high score.", error); }
    }

    function spawnFood() {
        const emptyCells = [];
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (!snake.some(segment => segment.x === x && segment.y === y)) emptyCells.push({ x, y });
            }
        }
        if (!emptyCells.length) { endGame(true); return; }
        food = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    }

    function resetGame() {
        const middleX = Math.floor(COLS / 2);
        const middleY = Math.floor(ROWS / 2);
        snake = [{ x: middleX, y: middleY }, { x: middleX - 1, y: middleY }, { x: middleX - 2, y: middleY }];
        direction = { x: 1, y: 0 };
        nextDirection = { x: 1, y: 0 };
        score = 0;
        submitted = false;
        gameOver = false;
        gameStarted = true;
        hasPlayed = true;
        scoreEl.textContent = "0";
        submitMessage.textContent = "";
        submitButton.disabled = true;
        nameInput.disabled = true;
        spawnFood();
        drawGame();
    }

    function changeDirection(choice) {
        if (!gameStarted || gameOver || !choice) return;
        // Compare with the queued direction, not the previous tick's direction.
        if (choice.x === -nextDirection.x && choice.y === -nextDirection.y) return;
        nextDirection = choice;
    }

    const directions = {
        ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
        w: { x: 0, y: -1 }, s: { x: 0, y: 1 }, a: { x: -1, y: 0 }, d: { x: 1, y: 0 },
        W: { x: 0, y: -1 }, S: { x: 0, y: 1 }, A: { x: -1, y: 0 }, D: { x: 1, y: 0 }
    };
    document.addEventListener("keydown", event => {
        const choice = directions[event.key];
        const target = event.target;
        const isEditable = target.isContentEditable ||
            ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
        if (!choice || isEditable) return;
        event.preventDefault();
        changeDirection(choice);
    });

    const mobileDirections = {
        up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
        left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
    };
    document.querySelectorAll(".mobile-controls [data-direction]").forEach(button => {
        button.addEventListener("click", () => changeDirection(mobileDirections[button.dataset.direction]));
    });

    function step() {
        if (gameOver || !gameStarted) return;
        direction = nextDirection;
        const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
        const hitWall = head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS;
        const eating = head.x === food.x && head.y === food.y;
        // Moving into the current tail cell is safe if the tail moves away this tick.
        const bodyToCheck = eating ? snake : snake.slice(0, -1);
        const hitSelf = bodyToCheck.some(segment => segment.x === head.x && segment.y === head.y);
        if (hitWall || hitSelf) { endGame(false); return; }
        snake.unshift(head);
        if (eating) {
            score += 1;
            scoreEl.textContent = String(score);
            if (score > highScore) { highScore = score; updateHighScore(); }
            spawnFood();
        } else {
            snake.pop();
        }
    }

    function drawGame() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#f1eee5";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = "#e3ded2";
        ctx.lineWidth = 0.5;
        for (let x = 0; x <= canvas.width; x += CELL) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
        }
        for (let y = 0; y <= canvas.height; y += CELL) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
        }
        ctx.font = "19px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("🍦", food.x * CELL + CELL / 2, food.y * CELL + CELL / 2);
        snake.forEach((segment, index) => {
            const x = segment.x * CELL + 1;
            const y = segment.y * CELL + 1;
            const size = CELL - 2;
            ctx.fillStyle = index === 0 ? "#9e2929" : "#355b45";
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, size, size, 5);
            else ctx.rect(x, y, size, size);
            ctx.fill();
        });
        if (!gameStarted || gameOver) {
            ctx.fillStyle = "rgba(40,45,41,0.78)";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "#ffffff";
            ctx.textAlign = "center";
            ctx.font = "bold 27px Arial";
            ctx.fillText(gameOver && hasPlayed ? "GAME OVER!" : "TOMASELLI SNAKE", canvas.width / 2, canvas.height / 2 - 15);
            ctx.font = "16px Arial";
            ctx.fillText(gameOver && hasPlayed ? "Submit your score or restart" : "Press Start Game to begin", canvas.width / 2, canvas.height / 2 + 25);
        }
    }

    function endGame(won) {
        if (gameOver) return;
        gameOver = true;
        gameStarted = false;
        clearInterval(gameInterval);
        gameInterval = null;
        submitButton.disabled = false;
        nameInput.disabled = false;
        submitMessage.textContent = won ? "You filled the board. Amazing work! Enter your name to save your score." : `Game over! Your score was ${score}. Enter your name to save it.`;
        drawGame();
        nameInput.focus();
    }

    function startGame() {
        clearInterval(gameInterval);
        gameInterval = null;
        resetGame();
        gameInterval = setInterval(() => { step(); drawGame(); }, GAME_SPEED);
    }

    startButton.addEventListener("click", startGame);
    restartButton.addEventListener("click", startGame);

    submitButton.addEventListener("click", () => {
        if (!hasPlayed || !gameOver || submitted) {
            submitMessage.textContent = "Finish a game before submitting your score.";
            return;
        }
        const name = nameInput.value.trim().replace(/\s+/g, " ");
        if (!name) {
            submitMessage.textContent = "Please enter a name first.";
            nameInput.focus();
            return;
        }
        const player = { name: name.slice(0, 15), score, demo: false, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
        const savedScores = readPlayerScores();
        savedScores.push(player);
        const saved = savePlayerScores(savedScores);
        submitted = true;
        submitButton.disabled = true;
        nameInput.value = "";
        displayLeaderboard();
        const position = getRankedPlayers().findIndex(entry => entry.id && entry.id === player.id) + 1;
        if (position > 0 && position <= 5) {
            submitMessage.textContent = `Great game, ${player.name}! You reached the top 5 in this browser's demo leaderboard.`;
        } else if (position > 5 && position <= 10) {
            submitMessage.textContent = `Well played, ${player.name}! You reached the top 10 in this browser's demo leaderboard.`;
        } else {
            submitMessage.textContent = `Thanks for playing, ${player.name}! Keep practising to reach the top 10.`;
        }
        if (!saved) submitMessage.textContent += " Your score could not be saved by this browser.";
        submitMessage.textContent += " No real discount is issued.";
    });

    // Initial game state
    const startX = Math.floor(COLS / 2);
    const startY = Math.floor(ROWS / 2);
    snake = [{ x: startX, y: startY }, { x: startX - 1, y: startY }, { x: startX - 2, y: startY }];
    spawnFood();
    scoreEl.textContent = "0";
    highScoreEl.textContent = String(highScore);
    submitButton.disabled = true;
    nameInput.disabled = true;
    displayLeaderboard();
    drawGame();
});
