"use client";

import { useState } from "react";
import { btnGhost } from "@/components/admin/ui";

const openedButton = "inline-flex items-center rounded-lg border border-emerald-700 bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition hover:border-emerald-800 hover:bg-emerald-800";

export function WhatsAppLinkButton({ href, opened }: { href: string; opened: boolean }) {
  const [hasOpened, setHasOpened] = useState(opened);

  return (
    <a
      className={hasOpened ? openedButton : btnGhost}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => setHasOpened(true)}
    >
      Open in WhatsApp
    </a>
  );
}
