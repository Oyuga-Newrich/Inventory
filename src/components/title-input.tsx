"use client";

import { useEffect, useRef } from "react";
import { JOB_TITLE_MAX } from "@/lib/jobs";

export function TitleInput({
  defaultValue = "",
  placeholder,
  className,
}: {
  defaultValue?: string;
  placeholder: string;
  className: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const grow = () => {
    const field = ref.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  };

  useEffect(() => {
    grow();
  }, [defaultValue]);

  return (
    <textarea
      ref={ref}
      name="title"
      required
      rows={2}
      maxLength={JOB_TITLE_MAX}
      defaultValue={defaultValue}
      placeholder={placeholder}
      onInput={grow}
      className={`${className} min-h-[4.75rem] resize-none overflow-hidden`}
    />
  );
}
