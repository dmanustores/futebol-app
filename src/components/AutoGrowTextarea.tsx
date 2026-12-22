"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type ComponentPropsWithRef,
} from "react";

type AutoGrowTextareaProps = ComponentPropsWithRef<"textarea">;

/**
 * Textarea que expande automaticamente sua altura conforme o conteúdo,
 * garantindo leitura integral em mobile e desktop sem cortar texto.
 */
export function AutoGrowTextarea({
  ref,
  value,
  onInput,
  className = "",
  ...props
}: AutoGrowTextareaProps) {
  const innerRef = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => innerRef.current as HTMLTextAreaElement);

  const ajustarAltura = useCallback(() => {
    const el = innerRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    ajustarAltura();
  }, [value, ajustarAltura]);

  return (
    <textarea
      ref={innerRef}
      value={value}
      onInput={(e) => {
        ajustarAltura();
        onInput?.(e);
      }}
      className={`resize-y overflow-hidden ${className}`}
      {...props}
    />
  );
}
