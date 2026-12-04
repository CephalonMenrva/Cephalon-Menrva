// Centered modal overlay (detail-popup plan): clicks on the backdrop and the
// Escape key close it; clicks inside the panel do not propagate.

import { useEffect } from "react";

interface ModalProps {
  /** Root panel test id; backdrop is `${testId}-backdrop`. */
  testId: string;
  onClose(): void;
  children: React.ReactNode;
}

export default function Modal({ testId, onClose, children }: ModalProps): React.ReactElement {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      data-testid={`${testId}-backdrop`}
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-bg-base/80 p-4"
    >
      <div
        data-testid={testId}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto"
      >
        {children}
      </div>
    </div>
  );
}
