import './style.css';

type Tool = 'sand' | 'water' | 'wall' | 'erase';

const GRID_WIDTH = 120;
const GRID_HEIGHT = 80;
const CELL_SIZE = 6;
const GRID_LENGTH = GRID_WIDTH * GRID_HEIGHT;

const EMPTY = 0;
const SAND = 1;
const WATER = 2;
const WALL = 3;

const TOOL_LABELS: Record<Tool, string> = {
  sand: 'Sand',
  water: 'Water',
  wall: 'Wall',
  erase: 'Eraser',
};

const TOOL_TO_CELL: Record<Exclude<Tool, 'erase'>, number> = {
  sand: SAND,
  water: WATER,
  wall: WALL,
};

const CELL_COLORS: Record<number, string> = {
  [EMPTY]: '#0e1724',
  [SAND]: '#f7c948',
  [WATER]: '#4db6ff',
  [WALL]: '#8894a8',
};

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

const els = {
  canvas: $('simCanvas') as HTMLCanvasElement,
  sandCount: $('sandCount'),
  waterCount: $('waterCount'),
  wallCount: $('wallCount'),
  brushValue: $('brushValue'),
  brushSize: $('brushSize') as HTMLInputElement,
  pauseBtn: $('pauseBtn') as HTMLButtonElement,
  stepBtn: $('stepBtn') as HTMLButtonElement,
  clearBtn: $('clearBtn') as HTMLButtonElement,
  statusText: $('statusText'),
};

const ctx = getContext(els.canvas);
const grid = new Uint8Array(GRID_LENGTH);
const toolButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tool'));

let currentTool: Tool = 'sand';
let brushSize = Number(els.brushSize.value) || 4;
let running = true;
let pointerActive = false;
let activePointerId: number | null = null;

function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas not supported');
  context.imageSmoothingEnabled = false;
  return context;
}

function idx(x: number, y: number): number {
  return y * GRID_WIDTH + x;
}

function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < GRID_WIDTH && y < GRID_HEIGHT;
}

function cellAt(x: number, y: number): number {
  return grid[idx(x, y)];
}

function setCell(x: number, y: number, value: number): void {
  if (!inBounds(x, y)) return;
  grid[idx(x, y)] = value;
}

function setTool(tool: Tool): void {
  currentTool = tool;
  for (const button of toolButtons) {
    button.classList.toggle('active', button.dataset.tool === tool);
  }
  updateUi();
}

function updateUi(): void {
  els.brushValue.textContent = String(brushSize);
  els.pauseBtn.textContent = running ? 'Pause' : 'Resume';
  els.statusText.textContent = `${running ? 'Running' : 'Paused'} • ${TOOL_LABELS[currentTool]} • Brush ${brushSize}`;
}

function clearGrid(): void {
  grid.fill(EMPTY);
  render();
  updateUi();
}

function paintAtGrid(cx: number, cy: number): void {
  const radius = Math.max(0, Math.floor(brushSize / 2));
  const material = currentTool === 'erase' ? EMPTY : TOOL_TO_CELL[currentTool];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      setCell(cx + dx, cy + dy, material);
    }
  }
  render();
}

function canvasToGrid(event: PointerEvent): { x: number; y: number } {
  const rect = els.canvas.getBoundingClientRect();
  const scaleX = els.canvas.width / rect.width;
  const scaleY = els.canvas.height / rect.height;
  const x = Math.floor(((event.clientX - rect.left) * scaleX) / CELL_SIZE);
  const y = Math.floor(((event.clientY - rect.top) * scaleY) / CELL_SIZE);
  return { x, y };
}

function moveCell(fromX: number, fromY: number, toX: number, toY: number, moved: Uint8Array, allowSandThroughWater = false): boolean {
  if (!inBounds(toX, toY)) return false;
  const fromIndex = idx(fromX, fromY);
  const toIndex = idx(toX, toY);
  if (moved[toIndex] || moved[fromIndex]) return false;

  const fromCell = grid[fromIndex];
  const toCell = grid[toIndex];

  if (allowSandThroughWater && fromCell === SAND && toCell === WATER) {
    grid[toIndex] = SAND;
    grid[fromIndex] = WATER;
    moved[toIndex] = 1;
    moved[fromIndex] = 1;
    return true;
  }

  if (toCell !== EMPTY) return false;

  grid[toIndex] = fromCell;
  grid[fromIndex] = EMPTY;
  moved[toIndex] = 1;
  moved[fromIndex] = 1;
  return true;
}

function updateSand(x: number, y: number, moved: Uint8Array): void {
  if (moveCell(x, y, x, y + 1, moved, true)) return;

  const directions = Math.random() < 0.5 ? [-1, 1] : [1, -1];
  for (const dir of directions) {
    if (moveCell(x, y, x + dir, y + 1, moved, true)) return;
  }
}

function updateWater(x: number, y: number, moved: Uint8Array): void {
  if (moveCell(x, y, x, y + 1, moved)) return;

  const directions = Math.random() < 0.5 ? [-1, 1] : [1, -1];
  for (const dir of directions) {
    if (moveCell(x, y, x + dir, y + 1, moved)) return;
  }
  for (const dir of directions) {
    if (moveCell(x, y, x + dir, y, moved)) return;
  }
}

function stepSimulation(): void {
  const moved = new Uint8Array(GRID_LENGTH);

  for (let y = GRID_HEIGHT - 1; y >= 0; y--) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      const index = idx(x, y);
      if (moved[index]) continue;

      const cell = grid[index];
      if (cell === SAND) {
        updateSand(x, y, moved);
      } else if (cell === WATER) {
        updateWater(x, y, moved);
      }
    }
  }
}

function render(): void {
  ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
  ctx.fillStyle = '#0e1724';
  ctx.fillRect(0, 0, els.canvas.width, els.canvas.height);

  let sandCount = 0;
  let waterCount = 0;
  let wallCount = 0;

  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      const cell = cellAt(x, y);
      if (cell === EMPTY) continue;

      if (cell === SAND) sandCount += 1;
      if (cell === WATER) waterCount += 1;
      if (cell === WALL) wallCount += 1;

      ctx.fillStyle = CELL_COLORS[cell];
      ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);

      if (cell === SAND) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, 1);
      }
    }
  }

  els.sandCount.textContent = String(sandCount);
  els.waterCount.textContent = String(waterCount);
  els.wallCount.textContent = String(wallCount);
}

function tick(): void {
  if (running) stepSimulation();
  render();
  updateUi();
  requestAnimationFrame(tick);
}

els.brushSize.addEventListener('input', () => {
  brushSize = Number(els.brushSize.value) || 1;
  updateUi();
});

els.pauseBtn.addEventListener('click', () => {
  running = !running;
  updateUi();
});

els.stepBtn.addEventListener('click', () => {
  stepSimulation();
  render();
  updateUi();
});

els.clearBtn.addEventListener('click', clearGrid);

toolButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const tool = button.dataset.tool as Tool | undefined;
    if (!tool) return;
    setTool(tool);
  });
});

els.canvas.addEventListener('pointerdown', (event) => {
  pointerActive = true;
  activePointerId = event.pointerId;
  els.canvas.setPointerCapture(event.pointerId);
  const { x, y } = canvasToGrid(event);
  paintAtGrid(x, y);
});

els.canvas.addEventListener('pointermove', (event) => {
  if (!pointerActive || activePointerId !== event.pointerId) return;
  const { x, y } = canvasToGrid(event);
  paintAtGrid(x, y);
});

function stopPointer(event: PointerEvent): void {
  if (activePointerId !== event.pointerId) return;
  pointerActive = false;
  activePointerId = null;
}

els.canvas.addEventListener('pointerup', stopPointer);
els.canvas.addEventListener('pointercancel', stopPointer);
els.canvas.addEventListener('pointerleave', () => {
  pointerActive = false;
  activePointerId = null;
});

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement) return;

  if (event.key === ' ') {
    event.preventDefault();
    running = !running;
    updateUi();
    return;
  }

  if (event.key === 'c' || event.key === 'C') {
    clearGrid();
    return;
  }

  const shortcutMap: Record<string, Tool> = {
    '1': 'sand',
    '2': 'water',
    '3': 'wall',
    '4': 'erase',
  };

  const tool = shortcutMap[event.key];
  if (tool) setTool(tool);
});

setTool('sand');
render();
updateUi();
requestAnimationFrame(tick);
