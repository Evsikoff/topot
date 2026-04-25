document.addEventListener('DOMContentLoaded', () => {
    const TARGET_WORD = "ТОПОТ";
    const BOARD_SIZE = 5;
    const CELL_SIZE = 80; // 400px / 5 = 80px per cell
    const OFFSET = CELL_SIZE / 2;

    // Grid layout:
    // Row 0: T(0,0) - O(0,1) - P(0,2) - O(0,3) - T(0,4)
    // Row 1: O(1,0) - O(1,1) - empty  - O(1,3) - O(1,4)
    // Row 2: P(2,0) - empty  - P(2,2) - empty  - P(2,4)
    // Row 3: O(3,0) - O(3,1) - empty  - O(3,3) - O(3,4)
    // Row 4: T(4,0) - O(4,1) - P(4,2) - O(4,3) - T(4,4)

    const gridDefinition = [
        ['Т', 'О', 'П', 'О', 'Т'],
        ['О', 'О', null, 'О', 'О'],
        ['П', null, 'П', null, 'П'],
        ['О', 'О', null, 'О', 'О'],
        ['Т', 'О', 'П', 'О', 'Т']
    ];

    const nodes = [];
    const edges = [];
    let score = 0;

    let currentSelection = []; // Array of node objects
    let isDragging = false;

    // Fixed colors for words
    const colors = ['#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#46f0f0', '#f032e6', '#bcf60c', '#fabebe', '#008080', '#e6beff', '#9a6324', '#fffac8', '#800000', '#aaffc3', '#808000', '#ffd8b1', '#000075', '#808080', '#ffffff', '#000000'];
    let colorIndex = 0;

    const nodesContainer = document.getElementById('nodes-container');
    const linesContainer = document.getElementById('lines-container');
    const scoreEl = document.getElementById('score');
    const cancelBtn = document.getElementById('cancel-btn');
    const resetBtn = document.getElementById('reset-btn');
    const gameBoard = document.getElementById('game-board');

    // Setup nodes
    for (let row = 0; row < BOARD_SIZE; row++) {
        for (let col = 0; col < BOARD_SIZE; col++) {
            const letter = gridDefinition[row][col];
            if (letter) {
                const x = col * CELL_SIZE + OFFSET;
                const y = row * CELL_SIZE + OFFSET;

                const nodeEl = document.createElement('div');
                nodeEl.classList.add('node');
                nodeEl.textContent = letter;
                nodeEl.style.left = `${x}px`;
                nodeEl.style.top = `${y}px`;

                const node = {
                    id: `node-${row}-${col}`,
                    row,
                    col,
                    x,
                    y,
                    letter,
                    element: nodeEl,
                    blocked: false
                };

                nodes.push(node);
                nodesContainer.appendChild(nodeEl);

                // Event listeners for node interaction
                nodeEl.addEventListener('mousedown', (e) => handleNodeStart(node, e));
                nodeEl.addEventListener('mouseenter', () => handleNodeEnter(node));
                nodeEl.addEventListener('touchstart', (e) => {
                    e.preventDefault(); // Prevent scrolling
                    handleNodeStart(node, e);
                });
            }
        }
    }

    // Connect valid neighboring edges (horizontal, vertical, diagonal)
    function isValidEdge(nodeA, nodeB) {
        const r1 = nodeA.row, c1 = nodeA.col;
        const r2 = nodeB.row, c2 = nodeB.col;

        // Outer border horizontal
        if (r1 === r2 && (r1 === 0 || r1 === 4) && Math.abs(c1 - c2) === 1) return true;
        // Outer border vertical
        if (c1 === c2 && (c1 === 0 || c1 === 4) && Math.abs(r1 - r2) === 1) return true;

        // Inner diagonals
        // They all pass through the inner O's at (1,1), (1,3), (3,1), (3,3)
        // A diagonal edge exists iff one node is an inner O and the other is a corner of its 2x2 surrounding.
        const isInnerO = (r, c) => (r === 1 || r === 3) && (c === 1 || c === 3);

        if (isInnerO(r1, c1) && Math.abs(r1 - r2) === 1 && Math.abs(c1 - c2) === 1) return true;
        if (isInnerO(r2, c2) && Math.abs(r1 - r2) === 1 && Math.abs(c1 - c2) === 1) return true;

        return false;
    }

    // Draw static background lines
    for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
            if (isValidEdge(nodes[i], nodes[j])) {
                edges.push({ a: nodes[i], b: nodes[j] });
            }
        }
    }

    function renderLines() {
        linesContainer.innerHTML = '';

        // Draw static lines
        edges.forEach(edge => {
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', edge.a.x);
            line.setAttribute('y1', edge.a.y);
            line.setAttribute('x2', edge.b.x);
            line.setAttribute('y2', edge.b.y);
            // Default static line color
            line.setAttribute('stroke', '#ccc');
            line.setAttribute('stroke-width', '2');
            linesContainer.appendChild(line);
        });

        // Draw blocked lines (completed words)
        // This requires storing completed connections, we'll do this in nodes or a separate array.
        // Instead of redrawing everything, we might want to just append completed lines.
    }

    renderLines(); // Initial static lines render

    let activeLines = []; // Lines for the currently formed word
    let completedWordLines = []; // Store lines of completed words

    function redrawDynamicLines() {
        // Keep static lines, but redraw active and completed lines
        // For simplicity, we just clear and rebuild the SVG
        linesContainer.innerHTML = '';

        // 1. Draw static background
        edges.forEach(edge => {
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', edge.a.x);
            line.setAttribute('y1', edge.a.y);
            line.setAttribute('x2', edge.b.x);
            line.setAttribute('y2', edge.b.y);
            line.setAttribute('stroke', '#ccc');
            line.setAttribute('stroke-width', '2');
            linesContainer.appendChild(line);
        });

        // 2. Draw completed word lines
        completedWordLines.forEach(lineInfo => {
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', lineInfo.n1.x);
            line.setAttribute('y1', lineInfo.n1.y);
            line.setAttribute('x2', lineInfo.n2.x);
            line.setAttribute('y2', lineInfo.n2.y);
            line.setAttribute('stroke', lineInfo.color);
            line.setAttribute('stroke-width', '6');
            linesContainer.appendChild(line);
        });

        // 3. Draw active selection lines
        for (let i = 0; i < currentSelection.length - 1; i++) {
            const n1 = currentSelection[i];
            const n2 = currentSelection[i+1];
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', n1.x);
            line.setAttribute('y1', n1.y);
            line.setAttribute('x2', n2.x);
            line.setAttribute('y2', n2.y);
            line.setAttribute('class', 'active-line');
            linesContainer.appendChild(line);
        }
    }

    // Interaction Handlers
    function handleNodeStart(node, event) {
        if (node.blocked) return;

        // If clicking on an already selected node, we might want to truncate the selection
        const index = currentSelection.indexOf(node);
        if (index !== -1) {
            // Clicked a node already in selection - truncate selection to this node
            currentSelection = currentSelection.slice(0, index + 1);
            updateVisuals();
            isDragging = true;
            return;
        }

        // Must connect to previous node if selection exists
        if (currentSelection.length > 0) {
            const lastNode = currentSelection[currentSelection.length - 1];
            if (!isValidEdge(lastNode, node)) return; // Invalid connection

            // Check next letter validity
            const expectedLetter = TARGET_WORD[currentSelection.length];
            if (node.letter !== expectedLetter) return;
        } else {
            // First letter must be 'Т'
            if (node.letter !== TARGET_WORD[0]) return;
        }

        currentSelection.push(node);
        node.element.classList.add('selected');
        isDragging = true;
        updateVisuals();
        checkWordCompletion();
    }

    function handleNodeEnter(node) {
        if (!isDragging) return;
        if (node.blocked) return;

        // Prevent selecting the same node twice in the current word
        if (currentSelection.includes(node)) return;

        const lastNode = currentSelection[currentSelection.length - 1];
        if (!isValidEdge(lastNode, node)) return;

        const expectedLetter = TARGET_WORD[currentSelection.length];
        if (node.letter !== expectedLetter) return;

        currentSelection.push(node);
        node.element.classList.add('selected');
        updateVisuals();
        checkWordCompletion();
    }

    gameBoard.addEventListener('mouseup', () => {
        isDragging = false;
    });

    gameBoard.addEventListener('mouseleave', () => {
        isDragging = false;
    });

    // Global touchmove for swiping
    gameBoard.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        e.preventDefault();

        const touch = e.touches[0];
        const element = document.elementFromPoint(touch.clientX, touch.clientY);

        if (element && element.classList.contains('node')) {
            // Find node object
            const node = nodes.find(n => n.element === element);
            if (node) {
                handleNodeEnter(node);
            }
        }
    }, { passive: false });

    gameBoard.addEventListener('touchend', () => {
        isDragging = false;
    });

    function updateVisuals() {
        // Reset selected classes
        nodes.forEach(n => {
            if (!n.blocked) {
                n.element.classList.remove('selected');
            }
        });

        // Add selected class to current selection
        currentSelection.forEach(n => {
            n.element.classList.add('selected');
        });

        redrawDynamicLines();
    }

    function checkWordCompletion() {
        if (currentSelection.length === TARGET_WORD.length) {
            // Word completed!
            score++;
            scoreEl.textContent = score;

            const color = colors[colorIndex % colors.length];
            colorIndex++;

            // Block nodes and save lines
            for (let i = 0; i < currentSelection.length; i++) {
                const node = currentSelection[i];
                node.blocked = true;
                node.element.classList.remove('selected');
                node.element.classList.add('blocked');
                node.element.style.borderColor = color;
                node.element.style.color = color;

                if (i < currentSelection.length - 1) {
                    completedWordLines.push({
                        n1: currentSelection[i],
                        n2: currentSelection[i+1],
                        color: color
                    });
                }
            }

            // Reset selection
            currentSelection = [];
            isDragging = false;
            updateVisuals();
        }
    }

    cancelBtn.addEventListener('click', () => {
        currentSelection = [];
        isDragging = false;
        updateVisuals();
    });

    resetBtn.addEventListener('click', () => {
        currentSelection = [];
        completedWordLines = [];
        score = 0;
        colorIndex = 0;
        scoreEl.textContent = score;
        isDragging = false;

        nodes.forEach(n => {
            n.blocked = false;
            n.element.classList.remove('selected', 'blocked');
            n.element.style.borderColor = '';
            n.element.style.color = '';
        });

        updateVisuals();
    });
});
