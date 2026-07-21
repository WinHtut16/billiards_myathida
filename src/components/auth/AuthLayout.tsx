import type { ReactNode } from "react";
import { LangToggleButton } from "@/components/shell/LangToggleButton";
import { InstallBanner } from "@/components/pwa/InstallBanner";

export function AuthLayout({
  businessName,
  children,
}: {
  businessName: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen flex bg-background">
      <div
        className="hidden md:flex flex-1 basis-[46%] min-w-0 flex-col justify-between p-11 text-[#eef3ef]"
        style={{
          background: "#234a38",
          backgroundImage:
            "repeating-linear-gradient(135deg, rgba(255,255,255,.035) 0 2px, transparent 2px 26px)",
        }}
      >
        <div className="text-[15px] tracking-[0.14em] uppercase text-[#9bc3ad] font-semibold">
          Admin POS
        </div>
        <div>
          <div className="flex gap-3 mb-6">
            <span
              className="w-[34px] h-[34px] rounded-full"
              style={{ background: "#e8ddc7", boxShadow: "inset 0 -6px 10px rgba(0,0,0,.25)" }}
            />
            <span
              className="w-[34px] h-[34px] rounded-full"
              style={{ background: "#c0392b", boxShadow: "inset 0 -6px 10px rgba(0,0,0,.3)" }}
            />
            <span
              className="w-[34px] h-[34px] rounded-full"
              style={{ background: "#1f2933", boxShadow: "inset 0 -6px 10px rgba(0,0,0,.4)" }}
            />
          </div>
          <div className="text-4xl font-bold leading-[1.08] max-w-[9em]">{businessName}</div>
          <div className="mt-4 text-[17px] text-[#bcd7c7] max-w-[20em] leading-relaxed">
            Track table time, orders and daily revenue — from any device on the floor.
          </div>
        </div>
        <div className="text-[13px] text-[#7ea78e]">Asia/Yangon · MMK</div>
      </div>

      <div className="flex-1 basis-[54%] min-w-0 flex items-center justify-center p-7">
        <div className="w-full max-w-[400px] animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex justify-end mb-5">
            <LangToggleButton variant="pill" />
          </div>
          {children}
        </div>
      </div>

      <InstallBanner />
    </div>
  );
}
