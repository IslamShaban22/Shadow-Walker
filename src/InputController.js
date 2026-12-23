/**
 * InputController.js — keyboard + mouse state (owner: Ahmed Elgnainy).
 *
 * Collects raw DOM events into a per-frame snapshot:
 *   isDown(code)      key currently held
 *   pressed(code)     key went down since the last endFrame()
 *   mouseDX / mouseDY accumulated pointer-lock movement this frame
 *   buttons           { left, right } held state, plus click edges
 *   wheel             accumulated wheel delta this frame
 */
export class InputController {
  constructor(element) {
    this.element = element;
    this.down = new Set();
    this.justPressed = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.buttons = { left: false, right: false };
    this.clicked = { left: false, right: false };
    this.released = { left: false, right: false };
    this.locked = false;
    this.enabled = true;

    this._onKeyDown = (e) => {
      // Prevent browser shortcuts that clash with game keys (Tab focus, arrows scroll, space).
      if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.justPressed.add(e.code);
      this.down.add(e.code);
    };
    this._onKeyUp = (e) => this.down.delete(e.code);
    this._onMouseMove = (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX || 0;
      this.mouseDY += e.movementY || 0;
    };
    this._onMouseDown = (e) => {
      if (!this.locked) return;
      if (e.button === 0) {
        this.buttons.left = true;
        this.clicked.left = true;
      }
      if (e.button === 2) {
        this.buttons.right = true;
        this.clicked.right = true;
      }
    };
    this._onMouseUp = (e) => {
      if (e.button === 0 && this.buttons.left) {
        this.buttons.left = false;
        this.released.left = true;
      }
      if (e.button === 2 && this.buttons.right) {
        this.buttons.right = false;
        this.released.right = true;
      }
    };
    this._onWheel = (e) => {
      if (!this.locked) return;
      this.wheel += Math.sign(e.deltaY);
    };
    this._onBlur = () => {
      this.down.clear();
      this.buttons.left = this.buttons.right = false;
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('mousedown', this._onMouseDown);
    document.addEventListener('mouseup', this._onMouseUp);
    document.addEventListener('wheel', this._onWheel, { passive: true });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', this._onBlur);
  }

  isDown(code) {
    return this.enabled && this.down.has(code);
  }

  pressed(code) {
    return this.enabled && this.justPressed.has(code);
  }

  /** Axis helper: returns -1, 0 or +1. */
  axis(negCode, posCode) {
    return (this.isDown(posCode) ? 1 : 0) - (this.isDown(negCode) ? 1 : 0);
  }

  /** Clear per-frame edge data. Call once at the end of every frame. */
  endFrame() {
    this.justPressed.clear();
    this.mouseDX = this.mouseDY = 0;
    this.wheel = 0;
    this.clicked.left = this.clicked.right = false;
    this.released.left = this.released.right = false;
  }

  // ---- Test / automation hooks (used by tests/run-tests.py) ----
  simulateKeyDown(code) {
    this._onKeyDown({ code, preventDefault() {} });
  }
  simulateKeyUp(code) {
    this._onKeyUp({ code });
  }
}
