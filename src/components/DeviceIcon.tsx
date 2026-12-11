import {
  Cpu,
  Gamepad2,
  Laptop,
  Monitor,
  Server,
  Sparkles,
  Terminal,
  Tv,
  type LucideProps,
} from "lucide-react";

export const DEVICE_ICON_OPTIONS = [
  { id: "monitor", label: "Desktop" },
  { id: "laptop", label: "Laptop" },
  { id: "gamepad", label: "Console" },
  { id: "tv", label: "Media / TV" },
  { id: "cpu", label: "Workstation" },
  { id: "terminal", label: "Linux / Dev" },
  { id: "server", label: "Server / KVM" },
  { id: "sparkles", label: "Studio" },
] as const;

export function DeviceIcon({
  name,
  ...props
}: { name: string } & LucideProps) {
  switch (name) {
    case "laptop":
      return <Laptop {...props} />;
    case "gamepad":
      return <Gamepad2 {...props} />;
    case "tv":
      return <Tv {...props} />;
    case "cpu":
      return <Cpu {...props} />;
    case "terminal":
      return <Terminal {...props} />;
    case "server":
      return <Server {...props} />;
    case "sparkles":
      return <Sparkles {...props} />;
    default:
      return <Monitor {...props} />;
  }
}
