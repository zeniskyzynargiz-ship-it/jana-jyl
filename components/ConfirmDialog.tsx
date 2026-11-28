"use client";
import { useState } from "react";
import { useTr } from "@/lib/lang";

/**
 * Two-step, typed confirmation for destructive actions (redraw, reset).
 * The button stays disabled until the admin types the exact event name.
 */
export default function ConfirmDialog(props: {
  title: string;
  text: React.ReactNode;
  mustType?: string; // when set, user must type this text
  actionLabel: string;
  busy?: boolean;
  error?: string;
  onConfirm: (typed: string) => void;
  onClose: () => void;
}) {
  const tr = useTr();
  const [typed, setTyped] = useState("");
  const norm = (s: string) => s.toLocaleLowerCase("kk").replace(/\s+/g, " ").trim();
  const ok = !props.mustType || norm(typed) === norm(props.mustType);
  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={props.onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{props.title}</h3>
        <div className="soft small">{props.text}</div>
        {props.mustType && (
          <>
            <label className="f">{tr("Растау үшін кештің атауын жазыңыз:", "Для подтверждения введите название праздника:")} <span className="gold">{props.mustType}</span></label>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus autoComplete="off" />
          </>
        )}
        {props.error && <div className="err">{props.error}</div>}
        <div className="btns">
          <button className="btn btn-ghost btn-sm" onClick={props.onClose}>{tr("Бас тарту", "Отмена")}</button>
          <button className="btn btn-red btn-sm" disabled={!ok || props.busy} onClick={() => props.onConfirm(typed)}>
            {props.busy ? <span className="spin" /> : null} {props.actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
