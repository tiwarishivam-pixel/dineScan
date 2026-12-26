export const KITCHEN_STATUSES = ["received", "preparing", "ready"] as const;

export type KitchenStatus = (typeof KITCHEN_STATUSES)[number];

export function nextKitchenStatus(status: string | null): "preparing" | "ready" | "served" | null {
  if (status === "received" || !status) {
    return "preparing";
  }
  if (status === "preparing") {
    return "ready";
  }
  if (status === "ready") {
    return "served";
  }
  return null;
}

export function kitchenActionLabel(status: string | null) {
  if (status === "preparing") {
    return "Mark Ready";
  }
  if (status === "ready") {
    return "Mark Served";
  }
  return "Start Preparing";
}

export function formatTimeSince(value: string | null, now = Date.now()) {
  if (!value) {
    return " just now";
  }

  const elapsedMs = Math.max(0, now - new Date(value).getTime());
  const minutes = Math.floor(elapsedMs / 60000);

  if (minutes < 1) {
    return "just now";
  }
  if (minutes === 1) {
    return "1 min ago";
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours === 1) {
    return "1 hr ago";
  }
  return `${hours} hr ago`;
}

export function playNewOrderSound() {
  const AudioContextClass =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioContextClass) {
    return;
  }

  const context = new AudioContextClass();
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.value = 880;
  gain.gain.value = 0.08;
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.18);
  oscillator.onended = () => {
    void context.close();
  };
}
