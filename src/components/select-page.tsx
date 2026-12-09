"use client";

export function SelectPage() {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="size-4"
        onChange={(event) => {
          const form = event.currentTarget.form;
          if (!form) return;
          for (const box of form.querySelectorAll<HTMLInputElement>('input[name="serialId"]')) {
            box.checked = event.currentTarget.checked;
          }
        }}
      />
      Select this page
    </label>
  );
}
