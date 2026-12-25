// Keyboard and mouse input controller with one-shot edge actions and world waypoint clicks.

export function createInput(canvas, callbacks) {
  const state = {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    mouseX: 0,
    mouseY: 0,
  };

  const mapKey = (code, pressed) => {
    switch (code) {
      case 'KeyW':
      case 'ArrowUp':
        state.up = pressed;
        return true;
      case 'KeyS':
      case 'ArrowDown':
        state.down = pressed;
        return true;
      case 'KeyA':
      case 'ArrowLeft':
        state.left = pressed;
        return true;
      case 'KeyD':
      case 'ArrowRight':
        state.right = pressed;
        return true;
      case 'ShiftLeft':
      case 'ShiftRight':
        state.sprint = pressed;
        return true;
      default:
        return false;
    }
  };

  window.addEventListener('keydown', (e) => {
    if (callbacks.onGesture) callbacks.onGesture();

    if (mapKey(e.code, true)) {
      e.preventDefault();
      return;
    }

    if (e.repeat) return;

    if (e.code === 'Enter' || e.code === 'Space') {
      if (callbacks.onStartOrConfirm) callbacks.onStartOrConfirm();
    } else if (e.code === 'KeyE') {
      if (callbacks.onInteract) callbacks.onInteract();
    } else if (e.code === 'KeyM') {
      if (callbacks.onToggleMap) callbacks.onToggleMap();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (callbacks.onTogglePause) callbacks.onTogglePause();
    } else if (e.code === 'KeyN') {
      if (callbacks.onToggleMute) callbacks.onToggleMute();
    } else if (e.code === 'KeyR') {
      if (callbacks.onRestart) callbacks.onRestart();
    }
  });

  window.addEventListener('keyup', (e) => {
    mapKey(e.code, false);
  });

  window.addEventListener('blur', () => {
    state.up = false;
    state.down = false;
    state.left = false;
    state.right = false;
    state.sprint = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (callbacks.onGesture) callbacks.onGesture();
    const rect = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - rect.left;
    state.mouseY = e.clientY - rect.top;
    if (callbacks.onClick) {
      callbacks.onClick(state.mouseX, state.mouseY, e.button);
    }
  });

  return state;
}
