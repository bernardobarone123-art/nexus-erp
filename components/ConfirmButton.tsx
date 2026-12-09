"use client";
export function ConfirmButton({ action, label, message, className = "btn-ghost text-alert" }: { action: () => Promise<void>; label: string; message: string; className?: string }) {
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(message)) e.preventDefault(); }}>
      <button className={className}>{label}</button>
    </form>
  );
}
