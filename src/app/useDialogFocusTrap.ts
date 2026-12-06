import { useLayoutEffect, useRef, type MutableRefObject, type RefObject } from 'react';

const TABBABLE_SELECTOR = [
  'button:not(:disabled)',
  'input:not(:disabled)',
  'textarea:not(:disabled)',
  'select:not(:disabled)',
  'summary',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getTabbableControls(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)].filter(
    (control) => control.getClientRects().length > 0 && control.tabIndex >= 0,
  );
}

/**
 * Traps Tab/Shift+Tab inside the topmost active `[role="dialog"]`, moves focus
 * into the dialog when opened, closes on Escape, and restores trigger focus on close.
 */
export function useDialogFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  activeDialogKey: string | null,
  onEscape: () => void,
  returnFocusRef?: MutableRefObject<HTMLElement | null>,
): void {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useLayoutEffect(() => {
    if (!activeDialogKey) return;
    const scope = containerRef.current ?? document.body;
    const dialogs = [...scope.querySelectorAll<HTMLElement>('[role="dialog"]')];
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) return;

    const capturedReturn = returnFocusRef?.current;
    const previouslyFocused = capturedReturn ?? document.activeElement;
    if (returnFocusRef) {
      returnFocusRef.current = null;
    }

    if (!dialog.contains(document.activeElement)) {
      dialog.tabIndex = -1;
      dialog.focus({ preventScroll: true });
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onEscapeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const tabbable = getTabbableControls(dialog);
      if (tabbable.length === 0) {
        event.preventDefault();
        dialog.tabIndex = -1;
        dialog.focus({ preventScroll: true });
        return;
      }
      const first = tabbable[0];
      const last = tabbable[tabbable.length - 1];
      const focused = document.activeElement;
      if (
        focused === dialog ||
        !dialog.contains(focused) ||
        focused === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [activeDialogKey, containerRef, returnFocusRef]);
}
