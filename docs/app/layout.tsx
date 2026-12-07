import type { Metadata } from "next";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { ReactNode } from "react";
import "./global.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://a13n-claw.wh1isper.top"),
  title: { default: "a13n Claw", template: "%s · a13n Claw" },
  description:
    "Always-on assistant App for A13n Service. Connect Feishu/Lark, GitHub, and schedules to a persistent Main Thread with shared sandboxes, memory, and async workers.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <RootProvider search={{ options: { type: "static" } }}>
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
