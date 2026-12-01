// Global modal and back button handler registry
type ModalCloseHandler = () => boolean; // returns true if a modal was handled/closed

const modalHandlers: ModalCloseHandler[] = [];

export function registerModalHandler(handler: ModalCloseHandler): () => void {
  modalHandlers.push(handler);
  return () => {
    const idx = modalHandlers.indexOf(handler);
    if (idx > -1) modalHandlers.splice(idx, 1);
  };
}

export function tryCloseTopModal(): boolean {
  for (let i = modalHandlers.length - 1; i >= 0; i--) {
    if (modalHandlers[i]()) {
      return true;
    }
  }
  return false;
}

// Active test guard registry
let activeTestPrompt: (() => boolean) | null = null;

export function registerActiveTestGuard(promptFn: (() => boolean) | null): void {
  activeTestPrompt = promptFn;
}

export function checkActiveTestGuard(): boolean {
  if (activeTestPrompt) {
    return activeTestPrompt();
  }
  return false;
}
